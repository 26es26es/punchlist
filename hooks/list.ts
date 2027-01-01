import type { Item, List } from '../types'

export type Step = { quote: string; nearest: number; kind: 'same' | 'drop' | 'new' | 'none'; title: string; topic: string }

export const EMPTY = 'Nothing here yet. Just tell Claude what is wrong, it shows up by itself.'

const flat = (s: string) => s.replace(/\s+/g, ' ').trim()

export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max / 2)} … ${s.slice(-max / 2)}` : s)

export function stored(held: unknown): List {
  const { next, items } = (held ?? { next: 1, items: [] }) as List
  return { next, items: items.map(i => ({ ...i, refusals: i.refusals ?? [] })) }
}

export const edit = ({ next, items }: List, id: number, fields: Partial<Item>): List => ({ next, items: items.map(i => (i.id === id ? { ...i, ...fields } : i)) })

export function apply({ next, items }: List, steps: readonly Step[], message: string) {
  const all = flat(message), touched: { what: string; item: Item }[] = []
  for (const s of steps) {
    const quote = flat(s.quote), said = quote && all.includes(quote) ? quote : clip(all, 400), title = flat(s.title)
    const old = items.find(i => i.id === s.nearest)
    if (s.kind === 'new' && title) {
      const item = { id: next++, topic: flat(s.topic) || 'General', title, words: [said], isDone: false, tries: [], refusals: [] }
      items = [...items, item]
      touched.push({ what: 'New', item })
    } else if (old && s.kind === 'same') {
      const item = { ...old, title: title || old.title, words: [...old.words, said].slice(-8), isDone: false, refusals: [], wait: undefined }
      items = items.map(i => (i === old ? item : i))
      touched.push({ what: old.isDone ? 'Back, you had ticked it off' : 'More about', item })
    } else if (old && s.kind === 'drop') {
      items = items.filter(i => i !== old)
      touched.push({ what: 'Dropped', item: old })
    }
  }
  return { list: { next, items }, touched }
}

export const describe = (i: Item) =>
  `#${i.id} [${i.topic}] ${i.title}\n   The user's words: ${i.words.map(w => `"${w}"`).join(' / ')}` +
  i.tries.slice(-3).map(t => `\n   Tried before: ${t.change} (checked by: ${t.check})`).join('') +
  (i.tries.length && !i.isDone ? '\n   The user says it is still not right, so find out why that was not enough before you change anything.' : '')

export function layout(items: readonly Item[], isAll = false) {
  const part = (title: string, mark: string, all: Item[], max = all.length) => ({ title, mark, count: all.length, rows: all.slice(0, max).map(row) })
  const open = items.filter(i => !i.isDone && !i.wait)
  return [
    part('Came back', '↩', open.filter(i => i.tries.length)),
    part('Open', '○', open.filter(i => !i.tries.length)),
    part('Waiting', '?', items.filter(i => i.wait)),
    part('Done', '✓', items.filter(i => i.isDone).reverse(), isAll ? undefined : 5),
  ].filter(p => p.count)
}

function row({ id, title, topic, isDone, tries, refusals, wait }: Item) {
  const last = tries.at(-1), times = tries.length - Number(isDone), isWeak = isDone && !!last?.isWeak
  const flag = [times > 0 && `came back ${times === 1 ? 'once' : `${times} times`}`, isWeak && 'not proven'].filter(Boolean).join(', ')
  return { id, title, topic, flag, isWeak, note: wait ?? (isWeak ? refusals.at(-1) : last && (isDone ? `Checked: ${last.check}` : `Last try: ${last.change}`)) }
}

export const summary = (parts: ReturnType<typeof layout>) => parts.map(p => `${p.count} ${p.title.toLowerCase()}`).join(' · ') || EMPTY

export function plain(items: readonly Item[], isAll = false) {
  const parts = layout(items, isAll)
  return [summary(parts), ...parts.map(p => [
    p.title.toUpperCase(),
    ...p.rows.map(r => `${r.isWeak ? '!' : p.mark} ${r.title}\n  ${clip([r.topic, r.flag, r.note].filter(Boolean).join(' · '), 160)}`),
    ...(p.count > p.rows.length ? [`  and ${p.count - p.rows.length} more: /punchlist all`] : []),
  ].join('\n'))].join('\n\n')
}
