import type { Register } from 'claude-code'

import { Chat } from './chat'
import { connect } from './engine'
import { shape } from './helper'
import { Punchlist } from './list'
import { drawPanel } from './panel'
import { unfinishedNote } from './prompts'

const PANE = { id: 'punchlist', title: 'Punchlist' }
const HUMAN = ['composer', 'bridge', 'sdk', 'unclassified']
const NOTES = /<(ide_\w+|system-reminder)\b[^>]*>[\s\S]*?<\/\1>/g

export const register: Register = on => {
  const chat = new Chat()

  on('session.start', async ($, e, next) => {
    const text = (description: string) => ({ type: 'string', description }), id = { type: 'integer' }
    const tool = (name: string, description: string, properties: Record<string, unknown> = {}) =>
      $.tool.register({ name, description, isDeferred: false, inputSchema: shape(properties) })
    await $.command.register({ name: 'punchlist', description: 'Show what you reported and how it was checked. "/punchlist all" shows everything.' })
    await tool('fixed', 'Tick off one item of the user\'s punchlist, after you fixed it and then looked at the result the way the user would see it. The check is compared with what you really ran: "changed the code" or "it builds" is refused.', { id, change: text('What you changed, in one short sentence.'), check: text('How you looked at the result and what you saw, in one or two short sentences.') })
    await tool('leave', 'Leave an item of the user\'s punchlist open, because you need something from the user or it is for later, not because it is hard.', { id, why: text('What it waits for, in one short sentence to the user.') })
    await tool('list', 'Read the user\'s punchlist, when they ask what is still open. New reports reach you by themselves.')
    await chat.show(connect($))
    $.clock.every(300, () => chat.sortWaiting(connect($)))
    void $.ui.open(PANE)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const entered = await next(e), text = e.text.replace(NOTES, '').trim()
    if (entered.drop === undefined && !e.isMeta && !e.command && HUMAN.includes(e.origin.kind) && text.length >= 8) chat.hear(text)
    return entered
  })

  on('classic.Stop', async ($, e, next) => {
    const below = await next(e)
    if (e.background_tasks?.some(t => t.status === 'running')) return below
    await chat.sortWaiting(connect($))
    const left = await chat.takeUnfinished(connect($))
    return left.length ? { ...below, block: unfinishedNote(left) } : below
  })

  on('tool.run', { tool: 'mcp__punchlist__list' }, async $ => {
    await chat.sortWaiting(connect($))
    const list = await chat.load(connect($))
    return { result: [list.toText(true), ...list.items.filter(i => !i.isDone).map(i => i.forClaude())].join('\n\n') }
  })

  on('tool.run', { tool: 'mcp__punchlist__leave' }, ($, e) => {
    const { id, why } = e as unknown as { id: number; why: string }
    return chat.leave(connect($), id, why)
  })

  on('tool.run', { tool: 'mcp__punchlist__fixed' }, ($, e) => {
    const { id, change, check } = e as unknown as { id: number; change: string; check: string }
    return chat.tick(connect($), id, change, check)
  })

  on('command.run', { command: 'punchlist' }, async ($, e) => {
    const isAll = /\ball\b/.test(e.args ?? '')
    await chat.sortWaiting(connect($))
    await chat.show(connect($))
    const list = await chat.load(connect($)), { isPlaced } = await $.ui.open(PANE)
    return { text: isPlaced && !isAll ? list.summary() : list.toText(isAll) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE.id }, async ($, e) => {
    return drawPanel($.ui.resolve(e), Punchlist.from(await connect($).shownList()), e.surface === 'terminal')
  })
}
