// RAM's key list (role "keys"; ctrl-b ?, or ~ and F1 in Files): every key, in
// words. Herdr's own list (defaults/mods/help) shows only keys.json, so it
// can't show Files' keys (the side column takes those itself, files.js); in
// RAM ctrl-b ? opens this one instead, the way ctrl-b g and ctrl-b / open RAM's
// own lazygit and search. Typing filters it; ↑↓ (^p ^n, PgUp PgDn) move the
// lit row; Esc closes it (Herdr's own Esc for a dialog). Only the rows on
// screen are drawn (a virtual list), so the pointer's highlight keeps up.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, v_virtual_list, VirtualListScrollHandle } from "gpui-base";
import { closeOverlay, openOverlay } from "herdr";
import { AMBER, CYAN, U, stop, hint, hintLine, keys, props, setShared, shared, theme, window } from "./ui.js";
import { FILE_KEYS, LINUX_ONLY, MAC_ONLY, rowKeys } from "./filekeys.js";
import { writeKey } from "./keytext.js";
import { RIFT_KEYS, riftRowKeys } from "./riftkeys.js";
import { COMET_TERM_KEYS } from "./comettermkeys.js";

export const KEYS_TOP = "ram.keys.top";
// FIRST: the section to put first ("files" when Files had the keyboard).
// ONLY: just that tool's keys ("files", "rift": their ? buttons, ~ and F1).
export function openKeys(first = null, only = null) {
  const at = Date.now();
  setShared(KEYS_TOP, at);
  openOverlay({ mod: "ram", kind: "dialog", width: 0.72, height: 0.82, props: { role: "keys", at, first, only } });
}

// The sections, in this order; an action goes in the first whose test it passes.
const GROUPS = [
  ["CATALYST", a => /^ram\./.test(a) || a === "lazygit" || a === "rg"],
  ["Spaces", a => /^space\./.test(a) || a === "worktree" || a === "navigate"],
  ["Tabs", a => /^tab\./.test(a) || a === "newmenu"],
  ["Panes", a => /^pane\./.test(a)],
  ["Agents", a => /^agent\./.test(a)],
  ["Terminal", a => /^terminal\./.test(a) || /^send:/.test(a)],
  ["Window", () => true],
];
const DIRS = { left: "to the left", right: "to the right", up: "above", down: "below" };
// What an action does, in words (the key bar's own words where it has them).
const WORDS = {
  "tab.new": "a new tab", newmenu: "new\u2026 (a tab, an agent or a split)", "tab.next": "the next tab", "tab.prev": "the tab before",
  "tab.select": n => `tab ${n}`, "tab.rename": "rename this tab", "tab.close": "close this tab",
  "tab.left": "move this tab left", "tab.right": "move this tab right",
  "space.new": "a new space", "space.rename": "rename this space", "space.close": "close this space",
  "space.earlier": "move this space up", "space.later": "move this space down",
  "space.prev": "the space before", "space.next": "the next space", worktree: "a new worktree (git)",
  navigate: "navigate: move through spaces and tabs, Esc goes back",
  find: "find a key: type what it does, Enter runs it (the bar's keys, fuzzy)",
  "ram.meta": "the SP view", "ram.space": "the BP view", lazygit: "lazygit", rg: "search",
  "ram.follow": "follow: go to each agent that needs you (SP view)",
  "ram.bp": "BP here: this tab becomes the space's work tab", "ram.peek": "show or hide the sticks (SP view)",
  "ram.changes": "Rift in the side column: what changed, with the keys", "ram.credits": "credits", "ram.settings": "CATALYST's settings",
  "ram.files": "Files in the side column, with the keys", "ram.stack": "the stack in the side column",
  "ram.git": "lazygit", "ram.rg": "search", "ram.keys": "every key (this list)",
  "ram.clip": "the clipboard in $EDITOR (saved, it goes back on the clipboard)",
  "ram.usage": "CPU and memory: the busiest programs, Stop for your terminals' ones (again: close it)",
  "ram.term": "toggle modern or classic terminal",
  "pane.go": d => d === "left" ? "the pane to the left (in CATALYST: the side column)" : `the pane ${DIRS[d] ?? d}`,
  "pane.swap": d => `swap with the pane ${DIRS[d] ?? d}`,
  "pane.split": d => d === "right" ? "split: a new pane to the right" : d === "down" ? "split: a new pane below" : `split ${d}`,
  "pane.close": "close this pane", "pane.zoom": "zoom this pane (again: back)",
  "layout.toggle": id => id === "sidebar" ? "show or hide the side column" : `show or hide ${id}`,
  "layout.switch": "the next layout", "agent.next": "the next agent", "agent.prev": "the agent before",
  "app.palette": "every command, by name", "app.settings": "Herdr's settings", "app.help": "every key (this list)",
  "app.zoom_in": "zoom in", "app.zoom_out": "zoom out", "app.zoom_reset": "zoom back to 100%",
  passthrough: "send ctrl-b itself to the program",
  "terminal.copy": "copy the selection", "terminal.paste": "paste", "terminal.search": "find in this terminal",
  "terminal.paste_image": "paste an image", "terminal.select_all": "select everything", "terminal.clear": "clear the screen",
  "mod.open:text-bigger": "bigger terminal text", "mod.open:text-smaller": "smaller terminal text",
  "mod.open:ram-text-bigger": "bigger terminal text", "mod.open:ram-text-smaller": "smaller terminal text",
};
// What a send: key types, in words (the usual ones).
const SENDS = { "\u001b": "Esc (for vi mode in the shell)", "\u0017": "delete the word before the cursor",
  "\u001bb": "back a word", "\u001bf": "forward a word", "\u0001": "to the start of the line", "\u0005": "to the end of the line",
  "\u0015": "delete to the start of the line", "\u000b": "delete to the end of the line", "\u000c": "clear the screen" };
const shown = s => [...s].map(c => c === "\u001b" ? "Esc " : c < " " ? `^${String.fromCharCode(c.charCodeAt(0) + 64)}` : c).join("").trim();
function label(action) {
  if (WORDS[action] && typeof WORDS[action] === "string") return WORDS[action];
  if (action.startsWith("send:")) { const s = action.slice(5); return SENDS[s] ?? `type ${shown(s)}`; }
  const at = action.indexOf(":"), name = at < 0 ? action : action.slice(0, at), arg = at < 0 ? "" : action.slice(at + 1);
  if (typeof WORDS[name] === "function") return WORDS[name](arg);
  if (name === "mod.open") return `open ${arg}`;
  return `${name.replace(/[._]/g, " ")}${arg ? ` ${arg}` : ""}`;
}

// Every row: keys.json's (the ^b ones written as ^b and their key, each
// action once with all its keys) and Files' own, by section. FILTER: only
// rows whose keys or words (or section) have it. FIRST "files": Files'
// section first (else last). MAC: how keys are written.
export function keyRows(all, filter = "", first = null, mac = window()?.platform === "macos", only = null) {
  const f = filter.trim().toLowerCase();
  // The key bar: the global key that opens a mod keys.json has a section for.
  const sections = new Set(all.map(k => k.section));
  const barKey = all.find(k => k.section === "global" && /^mod\.open:/.test(k.action) && sections.has(`mod:${k.action.slice(9)}`)) ?? null;
  const barMod = barKey ? barKey.action.slice(9) : null, bar = barKey ? writeKey(barKey.keys, mac) : "";
  const rows = new Map();
  for (const k of all) {
    let action = k.action, text = writeKey(k.keys, mac), where = "", what = null;
    if (barMod && k.section === `mod:${barMod}`) {
      if (!action.startsWith(`${barMod}.`)) continue;
      action = action.slice(barMod.length + 1);
      text = `${bar} ${writeKey(k.keys, mac)}`;
    } else if (k === barKey) what = "the key bar: then one of its keys";
    else if (k.action === "app.reset") what = "the escape hatch: back to Herdr's default screen";
    else if (k.section === "terminal") where = "in a terminal";
    else if (k.section.startsWith("layout:")) where = `in the ${k.section.slice(7)} layout`;
    else if (k.section.startsWith("mod:")) where = `in ${k.section.slice(4)}`;
    const group = what ? "Window" : GROUPS.find(([, test]) => test(action))[0];
    const id = `${group}|${action}|${where}`;
    const row = rows.get(id) ?? { group, keys: [], raw: [], what: what ?? label(action), where };
    row.keys.push(text);
    row.raw.push(k.keys);
    rows.set(id, row);
  }
  // A shifted sign that has its own spelling too (shift-, is <) is written once.
  for (const r of rows.values()) {
    const keep = r.raw.map((raw, i) => !(/^shift-[^a-z]$/.test(raw) && r.raw.some(o => o !== raw && !o.startsWith("shift-"))) ? i : -1)
      .filter(i => i >= 0);
    r.keys = keep.map(i => r.keys[i]);
  }
  // Files' own keys, written as the window writes keys (⌘ on a Mac, Super- on
  // Linux); the Linux-only spellings left out on a Mac, and on Linux the ones
  // that never reach Herdr there (MAC_ONLY: Omarchy keeps Super+Backspace);
  // each system's own (filekeys.js ON: ^c copies on Linux, goes back to the
  // terminal on a Mac).
  const here = k => mac ? !LINUX_ONLY.has(k) : !MAC_ONLY.has(k);
  const files = FILE_KEYS.map(x => ({ group: "Files",
    keys: [rowKeys(x, mac).filter(here).map(k => writeKey(k, mac)).join("  ")], what: x[2],
    where: "in Files (a click in it, ^b F or ^b h)", sub: x[3] }));
  // Rift's own, the same way (they follow Files' wherever they do the same).
  const rift = RIFT_KEYS.map(x => ({ group: "Rift",
    keys: [riftRowKeys(x, mac).filter(here).map(k => writeKey(k, mac)).join("  ")], what: x[2],
    where: "in Rift (a click in it, ^b d or ^b h)", sub: x[3] }));
  // comet-term's own prompt, completion, picker, and vi-mode keys.
  const cometTerm = COMET_TERM_KEYS.map(x => ({ group: "comet-term",
    keys: [x[0].map(k => writeKey(k, mac)).join("  ")], what: x[1],
    where: "in comet-term", sub: x[2] }));
  const all2 = [...rows.values(), ...files, ...rift, ...cometTerm];
  const extra = first === "rift" ? ["Rift", "Files", "comet-term"]
    : first === "comet-term" ? ["comet-term", "Files", "Rift"]
    : ["Files", "Rift", "comet-term"];
  const names = first === "files" || first === "rift" || first === "comet-term" ? [...extra, ...GROUPS.map(([n]) => n)]
    : [...GROUPS.map(([n]) => n), ...extra];
  const out = [];
  const ONLY = { files: "Files", rift: "Rift", "comet-term": "comet-term" };
  for (const name of only ? [ONLY[only] ?? only] : names) {
    const mine = all2.filter(r => r.group === name).map(r => ({ keys: r.keys.join("  "), what: r.what, where: r.where, sub: r.sub ?? null }))
      .filter(r => !f || r.keys.toLowerCase().includes(f) || r.what.toLowerCase().includes(f) || name.toLowerCase().includes(f)
        || (r.sub ?? "").toLowerCase().includes(f));
    if (mine.length) out.push({ name, rows: mine });
  }
  return out;
}

const ROW = 22 * U;
export class KeysView {
  constructor(cx) {
    this.first = props()?.first ?? null;
    this.only = props()?.only ?? null;
    this.at = props()?.at ?? 0;
    this.leaving = false;
    this.filter = "";
    this.cursor = -1;           // the lit row (an index into items()), -1 before the first
    this.cache = null;
    this.scroll = VirtualListScrollHandle.new();
    this.input = InputState.new({ placeholder: "Type to filter\u2026" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.cursor = this.nextRow(-1, 1);
      this.reveal();
      cx.notify();
    });
    this.input.focus();
    this.handle = cx.focus_handle();
    cx.timer.after(400, () => { if (!this.leaving) this.input.focus(); });
  }
  // The keyboard back (main.js keepKeys()): to the filter's field.
  takeKeys() { if (!this.leaving) this.input.focus(); }
  // The list's lines: each section's name, Files' kinds of key, the rows.
  items() {
    const all = keys(), n = all.length;
    if (this.cache?.filter === this.filter && this.cache.n === n) return this.cache.items;
    const items = [];
    for (const g of keyRows(all, this.filter, this.first, window()?.platform === "macos", this.only)) {
      items.push({ kind: "group", text: g.name, key: `g:${g.name}` });
      let sub = null;
      g.rows.forEach((r, i) => {
        if (r.sub && r.sub !== sub) { sub = r.sub; items.push({ kind: "sub", text: r.sub, key: `s:${g.name}:${r.sub}` }); }
        items.push({ kind: "row", ...r, key: `r:${g.name}:${i}` });
      });
    }
    this.cache = { filter: this.filter, n, items };
    return items;
  }
  // The row after (BY 1) or before (-1) I, skipping the names; I itself when none.
  nextRow(i, by) {
    const items = this.items();
    for (let j = i + by; j >= 0 && j < items.length; j += by) if (items[j].kind === "row") return j;
    return i >= 0 && i < items.length ? i : items.findIndex(x => x.kind === "row");
  }
  move(by) {
    if (this.cursor < 0) { this.cursor = this.nextRow(-1, 1); this.reveal(); return; }
    let i = this.cursor;
    for (let n = 0; n < Math.abs(by); n++) { const j = this.nextRow(i, Math.sign(by)); if (j === i) break; i = j; }
    this.cursor = i;
    this.reveal();
  }
  reveal() { if (this.cursor >= 0) try { this.scroll.scroll_to_item(this.cursor); } catch (_) { /* not laid out yet */ } }
  key(e, cx) {
    const k = e.key, ks = e.keystroke ?? k;
    if (k === "down" || ks === "ctrl-n") this.move(1);
    else if (k === "up" || ks === "ctrl-p") this.move(-1);
    else if (k === "pagedown") this.move(10);
    else if (k === "pageup") this.move(-10);
    else return;
    cx.stop_propagation();
    cx.notify();
  }
  // The ✕, or a newer list: the window goes. (Esc is Herdr's: it closes the
  // window, and close() runs.)
  leave() {
    this.leaving = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  close() {
    this.leaving = true;
    try { this.input?.release(); } catch (_) { /* gone */ }
    try { this.scroll?.release(); } catch (_) { /* gone */ }
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
  }
  item(it, i, t) {
    if (it.kind === "group") return div().id(`keys-${it.key}`).h(ROW).flex_none().px(10 * U).pb(3 * U).flex().items_end()
      .text_size(10 * U).font_semibold().text_color(t.dim).child(it.text.toUpperCase());
    if (it.kind === "sub") return div().id(`keys-${it.key}`).h(ROW).flex_none().px(10 * U).pb(3 * U).flex().items_end()
      .text_size(10 * U).text_color(AMBER).child(it.text);
    const lit = i === this.cursor;
    return h_flex().id(`keys-${it.key}`).w_full().h(ROW).flex_none().px(10 * U).gap(10 * U).items_center().rounded(2)
      .when(lit, el => el.bg(t.selected)).when(!lit, el => el.hover(st => st.bg(t.hover)))
      .child(div().w(170 * U).flex_none().truncate().text_size(11 * U).text_color(CYAN).child(it.keys))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).text_color(t.foreground).child(it.what))
      .when(Boolean(it.where), el => el.child(div().flex_none().text_size(10 * U).text_color(t.dim).child(it.where)));
  }
  render(cx) {
    const t = theme();
    if (this.at && shared(KEYS_TOP) !== this.at && !this.leaving) { this.leaving = true; cx.timer.after(0, () => this.leave()); }
    const items = this.items(), rowsN = items.filter(x => x.kind === "row").length;
    if (this.cursor >= items.length || (this.cursor >= 0 && items[this.cursor]?.kind !== "row")) this.cursor = this.nextRow(-1, 1);
    const close = hint(div().id("keys-close").size(24 * U).flex_none().flex().items_center().justify_center().rounded(3)
      .text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "keys-close", "Close the key list", "escape")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.leave(); })
      .child(svg("mods/pane/close.svg").size(14 * U));
    const head = h_flex().id("keys-head").h(40 * U).flex_none().px(16 * U).gap(10 * U).items_center().border_b(1).border_color(t.border)
      .child(svg("frame/settings/keyboard.svg").size(15 * U).flex_none().text_color(AMBER))
      .child(div().flex_none().text_size(13 * U).font_semibold().text_color(t.foreground)
        .child(this.only === "rift" ? "Rift's keys" : this.only === "files" ? "Files' keys" : this.only === "comet-term" ? "comet-term's keys" : "Keys"))
      .child(div().id("keys-field").flex_1().min_w(0).h(24 * U).px(8 * U).flex().items_center().rounded(3)
        .border(1).border_color(t.input).bg(t.background ?? t.chrome).cursor_text()
        .child(Input.new(this.input).h_full().text_size(11.5 * U).text_color(t.foreground)))
      .child(div().id("keys-count").flex_none().text_size(10.5 * U).text_color(t.dim).child(`${rowsN} ${rowsN === 1 ? "key" : "keys"}`))
      .child(close);
    const body = div().id("keys-body").flex_1().min_h(0).relative().py(4 * U)
      .child(items.length
        ? v_virtual_list("keys-list", items.length, ROW, i => items[i].key,
          range => items.slice(range.start, range.end).map((it, k) => this.item(it, range.start + k, t))).track_scroll(this.scroll).size_full()
        : div().id("keys-empty").px(12 * U).py(8 * U).text_size(11.5 * U).text_color(t.dim).child("No key matches that"));
    return v_flex().id("ram-keys").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(head)
      .child(body)
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["up down", "move"], ["escape", "close"], ["type", "to filter"]])));
  }
}
