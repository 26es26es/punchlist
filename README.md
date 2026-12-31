# Punchlist

A Claude Code plugin that remembers what you complained about, and notices when a "fix" didn't hold.

Punchlist turns the problems you mention into a list by itself. You never write it, tick it or tidy it. You just keep talking to Claude the way you already do.

## What it does

1. **You complain.** "the pay button does nothing and the menu is too slow" becomes two items, in your own words.
2. **Claude fixes them and has to say how it checked.** A second, small model reads that. "I changed the code" gets refused. "I clicked it and the order went through" gets the tick.
3. **You mention it again, days later, in another chat.** The same item reopens, and Claude is shown what was already tried.

If something from this chat is still open when Claude wants to stop, it is sent back once to finish it or to tell you plainly what it left.

## How is that different from Claude's own to-do list?

Claude's list is its plan for the current task, and Claude ticks its own boxes. Punchlist holds *your* complaints, needs a second opinion for each tick, stays there in the next chat, and reopens an item when you say it is still broken.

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

- `/punchlist` shows what you reported in this chat
- `/punchlist all` shows everything from this folder

Where Claude Code can show side panels, the list is also there and updates live.

It uses Claude Code's plugin hook modules, so you need a recent version. Built and tested on 2.1.354 to 2.1.358, on Windows.

## Good to know

- **It uses some of your Claude usage.** Every message you type is sorted by a model: Haiku for short ones (about $0.001 each when measured), Sonnet for messages over 200 characters (about $0.02). Each tick is one more small Haiku call.
- **Your list stays on your computer,** as plain text in `~/.claude/plugins/store/`. To sort a message, the message, the end of Claude's last answer and your list go to Claude through your own account. Nothing goes anywhere else.
- **The second opinion only reads what Claude says it checked.** It catches lazy answers, not a confident wrong one.
- **After two refusals the item is ticked anyway,** marked "not proven", so Claude can't get stuck.
- **It can sort a message wrongly.** If something shouldn't be on the list, say so and it is dropped.
- **One list per folder:** chats started in the same folder share it.

## Remove it

```
claude plugin uninstall punchlist@punchlist
```

## Change it

The whole thing is a few small files:

- `hooks/ask.ts`: the two prompts, for sorting and for judging a check. Start here if it sorts things differently than you'd like.
- `hooks/list.ts`: the list itself, plain functions
- `hooks/register.tsx`: the hooks, tools, command and panel

```
claude plugin validate .
claude plugin test .
```

This is an early version. If it annoys you or gets something wrong, please open an issue and include the message it got wrong.

MIT licence.
