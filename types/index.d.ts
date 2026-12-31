export type Try = { change: string; check: string; isWeak: boolean }

export type Item = {
  id: number
  topic: string
  title: string
  words: string[]
  isDone: boolean
  reopened: number
  refused: number
  tries: Try[]
  sessions: string[]
}

export type List = { next: number; items: Item[] }

export type View = { items: Item[]; session: string; isAll: boolean }

declare module 'claude-code' {
  interface PluginState {
    punchlist: { view: Shaped<View> }
  }
}
