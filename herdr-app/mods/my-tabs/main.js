import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, panes, focused, run, openOverlay, closeOverlay, props, theme, window, shared, layout, settings, nextCommand } from "herdr";
import { syncNames } from "./names.js";
import { Reorder, TabDrag } from "./reorder.js";

const PANELS = ["files", "changes", "github", "graph", "asks", "inbox", "linear", "tasks"];
const NAMES_MS = 3000;
const MINUTE_MS = 60000;
// A space can list a tab twice, once unnamed (shown as its number), and keep a
// tab with nothing left in it: each tab shows once, under its name, and an empty
// one not at all.
function unique(tabs) {
  const byId = new Map();
  for (const t of tabs) {
    const seen = byId.get(t.id);
    if (!seen) byId.set(t.id, t);
    else byId.set(t.id, { ...(t.named && !seen.named ? t : seen), active: seen.active || t.active });
  }
  const filled = new Set(panes().map(p => p.tab));
  return [...byId.values()].filter(t => t.active || filled.has(t.id));
}

// The narrowest a tab gets when many share the bar: its icon alone, its status as a mark on it.
const MIN_TAB = 30;
// A tab's share of the bar under NAME_W can't hold its icon, three letters and "…": it keeps
// its icon only, a last resort. Under TIME_W its status goes on its icon's corner, its
// working time goes and its padding tightens, the name keeping the rest.
const NAME_W = 58, TIME_W = 120;
const TAB_GAP = 3;
// Room kept for each of the "‹ 3" and "3 ›" counts when tabs don't all fit.
const COUNT_W = 40;
const MENU_ROW = 31;

// The tab's agent first, else its first pane.
function leadProgram(tabId, all) {
  return (all.find(p => p.tab === tabId && p.program?.agent) ?? all.find(p => p.tab === tabId))?.program;
}

const nameOf = (c, program) => /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;

// Black or white text, whichever reads better on a program's background.
function inkOn(hex) {
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? "#000000" : "#ffffff";
}

// Short "how long it has been working": 45s, 12m, 1h05.
function elapsed(since) {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

// What a panel button does: close it when it's the one shown, else show it.
function togglePanel(id) {
  const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
  if (panel && !panel.hidden && body?.active === id) run("layout.hide", { id: "panel" });
  else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Tabs extends View {
  init(_props, cx) {
    // Opened as the popup listing the tabs that don't fit.
    if (props()?.hidden) {
      this.menu = { ids: props().hidden, at: 0, focus: cx.focus_handle() };
      this.menu.focus.focus();
      return;
    }
    this.start = 0;
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    this.panelOrder = JSON.parse(localStorage.getItem("panel-order") ?? "null");
    // Drag to reorder, with motion: the tabs, and the panel buttons at the right.
    this.tabDrag = new TabDrag(TAB_GAP);
    this.iconDrag = new Reorder(3, 26);
    // A frame after an item is drawn back at its old place, let it slide home
    // (a timer started from render is dropped with that render).
    cx.timer.every(16, (cx) => {
      if (!this.slidAt || Date.now() - this.slidAt < 8) return;
      this.slidAt = 0;
      this.iconDrag.settle(); this.tabDrag.settle();
      cx.notify();
    });
    // keys.json: "my-tabs.files", "my-tabs.changes", "my-tabs.github".
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (PANELS.includes(command)) togglePanel(command);
        cx.notify();
      }
    });
    // Tabs nobody named follow their Claude title, program or folder (herdr-auto-tabs).
    cx.timer.every(NAMES_MS, () => syncNames());
    // The working timers only move by the minute past the first one.
    cx.timer.every(MINUTE_MS / 4, (cx) => {
      if (spaces().some(s => s.tabs.some(c => c.working_since))) cx.notify();
    });
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  // Tabs from `start` to `end` fit beside the active one at their narrowest;
  // the rest go behind the counts. The window moves like a scroll: only when
  // the active tab would leave it.
  visibleRange(count, active) {
    const width = this.barWidth ?? 0, activeW = this.activeWidth ?? MIN_TAB;
    if (!width || active < 0 || (count - 1) * (MIN_TAB + TAB_GAP) + activeW <= width) return [0, count];
    const others = Math.max(0, Math.floor((width - activeW - 2 * COUNT_W) / (MIN_TAB + TAB_GAP)));
    const start = Math.min(Math.max(this.start, active - others), active);
    this.start = Math.max(0, Math.min(start, count - 1 - others));
    return [this.start, this.start + others + 1];
  }

  renderMenu(t) {
    const close = () => closeOverlay(props().overlay);
    const all = panes();
    const tabs = unique(spaces().find(s => s.active)?.tabs ?? []).filter(c => this.menu.ids.includes(c.id));
    const pick = c => { close(); run("tab.select", { id: c.id }); };
    return v_flex().id("hidden-tabs").track_focus(this.menu.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(tabs.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover"))
      .on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (e.key === "up" || e.key === "down") this.menu.at = (this.menu.at + (e.key === "down" ? 1 : tabs.length - 1)) % tabs.length;
        else if (e.key === "enter") { if (tabs[this.menu.at]) pick(tabs[this.menu.at]); }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(tabs.map((c, i) => {
        const program = leadProgram(c.id, all);
        return h_flex().id(`hidden-tab-${c.id}`).h(MENU_ROW).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(t.foreground).when(i === this.menu.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click(() => pick(c))
          .child(div().size(14).flex_none().when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14))))
          .child(div().flex_1().min_w(0).truncate().child(nameOf(c, program)))
          .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
          .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).flex_none().bg(t[c.status])));
      }));
  }

  render() {
    const t = theme();
    if (this.menu) return this.renderMenu(t);
    const space = spaces().find(p => p.active);
    const shown = unique(space?.tabs ?? []);
    const zoom = settings().zoom;
    const [start, end] = this.visibleRange(shown.length, shown.findIndex(c => c.active));
    const hiddenIds = (from, to) => shown.slice(from, to).map(c => c.id);
    const hiddenLeft = hiddenIds(0, start), hiddenRight = hiddenIds(end, shown.length);
    // Each inactive tab's share of the bar, from the bar's width (not from the tabs' own,
    // which shrink with what they show).
    const others = end - start - 1;
    const room = (this.barWidth ?? 0) - (this.activeWidth ?? 0) - (hiddenLeft.length || hiddenRight.length ? 2 * COUNT_W : 0);
    const share = others > 0 && this.barWidth ? room / others - TAB_GAP : Infinity;
    const stop = (_e, cx) => cx.stop_propagation();
    // Sheet look (props.sheet): the active tab joins the sheet below it, in the
    // program's own color when one program fills the tab (btop's black, say).
    const sheet = Boolean(props()?.sheet);
    const onSheet = panes().filter(p => p.tab === shown.find(c => c.active)?.id);
    const programColor = sheet ? (onSheet.find(p => p.zoomed) ?? (onSheet.length === 1 ? onSheet[0] : null))?.program_background ?? null : null;
    const sheetBg = programColor ?? t.background, sheetInk = programColor ? inkOn(programColor) : t.foreground;
    const look = (el, active) => !sheet
      ? el.h(29).rounded(7).border(1).border_color(active ? t.border : t.chrome).bg(active ? t.raised : t.chrome).text_color(active ? t.foreground : t.muted).hover(s => s.bg(t.hover))
      : active ? el.h(35).rounded_t(9).bg(sheetBg).text_color(sheetInk)
      : el.h(35).rounded_t(9).bg(t.chrome).text_color(t.muted).hover(s => s.bg(t.hover));
    const foot = side => svg(`mods/sheet-tabs/foot-${side}.svg`).size(9).absolute().bottom(0).text_color(sheetBg);
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const item = (c, i, ghost = false) => {
      const program = leadProgram(c.id, panes());
      const name = nameOf(c, program);
      // Tabs shrink to share the bar, the active one keeps its size: it never scrolls out of view.
      // Its width is kept for dragging (where the others slide to).
      // Short of room an inactive tab draws its status on its icon's corner and drops its working
      // time; shorter still it drops its name too, the icon alone. Above that it keeps its icon,
      // three letters and "…".
      // Short of room the inactive tabs split the bar evenly, so every one shows as many letters
      // as the width allows (the longest names no longer eat the others' room).
      const even = !c.active && share < TIME_W;
      const compact = even && Boolean(program?.icon);
      const bare = compact && share < NAME_W;
      const fit = el => (c.active ? el.flex_none() : (even ? el.flex_1() : el.flex_shrink(1)).min_w(bare ? MIN_TAB : NAME_W)).on_size_change((size, cx) => {
        const w = Math.round(size.width / zoom);
        this.tabDrag.widths[c.id] = w;
        if (c.active && w !== this.activeWidth) { this.activeWidth = w; cx.notify(); }
      });
      const slot = sheet && c.active;
      const mark = c.status === "working" ? svg("mods/workspace-chrome/spinner.svg").size(compact ? 9 : 12).flex_none().text_color(t.working).spin(900)
        : c.status === "blocked" || c.status === "done" ? div().size(6).rounded(3).flex_none().bg(t[c.status]) : null;
      const icon = program?.icon ? div().relative().size(14).flex_none()
        .child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14))
        .when(compact && Boolean(mark), el => el.child(mark.absolute().top(-4).right(-5))) : null;
      const tab = look(h_flex().id(ghost ? `ghost-tab-${c.id}` : slot ? `tab-${c.id}` : this.tabDrag.key("tab", c.id)).px(bare ? 8 : compact ? 6 : 10).gap(compact ? 5 : 7).items_center().text_size(12.8), c.active)
        // A shrunk tab shows its full name on hover.
        .tooltip(c.zoomed ? `${name} (zoomed)` : name)
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.tabDrag.press(c.id, e.position.x); if (!c.active) run("tab.select", { id: c.id }); if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        // Middle click closes the tab, with Herdr's usual confirmation (herdr-quick-close).
        .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); this.tabDrag.drag = null; run("tab.close", { id: c.id }); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .when(Boolean(icon), el => el.child(icon))
        .when(!bare, el => el.child(div().min_w(0).max_w(280).truncate().child(c.zoomed ? `${name} Z` : name)))
        .when(Boolean(mark) && !compact, el => el.child(mark))
        .when(Boolean(c.working_since) && !compact, el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(elapsed(c.working_since))))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
      // The lifted copy of an inactive tab looks picked up: raised, with a soft shadow.
      if (ghost) return slot
        ? h_flex().id(`ghost-slot-${c.id}`).relative().h_full().items_end().px(9).child(tab.flex_none()).child(foot("left").left(0)).child(foot("right").right(0))
        : tab.w_full().bg(t.raised).text_color(t.foreground).shadow_md();
      if (!slot) return this.tabDrag.style(fit(tab), c.id);
      return this.tabDrag.style(fit(h_flex().id(this.tabDrag.key("tab-slot", c.id)).relative().h_full().items_end().px(9)
        .child(tab.flex_none()).child(foot("left").left(0)).child(foot("right").right(0))), c.id);
    };
    // How many tabs are off that side; a click lists them.
    const more = (side, ids) => h_flex().id(`more-${side}`)
      .when(side === "left", el => el.on_size_change(size => { this.moreWidth = Math.round(size.width / zoom); })).h(22).px(7).flex_none().items_center().rounded(11).text_size(11.5)
      .bg(t.raised).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(`${ids.length} more tabs`).on_mouse_down("left", stop)
      .on_click(() => openOverlay({ mod: "my-tabs", kind: "popup", width: 220,
        height: Math.min(310, ids.length * MENU_ROW + 10), props: { hidden: ids } }))
      .child(side === "left" ? `‹ ${ids.length}` : `${ids.length} ›`);
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = [...(shared("workspace.panels") ?? ["files", "changes"]), "github", "graph", "asks", "inbox", "linear", "tasks", "chat"];
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      // "chat": the Cmd+E toggle (chat-toggle mod), lit while a herdr-chat chat has the focus.
      const on = id === "chat" ? panes().find(p => p.pane === focused()?.pane)?.mod === "chat"
        : panel && !panel.hidden && body?.active === id;
      // Icon only, the name in a tooltip: four labels crowded the tab strip.
      const el = h_flex().id(this.iconDrag.key("panel", id)).size(26).flex_none().items_center().justify_center().rounded(6)
        .bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).tooltip(label)
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.dropped = false; this.iconDrag.press(id, e.position.x); cx.notify(); })
        .on_click(() => { if (!this.dropped && !this.iconDrag.drag?.active) id === "chat" ? run("chat-toggle.toggle") : togglePanel(id); })
        .child(svg(icon).size(14));
      return this.iconDrag.style(el, id, t.raised);
    };
    const rank = id => { const i = (this.panelOrder ?? []).indexOf(id); return i < 0 ? 99 : i; };
    const buttons = [
      ["files", "Files", "mods/files/file.svg"], ["changes", "Changes", "mods/changes/changes.svg"],
      ["graph", "Graph", "mods/git-graph/icons/graph.svg"], ["github", "GitHub", "mods/github/github.svg"],
      ["asks", "Asks", "mods/tabs-asks/asks.svg"], ["inbox", "Inbox", "mods/cc-tabs/inbox.svg"],
      ["linear", "Linear", "mods/cc-tabs/linear.svg"], ["tasks", "Tasks", "mods/cc-tabs/tasks.svg"],
      ["chat", "Discussion (⌘E)", "mods/chat/icons/message.svg"],
    ].map(([id, label, icon], i) => ({ id, label, icon, i }))
      .filter(b => enabled.includes(b.id))
      .sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i);
    const byId = Object.fromEntries(buttons.map(b => [b.id, b]));
    const visible = shown.slice(start, end), tabById = Object.fromEntries(visible.map(c => [c.id, c]));
    const slid = this.iconDrag.layout(buttons.map(b => b.id));
    this.tabDrag.frame(visible.map(c => c.id));
    const lifted = this.tabDrag.ghost && tabById[this.tabDrag.ghost.id] ? this.tabDrag.ghost : null;
    if (slid) this.slidAt = Date.now();
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome)
      .when(sheet, el => el.pt(7)).when(!sheet, el => el.border_b(1).border_color(t.border))
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") {
          if (this.iconDrag.drag || this.tabDrag.drag) { this.iconDrag.drag = this.tabDrag.drag = null; cx.notify(); }
          return;
        }
        if (this.iconDrag.move(e.position.x) || this.tabDrag.move(e.position.x)) cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => {
        this.slidAt = Date.now();
        const icons = this.iconDrag.release();
        if (icons) {
          this.dropped = true;
          this.panelOrder = icons;
          localStorage.setItem("panel-order", JSON.stringify(icons));
        }
        const moved = this.tabDrag.release();
        if (moved) {
          this.slidAt = Date.now();
          const { id, order } = moved, at = order.indexOf(id);
          const rest = space.tabs.map(x => x.id).filter(x => x !== id);
          const pos = at + 1 < order.length ? rest.indexOf(order[at + 1]) : rest.indexOf(order[at - 1]) + 1;
          run("tab.move", { id, index: pos + 1 });
        }
        cx.notify();
      })
      .on_scroll_wheel(e => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(h_flex().id("tab-scroll").relative().flex_1().min_w(0).h_full().items_center().gap(TAB_GAP).overflow_x_hidden()
        .on_size_change((size, cx) => {
          const w = Math.round(size.width / zoom);
          if (w !== this.barWidth) { this.barWidth = w; cx.notify(); }
        })
        .when(hiddenLeft.length > 0, el => el.child(more("left", hiddenLeft)))
        .children(this.tabDrag.ids.map(id => item(tabById[id], start + visible.indexOf(tabById[id]))))
        .when(hiddenRight.length > 0, el => el.child(more("right", hiddenRight)))
        .when(Boolean(lifted), el => el.child(h_flex().id("tab-lift").absolute().top(0).h_full().items_center()
          .left(lifted.x + (hiddenLeft.length ? (this.moreWidth ?? 0) + TAB_GAP : 0)).w(this.tabDrag.width(lifted.id))
          .spring("left", { response: 35, damping: 1 })
          .child(item(tabById[lifted.id], start + visible.indexOf(tabById[lifted.id]), true)))))
      .child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
      .children(this.iconDrag.shown.map(id => panelButton(id, byId[id].label, byId[id].icon)))
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/my-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/my-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/my-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
