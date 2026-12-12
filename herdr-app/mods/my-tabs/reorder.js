// Drag to reorder a row, with motion: the dragged item follows the pointer and
// the others slide aside to show where it lands (FLIP: an item that changed slot
// is drawn back at its old place under a fresh element id, so that first frame
// does not animate, then its offset goes to 0 and `transition` slides it home).

// Springs: the others make room fast and settle without bounce; a held item
// lifts 2 px at once and drops back with a small bounce.
const SLIDE = { response: 110, damping: 0.9 };
const LIFT = { response: 90, damping: 0.55 };
const UP = -2;
const THRESHOLD = 4;

export class Reorder {
  constructor(gap, fallback) {
    this.gap = gap;
    this.fallback = fallback;
    this.drag = null;
    this.widths = {};
    this.prev = {};
    this.ver = {};
    this.off = {};
    this.top = {};
  }

  press(id, x) { this.drag = { id, x0: x, dx: 0, active: false }; }

  // A pointer move; true while a drag is under way (render again).
  move(x) {
    const d = this.drag;
    if (!d) return false;
    d.dx = x - d.x0;
    if (Math.abs(d.dx) > THRESHOLD) d.active = true;
    return d.active;
  }

  // Ends the drag; the order to keep, or null when it was a plain click.
  release() {
    const d = this.drag;
    this.drag = null;
    if (!d?.active) return null;
    this.lastDragged = d.id;
    this.top[d.id] = UP;
    // Drawn in its new order until the owner of the real order catches up.
    this.pending = { ids: this.shown, until: Date.now() + 1500 };
    return this.shown;
  }

  width(id) { return this.widths[id] ?? this.fallback; }

  positions(ids) {
    const at = {};
    let x = 0;
    for (const id of ids) { at[id] = x; x += this.width(id) + this.gap; }
    return at;
  }

  // ids in their real order: the order to draw, and each item's motion.
  // Returns true when an item started sliding (clear the offsets next frame).
  layout(ids) {
    const p = this.pending;
    if (p) {
      const same = p.ids.length === ids.length && p.ids.every((id, i) => id === ids[i]);
      const set = p.ids.length === ids.length && p.ids.every(id => ids.includes(id));
      if (same || !set || Date.now() > p.until) this.pending = null;
      else ids = p.ids;
    }
    const d = this.drag?.active && ids.includes(this.drag.id) ? this.drag : null;
    let order = ids;
    let lift = 0;
    if (d) {
      const home = this.positions(ids);
      const center = home[d.id] + d.dx + this.width(d.id) / 2;
      const rest = ids.filter(id => id !== d.id);
      const at = rest.filter(id => home[id] + this.width(id) / 2 <= center).length;
      order = [...rest.slice(0, at), d.id, ...rest.slice(at)];
      lift = home[d.id] + d.dx;
    }
    const now = this.positions(order);
    let sliding = false;
    for (const id of order) {
      if (d && id === d.id) continue;
      const was = this.prev[id];
      if (was !== undefined && was !== now[id]) {
        this.ver[id] = (this.ver[id] ?? 0) + 1;
        this.off[id] = was - now[id];
        sliding = true;
      }
    }
    this.prev = now;
    // The dragged item lands from where the pointer left it.
    if (d) this.prev[d.id] = lift;
    this.shown = order;
    this.lift = d ? lift - now[d.id] : 0;
    this.dragged = d?.id ?? null;
    return sliding;
  }

  // Element id and motion for one item.
  key(prefix, id) { return id === this.dragged ? `${prefix}-${id}-drag` : `${prefix}-${id}-${this.ver[id] ?? 0}`; }

  style(el, id, raised) {
    if (id === this.dragged) return el.relative().left(this.lift).top(UP).opacity(0.92).when(Boolean(raised), e => e.bg(raised));
    const held = this.drag?.id === id;
    return el.relative().left(this.off[id] ?? 0).top(held ? UP : this.top[id] ?? 0)
      .when(held && Boolean(raised), e => e.bg(raised))
      .spring("left", SLIDE).spring("top", LIFT);
  }

  settle() { this.off = {}; this.top = {}; }
}

// Tabs, Safari-style. A press selects the tab at once. Past a few pixels the tab
// comes along with the pointer, along the bar only, and the tabs it passes slide
// aside to open its slot. On release it glides into that slot. Nothing jumps,
// nothing bounces, and no element changes identity while the button is held:
// the row keeps its real order during the drag (the others are only offset),
// and the new order is drawn under fresh ids once, at release, from where
// everything already shows (FLIP), so only the dropped tab moves, home.
const FOLLOW = { response: 35, damping: 1 };
// Past either end the tab still follows, against a growing resistance.
const rubber = (over, d = 90) => d * (1 - 1 / (1 + Math.abs(over) * 0.55 / d)) * Math.sign(over);
const GLIDE = { response: 260, damping: 0.92 };

export class TabDrag {
  constructor(gap) {
    this.gap = gap;
    this.drag = null;
    this.widths = {};
    this.gen = 0;
    this.land = null;
    this.pending = null;
    this.ids = [];
    this.off = {};
  }

  press(id, x) { this.drag = { id, x0: x, dx: 0, active: false }; }

  move(x) {
    const d = this.drag;
    if (!d) return false;
    d.dx = x - d.x0;
    if (Math.abs(d.dx) > THRESHOLD) d.active = true;
    return d.active;
  }

  width(id) { return this.widths[id] ?? 120; }

  positions(ids) {
    const at = {};
    let x = 0;
    for (const id of ids) { at[id] = x; x += this.width(id) + this.gap; }
    return at;
  }

  // ids in their real order: the order to draw (this.ids) and each tab's offset.
  frame(ids) {
    const p = this.pending;
    if (p) {
      const same = p.ids.length === ids.length && p.ids.every((id, i) => id === ids[i]);
      const set = p.ids.length === ids.length && p.ids.every(id => ids.includes(id));
      if (same || !set || Date.now() > p.until) this.pending = null;
      else ids = p.ids;
    }
    this.ids = ids;
    this.off = {};
    const d = this.drag?.active && ids.includes(this.drag.id) ? this.drag : null;
    this.dragged = d?.id ?? null;
    if (d) {
      const at = this.positions(ids), last = ids[ids.length - 1];
      const from = ids.indexOf(d.id), w = this.width(d.id);
      const lo = -at[d.id], hi = at[last] + this.width(last) - at[d.id] - w;
      const dx = Math.max(lo, Math.min(d.dx, hi));
      // Drawn on top of the row (a copy, the tab itself keeps its slot unseen).
      const shown = dx + rubber(d.dx - dx);
      // The slot follows the pointer itself: a wide tab can pass a narrow last one.
      const center = at[d.id] + d.dx + w / 2;
      const mid = id => at[id] + this.width(id) / 2;
      let to = from;
      ids.forEach((id, i) => {
        if (i > from && mid(id) < center) to = Math.max(to, i);
        if (i < from && mid(id) > center) to = Math.min(to, i);
      });
      ids.forEach((id, i) => {
        if (i > from && i <= to) this.off[id] = -(w + this.gap);
        if (i < from && i >= to) this.off[id] = w + this.gap;
      });
      this.off[d.id] = dx;
      this.to = to;
      this.dx = shown;
      this.ghost = { id: d.id, x: at[d.id] + shown };
    } else this.ghost = null;
    if (this.land) this.off[this.land.id] = this.land.off;
    return ids;
  }

  // Ends the drag: { id, order } to commit, or null for a plain click.
  release() {
    const d = this.drag;
    this.drag = null;
    if (!d?.active || !this.ids.includes(d.id)) return null;
    const order = this.ids.filter(id => id !== d.id);
    order.splice(this.to, 0, d.id);
    const was = this.positions(this.ids), now = this.positions(order);
    this.land = { id: d.id, off: was[d.id] + this.dx - now[d.id] };
    this.gen++;
    this.pending = { ids: order, until: Date.now() + 1500 };
    return { id: d.id, order };
  }

  settle() { this.land = null; }

  key(prefix, id) { return `${prefix}-${id}-g${this.gen}`; }

  style(el, id) {
    if (id === this.dragged) return el.relative().opacity(0);
    return el.relative().left(this.off[id] ?? 0).spring("left", GLIDE);
  }
}
