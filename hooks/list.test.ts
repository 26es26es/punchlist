import { expect, test } from 'claude-code/testing'
import type { Item } from '../types'
import { apply, clip, describe, edit, layout, plain, stored, summary } from './list'
import type { Step } from './list'

const step = (kind: Step['kind'], nearest: number, quote: string, title = '', topic = ''): Step => ({ kind, nearest, quote, title, topic })
const one = apply(stored(undefined), [step('new', 0, 'the  door is stuck', 'The door opens', 'House')], 'hey the door is\nstuck').list
const done = edit(one, 1, { isDone: true, refusals: ['Open it.'], tries: [{ change: 'New hinge', check: 'Opened it', isWeak: false }] })
const many = (n: number, fields: Partial<Item> = {}): Item[] => Array.from({ length: n }, (_, at) => ({ ...done.items[0]!, id: at + 1, title: `Thing ${at + 1}`, ...fields }))

test('a new problem goes on the list in the words of the person', () => {
  expect(one).toEqual({ next: 2, items: [{ id: 1, topic: 'House', title: 'The door opens', words: ['the door is stuck'], isDone: false, tries: [], refusals: [] }] })
})
test('a quote that was made up is replaced by the message', () => {
  expect(apply(one, [step('new', 0, 'the roof leaks', 'x')], 'the lamp is off').list.items[1]?.words).toEqual(['the lamp is off'])
})
test('what does not belong, or has no title, or names no item, changes nothing', () => {
  const r = apply(one, [step('none', 1, 'send me the bill'), step('new', 0, 'send me the bill'), step('same', 9, 'x'), step('drop', 9, 'x')], 'send me the bill')
  expect(r.list).toEqual(one)
})
test('mentioned again, a solved item comes back and knows what was tried', () => {
  const r = apply(done, [step('same', 1, 'door still stuck')], 'the door still stuck'), item = r.list.items[0]!
  expect([r.touched[0]?.what, item.isDone, item.refusals]).toEqual(['Back, you had ticked it off', false, []])
  expect(describe(item)).toContain('Tried before: New hinge')
  expect(done.items[0]?.isDone).toBe(true)
})
test('a correction changes the title and does not add an item', () => {
  const r = apply(one, [step('same', 1, 'i mean the gate', 'The gate opens')], 'sorry i mean the gate')
  expect([r.touched[0]?.what, r.list.items.length, r.list.items[0]?.title]).toEqual(['More about', 1, 'The gate opens'])
})
test('mentioned while it waits, an item is open again', () => {
  const waits = edit(one, 1, { wait: 'Which colour?' })
  expect(apply(waits, [step('same', 1, 'blue')], 'blue').list.items[0]?.wait).toBe(undefined)
})
test('dropped is gone, and its number is not used again', () => {
  expect(apply(one, [step('drop', 1, 'forget the door')], 'forget the door').list).toEqual({ next: 2, items: [] })
})
test('a list from version 0.1 still opens', () => {
  const old = { next: 3, items: [{ id: 2, topic: 'House', title: 'The door opens', words: ['stuck'], isDone: false, reopened: 1, refused: 1, tries: [{ change: 'New hinge', check: 'Looked', isWeak: false }], sessions: ['s1'] }] }
  expect(plain(stored(old).items, false)).toContain('came back once')
  expect(apply(stored(old), [step('same', 2, 'stuck')], 'stuck').touched[0]?.item.id).toBe(2)
})
test('a long text keeps its start and its end', () => {
  expect(clip('abcdefghij', 4)).toBe('ab … ij')
})
test('the list says what is open, back, waiting and proven', () => {
  const tried = done.items[0]!.tries, weak = [{ ...tried[0]!, isWeak: true }]
  const items = [...many(1, { title: 'Open one', isDone: false, tries: [] }), ...many(1, { title: 'Back one', isDone: false, tries: [...tried, ...tried] }), ...many(1, { title: 'Your turn', isDone: false, tries: [], wait: 'Which colour?' }), ...many(1, { title: 'Not now', isDone: false, wait: 'After the launch' }), ...many(1, { title: 'Weak one', tries: weak }), ...many(1, { title: 'Good one', refusals: [] })]
  expect(summary(layout(items, false))).toBe('1 came back · 1 open · 2 waiting · 2 done')
  const text = plain(items, false)
  for (const part of ['↩ Back one\n  House · came back 2 times · Last try: New hinge', '○ Open one\n  House', '? Your turn\n  House · Which colour?', '! Weak one\n  House · not proven · Open it.', '✓ Good one\n  House · Checked: Opened it']) expect(text).toContain(part)
})
test('a long list shows the last five done until asked for all', () => {
  expect(layout(many(60), false)[0]?.rows.map(r => r.id)).toEqual([60, 59, 58, 57, 56])
  expect(plain(many(60), false)).toContain('and 55 more')
  expect(layout(many(60), true)[0]?.rows.length).toBe(60)
  expect(plain([], false)).toContain('Nothing here yet')
})
