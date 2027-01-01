import type { Engine } from './engine'
import { Helper } from './helper'
import { clip } from './item'
import { Punchlist } from './list'
import type { Touched } from './list'
import { sortedNote } from './prompts'

const MAX_REFUSALS = 2

export class Chat {
  private helper = new Helper()
  private waiting: string[] = []
  private failed: string[] = []
  private touched: number[] = []
  private sorting: Promise<void> = Promise.resolve()

  hear(message: string) {
    this.waiting = [...this.waiting, ...this.failed, message]
    this.failed = []
  }

  sortWaiting(engine: Engine) {
    this.sorting = this.sorting
      .then(() => (this.waiting.length ? this.sort(engine) : undefined))
      .catch(err => engine.logError(err))
    return this.sorting
  }

  async load(engine: Engine) { return Punchlist.from(await engine.readList()) }

  async show(engine: Engine) {
    await engine.showList((await this.load(engine)).toData())
  }

  async takeUnfinished(engine: Engine) {
    const left = (await this.load(engine)).items.filter(i => i.isOpen && this.touched.includes(i.id))
    this.touched = []
    return left
  }

  async leave(engine: Engine, id: number, why: string) {
    if (!(await this.load(engine)).findOpen(id)) return this.missing(id)
    await this.save(engine, list => list.replace(list.findOpen(id)!.with({ wait: why })))
    return { result: `#${id} stays open. Tell the user why, if you have not yet.` }
  }

  async tick(engine: Engine, id: number, change: string, check: string) {
    const item = (await this.load(engine)).findOpen(id)
    if (!item) return this.missing(id)
    const verdict = await this.helper.judge(engine, item, change, check, await this.log(engine))
    if (verdict?.holds) {
      await this.save(engine, list => list.moveToEnd(item.ticked(change, check, false)))
      return { result: `#${id} is ticked off.` }
    }
    const refused = verdict ? item.refused(verdict.missing) : item
    if (verdict && refused.data.refusals.length <= MAX_REFUSALS) {
      await this.save(engine, list => list.replace(refused))
      return { deny: `Not ticked off. Still to check: ${verdict.missing} Do that, or say why it cannot be done, and call this again.` }
    }
    await this.save(engine, list => list.moveToEnd(refused.ticked(change, check, true)))
    return { result: `#${id} is ticked off as NOT PROVEN. Tell the user that you could not show it works.` }
  }

  private missing(id: number) { return { deny: `There is no open #${id} on the list.` } }

  private async save(engine: Engine, edit: (list: Punchlist) => Punchlist) {
    for (let n = 0; n < 8; n++) {
      const { value, version } = await engine.readListVersion()
      if (await engine.writeList(edit(Punchlist.from(value)).toData(), version)) return this.show(engine)
    }
    throw new Error('the list is busy')
  }

  private async sort(engine: Engine) {
    const batch = this.waiting, message = batch.join('\n\n')
    this.waiting = []
    const answer = (await engine.messages()).findLast(m => m.role === 'assistant' && m.text)?.text ?? ''
    const steps = await this.helper.sort(engine, await this.load(engine), answer, message)
    if (!steps) {
      this.failed = batch.slice(-5)
      return engine.tellUser('Punchlist could not sort your message. It tries again with the next one.')
    }
    let touched: Touched[] = []
    if (steps.some(s => s.kind !== 'none')) await this.save(engine, list => {
      const result = list.apply(steps, message)
      touched = result.touched
      return result.list
    })
    if (!touched.length) return
    this.touched = [...this.touched, ...touched.map(t => t.item.id)]
    await engine.tellClaude(sortedNote(touched))
  }

  private async log(engine: Engine) {
    return (await engine.messages()).flatMap(m => m.toolUses).filter(t => !t.tool.startsWith('mcp__punchlist')).slice(-40)
      .map(t => `${t.tool} ${clip(JSON.stringify(t.input), 300)} -> ${t.isError ? 'ERROR ' : ''}${clip(t.text || '(no text)', 300)}`)
  }
}
