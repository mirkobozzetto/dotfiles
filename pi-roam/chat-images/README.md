# Chat images

The pictures attached to a message as thumbnails, in place of their file chip. A page-only plugin for Pi Roam 1.12.

![A message with two pictures, light](docs/sent-light.png)

- In a sent message, a pasted, dropped or picked picture shows at its proportions, 240 px high and 440 px wide at most,
  on lines of its own. Several stand side by side, two in a row at least, then on the next line. A click opens Pi's own
  full screen; dragging and copying work as on the chip.
- In the message being written, a small thumbnail replaces the chip once the file has landed.
- A picture loads once it is about a screen away. Its place is kept meanwhile. A picture never seen on this device gets a
  fixed place (320 by 200) that it leaves only out of sight, so nothing moves: until then a very wide one has a blank
  below it.
- A file that is gone, broken, over 25 MB or over 80 megapixels, and one the agent could not read, keep the built-in chip.
- Every other mention is untouched: files named with `@`, folders, people.

## Limits

- On the new session screen, files are only uploaded when the message is sent: they keep Pi's chip until then.
- A picture opened full screen is downloaded again, as without the plugin.

## How it works

`web.tsx` wraps the `chip` part of the `file` mention type (`MentionTypes`) in place while the page draws, and puts the
built-in one back when the plugin goes. Pi has no replaceable component for that chip, and a second declaration of the
type is reported as a conflict.

Pi updates itself. `wrap.ts` checks the shape it expects (a chip and a quick look, both functions, a chip that can be
set) and touches nothing otherwise: the built-in chip stays and no error shows. A thumbnail that throws gives way to the
built-in chip too. If an update removes something the plugin imports, the plugin does not load and the Plugins page says
so; the chips are Pi's.

`thumbnail.tsx` draws, `pictures.ts` loads each file once and keeps it while a chip shows it (then the last 60, 64 MB at
most), `sizes.ts` remembers the last 300 sizes on the device, `uploads.ts` tells an attached file by its folder.

## Install

```sh
pi-roam plugin install ~/dotfiles/pi-roam/chat-images
```

## Test it

Nothing to install: the checks use the Node and the Pi Roam of the installed app.

```sh
test/run.sh unit    # the rules alone
test/run.sh e2e     # a throwaway Pi Roam with its page in a headless Chromium; screenshots go to docs/
test/run.sh check   # TypeScript and pi-roam plugin check
```

The update is tried with three edited copies of Pi's files plugin: its chip renamed, frozen, and without its quick look.
