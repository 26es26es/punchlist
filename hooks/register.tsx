import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Item, List, View } from '../types'
import { JUDGE, JUDGE_SCHEMA, SORT, SORT_SCHEMA, sortPrompt } from './ask'
import { EMPTY, apply, describe, json, plain, typed } from './list'
import type { Step } from './list'

const PANE = 'punchlist'
const MODEL = 'haiku'
const SHARP = 'sonnet'
const LONG = 200
const HUMAN = ['composer', 'bridge', 'sdk', 'unclassified']
const view = atom({ plugin: 'punchlist', key: 'view' } as const, { items: [], session: '', isAll: false } as View, { shape: 'view-1' })

let answer = ''
let waiting: string[] = []
let unsorted: string[] = []
let sorting: Promise<void> = Promise.resolve()
let isNudged = false

async function key($: EngineInterface) {
  return `list:${await $.session.root()}`
}

async function load($: EngineInterface) {
  return ((await $.store.get(await key($))) as List | undefined) ?? EMPTY
}

async function show($: EngineInterface, list: List) {
  const session = await $.session.id()
  await update($, view, v => ({ ...v, session, items: list.items }))
}

async function change<T>($: EngineInterface, fn: (list: List) => { list: List; out: T }): Promise<T> {
  const k = await key($)
  for (let n = 0; n < 8; n++) {
    const held = await $.store.get(k, { isVersioned: true })
    const { list, out } = fn((held.value as List | undefined) ?? EMPTY)
    const { isSet } = await $.store.set(k, list, { ifVersion: held.version })
    if (isSet) { await show($, list); return out }
  }
  throw new Error('the list is busy')
}

function drain($: EngineInterface) {
  sorting = sorting.then(() => (waiting.length ? sort($) : undefined)).catch(err => $.ui.log(`punchlist: ${String(err)}`))
  return sorting
}

async function sort($: EngineInterface) {
  const batch = waiting, all = batch.join('\n\n'), list = await load($)
  waiting = []
  const r = await $.model.complete({ model: all.length > LONG ? SHARP : MODEL, system: SORT, prompt: sortPrompt(list.items.slice(-150), answer, all), schema: SORT_SCHEMA, maxTokens: 4000, timeoutMs: 45000 })
  const steps = r.isAnswered ? json<{ steps: Step[] }>(r.text)?.steps : undefined
  if (!steps) {
    unsorted = [...unsorted, ...batch].slice(-5)
    $.ui.toast('Punchlist could not sort your message. It tries again with the next one.')
    return
  }
  if (steps.length === 0) return
  const session = await $.session.id()
  const done = await change($, l => { const out = apply(l, steps, all, session); return { list: out.list, out } }).catch(err => { unsorted = [...unsorted, ...batch].slice(-5); throw err })
  const of = (ids: number[]) => done.list.items.filter(i => ids.includes(i.id)).map(describe).join('\n')
  const parts = [done.added.length && `New:\n${of(done.added)}`, done.reopened.length && `BACK ON THE LIST, you had ticked these off:\n${of(done.reopened)}`, done.more.length && `More about:\n${of(done.more)}`, done.dropped.length && `Dropped: ${done.dropped.map(n => `#${n}`).join(', ')}`]
  if (done.reopened.length) $.ui.toast(`Back on the list: ${done.reopened.map(n => `#${n}`).join(', ')}`)
  await $.session.append({ message: { type: 'user', content: [{ type: 'text', text: `The user's message was sorted onto their punchlist.\n${parts.filter(Boolean).join('\n')}\n\nThe user does not tick boxes or test again: they trust your tick. After you fixed one AND looked at the result yourself, call mcp__punchlist__fixed for it. Do not mention the list unless they ask.` }] } })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'punchlist', description: 'Show the list of everything you reported. "/punchlist all" shows every session\'s.' })
    await $.tool.register({
      name: 'fixed', isDeferred: false,
      description: 'Tick off one item of the user\'s punchlist. Only after you fixed it and then checked the result the way the user would see it. The check is judged: "changed the code" or "it builds" is refused.',
      inputSchema: { type: 'object', additionalProperties: false, required: ['id', 'change', 'check'], properties: { id: { type: 'integer' }, change: { type: 'string', description: 'What you changed, in one or two sentences.' }, check: { type: 'string', description: 'How you looked at the result, and what you saw.' } } },
    })
    await $.tool.register({ name: 'list', isReadOnly: true, description: 'Read the user\'s punchlist: everything they reported, in their own words, what is still open and what was tried.', inputSchema: { type: 'object', properties: {} } })
    await show($, await load($))
    $.clock.every(300, () => (waiting.length ? drain($) : undefined))
    $.clock.every(5000, async () => {
      const list = await load($), now = await read($, view)
      if (JSON.stringify(list.items) !== JSON.stringify(now.items)) await show($, list)
    })
    void $.ui.open({ id: PANE, title: 'Punchlist' })
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const entered = await next(e)
    const text = typed(e.text)
    if (entered.drop !== undefined || e.isMeta || e.command || !HUMAN.includes(e.origin.kind) || text.length < 8) return entered
    isNudged = false
    waiting = [...waiting, ...unsorted, text]
    unsorted = []
    return entered
  })

  on('turn.complete', ($, e, next) => {
    if (!e.agentId && e.answer) answer = e.answer
    return next(e)
  })

  on('classic.Stop', async ($, e, next) => {
    const below = await next(e)
    if (isNudged || e.stop_hook_active || (e.background_tasks ?? []).some(t => t.status === 'running')) return below
    await drain($)
    const session = await $.session.id(), open = (await load($)).items.filter(i => !i.isDone && i.sessions.at(-1) === session)
    if (open.length === 0) return below
    isNudged = true
    return { ...below, block: `Still open on the user's punchlist:\n${open.slice(0, 15).map(describe).join('\n')}\n\nFinish what they expect now and tick it off with mcp__punchlist__fixed. Leave open what they want later or what you cannot do, and tell them plainly which those are.` }
  })

  on('tool.run', { tool: 'mcp__punchlist__list' }, async $ => {
    const { items } = await load($), open = items.filter(i => !i.isDone)
    return { result: `${open.map(describe).join('\n') || 'Nothing is open.'}\n\nDone:\n${plain(items.filter(i => i.isDone).slice(-40))}` }
  })

  on('tool.run', { tool: 'mcp__punchlist__fixed' }, async ($, e) => {
    const { id, change: what, check } = e as unknown as { id: number; change: string; check: string }
    const item = (await load($)).items.find(i => i.id === id)
    if (!item) return { deny: `There is no #${id} on the list.` }
    if (item.isDone) return { result: `#${id} was ticked off already.` }
    const r = await $.model.complete({ model: MODEL, system: JUDGE, schema: JUDGE_SCHEMA, maxTokens: 500, timeoutMs: 30000, prompt: `${describe(item)}\n\nThe agent says it changed: ${what}\nThe agent says it checked: ${check}` })
    const verdict = r.isAnswered ? json<{ holds: boolean; missing: string }>(r.text) : undefined
    if (verdict && !verdict.holds && item.refused < 2) {
      await change($, l => ({ list: { ...l, items: l.items.map(i => (i.id === id ? { ...i, refused: i.refused + 1 } : i)) }, out: null }))
      return { deny: `Not ticked off. ${verdict.missing} Do that, then call this again with what you saw.` }
    }
    const isWeak = !verdict?.holds
    await change($, l => ({ list: { ...l, items: l.items.map(i => (i.id === id ? { ...i, isDone: true, refused: 0, tries: [...i.tries, { change: what, check, isWeak }].slice(-5) } : i)) }, out: null }))
    return { result: `#${id} is ticked off${isWeak ? ', marked as NOT PROVEN. Tell the user that you could not show it works' : ''}.` }
  })

  on('command.run', { command: 'punchlist' }, async ($, e) => {
    const isAll = /\ball\b/.test(e.args ?? '')
    await drain($)
    await show($, await load($))
    await update($, view, v => ({ ...v, isAll }))
    void $.ui.open({ id: PANE, title: 'Punchlist' })
    return { text: plain(mine(await read($, view))) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const v = await read($, view), items = mine(v), open = items.filter(i => !i.isDone), done = items.filter(i => i.isDone)
    const flip = (id: number) => change($, l => ({ list: { ...l, items: l.items.map(i => (i.id === id ? { ...i, isDone: !i.isDone } : i)) }, out: null }))
    const row = (i: Item) => {
      const isWeak = i.isDone && i.tries.at(-1)?.isWeak
      return (
        <Box gap="sm" key={`row${i.id}`}>
          <Button key={`flip${i.id}`} plain label={i.isDone ? '☑' : '☐'} onPress={() => flip(i.id)} />
          <Box flexShrink={1} flexDirection="column">
            <Text dimColor={i.isDone} strikethrough={i.isDone}>{i.title}</Text>
            {!i.isDone && i.reopened > 0 && <Text color="warning" size="caption">came back {i.reopened === 1 ? 'once' : `${i.reopened} times`}</Text>}
            {isWeak && <Text color="warning" size="caption">not proven</Text>}
          </Box>
        </Box>
      )
    }
    return (
      <Box flexDirection="column" gap="sm">
        <Text dimColor>{open.length} open, {done.length} done</Text>
        {items.length === 0 && <Text dimColor>Just say what is wrong. It appears here.</Text>}
        {[...new Set(open.map(i => i.topic))].map(t => (
          <Box flexDirection="column" key={`topic${t}`}>
            <Text bold>{t}</Text>
            {open.filter(i => i.topic === t).map(row)}
          </Box>
        ))}
        {done.length > 0 && <Text bold>Done</Text>}
        {[...done].reverse().slice(0, 30).map(row)}
        {v.items.length > 0 && <Button key="all" label={v.isAll ? 'Only this chat' : 'Everything'} onPress={() => update($, view, s => ({ ...s, isAll: !s.isAll }))} />}
      </Box>
    )
  })
}

const mine = (v: View) => (v.isAll ? v.items : v.items.filter(i => i.sessions.includes(v.session)))
