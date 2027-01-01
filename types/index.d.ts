export type Try = { change: string; check: string; isWeak: boolean }

export type Item = {
  id: number
  topic: string
  title: string
  words: string[]
  isDone: boolean
  tries: Try[]
  refusals: string[]
  wait?: string
}

export type List = { next: number; items: Item[] }

declare module 'claude-code' {
  interface PluginState {
    punchlist: { view: Shaped<Item[]> }
  }
}
