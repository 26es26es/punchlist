export type Try = { change: string; check: string; isWeak: boolean }

export type ItemData = {
  id: number
  topic: string
  title: string
  words: string[]
  isDone: boolean
  tries: Try[]
  refusals: string[]
  wait?: string
}

export type ListData = { next: number; items: ItemData[] }

declare module 'claude-code' {
  interface PluginState {
    punchlist: { view: Shaped<ListData> }
  }
}
