import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Item, List } from '../types'
import { JUDGE, JUDGE_SCHEMA, SORT, SORT_SCHEMA, judgePrompt, shape, sortPrompt } from './ask'
import { apply, clip, describe, edit, layout, plain, stored, summary } from './list'
import type { Step } from './list'

const PANE = { id: 'punchlist', title: 'Punchlist' }
const HUMAN = ['composer', 'bridge', 'sdk', 'unclassified']
const NOTES = /<(ide_\w+|system-reminder)\b[^>]*>[\s\S]*?<\/\1>/g
const view = atom({ plugin: 'punchlist', key: 'view' } as const, [] as Item[], { shape: 'view-3' })

let waiting: string[] = []
let failed: string[] = []
let fresh: number[] = []
let sorting: Promise<void> = Promise.resolve()

const key = async ($: EngineInterface) => `list:${await $.session.root()}`
const load = async ($: EngineInterface) => stored(await $.store.get(await key($)))
const findOpen = async ($: EngineInterface, id: number) => (await load($)).items.find(i => i.id === id && !i.isDone)
const missing = (id: number) => `There is no open #${id} on the list.`

async function show($: EngineInterface) {
  const { items } = await load($)
  await update($, view, () => items)
}

async function rows($: EngineInterface) {
  const last = await $.session.messages({ last: 120 })
  return 'deny' in last ? [] : last
}

async function change($: EngineInterface, fn: (list: List) => List) {
  const k = await key($)
  for (let n = 0; n < 8; n++) {
    const { value, version } = await $.store.get(k, { isVersioned: true })
    if ((await $.store.set(k, fn(stored(value)), { ifVersion: version })).isSet) return show($)
  }
  throw new Error('the list is busy')
}

async function ask<T>($: EngineInterface, system: string, schema: Record<string, unknown>, prompt: string) {
  const r = await $.model.complete({ model: 'haiku', system, schema, prompt, maxTokens: 4000, timeoutMs: 45000 })
  try { return r.isAnswered ? JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)) as T : undefined } catch { return undefined }
}

async function sort($: EngineInterface) {
  const batch = waiting, message = batch.join('\n\n')
  waiting = []
  const answer = (await rows($)).findLast(r => r.role === 'assistant' && r.text)?.text ?? ''
  const found = await ask<{ steps: Step[] }>($, SORT, SORT_SCHEMA, sortPrompt((await load($)).items.slice(-150), answer, message))
  if (!found) {
    failed = batch.slice(-5)
    return $.ui.toast('Punchlist could not sort your message. It tries again with the next one.')
  }
  let touched: ReturnType<typeof apply>['touched'] = []
  if (found.steps.some(s => s.kind !== 'none')) await change($, l => {
    const done = apply(l, found.steps, message)
    touched = done.touched
    return done.list
  })
  if (touched.length === 0) return
  fresh = [...fresh, ...touched.map(t => t.item.id)]
  await $.session.append({ message: { type: 'user', content: [{ type: 'text', text: `The user's message was sorted onto their punchlist.\n${touched.map(t => `${t.what}: ${describe(t.item)}`).join('\n')}\n\nThe user trusts your tick and does not test again. Once you fixed one and looked at the result yourself, call mcp__punchlist__fixed. If it has to wait, call mcp__punchlist__leave. Do not mention the list unless they ask.` }] } })
}

const drain = ($: EngineInterface) => (sorting = sorting.then(() => (waiting.length ? sort($) : undefined)).catch(err => $.ui.log(`punchlist: ${String(err)}`)))

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const text = (description: string) => ({ type: 'string', description }), id = { type: 'integer' }
    const tool = (name: string, description: string, properties: Record<string, unknown> = {}) =>
      $.tool.register({ name, description, isDeferred: false, inputSchema: shape(properties) })
    await $.command.register({ name: 'punchlist', description: 'Show what you reported and how it was checked. "/punchlist all" shows everything.' })
    await tool('fixed', 'Tick off one item of the user\'s punchlist, after you fixed it and then looked at the result the way the user would see it. The check is compared with what you really ran: "changed the code" or "it builds" is refused.', { id, change: text('What you changed, in one short sentence.'), check: text('How you looked at the result and what you saw, in one or two short sentences.') })
    await tool('leave', 'Leave an item of the user\'s punchlist open, because you need something from the user or it is for later, not because it is hard.', { id, why: text('What it waits for, in one short sentence to the user.') })
    await tool('list', 'Read the user\'s punchlist, when they ask what is still open. New reports reach you by themselves.')
    await show($)
    $.clock.every(300, () => (waiting.length ? drain($) : undefined))
    void $.ui.open(PANE)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const entered = await next(e), text = e.text.replace(NOTES, '').trim()
    if (entered.drop === undefined && !e.isMeta && !e.command && HUMAN.includes(e.origin.kind) && text.length >= 8) {
      waiting = [...waiting, ...failed, text]
      failed = []
    }
    return entered
  })

  on('classic.Stop', async ($, e, next) => {
    const below = await next(e)
    if (e.background_tasks?.some(t => t.status === 'running')) return below
    await drain($)
    const left = (await load($)).items.filter(i => fresh.includes(i.id) && !i.isDone && !i.wait)
    fresh = []
    return left.length ? { ...below, block: `Still open on the user's punchlist:\n${left.map(describe).join('\n')}\n\nFinish each one and call mcp__punchlist__fixed, or mcp__punchlist__leave if it has to wait. Do not repeat what you already told the user.` } : below
  })

  on('tool.run', { tool: 'mcp__punchlist__list' }, async $ => {
    await drain($)
    const { items } = await load($)
    return { result: [plain(items, true), ...items.filter(i => !i.isDone).map(describe)].join('\n\n') }
  })

  on('tool.run', { tool: 'mcp__punchlist__leave' }, async ($, e) => {
    const { id, why } = e as unknown as { id: number; why: string }
    if (!await findOpen($, id)) return { deny: missing(id) }
    await change($, l => edit(l, id, { wait: why }))
    return { result: `#${id} stays open. Tell the user why, if you have not yet.` }
  })

  on('tool.run', { tool: 'mcp__punchlist__fixed' }, async ($, e) => {
    const { id, change: what, check } = e as unknown as { id: number; change: string; check: string }
    const item = await findOpen($, id)
    if (!item) return { deny: missing(id) }
    const log = (await rows($)).flatMap(r => r.toolUses).filter(t => !t.tool.startsWith('mcp__punchlist')).slice(-40)
      .map(t => `${t.tool} ${clip(JSON.stringify(t.input), 300)} -> ${t.isError ? 'ERROR ' : ''}${clip(t.text || '(no text)', 300)}`)
    const verdict = await ask<{ holds: boolean; missing: string }>($, JUDGE, JUDGE_SCHEMA, judgePrompt(item, what, check, log))
    const isWeak = !verdict?.holds, refusals = isWeak && verdict ? [...item.refusals, verdict.missing] : item.refusals
    if (isWeak && verdict && refusals.length < 3) {
      await change($, l => edit(l, id, { refusals }))
      return { deny: `Not ticked off. Still to check: ${verdict.missing} Do that, or say why it cannot be done, and call this again.` }
    }
    await change($, l => {
      const { next, items } = edit(l, id, { isDone: true, wait: undefined, refusals, tries: [...item.tries, { change: what, check, isWeak }] })
      return { next, items: [...items].sort((a, b) => Number(a.id === id) - Number(b.id === id)) }
    })
    return { result: `#${id} is ticked off${isWeak ? ' as NOT PROVEN. Tell the user that you could not show it works' : ''}.` }
  })

  on('command.run', { command: 'punchlist' }, async ($, e) => {
    const isAll = /\ball\b/.test(e.args ?? '')
    await drain($)
    await show($)
    const { items } = await load($), { isPlaced } = await $.ui.open(PANE)
    return { text: isPlaced && !isAll ? summary(layout(items)) : plain(items, isAll) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE.id }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e), parts = layout(await read($, view))
    return (
      <Box flexDirection="column" gap="md">
        <Text dimColor>{summary(parts)}</Text>
        {parts.map(p => (
          <Box flexDirection="column" gap={e.surface === 'terminal' ? 0 : 0.5} key={p.title}>
            <Text weight="semibold">{p.title}</Text>
            {p.rows.map(r => (
              <Box gap="sm" flexWrap="nowrap" key={`row${r.id}`}>
                <Box width={2} flexShrink={0}><Text color={r.isWeak || p.title === 'Came back' ? 'warning' : p.title === 'Done' ? 'success' : undefined}>{r.isWeak ? '!' : p.mark}</Text></Box>
                <Box flexGrow={1} flexShrink={1} flexDirection="column">
                  <Text dimColor={p.title === 'Done'}>{r.title}</Text>
                  <Text dimColor size="caption" maxLines={3}>{r.topic}{r.flag && <Text color="warning"> · {r.flag}</Text>}{r.note && ` · ${r.note}`}</Text>
                </Box>
              </Box>
            ))}
            {p.count > p.rows.length && <Text dimColor size="caption">and {p.count - p.rows.length} more: /punchlist all</Text>}
          </Box>
        ))}
      </Box>
    )
  })
}
