import type { ItemData } from '../types'

export const flat = (text: string) => text.replace(/\s+/g, ' ').trim()

export const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max / 2)} … ${text.slice(-max / 2)}` : text)

export class Item {
  constructor(readonly data: ItemData) {}

  get id() { return this.data.id }
  get isDone() { return this.data.isDone }
  get isWaiting() { return !!this.data.wait }
  get isOpen() { return !this.isDone && !this.isWaiting }
  get isBack() { return this.isOpen && this.data.tries.length > 0 }
  get isUnproven() { return this.isDone && !!this.lastTry?.isWeak }

  private get lastTry() { return this.data.tries.at(-1) }

  get flag() {
    const times = this.data.tries.length - Number(this.isDone)
    return [times > 0 && `came back ${times === 1 ? 'once' : `${times} times`}`, this.isUnproven && 'not proven'].filter(Boolean).join(', ')
  }

  get note() {
    if (this.data.wait) return this.data.wait
    if (this.isUnproven) return this.data.refusals.at(-1)
    return this.lastTry && (this.isDone ? `Checked: ${this.lastTry.check}` : `Last try: ${this.lastTry.change}`)
  }

  with(fields: Partial<ItemData>) { return new Item({ ...this.data, ...fields }) }

  mentionedAgain(words: string, title: string) {
    return this.with({ title: title || this.data.title, words: [...this.data.words, words].slice(-8), isDone: false, refusals: [], wait: undefined })
  }

  refused(missing: string) { return this.with({ refusals: [...this.data.refusals, missing] }) }

  ticked(change: string, check: string, isWeak: boolean) {
    return this.with({ isDone: true, wait: undefined, tries: [...this.data.tries, { change, check, isWeak }] })
  }

  forClaude() {
    const { id, topic, title, words, tries } = this.data
    return [
      `#${id} [${topic}] ${title}`,
      `The user's words: ${words.map(w => `"${w}"`).join(' / ')}`,
      ...tries.slice(-3).map(t => `Tried before: ${t.change} (checked by: ${t.check})`),
      ...(tries.length && !this.isDone ? ['The user says it is still not right, so find out why that was not enough before you change anything.'] : []),
    ].join('\n   ')
  }

  forSorter() {
    const { id, topic, title, words } = this.data
    return `#${id} ${this.isDone ? 'DONE' : 'OPEN'} [${topic}] ${title} | said: ${words.at(-1)?.slice(0, 160)}`
  }
}
