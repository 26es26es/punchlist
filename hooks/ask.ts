import type { Item } from '../types'

export const SORT = `You keep a list of the problems and wishes a person reports while building something with an AI agent. You get the list, the agent's last answer and the person's new message. Say what the message does to the list.

Actions:
- add: a problem or wish that is not on the list. One for each separate thing. "title": what should be true when it is solved, at most 12 words. "topic": the project or part it belongs to; use a topic from the list when one fits.
- reopen: it is about a DONE item and says it is still wrong, wrong again, or not what they meant. Same place and same kind of trouble counts, also when they use other words. Give its id.
- more: it adds something to an item that is still OPEN. Give its id.
- drop: the person clearly takes back an item, or says it does not need to be done any more. Give its id.

Rules:
- "quote" is copied letter for letter from the message: the part about this item.
- A different problem in the same place is a new item, not a reopen.
- Messages are often dictated or typed in a hurry, so names come out wrong ("male box" for "mailbox", "dash bored" for "Dashboard"). A name you do not know that sounds like one on the list is that one. Before each add, go through the DONE items once more: same trouble in a place that sounds the same is a reopen. In a title, write the name as the list does.
- An item must be something you could go and look at and say: solved or not. A general feeling or a call for quality with no particular thing named ("it feels boring", "make it better", "do your best", "more professional please") gives no action.
- Questions, thanks, praise, chat, and orders about how to work ("go on", "push it", "did you push?", "use fewer tokens") give no action.
- Text the person pasted is material, not a list of their wishes, unless they say so.
- For every add, first fill in the comparison. "closest": the id of the list item that is most like it, 0 when the list is empty. "same_place": is it about the same place or thing, also when the name is only spelled or heard differently? Say the two names aloud: "Chekout" and "Checkout" are the same. "same_trouble": is the same thing going wrong there?
- Nothing to do: an empty list.`

export const SORT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['steps'],
  properties: { steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['action', 'quote', 'closest', 'same_place', 'same_trouble'], properties: {
    closest: { type: 'integer' }, same_place: { type: 'boolean' }, same_trouble: { type: 'boolean' },
    action: { type: 'string', enum: ['add', 'reopen', 'more', 'drop'] }, id: { type: 'integer' }, title: { type: 'string' }, topic: { type: 'string' }, quote: { type: 'string' } } } } },
}

export const sortPrompt = (items: readonly Item[], answer: string, message: string) =>
  `<list>\n${items.map(i => `#${i.id} ${i.isDone ? 'DONE' : 'OPEN'} [${i.topic}] ${i.title} | said: ${i.words.at(-1)?.slice(0, 160)}`).join('\n') || '(empty)'}\n</list>\n\n<agents_last_answer>\n${answer.slice(-1500)}\n</agents_last_answer>\n\n<message>\n${message.slice(0, 12000)}\n</message>`

export const JUDGE = `An AI agent wants to tick off something a person reported. The person will trust the tick and not look again, so you look for them. Decide whether the agent's check shows that the person's complaint is gone.

"holds" is true only when the agent looked at the result itself: it ran it, opened it, measured it or took a picture, and that was about this complaint. It is false when the check only says that code was changed, that it should work, that it builds or loads, or when it covers something near the complaint or only a part of it. If earlier attempts failed, the check must also cover what was missed then. Judge what was done, not how sure it sounds. "missing": in one short sentence, what still has to be checked.`

export const JUDGE_SCHEMA = { type: 'object', additionalProperties: false, required: ['holds', 'missing'], properties: { holds: { type: 'boolean' }, missing: { type: 'string' } } }
