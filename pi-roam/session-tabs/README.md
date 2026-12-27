# Session tabs

The sessions of a project as a row of tabs at the top of the window, as Herdr shows them. A page-only plugin for Pi Roam
1.12.

![The row of tabs, light](docs/light.png)

- The row shows the sessions of the shown session's project, oldest first. A session whose name ends with "principal"
  always comes first. The shown one is marked, and a click opens another.
- Each tab starts with the logo of its model's provider, Claude's in its brand's colour. It follows a change of model or
  account. A provider without a logo leaves no gap. On hover: the model, the account's name and the state in words.
- After the name, a shape says what the session is doing: Pi's moving mark at work, a question mark while it waits for
  your answer to a question, a blue dot for an answer not read yet, a circled exclamation mark when it failed.
- Before the sessions, set apart by a hairline, come the project's boards: Kanbanestrator's kanban boards, where that
  plugin is installed, then the HTML widgets. They live in the project itself, not in a session. They are its overview
  and never move, however far the sessions scroll. A board opens alone, across the main area, with the row still there.
  `mod+w` on it goes back to the last session and removes nothing. A new window never opens on a board.
- Drag a tab to put it elsewhere in the row. The order is kept by project, on this device, and the keys follow it. The
  main session and the boards don't move, and a new session comes last.
- The sidebar shows the same logos before its sessions, a project's sessions in the tabs' order instead of the latest
  first, and takes the same drag. Dragged onto another project a session stays: Pi moves one with Move to project…, which
  first shows what the move changes. Dropped into a message, it is mentioned, as before.
- When the tabs don't fit, the row scrolls sideways and keeps the shown tab in sight.
- There is no row outside a project's sessions and boards, nor on a phone.

![A board on its own page](docs/board.png)

## Keys

| Command | Key |
| --- | --- |
| Next session, round | `mod+shift+right`, `ctrl+space n` |
| Previous session, round | `mod+shift+left`, `ctrl+space p` |
| Go to session by number | `ctrl+space 1` to `ctrl+space 9` |
| Move the shown tab right, left | `ctrl+space shift+right`, `ctrl+space shift+left` |
| Next project, round | `mod+shift+down` |
| Previous project, round | `mod+shift+up` |
| The project's first board, and back to the session | `ctrl+space b` |
| Close tab | `mod+w` |
| Reopen closed tab | `mod+shift+t` |
| Full view: the conversation alone, and back | `mod+shift+enter` |

`mod` is Cmd on a Mac. The projects follow the sidebar's order, a project before those inside it, folded or not. A
project opens on the session last shown in it on this device, else its main session, else its first one, else its own
page. From outside every project, down leads to the first and up to the last.

Closing a tab archives its session, as Pi's own Archive session does, and shows the tab on its right, else on its left,
else the project's page. A session at work is asked about first: archiving stops its work, and a reopened one goes on
with it. The main tab never closes: the key does nothing there. With nothing to close (Home, Settings, a sheet open over the page) the key does
nothing, and the Mac app's window stays open: the page gets `mod+w` before the app's File menu, whose Close acts only on
a key the page leaves. The window still closes where the page cannot take the key: while it loads, during Pi's guided
tour, or with the focus inside an embedded frame (an HTML widget). A web browser keeps `mod+w` for itself.

Reopening brings back the last tab closed with this key on this device, up to 20 of them. Sessions archived elsewhere are
in Pi's own Restore session. Pi gives `mod+shift+t` to New terminal, which wins in a session, so `keybindings.json` has to
take it back:

```json
"pi.terminals.new": { "remove": ["mod+shift+t"] }
```

The keys work from the message field too, where the arrows then no longer select text, and the draft stays. They can be
changed in Settings, Keyboard shortcuts. Three limits, all Pi's rules:

- The command nearest to the focus wins: a key given in `keybindings.json` to a command of the pane
  (`pi.layout.next-tab`) beats the same key here.
- An editor that handles a key itself keeps it (a document's editor may still select with the arrows).
- In a terminal pane, `ctrl+space` belongs to the terminal.

`mod+b` given to Pi's Show sidebar and Hide sidebar in `keybindings.json` works from the message field too: Pi's field
cancels that key, to keep the browser from making the text bold, and Pi then leaves it alone.

## Full view

`mod+shift+enter` in a session leaves the title bar and the conversation; the same key brings the rest back as it was: the
sidebar, hidden or not, and the panes beside the chat, on the same tabs at the same widths. They are only out of sight, so
a terminal and a widget go on. The draft, the cursor and the line being read stay.

![Full view](docs/full-view.png)

It holds from one session to the next. A reload ends it, and so does another view asked for in the session (a file's
link), which would open out of sight. Home, Settings and boards keep their sidebar. Show sidebar
and Hide sidebar do nothing meanwhile, by any key: the change would only show at the end. Asked for from a pane beside the chat,
it moves the focus to the chat, which ends that pane's zoom, as Pi does.

Pi gives `mod+shift+enter` to the chat mode of the message field, which hears it first, so `keybindings.json` has to take
it back. The button beside the field still switches chat mode:

```json
"pi.transcript.chat-mode": { "remove": ["mod+shift+enter"] }
```

## Opening a window

A page load that starts at `/`, as the Mac app's new window does, shows the session last shown on this device, whatever its
project, with no Home before it. Archived or gone meanwhile, it gives way to its project's main session, else to the newest
one there, else to Home.

Home stays one move away: a click, Back or its command shows it, and so does a reload there. Any other address is left
alone. Pi's own Start app setting picks an app, never a session, so it can't do this.

## How it works

`web.tsx` draws the row, `tab.tsx` one tab, `account.tsx` its logo, `reorder.tsx` its drag, `asks.ts` says who waits for an answer, `close.tsx` closes and reopens tabs, `sidebar-keys.tsx` the keys of the sidebar, `full.tsx` is the full view and `reading.ts` keeps the line being read there, `arrive.tsx` opens a new
window on the last session, `places.ts` says where the person is.

`web.tsx` replaces `TitleBarView`, the title bar's look, with the built-in bar whose title is the row. A `TitleBarItem`
would fold into ⋯ as soon as it is wide; the title's place takes the room left and never folds. In a browser the bar
shares the window's top row with the coding app, so the row declares itself taken there (`useTitleRowRegion`) and the
app draws its pane tabs just below. Only one plugin can replace the title bar's look: another one doing so would
conflict with this one.

A tab reads its model from the session's agent thing (`useSessionAgent`), which the server answers from its own rows: no
session's worker starts for it. The project's providers are one list, the open questions one read of the Inbox, both
shared by all tabs. Pi's row facts say neither the model nor a question. The last logo of each tab is kept on the device,
so the names don't move when the row loads. Pi's mark for a failure is its unread dot in red, so a failure takes an icon.

The sidebar is Pi's, wrapped in place (`wrap.ts`) as Pi gives a replacement no way to draw the built-in one: it gets the
same model with two answers changed. What is not shaped as in 1.12 leaves Pi's list as it is. All of it is in
`sidebar.tsx`: delete the line `sidebar(host, self)` in `web.tsx` to have Pi's sidebar back.

![A drag in the sidebar](docs/sidebar.png)

Full view is a class on the page and a few rules on Pi's own marks (`data-coding-sidebar`, `data-pane="transcript"`): Pi's
Hide sidebar leaves a strip of icons and is remembered, its zoom ends with a change of focus. A mark Pi renames leaves its
part in sight.

A board's page is Coding's own page of a thing; its version bar is part of Pi's widget view, which has no option to hide
it.

The projects and their sessions come from Pi's live list of every place (`RolePlaces`), the marks from the shown project's
children. The tabs are ordered by id: a list row carries no creation date, and Pi mints its ids in time order (UUIDv7).
The session last shown in each project is a page slot, kept per person and device.

## Install

```sh
pi-roam plugin install ~/dotfiles/pi-roam/session-tabs
```

The folder is watched: after an edit, press Apply on the Plugins page.
