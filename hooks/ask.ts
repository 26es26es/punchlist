import type { Item } from '../types'
import { describe } from './list'

export const shape = (properties: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })
const text = { type: 'string' }

export const SORT = `You keep a list of the problems and wishes a person has with something they are building with an AI agent. You get the list, the agent's last answer and the person's new message. Give one step for each separate thing in the message.

Each step:
- "quote": the part of the message about it, letter for letter.
- "nearest": the id of the list item most like it, 0 if none. Go through the DONE items too. Messages are often dictated, so say names aloud: "male box" is "mailbox".
- "kind":
  "same": it is about that item: the same trouble in the same place, in any words or language, still there or back again, or more about it, or to be done later, or a correction of what was meant.
  "drop": the person does not want that item any more.
  "new": a fault, a missing feature or a lasting rule for what they are building, that is not on the list. You could look at it later and say "right" or "still wrong". Also other trouble in the same place, and a question that says something is missing or wrong.
  "none": anything else. A job that is over once it is done or answered (write a text, take a picture, commit, make something private, explain), how the agent should work, a question, thanks, praise, a report that something works now, a feeling with nothing named ("make it nicer"), and pasted text that the person does not comment on.
- "title": for "new", what is true once it is solved, at most 12 words, with names spelled as in the list. For "same", empty, unless the person corrects what the item is about: then the corrected title. Otherwise empty.
- "topic": for "new", the part of the project, from the list if one fits. Otherwise empty.`

export const SORT_SCHEMA = shape({ steps: { type: 'array', items: shape({ quote: text, nearest: { type: 'integer' }, kind: { type: 'string', enum: ['same', 'drop', 'new', 'none'] }, title: text, topic: text }) } })

export const sortPrompt = (items: readonly Item[], answer: string, message: string) =>
  `<list>\n${items.map(i => `#${i.id} ${i.isDone ? 'DONE' : 'OPEN'} [${i.topic}] ${i.title} | said: ${i.words.at(-1)?.slice(0, 160)}`).join('\n') || '(empty)'}\n</list>\n\n<agents_last_answer>\n${answer.slice(-1500)}\n</agents_last_answer>\n\n<message>\n${message.slice(0, 12000)}\n</message>`

export const JUDGE = `An AI agent wants to tick off something a person reported. The person will trust the tick, so you look for them. You get the report, what the agent says, and a log of the last tools it really used, with shortened results.

"holds" is true when the agent looked at the result itself in a way that fits the report: it ran, opened, measured, searched or pictured it. One good look at everything the person named is enough. Do not ask for more proof, other devices or another method, and do not doubt a check because the log is short on detail.
"holds" is false when:
- it only changed or read code, or says that it should work, builds or loads
- the check is about something else, or skips a part that the person named
- the log shows that the check failed, or has no trace of it
- an earlier attempt had the same check, the person said it was still wrong, and the agent does not say what went wrong then
You may have refused before. If the agent did what you asked, or says why that cannot be done or does not exist, accept it.

"missing": if false, the one thing still to check, in a short sentence. If true, empty.`

export const JUDGE_SCHEMA = shape({ missing: text, holds: { type: 'boolean' } })

export const judgePrompt = (item: Item, change: string, check: string, log: readonly string[]) =>
  `<report>\n${describe(item)}\n</report>\n\n<log>\n${log.join('\n') || '(nothing)'}\n</log>\n\n<your_earlier_refusals>\n${item.refusals.join('\n') || '(none)'}\n</your_earlier_refusals>\n\nThe agent says it changed: ${change}\nThe agent says it checked: ${check}`
