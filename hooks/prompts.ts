import type { Item } from './item'
import type { Touched } from './list'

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

export const JUDGE = `An AI agent wants to tick off something a person reported. The person will trust the tick, so you look for them. You get the report, what the agent says, and a log of the last tools it really used, with shortened results.

"holds" is true when the agent looked at the result itself in a way that fits the report: it ran, opened, measured, searched or pictured it. One good look at everything the person named is enough. Do not ask for more proof, other devices or another method, and do not doubt a check because the log is short on detail.
"holds" is false when:
- it only changed or read code, or says that it should work, builds or loads
- the check is about something else, or skips a part that the person named
- the log shows that the check failed, or has no trace of it
- an earlier attempt had the same check, the person said it was still wrong, and the agent does not say what went wrong then
You may have refused before. If the agent did what you asked, or says why that cannot be done or does not exist, accept it.

"missing": if false, the one thing still to check, in a short sentence. If true, empty.`

export const sortedNote = (touched: readonly Touched[]) => `The user's message was sorted onto their punchlist.
${touched.map(t => `${t.what}: ${t.item.forClaude()}`).join('\n')}

The user trusts your tick and does not test again. Once you fixed one and looked at the result yourself, call mcp__punchlist__fixed. If it has to wait, call mcp__punchlist__leave. Do not mention the list unless they ask.`

export const unfinishedNote = (items: readonly Item[]) => `Still open on the user's punchlist:
${items.map(i => i.forClaude()).join('\n')}

Finish each one and call mcp__punchlist__fixed, or mcp__punchlist__leave if it has to wait. Do not repeat what you already told the user.`
