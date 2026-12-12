// Cmd+E (keys.json: "chat-toggle.toggle"): an agent's terminal becomes a herdr-chat chat, and a
// chat goes back to a plain terminal. herdr-chat has no "back to the terminal in place": its /tui
// opens the terminal in a dialog over the chat; "Open as tab" (termbar:tab) moves it to a tab of its
// own, then the chat's tab closes, so the terminal takes the chat's place.
// Mounted invisible (0 px) so a crash here never takes another mod's commands with it.
// Every press is appended to data/chat-toggle/log.jsonl.
import { View, div } from "gpui-kit";
import { focused, panes, agents, spaces, notify, run, nextCommand, exec, appHome } from "herdr";

const note = (entry) => exec("sh", ["-c", 'mkdir -p "$(dirname "$2")" && printf "%s\\n" "$1" >> "$2"', "sh",
  JSON.stringify({ at: new Date().toISOString(), ...entry }), `${appHome()}/data/chat-toggle/log.jsonl`]).catch(() => {});

/** @type {string | null} */
let waiting = null; // the terminal whose switch waits for its Claude to finish

async function toggle(cx) {
  const f = focused(), all = panes(), pane = all.find((p) => p.pane === f?.pane);
  // The chat's input can hold the keyboard without Herdr naming its pane: a tab whose focus is no
  // terminal and that holds a chat pane is that chat.
  const chat = pane?.mod === "chat" ? pane : !f?.terminal ? all.find((p) => p.tab === f?.tab && p.mod === "chat") : null;
  note({ focused: f, pane: pane ?? null, chat: chat?.pane ?? null });
  if (!chat) {
    // A Claude Code that is working can't hand its session over: herdr-chat would wait, then show
    // "This session is open in another Claude Code". So the switch waits for it to finish, then
    // happens on that terminal; a second press while it waits calls it off.
    const t = f?.terminal, working = () => agents().find((a) => a.address === t)?.status === "working";
    note({ busy: working() });
    if (!t || !working()) return run("new-chat.continue");
    if (waiting === t) {
      waiting = null;
      return notify({ title: "Bascule annulée", body: "Le terminal reste tel quel." });
    }
    waiting = t;
    notify({ title: "Claude travaille encore", body: "La discussion s'ouvre dès qu'il a fini. Cmd+E de nouveau : annuler." });
    cx.spawn(async (cx) => {
      while (waiting === t && working()) await cx.sleep(500);
      if (waiting !== t) return;
      waiting = null;
      note({ event: "after-wait", terminal: t, alive: agents().some((a) => a.address === t) });
      if (agents().some((a) => a.address === t)) run(`new-chat.continue:${t}`);
    });
    return;
  }
  // The tab's name and place, given back to the terminal's tab (herdr-chat names it chat-tui-…).
  const space = spaces().find((s) => s.tabs.some((t) => t.id === chat.tab));
  const was = space?.tabs.find((t) => t.id === chat.tab);
  run("chat.shortcut:tui");
  await cx.sleep(2500);
  run("chat.termbar:tab");
  await cx.sleep(800);
  run("tab.close", { id: chat.tab, confirmed: true });
  await cx.sleep(400);
  const now = focused()?.tab;
  if (now && was) {
    if (was.named) run("tab.rename", { id: now, name: was.name });
    run("tab.move", { id: now, index: was.index });
  }
}

export default class ChatToggle extends View {
  init(_props, cx) {
    note({ event: "loaded" });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        try {
          // One switch at a time: a second press during one (Claude still closing, the chat still
          // loading) reversed it halfway and left the session held by both.
          if (c === "toggle" && Date.now() < (this.busyUntil ?? 0)) notify({ title: "Bascule en cours", body: "Un instant, elle se termine." });
          else if (c === "toggle") { this.busyUntil = Date.now() + 12000; await toggle(cx); this.busyUntil = Date.now() + 3000; }
          else note({ event: "unknown", command: c });
        } catch (e) {
          note({ event: "error", command: c, error: String(e?.message ?? e) });
        }
      }
    });
  }
  render() { return div(); }
}
