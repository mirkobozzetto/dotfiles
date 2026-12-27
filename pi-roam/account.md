---
description: "Connect, move or change an AI account (Claude, ChatGPT, Grok…): just say what you want"
argument-hint: "what you want, in your own words"
---
The person wants something about their AI accounts in Pi Roam, in their own words: $ARGUMENTS

Work out the rest yourself and answer in their language. Nothing said: ask one question, what they want. Defaults: the account goes at the top (Root), so every space can pick it; its name is clear and unlike the others ("Grok Gratiago"); a space's default account changes only when they ask.

- **Connect one**: show the sign-in card with `pi__things__workspace__request` (`kind`, `workspace`, `prefill.name`), saying which address to use and to pick the subscription. Kinds are `pi__providers__<id>`: `anthropic`, `openai` (ChatGPT), `xai` (Grok), `google_ai_ultra`, `github_copilot`; check any other with `pi__things__workspace__request_schema`. When that provider already has an account here, remind them to sign out of its website first, or the browser reuses it. Once the card is resolved, check that the account is there with `pi__things__workspace__things`.
- **Make one available elsewhere**: `pi__things__workspace__move` for the account, or `pi__things__workspace__hide` with `shown`.
- **Change a space's default**: `pi__sessions__defaults__configure`.
- No role at that place: `pi__things__workspace__ask_elevation`, then end the turn. Give it back with `pi__things__workspace__drop_elevation` (alone and last; the same script then retries a `bash` call until tools are back, up to 30 s, as the model drops out for a moment) when done.

Never ask for a key, a password or a code in the chat. End with one line: where the account shows. They switch with the button left of the model.
