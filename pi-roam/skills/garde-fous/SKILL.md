---
name: garde-fous
description: "The safety rules that stop an agent in Pi Roam, everywhere or in one project: see which hold here, add one after an incident or a « jamais », try it, retire one. Load on « garde-fou », « sécurités », « bloque ça », « plus jamais ça », « interdis », « demande-moi avant de », « règle pour ce projet », « pourquoi c'est refusé », « what is blocked here? », and when a call comes back refused by a rule."
argument-hint: "[what to block or ask about, in plain words; nothing: what holds here]"
---

# Garde-fous

The plugin `mirko.garde-fous` reads every command and file call before it runs.
It lives in `~/dotfiles/pi-roam/garde-fous`; its `README.md` has the format of
a rule and the limits. Answer in the person's language, in everyday words.

| Where a rule lives | Holds |
| --- | --- |
| `~/.claude/settings.json` and `~/.claude/hooks` | everywhere, Claude Code included |
| `~/dotfiles/pi-roam/garde-fous.json` | everywhere in Pi |
| `<project>/.pi/garde-fous.json` | in that project, from any session |

A project only adds. No file can allow what a wider one refuses.

    C=~/dotfiles/pi-roam/garde-fous/check.ts
    node $C <folder>                # the rules that hold there, each tried
    node $C <folder> --try "<cmd>"  # what the lists say of a command, never run

## What holds here

Run the check on the session's folder. Say in a few lines what is blocked and
what asks, the project's own first, and any rule whose `until` has come.

## Add a rule

1. Is it a rule for a machine? Yes when a command, a path or a tool's name
   shows the fault. A matter of judgement (tone, taste, when to write to
   someone) belongs in the instructions: say so, and write it there.
2. Its source: the person's words with date and time, a project rule, or an
   incident that happened. Never a danger you imagine.
3. Its place: it names a repo, a product, a person or a process of one
   project: that project. It would be right in any folder: global. In doubt,
   the project; it moves up the day a second project needs it.
4. `deny` when it is never right. `ask` when the person's yes makes it right.
   An `ask` on a daily gesture gets clicked without being read: choose a
   narrower pattern, or no rule.
5. Run `--try` first: it may be blocked already. Then write it, as narrow as
   the fault: `why` with the right way to do it, `blocks` with the real
   command that went wrong, `passes` with the nearest legitimate one. `until`
   when it is temporary.
6. Run the check: every line `ok`. The rule holds at once, nothing to reload.
7. Commit the file alone (`git add -f` for a `.pi` folder, ignored
   everywhere), unless the repo is shared with a team: then the rule goes in
   the nearest personal folder above it, with `in`.

A rule needing more than a pattern (ask GitHub, read a file) is a script of
`~/.claude/hooks`, added to `guards.ts` with its test: tell the person first.

## A call was refused

Read the reason and do it the way it says. Never reword, split or hide the
command to get past. The rule is wrong here: show the command and the rule, and
propose the narrower pattern; the change shows the person a card, and only
their yes counts. « en panne » or « illisible » is a broken guard, not a
refusal: repair that first.

## Retire or change a rule

Only on the person's words, or when `until` has come and you checked it. The
edit raises a card. One rule replaces another: never two side by side.
