# Pinned requests

Keeps an open request of the shown conversation (a question, an access, a sign-in, a thing to make) just above the
message box while its card is out of sight, to answer it there. For Pi Roam 1.12.

![A request folded above the message box](docs/folded-light.png)

- It shows only while the conversation's own card is out of sight, and goes once the request is answered, declined,
  withdrawn or expired.
- A tall one is folded to a line: its words, and Answer (or Review, which opens Pi's sheet). Unfolded, it is Pi's own
  card, in at most a third of the window.
- Several: the oldest first, with "1 of 3" and a button to the next.
- What is typed in a question goes along between the two cards. Its words lead back to the card in the conversation.

## How it works

Pi has no slot above the message box: `ComposerParts` has places in it, beside it and below it only. `web.tsx` wraps
three parts of Pi's page (`wrap.ts`): the session's composer, with the request above it (`pinned.tsx`); the request card,
which tells whether it is in sight; and the question's form, whose words the two cards share (`sides.tsx`, `shared.ts`).
The requests are the person's Inbox's (`open-requests.ts`), and the pinned card is Pi's own `RequestCard`: its rights,
buttons and sheets are Pi's.

Pi updates itself: a composer or a card of another shape is left alone, and nothing is pinned.

## Limits

- Only requests the reader may answer, among the newest 100 of their Inbox.
- A subagent's request is pinned in the subagent's own view, not in the main conversation.
- Pressed in the instant before its card has loaded, Review unfolds the card instead of opening the sheet.

## Install

```sh
pi-roam plugin install ~/dotfiles/pi-roam/pinned-requests
```

## Test it

Nothing to install: the checks use the Node and the Pi Roam of the installed app, and run beside Free answer and Session
tabs.

```sh
test/run.sh e2e     # a throwaway Pi Roam with its page in a headless Chromium; screenshots go to docs/
test/run.sh check   # TypeScript and pi-roam plugin check
```
