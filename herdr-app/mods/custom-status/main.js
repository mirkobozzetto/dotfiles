import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, panes, focused, theme, run, layoutOptions, setBadge, exec } from "herdr";

// Bottom-bar blocks that only matter beside their own agent: shown while the
// focused terminal runs it, hidden otherwise. A focused panel keeps the last state.
const AGENT_BLOCKS = [
  ["usage", (app) => /claude/i.test(app)],
  ["omp-cost", (app) => /^omp$/i.test(app)],
];

export default class WorkspaceStatus extends View {
  // Agents by state, each in its color: "3 working · 1 needs you · 2 done".
  // A click on "needs you" goes to the next agent waiting, as ctrl+space enter does.
  counts(t, list) {
    const n = (status) => list.filter(a => a.status === status).length;
    const parts = [["working", n("working"), "working"], ["blocked", n("blocked"), "needs you"], ["done", n("done"), "done"]]
      .filter(([, count]) => count > 0);
    const next = () => {
      const waiting = list.filter(a => a.status === "blocked");
      const at = waiting.findIndex(a => a.focused);
      if (waiting.length) run("agent.focus", { terminal: waiting[(at + 1) % waiting.length].address });
    };
    const row = h_flex().gap(6).items_center().child(div().size(6).rounded(3).bg(t.dim));
    if (!parts.length) return row.child(`${list.length} agents`);
    return row.children(parts.flatMap(([status, count, words], i) => [
      ...(i ? [div().text_color(t.dim).child("·")] : []),
      div().id(`count-${status}`).text_color(t[status]).when(status === "blocked", el => el.cursor_pointer().on_click(next)).child(`${count} ${words}`),
    ]));
  }

  syncBlocks() {
    const f = focused(), terminal = f?.terminal;
    // A herdr-chat pane runs Claude Code without a terminal of its own: its blocks stay.
    const chat = panes().find((p) => p.pane === f?.pane)?.mod === "chat";
    if (!terminal && !chat) return;
    // The agent Herdr detected there, else the program it runs (omp shows as a program).
    const pane = panes().find((p) => p.terminal === terminal);
    const app = chat ? "claude" : agents().find((a) => a.address === terminal)?.app ?? pane?.program?.agent ?? pane?.program?.name ?? "";
    this.shown ??= {};
    for (const [id, wants] of AGENT_BLOCKS) {
      // A block switched off in Settings › Look is the option's: Herdr refuses to show it.
      if (layoutOptions()[id] === false) continue;
      const on = wants(app);
      if (this.shown[id] === on) continue;
      this.shown[id] = on;
      run(on ? "layout.show" : "layout.hide", { id });
    }
  }

  render() {
    this.syncBlocks();
    const t = theme();
    const space = spaces().find(s => s.active);
    const list = agents();
    // A focused chat pane has no folder: the space keeps the branch it showed last.
    this.branches ??= {};
    if (space?.branch) this.branches[space.id] = space.branch;
    // Not known yet (Herdr just started on a chat): ask git once, the next draw shows it.
    if (space && !space.branch && !(space.id in this.branches) && space.folder) {
      this.branches[space.id] = null;
      exec("git", ["-C", space.folder, "branch", "--show-current"]).then((r) => { if (r.code === 0) this.branches[space.id] = r.stdout.trim() || null; }).catch(() => {});
    }
    const branch = space?.branch ?? this.branches[space?.id];
    // Dock icon badge: agents waiting on you (blocked, or done and not yet seen).
    const blocked = list.filter(a => a.status === "blocked" || a.status === "done").length;
    if (blocked !== this.badge) setBadge((this.badge = blocked) ? String(blocked) : null);
    const label = (icon, text) => h_flex().gap(6).items_center().child(svg(`mods/workspace-chrome/${icon}.svg`).size(13)).child(text);
    return h_flex().size_full().px(14).gap(16).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(11.8).text_color(t.muted)
      // The machine only when it isn't this one: "This computer" took the agents' room.
      .when(Boolean(space?.machine), el => el.child(label("server", space.machine)))
      .when(Boolean(branch), el => el.child(label("branch", branch)))
      .child(this.counts(t, list))
      // No palette hint: the bar is full, and cmd+/ lists the key.
      .child(div().flex_1());
  }
}
