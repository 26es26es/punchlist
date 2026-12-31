import { expect, test } from 'claude-code/testing'

const PANE = { plugin: 'punchlist', component: 'Pane', requestId: 'punchlist', props: { title: 'Punchlist', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} } } as const
const usage = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

test('from complaint to tick, to the same complaint again', async ($, on) => {
  const answers: unknown[] = [], asked: string[] = [], notes: string[] = []
  on('command.register', () => ({ value: { command: 'punchlist' } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__punchlist__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.id', () => ({ value: 's1' }))
  on('session.root', () => ({ value: '/shop' }))
  let held: unknown, version = 0
  on('store.get', (_, e) => ({ value: held, version }) as never)
  on('store.set', (_, e) => { held = JSON.parse(JSON.stringify((e as { value: unknown }).value)); version++; return { value: { isSet: true, version } } as never })
  on('clock.every', () => ({ value: undefined }) as never)
  on('ui.log', (_, e) => { throw new Error(JSON.stringify(e)) })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.append', (_, e, next) => { notes.push(JSON.stringify(e.message.content)); return next(e) })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('model.complete', (_, e) => { asked.push(e.prompt); return { value: { isAnswered: true, text: JSON.stringify(answers.shift()), usage } } as never })

  const say = (text: string, steps: unknown[]) => { answers.push({ steps }); return $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } }) }
  const stop = () => $.classic.Stop({ stop_hook_active: false, last_assistant_message: '', background_tasks: [], session_crons: [] } as never)
  const fix = async (check: string, verdict: unknown) => { answers.push(verdict); return JSON.stringify(await $.tool.call({ tool: 'mcp__punchlist__fixed', id: 1, change: 'New click handler', check } as never)) }
  const seen = async (surface: 'vscode' | 'terminal' | 'desktop' | 'mobile' = 'vscode') => { const ui = await $.ui.mount({ ...PANE, surface }); const t = (await ui.findAll({ type: 'Text' })).map(x => x.text).join('|'); await ui.unmount(); return t }

  await $.session.start({ cwd: '/shop', surface: 'vscode', isInteractive: true })
  expect(await seen()).toContain('0 open')

  await say('the pay button does nothing', [{ action: 'add', title: 'The pay button works', topic: 'Checkout', quote: 'the pay button does nothing' }])
  const first = await stop()
  expect(first.block).toContain('the pay button does nothing')
  expect(notes[0]).toContain('New:')
  for (const s of ['vscode', 'terminal', 'desktop', 'mobile'] as const) expect(await seen(s)).toContain('The pay button works')
  expect((await stop()).block).toBe(undefined)

  expect(await fix('Changed the code', { holds: false, missing: 'Click the button.' })).toContain('Click the button.')
  expect(await seen()).toContain('1 open')
  expect(await fix('Clicked it, the order went through', { holds: true, missing: '' })).toContain('ticked off')
  expect(await seen()).toContain('0 open, 1 done')

  await say('pay button again, i clicked and nothing happened', [{ action: 'reopen', id: 1, quote: 'i clicked and nothing happened' }])
  const again = await stop()
  expect(asked.at(-1)).toContain('#1 DONE [Checkout]')
  expect(again.block).toContain('Attempt 1: New click handler')
  expect(notes.at(-1)).toContain('BACK ON THE LIST')
  expect(await seen()).toContain('came back once')

  await fix('Looks fine', { holds: false, missing: 'a' }); await fix('Looks fine', { holds: false, missing: 'b' })
  expect(await fix('Looks fine', { holds: false, missing: 'c' })).toContain('NOT PROVEN')
  expect(await seen()).toContain('not proven')
})
