import type { ListData } from '../types'
import { Item, clip, flat } from './item'

export type Step = { quote: string; nearest: number; kind: 'same' | 'drop' | 'new' | 'none'; title: string; topic: string }
export type Touched = { what: string; item: Item }

const EMPTY = 'Nothing here yet. Just tell Claude what is wrong, it shows up by itself.'

export class Section {
  readonly shown: Item[]

  constructor(readonly title: string, readonly mark: string, readonly items: Item[], max = items.length) {
    this.shown = items.slice(0, max)
  }

  markOf(item: Item) { return item.isUnproven ? '!' : this.mark }

  get more() {
    const hidden = this.items.length - this.shown.length
    return hidden ? `and ${hidden} more: /punchlist all` : ''
  }

  toText() {
    const rows = this.shown.map(i => `${this.markOf(i)} ${i.data.title}\n  ${clip([i.data.topic, i.flag, i.note].filter(Boolean).join(' · '), 160)}`)
    return [this.title.toUpperCase(), ...rows, ...(this.more ? [`  ${this.more}`] : [])].join('\n')
  }
}

export class Punchlist {
  constructor(readonly next = 1, readonly items: readonly Item[] = []) {}

  static from(stored: unknown) {
    const { next, items } = (stored ?? { next: 1, items: [] }) as ListData
    return new Punchlist(next, items.map(i => new Item({ ...i, refusals: i.refusals ?? [] })))
  }

  toData(): ListData { return { next: this.next, items: this.items.map(i => i.data) } }

  findOpen(id: number) { return this.items.find(i => i.id === id && !i.isDone) }

  replace(item: Item) { return new Punchlist(this.next, this.items.map(i => (i.id === item.id ? item : i))) }

  moveToEnd(item: Item) { return new Punchlist(this.next, [...this.items.filter(i => i.id !== item.id), item]) }

  apply(steps: readonly Step[], message: string) {
    let list: Punchlist = this
    const touched: Touched[] = []
    for (const step of steps) {
      const result = list.applyStep(step, flat(message))
      if (!result) continue
      list = result.list
      touched.push(result.touched)
    }
    return { list, touched }
  }

  private applyStep({ kind, nearest, quote, title, topic }: Step, message: string) {
    const words = flat(quote) && message.includes(flat(quote)) ? flat(quote) : clip(message, 400)
    if (kind === 'new' && flat(title)) {
      const item = new Item({ id: this.next, topic: flat(topic) || 'General', title: flat(title), words: [words], isDone: false, tries: [], refusals: [] })
      return { list: new Punchlist(this.next + 1, [...this.items, item]), touched: { what: 'New', item } }
    }
    const old = this.items.find(i => i.id === nearest)
    if (old && kind === 'same') {
      const item = old.mentionedAgain(words, flat(title))
      return { list: this.replace(item), touched: { what: old.isDone ? 'Back, you had ticked it off' : 'More about', item } }
    }
    if (old && kind === 'drop') return { list: new Punchlist(this.next, this.items.filter(i => i !== old)), touched: { what: 'Dropped', item: old } }
  }

  sections(isAll = false) {
    return [
      new Section('Came back', '↩', this.items.filter(i => i.isBack)),
      new Section('Open', '○', this.items.filter(i => i.isOpen && !i.isBack)),
      new Section('Waiting', '?', this.items.filter(i => i.isWaiting)),
      new Section('Done', '✓', this.items.filter(i => i.isDone).reverse(), isAll ? undefined : 5),
    ].filter(s => s.items.length)
  }

  summary() { return this.sections().map(s => `${s.items.length} ${s.title.toLowerCase()}`).join(' · ') || EMPTY }

  toText(isAll = false) { return [this.summary(), ...this.sections(isAll).map(s => s.toText())].join('\n\n') }
}
