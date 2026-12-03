// RAM's look and small shared helpers, used by main.js, all.js and hunk.js.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { keys, theme, shared, setShared, props, window, settings } from "herdr";

export const AMBER = "#ffb547", CYAN = "#6fe3d3", GOLD = "#c9a24a", GREEN = "#7dff9b", RED = "#ff5f6d";
// Other machines (.rodata, read-only memory): their own color, so they never pass for spaces.
export const ROM = "#b68cff", ROM_LINE = "#4a3b66", ROM_BG = "#130f1b", ROM_HOVER = "#1d1628";
// Everything RAM draws is U times its base size in px (zoom scales them all);
// the terminals' text keeps the person's own font size.
export const U = 1.25;
// A block's status light and its cell.
export const LED = { working: GREEN, blocked: RED, done: CYAN, idle: "#5f8a70", shell: "#5b6b61",
  mod: "#9cb8cb", dead: "#33443a", unavailable: "#4f6b5a" };
// A finished agent's cell is the brightest after a fault's, so it stands out on a stick.
export const CELL = { working: "#123322", blocked: "#3a1118", done: "#12423c", idle: "#0f1a14", shell: "#121a15",
  mod: "#121a15", dead: "#0b0f0d", unavailable: "#121a15" };
const LABEL = { working: "working", blocked: "needs you", done: "done, unseen",
  idle: "idle", shell: "shell", mod: "mod", dead: "dead, confirmed exit", unavailable: "unavailable" };
export const STATUS = { blocked: "Needs you", working: "Working", done: "Done", idle: "Idle" };
export const RANK = { blocked: 0, working: 1, done: 2, idle: 3 };
export const ADDR = i => "0x" + i.toString(16).toUpperCase().padStart(2, "0");
// A tab written as a pointer to its frame: &2 (a reference), *2 once it's the
// tab its space shows (dereferenced: clicking a tab turns its & into *).
export const REF = (index, shown) => `${shown ? "*" : "&"}${index ?? "?"}`;
export const stop = (_e, cx) => cx.stop_propagation();
// About how wide some text is, in px: the fonts are monospace, ~0.6 em a character.
export const textW = (text, size) => [...String(text ?? "")].length * size * 0.6;
// How RAM writes a key: ^b for ctrl-b (short, as the user asked).
export const terse = k => k.replace(/\bctrl-/g, "^");

// The space ^b w's navigate mode is on (the prefix bar shares it as
// "navigate.space"), or null; marked in cyan in every list of spaces. One left
// behind (a bar that never closed cleanly) is ignored after 5 minutes.
export const NAV_LIFE = 5 * 60000;
export function navigating() {
  const n = shared("navigate.space");
  return n && typeof n.id === "string" && Date.now() - (Number(n.at) || 0) < NAV_LIFE ? n.id : null;
}

// A block's hint, on one line: what it is, where, and its state.
export function identity(a) {
  const where = [a.space_name, a.tab_name].filter(Boolean).join(" / ");
  return [a.title || a.program?.name || "terminal", where, LABEL[a.status] || "unreported"].filter(Boolean).join(" \u00b7 ");
}
// A heap row's or a block's hint, and what a click does: an agent shows; a
// command (procs.js) is peeked at.
export const tipOf = a => a.proc ? `${a.program?.name ?? "command"}: ${identity(a)} \u00b7 Click: peek at its output`
  : `${identity(a)} \u00b7 Click: show it`;
// follow's return address (RET\u25b8): SP's amber, dimmed.
export const RET_DIM = AMBER + "88";

// The key bar's mod (its NAME): its keys are keys.json's mod:<BAR> section.
export const BAR = "ram-prefix";

// The key that runs a command, from keys.json: a direct key, else the ctrl-b
// prefix key then its second key ("ctrl-b :"). Empty when it has none.
export function shortcut(command) {
  const all = keys();
  const direct = all.find(k => k.section === "global" && k.action === command);
  if (direct) return direct.keys;
  const prefix = all.find(k => k.section === "global" && k.action === `mod.open:${BAR}`);
  const second = all.filter(k => k.section === `mod:${BAR}` && k.action === `${BAR}.${command}`).map(k => k.keys);
  if (!prefix || !second.length) return "";
  const plain = second.filter(k => !k.startsWith("shift-")).sort((a, b) => a.length - b.length)[0];
  // One spelling per key, as the bar writes it: "shift-p" is P.
  return `${prefix.keys} ${(plain ?? second[0]).replace(/^shift-([a-z])$/, (_, c) => c.toUpperCase())}`;
}

// The key a terminal command has (keys.json's terminal or global section), as
// RAM's right-click menu writes it: ⌘ cmd, ^ ctrl, ⌥ alt, ⇧ shift, and a letter
// after ⌘ ⌥ or ⇧ in capitals (ctrl-shift-f is ^⇧F). Of several, the one the menu
// shows: on a Mac the cmd- one, else the shortest ending in a letter. "" for none.
export function terminalKey(command) {
  const all = keys().filter(k => (k.section === "terminal" || k.section === "global") && k.action === command).map(k => k.keys)
    .sort((a, b) => a.length - b.length);
  const mac = window()?.platform === "macos";
  const k = all.find(x => mac && x.startsWith("cmd-")) ?? all.find(x => /-[a-z]$/.test(x)) ?? all[0];
  return k ? k.replace(/\bcmd-/g, "\u2318").replace(/\bctrl-/g, "^").replace(/\balt-/g, "\u2325").replace(/\bshift-/g, "\u21e7")
    .replace(/([\u2318\u21e7\u2325])([a-z])$/, (_, m, c) => m + c.toUpperCase()) : "";
}

// A status light; it pulses while working or blocked (MOTION: the window is active).
export function led(a, size, motion) {
  const el = div().size(size * U).rounded(1).flex_none().bg(LED[a.status] ?? LED.shell);
  if (motion && a.status === "working") el.loop("opacity", { from: 0.35, to: 1, period: 700 });
  if (motion && a.status === "blocked") el.loop("opacity", { from: 0.2, to: 1, period: 900 });
  return el;
}

// A space's faults (agents that need you): FAULT n, or !n where room is short
// (its hint says it in words). ID: its own, for the hint (inside a row: depth 1).
export function fault(n, compact = false, id = null) {
  const el = div().flex_none().px((compact ? 3 : 4) * U).rounded(2).bg("#3a1118").border(1).border_color(RED)
    .text_size((compact ? 10 : 10.5) * U).text_color(RED);
  const said = id ? hint(el.id(id), id, `FAULT ${n}: ${n === 1 ? "an agent needs" : `${n} agents need`} you`, "", 1) : el;
  return said.child(compact ? `!${n}` : `FAULT ${n}`);
}
// A space's finished agents and commands you haven't looked at yet: +n in done's
// cyan, boxed (the sticks' dim +n counts blocks that don't fit; ✓ is git's clean).
export const DONE_BG = "#12423c";
export function finished(n, id = null) {
  const el = div().flex_none().px(3 * U).rounded(2).bg(DONE_BG).border(1).border_color(CYAN).text_size(10 * U).text_color(CYAN);
  return (id ? hint(el.id(id), id, `+${n}: ${n === 1 ? "one finished" : `${n} finished`} while you weren't looking`, "", 1) : el).child(`+${n}`);
}

// The hint bar (the user's ask, after Bitwig's): instead of tooltips, the part
// under the pointer says what it is, what its clicks do and its key, on the
// thin bar along the bottom of the window (role "hint"), or, in a dialog, on
// that dialog's own bottom line (hintLine()). Shared HINT lists the parts the
// pointer is on, each { id, text, key, depth, overlay, from }: a part inside
// another is one deeper, and a place's deepest shows (the panels' place, or a
// dialog's). When the pointer comes onto a part, the parts as deep or deeper
// are dropped, and so are other places'. FROM is the copy that drew it: after
// each of its renders the list follows what it drew (endHints()), so a part
// that went away under the pointer (it never says it was left) goes, and one
// whose words changed says the new ones. ALSO: the part's own hover handler,
// if it has one (an element has one).
export const HINT = "ram.hint";
// The item a menu has lit (under the pointer, or the keys'): its words and
// key, for the window's hint bar, which a menu never covers (menuAt()).
export const MENU_HINT = "ram.menu.hint";
// Where a menu (a popup CONTENT design px tall) opens so it never covers the
// window's hint bar: at the pointer (window px), moved up as far as it must,
// and never taller than the room above BOTTOM (window px: the panel's own
// bottom edge, which sits above the bar). Taller than that, it scrolls: its
// props say so (scroll, and its height to draw, menuH).
// The menu item lit (IT, or none), for the bar: all its words, and its key.
export function shareMenuHint(it) {
  const next = it ? { text: it.tip ?? it.label, key: it.off ? "" : it.key ?? "" } : null;
  if (JSON.stringify(shared(MENU_HINT) ?? null) !== JSON.stringify(next)) setShared(MENU_HINT, next);
}
export function menuAt(content, pointer, bottom) {
  const z = Number(settings()?.zoom) || 1, pad = 8;
  if (!pointer || !Number.isFinite(bottom) || bottom <= 2 * pad) return { height: content, at: null, props: {} };
  const room = Math.max(60, bottom - 2 * pad), tall = content * z, h = Math.min(tall, room);
  const y = Math.max(pad, Math.min(pointer.y, bottom - pad - h));
  return { height: h / z, at: { x: pointer.x, y }, props: tall > room ? { scroll: true, menuH: h / z } : {} };
}
// The hints' text size, on the bar and the dialogs' lines; hovered text is muted.
export const HINT_TEXT = 11 * U;
const copyOf = () => `${props()?.role ?? ""}@${props()?.overlay ?? ""}`;
// The parts drawn with a hint in the render going on now, by id: { text, key }.
let drawing = null;
export function hint(el, id, text, key = "", depth = 0, also = null) {
  const overlay = props()?.overlay ?? null, from = copyOf();
  drawing?.set(id, { text, key });
  return el.on_hover((on, cx) => {
    also?.(on, cx);
    const now = shared(HINT) ?? [], rest = now.filter(x => x.id !== id);
    const next = on ? [...rest.filter(x => x.depth < depth && x.overlay === overlay), { id, text, key, depth, overlay, from }] : rest;
    if (JSON.stringify(next) !== JSON.stringify(now)) setShared(HINT, next);
  });
}
// A copy's render: beginHints() before it, endHints(cx) after it.
export function beginHints() { drawing = new Map(); }
export function endHints(cx) {
  const drawn = drawing, from = copyOf();
  drawing = null;
  if (!drawn) return;
  const fixed = () => {
    const now = shared(HINT) ?? [];
    const next = now.flatMap(x => x.from !== from ? [x] : drawn.has(x.id) ? [{ ...x, ...drawn.get(x.id) }] : []);
    return JSON.stringify(next) !== JSON.stringify(now) ? next : null;
  };
  if (fixed()) cx.spawn(async () => { const next = fixed(); if (next) setShared(HINT, next); });
}
// What a place shows now (OVERLAY: a dialog's, null: the panels'): its deepest
// part, the latest of those; null when the pointer is on none.
export function hintNow(overlay = null) {
  let best = null;
  for (const x of shared(HINT) ?? []) if ((x.overlay ?? null) === overlay && (!best || x.depth >= best.depth)) best = x;
  return best;
}
// A key and what it does, as the bars write them: the key in amber.
export const keyPart = (k, what) => h_flex().flex_none().gap(5 * U).items_center()
  .child(div().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(k))
  .child(div().text_size(HINT_TEXT).text_color(theme().dim).child(what));
// A dialog's own hint line, at its bottom: what the part under the pointer
// says, else the dialog's main keys (KEYS: [key, what] pairs). EXTRA: parts
// at its right end (the credits' close button).
export function hintLine(keysShown = [], extra = []) {
  const t = theme(), h = hintNow(props()?.overlay ?? null);
  const row = h_flex().id("ram-dialog-hint").h((extra.length ? 24 : 19) * U).flex_none().gap(10 * U).items_center().overflow_hidden()
    .border_t(1).border_color(t.border).pt(2 * U);
  const said = h ? [div().flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(h.text),
    ...(h.key ? [div().flex_none().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(h.key)] : [])]
    : [...keysShown.map(([k, what]) => keyPart(k, what)), div().flex_1()];
  return row.children(said).children(extra);
}
export const finishedW = n => textW(`+${n}`, 10 * U) + 6 * U + 2;

// The pointers' marks: SP (amber, the tab meta shows) and BP (white: the space
// you work in; dim: the others' work tabs).
export const BP_ON = "#ffffff";

// How long ago, short: now, 5m, 2h, 3d.
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

// /private/tmp and /tmp are the same folder on macOS (hunk reports the first),
// and a folder is the same with or without its last slash.
export const realDir = p => String(p ?? "").replace(/^\/private(?=\/(?:tmp|var)(?:\/|$))/, "").replace(/(.)\/+$/, "$1");
export const sameDir = (a, b) => Boolean(a && b) && realDir(a) === realDir(b);

// Git marks (git.js summary()): ↑ push, ↓ pull, ± uncommitted, ⌂ no remote, ✓ clean.
const MARK = { push: () => GREEN, pull: () => RED, dirty: t => t.ansi3, local: t => t.ansi1, clean: () => LED.idle };
export function marks(sum, size = 11 * U) {
  const t = theme();
  return (sum?.marks ?? []).map(m => div().flex_none().text_size(size).text_color(MARK[m.kind]?.(t) ?? t.dim).child(m.short));
}
// A repo's "repo · branch" as one group: the repo name gives way first, so
// the branch stays readable (the hint has both in full).
export function headGroup(head, color) {
  if (!head.repo || !head.branch) return div().min_w(0).truncate().text_color(color).child(head.text);
  return h_flex().min_w(0).gap(4 * U).items_center()
    .child(div().min_w(0).truncate().text_color(color).child(head.repo))
    .child(div().flex_none().text_color(theme().dim).child("\u00b7"))
    .child(div().flex_none().max_w(130 * U).truncate().text_color(color).child(head.branch));
}
