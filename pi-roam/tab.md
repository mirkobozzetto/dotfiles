---
description: "Open a piloted tab in this space and give it a task or a brief"
argument-hint: "the task or the brief, in your own words"
---
Open a tab piloted by this session, as in Herdr. Request, in the person's own words: $ARGUMENTS

Answer in their language. Pick the tab's short name and its folder yourself.

1. Find the space: the project above this session, with `pi__things__workspace__workspaces`. No project, or no right to make a session there: say so in one line and suggest `/space`.
2. A brief with several tasks: one tab per task, only for those that don't touch the same files. The others wait their turn.
3. Make the session with `pi__sessions__session__make`: short name, `shared: true`, and a working folder of its own (its own copy of the repository if another session already works there).
4. Send it its task with `pi__agent_to_agent__messages__send`. The message stands on its own: its name, this session's id, the expected result, the sources, the limits, the files it alone may change. It asks the tab:
   - to write "ready" to this session before starting (`send`, with `steer: true`);
   - to write again only for "done", "blocked", or a question for the person, with its options and its recommendation;
   - to end with a line saying its state: done, blocked, or waiting for the person.
5. Say in one line per tab what is open. Don't wait in a loop: the tabs write to you.

Then, at each message from a tab: read it, check the result yourself, report it in one line, and give what comes next. This session pilots, it doesn't code.
