---
description: "Set up a space on the left, with this conversation as its main session"
argument-hint: "the space's name and folder, in your own words"
---
Set up a space as in Herdr, with this conversation as its main session. Request, in the person's own words: $ARGUMENTS

Answer in their language.

1. A project of that name exists: use it. Otherwise ask for access at the top with `pi__things__workspace__ask_elevation`, saying what you will do, then end your turn.
2. Access given: make the project with `pi__coding__project__make` (name, folder). Read `pi__things__workspace__preview_move` for this session; if it reports a loss, ask before going on.
3. Move this session into the project, rename it "<name> principal", give its agents the Admin role on that project only, and open its inbox (`pi__agent_to_agent__messages__inbox`, `open`) so that the tabs can write to it.
4. Give the access back with `pi__things__workspace__drop_elevation` (alone and last; the same script then retries a `bash` call until tools are back, up to 30 s, as the model drops out for a moment).
5. Say that the space is ready, and that `/tab` opens tabs in it.
