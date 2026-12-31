import type { Item, List } from '../types'

export type Step = { action: 'add' | 'reopen' | 'more' | 'drop'; id?: number; title?: string; topic?: string; quote?: string; closest?: number; same_place?: boolean; same_trouble?: boolean }

export const EMPTY: List = { next: 1, items: [] }
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()

export const typed = (text: string) => text.replace(/<(ide_\w+|system-reminder)\b[^>]*>[\s\S]*?<\/\1>/g, '').trim()

export function apply(list: List, steps: readonly Step[], message: string, session: string) {
  const items = list.items.map(i => ({ ...i })), all = flat(message)
  let next = list.next
  const added: number[] = [], reopened: number[] = [], more: number[] = [], dropped: number[] = []
  for (const step of steps) {
    const s: Step = step.action === 'add' && step.same_place && step.same_trouble && step.closest ? { ...step, action: 'more', id: step.closest } : step
    const quote = s.quote && all.includes(flat(s.quote)) ? flat(s.quote) : all.slice(0, 400)
    const item = items.find(i => i.id === s.id)
    if (s.action === 'drop') {
      if (item) { items.splice(items.indexOf(item), 1); dropped.push(item.id) }
      continue
    }
    if (!item) {
      const title = flat(s.title ?? '') || quote.slice(0, 80)
      items.push({ id: next, topic: flat(s.topic ?? '') || 'General', title, words: [quote], isDone: false, reopened: 0, refused: 0, tries: [], sessions: [session] })
      added.push(next++)
      continue
    }
    item.words = [...item.words, quote].slice(-8)
    item.sessions = [...new Set([...item.sessions, session])].slice(-20)
    if (item.isDone) { item.isDone = false; item.reopened += 1; item.refused = 0; reopened.push(item.id) } else more.push(item.id)
  }
  return { list: { next, items }, added, reopened, more, dropped }
}

export function describe(i: Item) {
  const said = i.words.map(w => `"${w}"`).join(' / ')
  const past = i.tries.map((t, n) => `\n   Attempt ${n + 1}: ${t.change} (checked by: ${t.check})`).join('')
  return `#${i.id} [${i.topic}] ${i.title}\n   The user's words: ${said}` + (past ? `${past}\n   The user says it is still not right, so find out why that was not enough before you change anything.` : '')
}

export const plain = (items: readonly Item[]) =>
  items.length === 0 ? 'Nothing on the list yet.' : [...items].sort((a, b) => Number(a.isDone) - Number(b.isDone)).map(i => `${i.isDone ? '[x]' : '[ ]'} #${i.id} ${i.topic}: ${i.title}${i.reopened ? ` (back ${i.reopened}x)` : ''}`).join('\n')

export function json<T>(text: string): T | undefined {
  try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as T } catch { return undefined }
}
