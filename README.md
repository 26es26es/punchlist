# Punchlist

A Claude Code plugin that remembers what you complained about, and notices when a "fix" didn't hold.

You never write the list, tick it or tidy it. You just keep telling Claude what is wrong, the way you already do.

```
1 came back · 1 open · 1 waiting · 2 done

CAME BACK
↩ The pay button completes the order
  Checkout · came back 2 times · Last try: Moved the cookie banner off the button

OPEN
○ Discount codes lower the total
  Checkout

WAITING
? Prices are shown with tax included
  Legal · Which tax rate do you use for books?

DONE
✓ Removing a product updates the total
  Basket · Checked: Removed one of two products: the total went from 30 to 10.
! Product photos are sharp on phones
  Photos · not proven · Look at a photo at phone size.
```

## What it does

1. **You complain.** "the pay button does nothing and the menu is too slow" becomes two items. Thanks, questions and one-off orders stay off the list.
2. **Claude fixes them and has to say how it checked.** A second, small model compares that with what Claude really ran. "I changed the code" gets refused. "I clicked it and the order went through" gets the tick, if there was a click.
3. **You mention it again, days later, in another chat.** The same item reopens, and Claude is shown what was already tried.

If something you just reported is still open when Claude wants to stop, it is sent back once. If Claude needs an answer from you, or you said it can wait, the item moves to "Waiting".

## How is that different from Claude's own to-do list?

Claude's list is its plan for the current task, Claude ticks its own boxes, and on newer models it is off unless you turn it on. Punchlist holds *your* complaints, needs a second opinion for each tick, is still there in the next chat, and reopens an item when you say it is still broken.

It does not guard your rules or ask for permission: Claude Code's own permission settings and `CLAUDE.md` do that.

It is not a planner. If you want to split a big project into tasks for agents, a tracker such as [Beads](https://github.com/gastownhall/beads) fits better.

## Install

In Claude Code in the terminal:

```
/plugin install punchlist --marketplace 26es26es/punchlist
```

Or from a shell:

```
claude plugin marketplace add 26es26es/punchlist
claude plugin install punchlist@punchlist
```

Then open a new chat and report something that is broken.

The list sits in a panel next to the chat in VS Code and in a wide terminal, and above the prompt in a narrow one. `/punchlist` brings it back if you closed it, `/punchlist all` shows everything that was ever done.

The first time Claude ticks something off, Claude Code may ask if it can use the punchlist tool. Choose "always allow" and it won't ask again.

It uses Claude Code's plugin hook modules, so you need a recent version. Built and tested on 2.1.358, on Windows.

## Good to know

- **It uses a little of your Claude usage.** Every message you type is sorted by Haiku, and every tick is judged by Haiku. In tests each of those cost about $0.0003 or less; a long list or a long message costs more.
- **Your list stays on your computer,** as plain text in `~/.claude/plugins/store/`. To sort a message, the message, the end of Claude's last answer and your list go to Claude through your own account. To judge a check, the item and a shortened log of Claude's latest actions go the same way. Nothing goes anywhere else.
- **The second opinion can be wrong.** It sees what was run and a short piece of the result, not the screen itself.
- **After two refusals the third try is ticked anyway,** marked "not proven", so Claude can't get stuck.
- **It can sort a message wrongly.** If something shouldn't be on the list, say so and it is dropped.
- **One list per folder:** chats started in the same folder share it.

## Remove it

```
claude plugin uninstall punchlist@punchlist
```

## Change it

Each file does one thing:

- `hooks/prompts.ts`: everything the models are told. Start here if it sorts things differently than you'd like.
- `hooks/item.ts`: `Item`, one complaint and its history
- `hooks/list.ts`: `Punchlist`, the whole list, in sections
- `hooks/helper.ts`: `Helper`, asks the small model to sort and to judge
- `hooks/chat.ts`: `Chat`, listens to one chat, saves the list and ticks items off
- `hooks/panel.tsx`: draws the panel
- `hooks/engine.ts`: the only place where the classes reach Claude Code
- `hooks/register.tsx`: the start, it connects everything to Claude Code's events

```
claude plugin validate .
claude plugin test .
```

This is an early version. If it annoys you or gets something wrong, please open an issue, with a made-up example rather than your own project's text.

MIT licence.
