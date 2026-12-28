# Mailbox

Hands a session's agent the text files a program of this Mac leaves for it, so a watch can run outside the session and
wake it only when there is news.

Pi has no timer: an agent that watches something keeps a command open, so its session works all day for nothing. Here
the watch is a plain program (launchd), and it writes a letter when it finds something.

- A letter: `~/.local/state/pi-mailbox/<session id>/<who>.<anything>.md`, written under another name first, then
  renamed. `<who>` is the name the agent reads as the sender.
- The server looks every ten seconds. The agent gets the text as a message, after its run if it is working.
- A delivered letter moves to `sent/`. One that can't be delivered stays, tried again every five minutes.
- `PI_MAILBOX` names another folder (the tests).

`test/run.sh` runs the test on a throwaway Pi, `test/run.sh check` the types and the plugin's shape.
