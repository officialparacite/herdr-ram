// STACK and HEAP as two halves of one height (round 17 part 3a2, D; the
// user: the divider "is a divider. It's not supposed to move"). The main
// stick (all.js), the BP view's side column and every stick (main.js) give
// the room between their STACK and HEAP labels to two halves that share it
// equally, a dashed divider between them (divider()), whatever each holds:
// an empty half keeps its size, so nothing moves as a space, a tab or an
// agent comes or goes. Each half scrolls on its own with the wheel and the
// trackpad (Herdr's own scrolling: an id and overflow scroll), so no list
// is cut short into "+n more" any more; the labels count them all.
//   half(state, spec) draws one. Its position is in STATE's scroll handle
// (made in init or a timer, never while drawing), so it stays where it is
// as the copy draws again, while the other view shows, and whatever the
// render caches keep. It brings a row into view only when something moves
// to it: the row its pointer is on, as that changes (spec.target: SP's or
// BP's frame, the space you're in, the agent of the tab SP shows, the one
// navigate mode is on), the row the keyboard asks for (state.want(key):
// ^b h's cursor, as it moves or acts), and its first row when what it lists
// changes wholesale (spec.scope: another space's heap). A plain redraw
// never scrolls it, so a half you scrolled stays where you left it.
//   A half longer than it shows draws only the rows on screen and two more
// each way (BUFFER rows of its usual height: usual()); every other row is
// an empty box as tall as it (no text, handlers, hints or lights), so Herdr
// scrolls the whole list and each row keeps its place among the half's
// parts: Herdr brings a row into view by that place, a frame after it's
// asked, from whatever the copy drew last.
// The rows a half is being scrolled to are drawn too, for PIN_MS after it
// asks (whatever draws come before Herdr gets there). The wheel draws the
// copy again only when what comes on screen wasn't drawn (no timer); that
// drawing comes before the frame that shows it. Every row stays the
// keyboard's, drawn or not (registered in order). Rows have fixed heights
// (spec.items: { key, h, draw(), kb }), so where each one is is known
// without a layout: where Herdr lays it out, on whole screen pixels
// (pixelsOf(), once the copy's Screen has measured the screen).
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { U, GOLD } from "./ui.js";

const f32 = Math.fround;

// The divider's height (its dashed line halfway down it).
export const DIVIDER_H = 6 * U;
// Rows drawn past each edge of what's on screen (in rows).
export const BUFFER = 2;
// How long the rows a half is being scrolled to stay drawn after it asks.
export const PIN_MS = 1000;

// How many screen pixels Herdr lays out a row H design px tall on, at
// ZOOM on a screen of SCALE (screen pixels a window px, Screen). Herdr
// scales what a script writes by the zoom (its value.rs scaled_px, in f32)
// and GPUI rounds every length to whole screen pixels before laying them
// out, half toward zero (taffy.rs round_to_device_pixel, in f32), so a
// list of rows ends where those whole pixels add up to: at zoom 0.9 on the
// PC's screen of scale 1.25 a 30 px row is 34 pixels, 30.22 px, so row 52
// is at 1571.56, not at 1560.
const pixelsOf = (h, zoom, scale) => Math.ceil(f32(f32(f32(f32(h) * f32(zoom)) * f32(scale)) - 0.5));

// ---- The gold pins along a stick's bottom edge (main.js's sticks, all.js's
// main stick; .rodata's chips have a row of their own): pins PIN_W wide,
// PIN_GAP apart, PIN_PAD in from each side of their row, as many as fit
// between those: a row as wide as the stick ends that far inside its border.
// Herdr lays each length out on whole screen pixels (pixelsOf()): a pin and
// its gap, 7.5 px at zoom 1, are 8 screen pixels on a screen of scale 1
// (and at zoom 0.8 on the PC's 1.25), so they're counted on those pixels;
// the screen's scale not measured yet (a copy's first drawing), as many as
// fit on any screen (a length is at most half a screen pixel longer than
// it's written, and a screen pixel is at most a design px over the zoom).
export const PIN_W = 3 * U, PIN_GAP = 3 * U, PIN_PAD = 8 * U;
// How many pins fit in a row WIDTH design px wide, less SIDES on each side
// first (lengths: a parent's padding; { border: px }: its border, a screen
// pixel at least), at ZOOM on a screen of SCALE (null: not measured).
export function pinsFit(width, zoom = 1, scale = null, sides = []) {
  const z = Number(zoom) || 1, s = Number(scale) || 0;
  if (s > 0) {
    const px = h => pixelsOf(h, z, s);
    const off = sides.reduce((n, x) => n + (typeof x === "object" ? Math.max(1, px(x.border)) : px(x)), 0);
    const room = px(width) - 2 * off - 2 * px(PIN_PAD);
    return Math.max(0, Math.floor((room + px(PIN_GAP)) / (px(PIN_W) + px(PIN_GAP))));
  }
  const e = 0.5 / z;
  const off = sides.reduce((n, x) => n + (typeof x === "object" ? Math.max(1 / z, x.border + e) : x + e), 0);
  const room = width - e - 2 * off - 2 * (PIN_PAD + e);
  return Math.max(0, Math.floor((room + PIN_GAP + e) / (PIN_W + PIN_GAP + 2 * e)));
}
// The gold pins of a stick WIDTH px wide, H tall, with the key notch.
export function goldPins(width, h, zoom, scale) {
  const n = pinsFit(width, zoom, scale), notch = Math.floor(n * 0.4);
  return h_flex().h(h).flex_none().px(PIN_PAD).gap(PIN_GAP)
    .children(Array.from({ length: n }, (_, k) => div().w(PIN_W).h(h).flex_none().bg(k === notch || k === notch + 1 ? "#00000000" : GOLD)));
}

// The screen's scale (screen pixels a window px), for pixelsOf(): measured as
// Rift measures it for its rows (rift.js measureScale()), by two probes a
// copy draws once (divider()'s SCREEN), a quarter and half a window px
// tall at any zoom. GPUI rounds a length to whole screen pixels, half
// toward zero, so a probe of H px is one screen pixel (1/S window px) on a
// screen of scale S from 1/(2H) up to 3/(2H), none below: the half px one
// on scales above 1 up to 3, the quarter px one above 2 up to 6. Wayland's
// fractional scales are 120ths, and GPUI keeps the scale as an f32: so is
// this. Each probe answers as its height changes (another screen, the
// zoom); none yet: null.
export class Screen {
  constructor() { this.scale = null; this.seen = {}; }
  probes(zoom) {
    const z = Number(zoom) || 1;
    return [
      div().id("halves-scale-fine").absolute().top(0).left(0).w(1).h(0.25 / z).on_size_change((size, cx) => this.measure(size, cx, "quarter")),
      div().id("halves-scale").absolute().top(0).left(0).w(1).h(0.5 / z).on_size_change((size, cx) => this.measure(size, cx, "half")),
    ];
  }
  measure(size, cx, probe) {
    const h = Number(size?.height);
    this.seen[probe] = h > 0 && h <= 1 ? h : 0;
    const one = this.seen.quarter > 0 ? this.seen.quarter : this.seen.half;
    const n = one > 0 ? Math.round(120 / one) : 120;
    const s = one > 0 && Math.abs(120 / one - n) > 0.01 ? f32(1 / one) : f32(n / 120);
    if (s !== this.scale) { this.scale = s; cx.notify(); }
  }
}

// The dashed line between the halves, INSET px in from each side. The
// line is a box of no height with a 1 px border at its bottom. GPUI lays
// it out as tall as its border, in whole screen pixels, one at least
// (taffy.rs), and both of its quad shaders (Linux's shaders.wgsl fs_quad,
// the Mac's shaders.metal quad_fragment) give each pixel the border of
// the side its centre is on: the top's above the box's middle, the
// bottom's from the middle down. A box one pixel tall (1 px at zoom 0.9 on
// the PC's 1.25 screen, and at zoom 0.7 on the Mac's 2) has that one
// pixel's centre on its middle: a top border drew nothing there (the PC
// run 4b: no line). A dashed border always goes through that shader (it
// isn't drawn as plain rectangles: window.rs insert_quad). SCREEN: the
// copy's Screen, whose probes this divider draws (one divider a copy).
export function divider(id, t, inset, screen = null, zoom = 1) {
  return div().id(id).h(DIVIDER_H).flex_none().flex().items_center().px(inset)
    .child(div().w_full().h(0).border_b(1).border_dashed().border_color(t.border))
    .when(Boolean(screen), el => el.children(screen.probes(zoom)));
}

// One half's state, kept by its copy across draws.
export class Half {
  constructor(handle = null) {
    // Its scroll position (a ScrollHandle; null until one is made).
    this.handle = handle;
    // The pointer's row it last brought into view, and what it listed (scope).
    this.seen = undefined;
    this.scope = undefined;
    // A row the keyboard asked for, brought into view at the next draw.
    this.ask = null;
    // The row it last asked Herdr to bring into view, until when it keeps it drawn: { key, until }.
    this.pin = null;
    // What the last draw drew: { ranges, room, total, windowed } (px of its list).
    this.drawn = null;
  }
  want(key) { this.ask = key; }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Where the half's list is scrolled to (px from its top), as Herdr has it now.
function offsetOf(h) {
  if (!h) return 0;
  try { return Number(h.offset?.()?.y) || 0; } catch (_) { return 0; }
}
// Ranges [a, b] of px, overlapping ones joined.
function joined(ranges) {
  const out = [];
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
// The usual of HEIGHTS (the lower median): a few heights, counted.
function usual(heights) {
  const count = new Map();
  for (const h of heights) count.set(h, (count.get(h) ?? 0) + 1);
  const mid = (heights.length - 1) >> 1;
  let seen = 0;
  for (const h of [...count.keys()].sort((a, b) => a - b)) { seen += count.get(h); if (seen > mid) return h; }
  return 0;
}

// A half: SPEC { id, items: [{ key, h, draw: () => element, kb: { id, act } | null,
// hs, kbs }], room (its height, as the copy works it out), bottom (its rows sit at its
// bottom while they don't fill it: HEAP grows up from its label), target
// (the key of the row its pointer is on, or null), scope, view (the copy
// whose keyboard reaches the rows: reach()), zoom (the window's, for the
// wheel's px), scale (the screen's, the copy's Screen: where Herdr lays
// the rows out, pixelsOf()), windowing (false: every row drawn, however long) }.
// An item that is a group of rows (the main stick's space and its files)
// says their heights (HS: it's laid out as those rows, each on whole screen
// pixels, and an item not drawn is a box as tall as they are) and, when it
// isn't drawn, the keyboard's entries its rows register as they draw (KBS():
// [{ id, act }], in order).
export function half(state, spec) {
  const { id, items, bottom = false, target = null, scope = undefined, view = null, windowing = true } = spec;
  const zoom = Number(spec.zoom) || 1, scale = Number(spec.scale) || 0, room = Math.max(1, Number(spec.room) || 0);
  // Each row's top and height where Herdr lays it out (pixelsOf(): whole
  // screen pixels, added up as such), px of the list; the screen's scale
  // not measured yet, the rows' own heights.
  const n = items.length, tops = new Array(n), hs = new Array(n), pixels = new Map();
  const unit = scale > 0 ? scale * zoom : 1;
  const pixelsAt = want => {
    let d = pixels.get(want);
    if (d === undefined) pixels.set(want, d = scale > 0 ? pixelsOf(want, zoom, scale) : want);
    return d;
  };
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const rows = items[i].hs;
    let d = 0;
    if (rows) for (const r of rows) d += pixelsAt(r);
    else d = pixelsAt(items[i].h);
    tops[i] = sum / unit; hs[i] = d / unit; sum += d;
  }
  const total = sum / unit;
  const indexOf = key => { if (key === null || key === undefined) return -1; for (let i = 0; i < n; i++) if (items[i].key === key) return i; return -1; };
  const max = Math.max(0, total - room), h = state.handle ?? null;
  const y = h && total > room ? clamp(offsetOf(h), 0, max) : 0, now = Date.now();
  // What comes into view in this draw (only with a scroll position to move:
  // a half drawn before its handle is made waits for it). Asked of Herdr as
  // it's decided, before any row is drawn: a drawing Herdr cuts off (its
  // 50 ms) still leaves the ask with the handle, which Herdr takes the next
  // time it lays the half out (the drawing it still shows, if need be), and
  // the rows it lands on are drawn from the next drawing on (the pin).
  let reveal = -1;
  // (The first row's place among the half's parts: after HEAP's room part.)
  const first = bottom ? 1 : 0;
  if (h) {
    if (scope !== state.scope) { state.scope = scope; state.seen = target; reveal = n ? Math.max(0, indexOf(target)) : -1; }
    else if (target !== state.seen) { state.seen = target; reveal = indexOf(target); }
    if (state.ask !== null) { const i = indexOf(state.ask); if (i >= 0) reveal = i; state.ask = null; }
    if (reveal >= 0) { state.pin = { key: items[reveal].key, until: now + PIN_MS }; h.scroll_to_item(first + reveal); }
  }
  // What it draws: what's on screen and BUFFER rows past each edge, and the
  // same around where it lands showing the row it's being scrolled to (as
  // Herdr scrolls: the least that shows that row whole). A half that shows
  // all it holds draws it all. BUFFER rows of the usual height (the median
  // row's: in the main stick's tree a row is a space's group, so one space
  // with 150 changed files is no reason to draw hundreds of rows past each
  // edge; one that overlaps what's drawn is drawn whole).
  let ranges = [[0, total]];
  if (windowing && h && total > room) {
    const buffer = BUFFER * usual(hs), views = [y];
    if (state.pin && state.pin.until > now) {
      const i = indexOf(state.pin.key);
      if (i >= 0) {
        const t = tops[i], b = t + hs[i];
        views.push(clamp(b - t > room || t < y ? t : b > y + room ? b - room : y, 0, max));
      } else state.pin = null;
    } else state.pin = null;
    ranges = joined(views.map(v => [clamp(v - buffer, 0, total), clamp(v + room + buffer, 0, total)]));
  }
  const inside = i => ranges.some(([a, b]) => tops[i] < b && tops[i] + hs[i] > a);
  const windowed = ranges.length > 1 || ranges[0][0] > 0 || ranges[0][1] < total;
  // Its parts: (rows at the bottom: first a part that takes the room they
  // leave, none once they fill it) then one per row, drawn or an empty box.
  const kids = bottom ? [div().flex_1().min_h(0)] : [];
  for (let i = 0; i < n; i++) {
    const it = items[i];
    if (!windowed || inside(i)) {
      const el = it.draw();
      kids.push(it.kb && view ? view.reach(el, it.kb.id, it.kb.act) : el);
    } else {
      // (A group not drawn: one box as tall as its rows are laid out, on
      // whole screen pixels: pixelsOf() of that height is their sum.)
      kids.push(div().h(it.hs ? hs[i] : it.h).flex_none());
      if (it.kb && view?.kbList) view.kbList.push({ id: it.kb.id, ...it.kb.act });
      if (it.kbs && view?.kbList) for (const k of it.kbs()) view.kbList.push({ id: k.id, ...k.act });
    }
  }
  state.drawn = { ranges, room, total, windowed };
  const el = v_flex().id(id).flex_1().min_h(0).overflow_scroll().children(kids);
  if (h) el.track_scroll(h);
  // A half drawn in part: drawn again when what comes on screen wasn't
  // drawn, in the same wheel step, so the frame that shows it is drawn from
  // the new drawing (a script's cx.notify() makes the copy draw before the
  // next frame: herdr-shell view.rs refresh()). GPUI's own scrolling runs
  // first (div.rs: the area's scroll listener is registered after this one,
  // in paint_scroll_listener, and the bubble phase runs them last first),
  // so the offset read here is where this step left it (past an end too:
  // GPUI clamps it at its next layout); WAS + DY covers this handler
  // running first.
  if (windowed) el.on_scroll_wheel((e, cx) => {
    const was = offsetOf(h), dy = -(Number(e?.delta?.y) || 0) / zoom;
    const shown = v => { v = clamp(v, 0, max); return ranges.some(([a, b]) => (a <= 0 || v >= a) && (b >= total || v + room <= b)); };
    if (!shown(was) || !shown(was + dy)) cx.notify();
  });
  return el;
}
