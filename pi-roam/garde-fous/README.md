# Garde-fous

Runs every command and file call of the agents through the safety scripts and the deny and ask lists Mirko already uses in Claude Code. The scripts stay in `~/.claude` and are called as they are; this plugin only translates the call and the answer.

## What it checks

| Pi call | Read by the scripts as |
| --- | --- |
| `bash`, from the model, a subagent or a `codemode` script | `Bash` |
| `pi__terminals__tools__open` (`command`) and `__send` (the text typed) | `Bash` |
| `read`, `write`, `edit` | `Read`, `Write`, `MultiEdit` |
| a tool of an MCP server whose name contains "lovable" | `mcp__claude_ai_Lovable__<tool>` |
| any other MCP tool | its own name |

- The `deny` and `ask` lists of `~/.claude/settings.json`, read again at each call.
- One's own rules: `~/.config/pi/garde-fous.json` everywhere, and `<project>/.pi/garde-fous.json` inside a project. See "Rules of one's own".
- `official-db-guard`, `secret-guard`, `git-guardrail`, `merge-gate-guard`, `db-remote-guard`, `lovable-prod-guard`, `headless-chrome-keychain-guard`, `rm-var-deny` (in `~/.claude/hooks`), and `command-validator` (in `~/.claude/scripts`), which refuses the spellings of `rm -rf` the deny list misses.

A refusal wins over a question, a question over a pass. A refusal reaches the agent with the script's own reason. A question becomes a card in the conversation and the Inbox: Yes runs that one call, No or Decline refuses it.

A script that is missing, crashes, is too slow (15 s; 120 s for the two that ask GitHub) or answers something unknown refuses the call and is named. So does a `settings.json` that can't be read.

### The GitHub account

`git-guardrail` and `merge-gate-guard` ask GitHub. Pi has one environment for every session, so for a merge, a new PR, a push or a build they get the account of the folder the command acts in, its `cd` or `git -C` included: the nearest `.hop` above it (or above the main repository of its worktree), then `gh auth token -u` for that account and hop's profile for its SSH key. The token goes to the script's environment only: never kept, shown or written.

- No `.hop`: nothing changes.
- A `.hop` whose account has no hop profile or no token in `gh`, or one command for two accounts: refused before the script runs, so a one-time pass is not used up.
- A `cd` to a folder only the shell can work out (`$(...)`) is not followed.

This is for the guards alone: the command itself still runs with Pi's environment.

## Rules of one's own

```json
{
	"deny": [
		{
			"rule": ["Bash(gh pr merge *)"],
			"in": "data",
			"why": "What the agent reads when it is stopped, with the way to do it right.",
			"until": "the statistics start again",
			"blocks": ["gh pr merge 4"],
			"passes": ["gh pr view 4"]
		}
	],
	"ask": []
}
```

- `rule` takes Claude Code's syntax, one or several: `Bash(...)`, `Read(...)`, `Edit(...)`, or an MCP tool where `*` matches anything.
- `in` holds the rule to a folder of the project. `until` is shown, never applied.
- `blocks` and `passes` are required: `check.ts` tries the rule on them.
- A project's file holds for a call that runs in the project or names a path in it, from any session. It adds to the global file: nothing can allow what a wider list refuses.
- Files are read again at each call: a new rule holds at once. A file that can't be read whole refuses every call in its project.
- Adding a rule asks nothing. Taking one away, changing one or repairing a broken file asks for a yes.

```sh
node check.ts ~/code/project                          # the rules that hold there, tried on their examples
node check.ts ~/code/project --try "git push --force" # what the lists say of a command, never run
```

`skills/garde-fous`, beside this folder, tells an agent when and how to add one.

## Limits

- A plugin that does not load guards nothing. After turning it on, and after an update of Pi Roam, check it: ask an agent to run `echo prisma reset`, which must be refused.
- Turning the plugin off while a card waits lets the parked call run. Answer the cards first.
- Text typed into a terminal over several `send` calls is read call by call.
- On another machine the scripts see the command's text, not the files it names.
- A shell command that changes a rules file is caught by the file's name: a program that builds the name gets through.
- `rm-var-deny` runs on each command. In Claude Code it runs only once the "dangerous rm" dialog opens.
- The draft lock behind `merge-gate-guard` looks for Mirko's yes in Claude Code's transcripts. In Pi, when that yes is all that is missing, a merge run alone with `--match-head-commit <full commit>` becomes a card, and his Yes runs that one merge (Mirko, 28/12 12 h 57: « adapte le verrou »). A release that carries such a PR is still refused: the lock finds no record for it.
- The other hooks of Claude Code (`browser-open-guard`, `ticket-gate`, `device-lock`, `scope-lock`, `french-accents-guard`, ...) are not run.

## Turn it on and off

On the Plugins page: "Add plugin" with this folder's full path, then the plugin's own switch.

An agent does the same with `pi__control__plugins__install({ source: "/Users/mirkobozzetto/dotfiles/pi-roam/garde-fous" })` and `pi__control__plugins__switch({ plugins: ["mirko.garde-fous"], on: false })`. The switch is not guarded, so a guard that refuses everything can still be turned off.

From a terminal (the app does not put `pi-roam` on the PATH):

```sh
runtime=$(ls -td "$HOME/Library/Application Support/Pi/runtime/"*/ | head -1)
"$runtime/node/bin/node" "$runtime/pi-roam/node_modules/@earendil-works/pi-roam/dist/pi-roam.js" plugin off mirko.garde-fous
```

## Test it

Nothing to install: the checks use the Node and the Pi Roam of the installed app, a throwaway home and a fake `gh`.

```sh
test/run.sh unit    # the rules and the real scripts, on commands given as text, never run
test/run.sh e2e     # a throwaway Pi Roam server and scripted agents, with harmless echo commands
test/run.sh check   # TypeScript and pi-roam plugin check
```
