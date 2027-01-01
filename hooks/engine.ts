import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { ListData } from '../types'

const view = atom({ plugin: 'punchlist', key: 'view' } as const, { next: 1, items: [] } as ListData, { shape: 'view-4' })

export type Engine = ReturnType<typeof connect>

export function connect($: EngineInterface) {
  const key = async () => `list:${await $.session.root()}`
  return {
    readList: async () => $.store.get(await key()),
    readListVersion: async () => $.store.get(await key(), { isVersioned: true }),
    writeList: async (data: ListData, version: number) => (await $.store.set(await key(), data, { ifVersion: version })).isSet,
    shownList: () => read($, view),
    showList: (data: ListData) => update($, view, () => data),

    messages: async () => {
      const last = await $.session.messages({ last: 120 })
      return 'deny' in last ? [] : last
    },
    tellClaude: (text: string) => $.session.append({ message: { type: 'user', content: [{ type: 'text', text }] } }),
    tellUser: (text: string) => $.ui.toast(text),
    logError: (err: unknown) => $.ui.log(`punchlist: ${String(err)}`),

    askHaiku: async (system: string, schema: Record<string, unknown>, prompt: string) => {
      const reply = await $.model.complete({ model: 'haiku', system, schema, prompt, maxTokens: 4000, timeoutMs: 45000 })
      return reply.isAnswered ? reply.text : ''
    },
  }
}
