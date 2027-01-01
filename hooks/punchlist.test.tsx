import { expect, test } from 'claude-code/testing'

const PANE = { plugin: 'punchlist', component: 'Pane', requestId: 'punchlist', props: { title: 'Punchlist', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} } } as const
const usage = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

test('from complaint to tick, to the same complaint again', async ($, on) => {
  const answers: unknown[] = [], asked: string[] = [], notes: string[] = []
  let toolUses: unknown[] = [], held: unknown, version = 0
  on('command.register', () => ({ value: { command: 'punchlist' } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__punchlist__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.root', () => ({ value: '/shop' }))
  on('session.messages', () => ({ value: [{ role: 'assistant', text: 'The shop is live.', toolUses }] }) as never)
  on('store.get', () => ({ value: held, version }) as never)
  on('store.set', (_, e) => { held = JSON.parse(JSON.stringify((e as { value: unknown }).value)); version++; return { value: { isSet: true, version } } as never })
  on('clock.every', () => ({ value: undefined }) as never)
  on('ui.log', (_, e) => { throw new Error(JSON.stringify(e)) })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.append', (_, e, next) => { notes.push(JSON.stringify(e.message.content)); return next(e) })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('model.complete', (_, e) => { asked.push(e.prompt); const a = answers.shift(); return { value: a ? { isAnswered: true, text: JSON.stringify(a), usage } : { isAnswered: false, reason: 'aborted', usage } } as never })

  const say = (text: string, ...steps: unknown[]) => { answers.push(steps.length ? { steps } : undefined); return $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } }) }
  const step = (kind: string, nearest: number, quote: string, title = '') => ({ kind, nearest, quote, title, topic: 'Checkout' })
  const stop = async () => (await $.classic.Stop({ stop_hook_active: false, last_assistant_message: '', background_tasks: [], session_crons: [] } as never)).block
  const call = async (tool: string, input: object) => JSON.stringify(await $.tool.call({ tool: `mcp__punchlist__${tool}`, id: 1, ...input } as never))
  const fix = (check: string, verdict: unknown) => { answers.push(verdict); return call('fixed', { change: 'New click handler', check }) }
  const seen = async (surface: 'vscode' | 'terminal' | 'desktop' | 'mobile' = 'vscode') => { const ui = await $.ui.mount({ ...PANE, surface }); const t = (await ui.findAll({ type: 'Text' })).map(x => x.text).join('|'); await ui.unmount(); return t }

  await $.session.start({ cwd: '/shop', surface: 'vscode', isInteractive: true })
  expect(await seen()).toContain('Nothing here yet')

  await say('<ide_selection>pay()</ide_selection>thanks, go on <system-reminder>x</system-reminder>', step('none', 0, 'thanks'))
  expect(await stop()).toBe(undefined)
  expect(notes.length).toBe(0)
  expect(asked.at(-1)).toContain('<message>\nthanks, go on\n</message>')

  await say('the pay button does nothing')
  expect(await stop()).toBe(undefined)
  await say('and it is urgent', step('new', 0, 'the pay button does nothing', 'The pay button works'))
  expect(await stop()).toContain('the pay button does nothing')
  expect(asked.at(-1)).toContain('the pay button does nothing\n\nand it is urgent')
  expect(notes[0]).toContain('New:')
  for (const s of ['vscode', 'terminal', 'desktop', 'mobile'] as const) expect(await seen(s)).toContain('The pay button works')
  expect(await stop()).toBe(undefined)

  toolUses = [{ tool: 'Edit', input: { file: 'pay.ts' }, text: 'updated' }, { tool: 'mcp__punchlist__fixed', input: {} }]
  expect(await fix('Changed the code', { holds: false, missing: 'Click the button.' })).toContain('Click the button.')
  expect(asked.at(-1)).toContain('Edit {"file":"pay.ts"} -> updated\n</log>')
  expect(await seen()).toContain('1 open')
  expect(await fix('Clicked it, the order went through', { holds: true, missing: '' })).toContain('ticked off')
  expect(asked.at(-1)).toContain('<your_earlier_refusals>\nClick the button.')
  expect(await seen()).toContain('Checked: Clicked it, the order went through')
  expect(await call('leave', { why: 'x' })).toContain('no open #1')

  await say('pay button again, i clicked and nothing happened', step('same', 1, 'i clicked and nothing happened'))
  expect(await stop()).toContain('Tried before: New click handler')
  expect(asked.at(-1)).toContain('<agents_last_answer>\nThe shop is live.')
  expect(asked.at(-1)).toContain('#1 DONE [Checkout]')
  expect(notes.at(-1)).toContain('you had ticked it off')
  expect(await seen()).toContain('came back once')

  await say('it still does nothing', step('same', 1, 'it still does nothing'))
  await call('leave', { why: 'Which payment provider do you use?' })
  await call('list', {})
  expect(await stop()).toContain('The pay button works')
  await call('leave', { why: 'Which payment provider do you use?' })
  expect(await seen()).toContain('1 waiting')
  expect(await stop()).toBe(undefined)

  await fix('Looks fine', { holds: false, missing: 'a' }); await fix('Looks fine', { holds: false, missing: 'b' })
  expect(await fix('Looks fine', { holds: false, missing: 'Pay with a card.' })).toContain('NOT PROVEN')
  expect(await seen()).toContain('Pay with a card.')

  await say('forget the pay button', step('drop', 1, 'forget the pay button'))
  expect(await stop()).toBe(undefined)
  expect(notes.at(-1)).toContain('Dropped: #1')
  expect((held as { items: unknown[] }).items).toEqual([])
})
