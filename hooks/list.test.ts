import { expect, test } from 'claude-code/testing'
import { EMPTY, apply, describe, json, typed } from './list'

const one = apply(EMPTY, [{ action: 'add', title: 'The door opens', topic: 'House', quote: 'the  door is stuck' }], 'hey the door is\nstuck', 's1')
const done = { ...one.list, items: one.list.items.map(i => ({ ...i, isDone: true, refused: 1, tries: [{ change: 'New hinge', check: 'Looked', isWeak: false }] })) }

test('a new problem goes on the list in the words of the person', () => {
  expect(one.added).toEqual([1])
  expect(one.list.next).toBe(2)
  expect(one.list.items[0]?.words).toEqual(['the door is stuck'])
})
test('a quote that was made up is replaced by the message', () => {
  expect(apply(EMPTY, [{ action: 'add', title: 'x', quote: 'the roof leaks' }], 'the door is stuck', 's1').list.items[0]?.words).toEqual(['the door is stuck'])
})
test('mentioned again, a solved item comes back and knows what was tried', () => {
  const r = apply(done, [{ action: 'reopen', id: 1, quote: 'door still stuck' }], 'the door still stuck', 's2')
  const i = r.list.items[0]!
  expect([i.isDone, i.reopened, i.refused]).toEqual([false, 1, 0])
  expect(i.sessions).toEqual(['s1', 's2'])
  expect(describe(i)).toContain('Attempt 1: New hinge')
  expect(done.items[0]?.isDone).toBe(true)
})
test('more about an open item is no return, and an unknown id is a new item', () => {
  expect(apply(one.list, [{ action: 'reopen', id: 1, quote: 'x' }], 'x', 's1').more).toEqual([1])
  expect(apply(one.list, [{ action: 'reopen', id: 9, quote: 'the lamp' }], 'the lamp', 's1').added).toEqual([2])
})
test('dropped is gone, and its number is not used again', () => {
  const r = apply(one.list, [{ action: 'drop', id: 1 }], 'forget the door', 's1')
  expect(r.list).toEqual({ next: 2, items: [] })
})
test('only what the person typed counts', () => {
  expect(typed('<ide_selection>code</ide_selection>fix it <system-reminder>x</system-reminder>')).toBe('fix it')
  expect(json<{ a: number }>('Here: {"a":1} ok')?.a).toBe(1)
  expect(json('no')).toBe(undefined)
})
test('called new, but the same trouble in the same place: it is that item', () => {
  const add = { action: 'add', title: 'x', quote: 'the dor', closest: 1, same_place: true } as const
  expect(apply(done, [{ ...add, same_trouble: true }], 'the dor', 's1').reopened).toEqual([1])
  expect(apply(done, [{ ...add, same_trouble: false }], 'the dor', 's1').added).toEqual([2])
})
