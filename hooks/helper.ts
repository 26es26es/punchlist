import type { Engine } from './engine'
import type { Item } from './item'
import type { Punchlist, Step } from './list'
import { JUDGE, SORT } from './prompts'

export type Verdict = { missing: string; holds: boolean }

const text = { type: 'string' }

export const shape = (properties: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })

const STEPS = shape({ steps: { type: 'array', items: shape({ quote: text, nearest: { type: 'integer' }, kind: { type: 'string', enum: ['same', 'drop', 'new', 'none'] }, title: text, topic: text }) } })
const VERDICT = shape({ missing: text, holds: { type: 'boolean' } })

const tag = (name: string, content: string) => `<${name}>\n${content}\n</${name}>`

export class Helper {
  async sort(engine: Engine, list: Punchlist, answer: string, message: string) {
    return (await this.ask<{ steps: Step[] }>(engine, SORT, STEPS, [
      tag('list', list.items.slice(-150).map(i => i.forSorter()).join('\n') || '(empty)'),
      tag('agents_last_answer', answer.slice(-1500)),
      tag('message', message.slice(0, 12000)),
    ]))?.steps
  }

  judge(engine: Engine, item: Item, change: string, check: string, log: readonly string[]) {
    return this.ask<Verdict>(engine, JUDGE, VERDICT, [
      tag('report', item.forClaude()),
      tag('log', log.join('\n') || '(nothing)'),
      tag('your_earlier_refusals', item.data.refusals.join('\n') || '(none)'),
      `The agent says it changed: ${change}\nThe agent says it checked: ${check}`,
    ])
  }

  private async ask<T>(engine: Engine, system: string, schema: Record<string, unknown>, parts: string[]) {
    const reply = await engine.askHaiku(system, schema, parts.join('\n\n'))
    try {
      return JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)) as T
    } catch {
      return undefined
    }
  }
}
