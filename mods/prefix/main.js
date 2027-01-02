// tmux-style prefix (the Herdr TUI keymap from ~/.config/herdr/config.toml).
//
// keys.json binds ctrl-b to `mod.open:prefix` (the mod's name is NAME below; a copy
// under another name changes NAME and its keys). This opens as a transparent, frameless
// layer over the whole window and draws a key bar along its bottom edge, so the bar
// always sits at the bottom, full width.
//
// The second key is looked up in keys.json's "mod:prefix" section, so every prefix
// key shows in the keybinds screen and is edited in one place. Each action there is
// "prefix.<command>[:<first argument>]": Herdr hands it to nextCommand() below, the
// command runs, then the bar closes. Extras: "prefix.passthrough" types ctrl-b
// into the focused terminal, "prefix.worktree" opens the new-worktree dialog,
// "prefix.navigate" (^b w) is the Herdr TUI's navigate mode and "prefix.find"
// (^b r) finds a key by its words (both below). Comet, the space monitor, has
// no key here (the owner, Dec 10 2026: "remove all the keybinds for comet").
// Esc, any other key, or a click outside the bar closes it at once; a key runs once.
//
// Navigate mode (^b w): move round the window with single keys, each move shown at
// once. j or down the next space, k or up the one before, h or left the tab before,
// l or right the tab after (round the ends), and H J K L the pane that way (outside
// navigate mode ^b H J K L swap panes). Enter, or any other key, stays where you
// are; Esc goes back to the space, tab and pane it started on. The space it's on is
// shared as "navigate.space" ({ id, at }), so each layout's list (RAM, Traveler,
// Night City) marks it, and the bar says which space and tab it is.
//
// How keys arrive: a key keys.json binds here (w, j, k, x...) runs as that binding,
// so it reaches nextCommand() as its action and never reaches on_key_down (GPUI
// dispatches a bound key as an action instead of to the key handlers). Only
// unbound keys (Enter, the arrows, a typo) reach on_key_down. So in navigate mode
// an action stands for the key it's bound to: j is pane.go:down there.
//
// Finding a key (^b r): the bar turns into a line you type in. The keys it
// lists narrow as you type, by a fuzzy match (fzf's: the letters in order) on
// each key's words (its area and label, as the bar shows them; words apart
// match apart, in any order) or the key itself; the letters that matched are
// lit, ↑↓ or ^j ^k choose, Enter (or a click) runs the chosen one exactly as
// its key would, Esc closes. The line takes the keys RAM's search field does
// (keytext.js editLine(): paste, a word, clear to the start, on a Mac and on
// Linux). A key keys.json binds comes as its action here too, but while the
// line is open the bar's own layer claims it first (on_action: the innermost
// element that names an action handles it, before Herdr's window sends it to
// nextCommand()), so it's typed in the order it came with the keys
// on_key_down gets; one that reaches nextCommand() all the same is typed from
// there. Keys are written as keytext.js writes them (as RAM does).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, nextCommand, keys, commands, focused, panes, hc, theme, shared,
  setShared, spaces, terminals, exec, notify, window, settings } from "herdr";
import { writeKey, editLine } from "./keytext.js";

// This mod's folder name: its keys.json section is mod:<NAME>, its actions <NAME>.<command>,
// and the key that opens it mod.open:<NAME>. mods/ram/ui.js names it too (BAR).
const NAME = "prefix";
const SECTION = `mod:${NAME}`, ACTION = `${NAME}.`;
const NAV = "navigate.space";

function newWorktree() {
  const f = focused();
  if (!f?.space) return;
  openOverlay({
    mod: "worktree", kind: "dialog", width: 440, height: 260,
    props: { space: f.space, folder: f.cwd ?? panes().find((p) => p.focused)?.cwd, action: "new" },
  });
}

// ^b g outside RAM (RAM opens its own: ram.git): lazygit in a new tab at the
// repo of the terminal you're in, or the space's lazygit tab for that folder if
// one is open. The terminal labels itself with its folder (ram.lazygit=<folder>)
// so ^b g finds it again, and RAM knows it as lazygit's tab. Quitting lazygit
// closes its tab. A folder that isn't in a repo gets RAM's GIT dialog first (the
// ram mod, role git-init): what lazygit would ask there, as a menu.
const same = (a, b) => Boolean(a && b) && a.replace(/(.)\/+$/, "$1") === b.replace(/(.)\/+$/, "$1");
export const LAZY_ARGV = ["exec", "sh", "-c", 'hc label "$HC_TERMINAL_ID" "ram.lazygit=$PWD" >/dev/null 2>&1; exec lazygit'];
export async function lazygitHere() {
  const f = focused();
  const s = spaces().find((x) => x.id === f?.space) ?? spaces().find((x) => x.active);
  if (!s) return;
  const cwd = panes().find((p) => p.pane === f?.pane)?.cwd || f?.cwd || s.folder || "";
  // repo: true in one, false not in one, null when git couldn't be asked.
  let top = cwd, repo = null;
  if (cwd) {
    try {
      const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on: s.machine ?? null });
      repo = r.code === 0 && Boolean(r.stdout.trim());
      if (repo) top = r.stdout.trim();
    } catch (_) { /* a machine that can't be reached: that folder, and lazygit asks */ }
  }
  if (!top) {
    notify({ title: "Nowhere for lazygit", body: `${s.name} has no folder yet.`, level: "info", timeout: 4000 });
    return;
  }
  const tabs = new Set(s.tabs.map((t) => t.id));
  const open = panes().find((p) => {
    if (!tabs.has(p.tab) || !p.terminal) return false;
    const v = terminals().find((t) => t.address === p.terminal)?.labels?.["ram.lazygit"];
    return Boolean(v) && same(v === "1" ? p.cwd ?? "" : v, top);
  });
  if (open) { run("tab.select", { id: open.tab }); return; }
  if (repo === false) {
    openOverlay({ mod: "ram", kind: "dialog", width: 520, height: 340,
      props: { role: "git-init", space: s.id, name: s.name, folder: top, machine: s.machine ?? null } });
    return;
  }
  run("tab.new", { space: s.id, name: `lazygit ${top.replace(/\/+$/, "").split("/").pop()}`, folder: top, argv: LAZY_ARGV });
}

// ^b / outside RAM (RAM opens its own: ram.rg): RAM's search window (the ram
// mod, role search; mods/ram/search.js, whose openSearch() does the same in
// RAM) over the window, for the terminal you're in: its folder, and its repo's
// top when it's in one. What you pick goes to that terminal's prompt.
export async function searchHere() {
  const f = focused();
  const s = spaces().find((x) => x.id === f?.space) ?? spaces().find((x) => x.active);
  if (!s) return;
  const term = f?.terminal ?? null;
  const folder = (term && (panes().find((p) => p.pane === f?.pane)?.cwd || f?.cwd)) || s.folder || "";
  if (!folder) {
    notify({ title: "Nowhere to search", body: `${s.name} has no folder yet.`, level: "info", timeout: 4000 });
    return;
  }
  let repo = null;
  try {
    const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on: s.machine ?? null });
    if (r.code === 0 && r.stdout.trim()) repo = r.stdout.trim();
  } catch (_) { /* a machine that can't be reached: the folder */ }
  const at = Date.now();
  setShared("ram.search.top", at);
  openOverlay({ mod: "ram", kind: "dialog", width: 0.9, height: 0.86,
    props: { role: "search", at, space: s.id, name: s.name, machine: s.machine ?? null,
      target: term ? { pane: f.pane ?? null, terminal: term } : null, folder, repo } });
}

// "pane.split:right" -> run("pane.split", { direction: "right" }); the value fills
// the command's first argument, as in keys.json. Digits become numbers (indexes).
// In RAM a space shows at its BP (its work tab, shared "ram.bp"), as clicking
// it does: navigate mode and ^b ( ) go there. Elsewhere, the space as it is.
export function showSpace(s) {
  if (!s) return null;
  const bp = shared("layout") === "ram" ? shared("ram.bp")?.[s.id] : null;
  const tab = bp && s.tabs.find((t) => t.id === bp);
  if (tab) run("tab.select", { id: tab.id }); else run("space.select", { id: s.id });
  return tab?.id ?? s.tabs.find((t) => t.active)?.id ?? null;
}

// The space you're in, and the tab it shows.
function here() {
  const f = focused(), list = spaces();
  const s = list.find((x) => x.id === f?.space) ?? list.find((x) => x.active);
  return { list, s, tab: s?.tabs.find((t) => t.id === f?.tab) ?? s?.tabs.find((t) => t.active) };
}

// ^b < >: the tab one place left or right in its space; ^b { }: the space one
// place earlier or later (Herdr keeps a space among its machine's).
function shiftTab(by) {
  const { s, tab } = here();
  const i = s?.tabs.findIndex((t) => t.id === tab?.id) ?? -1, to = i + by;
  if (i < 0 || to < 0 || to >= s.tabs.length) return;
  run("tab.move", { id: tab.id, index: to + 1 });
}
function shiftSpace(by) {
  const { list, s } = here();
  const i = list.findIndex((x) => x.id === s?.id), to = i + by;
  if (i < 0 || to < 0 || to >= list.length) return;
  run("space.move", { id: s.id, index: to + 1 });
}

// New tabs at the end in CATALYST (RAM's settings: "New tabs: at the end |
// after this tab"; the owner, Dec 11 2026): Herdr puts a tab it shows right
// after the one its space shows, so ^b c and ^b C there say first which
// space a tab is coming to and the tabs it has (shared ram.newtab.wait, as
// mods/ram/ui.js newTabWait() writes it: { [space id]: { tabs, at, ms } }),
// and RAM's strip moves the new one to the end once Herdr has made it. The
// New menu's wait lasts while the menu can be open (you may pick nothing).
const NEW_TABS = "ram.newtabs", NEW_TAB_WAIT = "ram.newtab.wait", NEW_TAB_MS = 10000, NEW_MENU_MS = 120000;
function newTabWait(s, ms, select = false) {
  if (!s || shared("layout") !== "ram" || shared(NEW_TABS) === "after") return false;
  const now = shared(NEW_TAB_WAIT);
  setShared(NEW_TAB_WAIT, { ...(now && typeof now === "object" ? now : {}),
    [s.id]: { tabs: s.tabs.map((t) => t.id), at: Date.now(), ms, ...(select ? { select: true } : {}) } });
  return true;
}

// ^b C: the menu of what to start in a new tab (a terminal or an agent), as
// the + after the tabs opens it.
function newMenu() {
  const { s } = here();
  if (s && !s.active) run("space.select", { id: s.id });
  newTabWait(s, NEW_MENU_MS);
  openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 });
}

// Comet, the space monitor, is a layout of its own, opened from RAM's strip
// (its comet icon; its ^b M went with the owner's "remove all the keybinds
// for comet", Dec 10 2026). Its ← CATALYST button goes back to the layout
// shared comet.back names. ^b Space, which shows the next layout, keeps the
// one it leaves there (shared("layout") is the shown one's name), so comet
// reached that way goes back to it.
export const MONITOR = "comet", MONITOR_BACK = "comet.back";
// The bar closing over the monitor (the shown layout is comet) gives the
// monitor the keyboard back: shared comet.kb, { at } (comet's contract: the
// monitor takes it back on an at newer than the last it saw; a plain
// number it ignores). close() sets it when no key ran, as RAM_KB below:
// after one, what the key opened has the keyboard (part L-RAM5: ^b s over
// the monitor, the monitor took it from Herdr's settings, and Esc no longer
// closed them). A key that opens nothing (QUIET) counts as none. And only
// when nothing is left open over the monitor (part L-RAM7: overlaysLeft()),
// or when the top one left is comet's own settings window (COMET_WINDOW).
export const MONITOR_KB = "comet.kb";
// Comet's settings window: a dialog of comet's mod, so "comet" in Herdr's
// status (comet's only overlay: its settings.js openSettings()). Herdr hands
// its frame the keyboard as the bar goes, so its keys went nowhere after ^b
// then Esc; it takes the keyboard back on a newer MONITOR_KB, and comet's
// monitor takes nothing while one is open (comet's part SHOW-M5:
// settings.js keepKeys(), main.js claim()), so the stamp goes then too
// (part L-RAM9). (With comet before SHOW-M5 the monitor took the keyboard
// from under the window, and Esc no longer closed it: the two go together.)
const COMET_WINDOW = "comet";
// The bar closing over one of RAM's dialogs gives the dialog the keyboard
// back the same way. Herdr hands it to the top dialog's frame, not to what
// the dialog's mod holds (v0.1.21 window.rs restore_focus(): `dialog.focus`),
// so after ^b then Esc the dialog's own keys went nowhere (the Linux PC, Dec
// 12 2026: the usage window's j and RAM's settings' l did nothing). close()
// says when, as the side column says it took the keys (RAM's KB_TOOK, ui.js:
// { at, n }, n this bar's own count, "bar<n>"), and the newest of RAM's
// dialogs open takes the keyboard back (main.js keepKeys()). Only when no key
// ran (Esc, a click outside, a typo): a key's command runs before the bar
// closes, and what it opened has the keyboard by then (Herdr's palette, a
// rename prompt, the New menu, another of RAM's dialogs); the dialog under it
// taking it back left that deaf (part L-RAM4: ^b : over CATALYST's settings,
// the typing went to the settings). And only when the top one left is RAM's
// (part L-RAM7: overlaysLeft()).
export const RAM_KB = "ram.kb.took";
const COMET_TERM_ACTIVE = "comet.term.active";
const COMET_TERM_BAR = "comet.term.bar";
const MATRIX_OPEN = "matrix.open";
const MATRIX_BAR = "matrix.bar";
// Keys that only move, show or size what's under the bar count as no key run
// (part L-RAM6): no overlay opens, so Herdr leaves the keyboard with the top
// dialog's frame (in comet's layout, the window), and the bar's close hands it
// back as after Esc (^b n over CATALYST's settings: their keys went nowhere
// until ^b, Esc; ^b + while typing in the monitor's search: the letters went
// nowhere). Any other key may have opened something that holds it by then
// (RAN). A command missing here keeps the keyboard where Herdr put it.
const QUIET = new Set(["tab.next", "tab.prev", "tab.select", "tab.left", "tab.right", "space.next", "space.prev",
  "space.earlier", "space.later", "pane.go", "pane.swap", "pane.zoom", "agent.next", "agent.prev", "layout.toggle",
  "app.zoom_in", "app.zoom_out", "app.zoom_reset", "passthrough"]);
// Herdr's own popups and dialogs a key opens: its palette, a rename prompt,
// its settings (part L-RAM6), its "Close space?" and, outside RAM, its keys
// list (app.help, finish(); part L-RAM7: the question focuses itself only as
// it opens, so its Enter did nothing until it was clicked, and the list's
// filter is the palette's). Each focuses its own field as it opens, but the
// bar going in the same moment gave the new one's frame the keyboard: Herdr's
// restore_focus() asks whether the top dialog holds it by the frame last
// drawn, which didn't have the new one yet (v0.1.21 window.rs:1947-1973), so
// letters typed before the palette and the prompts focus their field again,
// 0.6 s on, went nowhere. So the bar stays until the keyboard has left it for
// the new one and a frame has drawn that (render(): its timer 0 runs after
// the frame's paint), and Herdr then leaves the keyboard in the field. (The
// bar going first instead would hand it to a mod block that had it, RAM's
// side column or a comet pane, as Herdr's "focus", taking it from the new one.)
const HERDR_OPENS = new Set(["app.palette", "tab.rename", "space.rename", "app.settings", "space.close"]);
// The longest the bar waits for that; then it goes, as it did before.
const OPENS_WAIT_MS = 400;
// ^b x and ^b X (pane.close and tab.close, the shown ones) on the last pane or
// tab of the shown space close the space, and Herdr asks "Close space?" first
// (v0.1.21 window.rs: pane.close on a tab's only pane closes the tab,
// tab.close on a space's only tab the space, and space.close asks a person
// first), so the bar waits for it as after ^b D (part L-RAM8; elsewhere they
// ask nothing, and the bar goes at once). With a terminal block of the
// layout focused (focused(): pane null), Herdr refuses ^b x ("a terminal
// layout block is focused, not a pane": window.rs run_as()) and asks nothing
// either (part L-RAM9).
function closesSpace(c) {
  if (c !== "pane.close" && c !== "tab.close") return false;
  const { tab } = here();
  const hasPane = Boolean(focused()?.pane || (shared(COMET_TERM_ACTIVE) === true && tab && panes().some((p) => p.tab === tab.id)));
  if (c === "pane.close" && !hasPane) return false;
  const tabs = spaces().find((x) => x.active)?.tabs ?? [];
  return tabs.length === 1 && (c === "tab.close" || panes().filter((p) => p.tab === tabs[0].id).length === 1);
}
// What's left open as the bar goes, part L-RAM7 (the last review's issue 1):
// RAM_KB and MONITOR_KB were built for the bar over one of RAM's dialogs or
// over the monitor, but one of Herdr's own can lie between (^b s over
// CATALYST's settings, then ^b +: Herdr's settings on top, CATALYST's under
// them took the keyboard and Down, Enter turned their options on and off
// unseen; in comet's layout ^b s, ^b +: Esc went to the monitor and Herdr's
// settings stayed open). No mod API lists overlays, so as it closes with no
// key run (or QUIET's) the bar asks Herdr's status once (one herdr-app
// process; its `overlays`: each one's mod, bottom to top, window.rs status)
// and writes RAM_KB only when the top one left is RAM's ("ram") or none is,
// MONITOR_KB only when none is (the monitor takes the keyboard from under
// any other) or the top one is comet's settings window (COMET_WINDOW: part
// L-RAM9, with comet's SHOW-M5). Toasts never
// hold the keyboard (Herdr's own, the layout's: ram.json's ram-toast; RAM's
// notice, a card's whole text, is a dialog of its own mod, ram-notice, so it
// counts as on top: part L-RAM8), nor do Herdr's own windows (What's new,
// Welcome, Feedback: kind "window", drawn under every dialog and popup,
// their frame never focused, and restore_focus() never hands one the
// keyboard: v0.1.21 window.rs render_overlays(), open_overlay(),
// restore_focus(); part L-RAM8). A "prefix" listed is another bar, on
// top: Herdr took the closing one out of its list before close()
// (remove_overlay(); part L-RAM8). Not known in time
// (no answer, a wrong one, or none within STATUS_WAIT_MS: Herdr keeps a
// closing copy 250 ms, remove_copy()), both as before.
const TOASTS = new Set(["toast", "ram-toast", "frame-whatsnew", "frame-welcome", "frame-feedback"]);
const STATUS_WAIT_MS = 150;
// The overlays open, bottom to top, toasts and Herdr's windows left out; null: not known.
async function overlaysLeft() {
  try {
    const r = await exec("herdr-app", ["status"], { timeout: STATUS_WAIT_MS });
    const list = JSON.parse(r.stdout)?.overlays;
    return Array.isArray(list) ? list.filter((m) => !TOASTS.has(m)) : null;
  } catch (_e) {
    return null;
  }
}
// Every bar's closes (RAM_KB's n) and opens (close(): a bar opened while
// Herdr answered), module scope: every copy's (part L-RAM8).
let barCloses = 0, barOpens = 0;
function keepBack() {
  const shown = shared("layout");
  if (typeof shown === "string" && shown && shown !== MONITOR) setShared(MONITOR_BACK, shown);
}

function runCommand(text) {
  const at = text.indexOf(":");
  const name = at < 0 ? text : text.slice(0, at);
  if (name === "tab.left" || name === "tab.right") return shiftTab(name === "tab.left" ? -1 : 1);
  if (name === "space.earlier" || name === "space.later") return shiftSpace(name === "space.earlier" ? -1 : 1);
  if (name === "newmenu") return newMenu();
  // (Herdr's tab.new with no space: in the shown one. At the end, ^b c's
  // tab is made unseen, focus: false, which Herdr puts last, and RAM's strip
  // shows it (select): it never shows for a frame after this tab first.)
  if (name === "tab.new" && at < 0 && newTabWait(spaces().find((x) => x.active), NEW_TAB_MS, true)) return run("tab.new", { focus: false });
  if (name === "tab.new") newTabWait(spaces().find((x) => x.active), NEW_TAB_MS);
  if ((name === "space.next" || name === "space.prev") && shared("layout") === "ram") {
    const { list, s } = here();
    const i = list.findIndex((x) => x.id === s?.id), n = list.length;
    if (n) showSpace(list[(((i + (name === "space.next" ? 1 : -1)) % n) + n) % n]);
    return;
  }
  if (name === "passthrough") {
    const { tab } = here();
    const term = focused()?.terminal ?? (tab ? panes().find((p) => p.tab === tab.id)?.terminal : null);
    if (term) hc(["keys", term, "ctrl+b"]).catch(() => {});
    return;
  }
  if (name === "pane.close" && !focused()?.pane && shared(COMET_TERM_ACTIVE) === true) {
    const { tab } = here();
    const pane = tab ? panes().find((p) => p.tab === tab.id)?.pane : null;
    if (pane) return run("pane.close", { pane });
  }
  if (name === "worktree") return newWorktree();
  if (name === "lazygit") return shared("layout") === "ram" ? run("ram.git", {}) : lazygitHere();
  if (name === "rg") return shared("layout") === "ram" ? run("ram.rg", {}) : searchHere();
  // In RAM the key list is RAM's own (it has Files' keys too, which keys.json
  // doesn't know); elsewhere Herdr's.
  if (name === "app.help" && shared("layout") === "ram") return run("ram.keys", {});
  if (name === "pane.split") {
    const { tab } = here();
    try {
      const mOpen = shared(MATRIX_OPEN);
      if (mOpen && typeof mOpen === "object" && (!mOpen.tab || !tab?.id || mOpen.tab === tab.id)) {
        setShared(MATRIX_OPEN, null);
        setShared(MATRIX_BAR, null);
        const prevSync = Number(shared("matrix.vis.sync") || 0);
        setShared("matrix.vis.sync", Math.max(Date.now(), prevSync + 1));
        run("layout.hide", { id: "ram-matrix" });
      }
    } catch (_) {}
    if (!focused()?.pane) {
      const pane = tab ? panes().find((p) => p.tab === tab.id)?.pane : null;
      if (pane) {
        try {
          run("layout.hide", { id: "ram-comet-blocks" });
          run("layout.show", { id: "ram-terminals" });
          run("layout.resize", { id: "ram-terminals", weight: 2 });
        } catch (_) {}
        run("pane.split", { direction: at < 0 ? "right" : text.slice(at + 1), pane });
        return;
      }
    }
  }
  if (name === "layout.switch") keepBack();
  if (at < 0) return run(name, {});
  const value = text.slice(at + 1);
  const first = commands().find((c) => c.name === name)?.args?.[0]?.name;
  if (!first) return run(name, {});
  run(name, { [first]: /^\d+$/.test(value) ? Number(value) : value });
}

// The prefix action bound to a pressed key, or undefined. Shifted punctuation can
// arrive as "shift-9" or "(", so the typed character is tried too.
function boundAction(e) {
  const map = new Map();
  for (const k of keys()) {
    if (k.section === SECTION && k.action.startsWith(ACTION)) map.set(k.keys, k.action.slice(ACTION.length));
  }
  return map.get(e.keystroke) ?? (e.key_char ? map.get(e.key_char) : undefined);
}

// The keys keys.json binds to a prefix action: "pane.go:down" -> ["j"].
function keysFor(action) {
  return keys().filter((k) => k.section === SECTION && k.action === `${ACTION}${action}`).map((k) => k.keys);
}

// ---------------------------------------------------------------- the hints

// Areas in the order they're shown.
const AREAS = [
  ["tabs", /^(tab\.|newmenu$)/],
  ["spaces", /^(space\.|worktree$|navigate$|mod\.open:picker$)/],
  ["panes", /^pane\./],
  ["agents", /^agent\./],
  ["git", /^lazygit$/],
  ["search", /^rg$/],
  ["CATALYST", /^ram\./],
  ["app", /./],
];
// Labels for known actions; this order is also the order hints appear in.
const LABELS = {
  "tab.select": "go to", "tab.new": "new", "newmenu": "new\u2026", "tab.next": "next", "tab.prev": "prev",
  "tab.left": "move \u2190", "tab.right": "move \u2192", "tab.rename": "rename", "tab.close": "close tab",
  "navigate": "navigate", "space.new": "new", "space.next": "next", "space.prev": "prev",
  "space.earlier": "move \u2191", "space.later": "move \u2193", "space.rename": "rename",
  "space.close": "close space", "worktree": "new worktree", "mod.open:picker": "picker",
  "pane.go": "focus", "pane.swap": "swap", "pane.split:right": "split right",
  "pane.split:down": "split down", "pane.close": "close pane", "pane.zoom": "zoom",
  "agent.next": "next", "agent.prev": "prev", "lazygit": "lazygit", "rg": "search",
  "ram.meta": "SP\u25b8", "ram.space": "BP\u25b8", "ram.follow": "follow",
  "ram.bp": "BP here", "ram.peek": "sticks", "ram.changes": "rift", "ram.settings": "settings", "ram.credits": "credits",
  "ram.files": "files", "ram.stack": "stack", "ram.clip": "clipboard", "ram.usage": "usage", "ram.term": "classic terminal",
  "app.palette": "palette", "app.help": "all keys", "find": "find a key", "app.settings": "settings",
  "layout.toggle:sidebar": "sidebar", "layout.switch": "layout", "app.zoom_in": "bigger",
  "app.zoom_out": "smaller", "app.zoom_reset": "normal size", "passthrough": "send ^b",
};
const ORDER = Object.keys(LABELS);
const rank = (id) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
// These merge into one hint: "h j k l  focus", "1…9  go to".
const MERGED = new Set(["pane.go", "pane.swap", "tab.select"]);
// How the bar writes a key: as RAM writes keys (keytext.js), short as the
// user asked: ctrl-b is ^b, shift-t T.
const keyOn = (k, mac) => writeKey(k, mac);
const isMac = () => window()?.platform === "macos";

// One spelling per key, as keys.json spells it: "(" wins over "shift-9", the
// shortest plain one over the others; else the first (shift-t, written T).
function shown(spellings) {
  const plain = spellings.filter((k) => !k.startsWith("shift-"));
  if (plain.length) return [...plain].sort((a, b) => a.length - b.length)[0];
  return spellings[0];
}

// The prefix actions the bar lists now, each with its spellings, in keys()
// order: RAM's only while RAM shows, its P (the sticks) only in its SP view.
function listed() {
  const byAction = new Map(); // action -> spellings, in keys() order
  for (const k of keys()) {
    if (k.section !== SECTION || !k.action.startsWith(ACTION)) continue;
    const action = k.action.slice(ACTION.length);
    if (action.startsWith("ram.") && shared("layout") !== "ram") continue;
    if (action === "ram.peek" && shared("ram.zoom") !== "meta") continue;
    byAction.set(action, [...(byAction.get(action) ?? []), k.keys]);
  }
  return byAction;
}
// The area an action's hint is in (AREAS: by its merged id).
const areaOf = (id) => AREAS.find(([, re]) => re.test(id))[0];
const mergedId = (action) => { const base = action.split(":")[0]; return MERGED.has(base) ? base : action; };

function hints() {
  const items = new Map(); // label key -> { keys: [], label }
  for (const [action, spellings] of listed()) {
    const id = mergedId(action);
    const item = items.get(id) ?? { id, keys: [], label: LABELS[id] ?? action.replace(/[._:]/g, " ") };
    item.keys.push(shown(spellings));
    items.set(id, item);
  }
  const all = [...items.values()].sort((a, b) => rank(a.id) - rank(b.id));
  for (const it of all) {
    if (it.id === "tab.select" && it.keys.length > 2) it.keys = [`${it.keys[0]}…${it.keys[it.keys.length - 1]}`];
  }
  const used = new Set();
  return AREAS.map(([area, re]) => {
    const rows = all.filter((it) => !used.has(it) && re.test(it.id) && (used.add(it) || true));
    return [area, rows];
  }).filter(([, rows]) => rows.length);
}

// ---------------------------------------------------------------- finding a key (^b r)

// The finder's rows at once (the rest scroll), a row's height, and its key's
// and its area's widths (px).
export const FIND_ROWS = 10, FIND_ROW = 22;
const FIND_KEY_W = 60, FIND_AREA_W = 64;
// What a merged key's argument is in words: h is "focus left".
const ARG_WORDS = { left: "left", right: "right", up: "up", down: "down" };

// Every key the bar lists (but ^b r itself), a row each, in the bar's order
// (by area, then label; h j k l are four rows), the nine "go to" keys last in
// their area (first, they'd fill the line's whole list): { action, spellings,
// key (as the bar writes it), words (its label: a merged key's with its
// argument), area }.
export function findRows(mac = isMac()) {
  const rows = [];
  for (const [action, spellings] of listed()) {
    if (action === "find") continue;
    const id = mergedId(action), arg = action.includes(":") ? action.slice(action.indexOf(":") + 1) : "";
    const words = MERGED.has(id) ? `${LABELS[id]} ${ARG_WORDS[arg] ?? arg}` : LABELS[action] ?? action.replace(/[._:]/g, " ");
    const area = areaOf(id);
    rows.push({ action, spellings, key: keyOn(shown(spellings), mac), words, area, order: rows.length,
      rank: AREAS.findIndex(([a]) => a === area) * 1000 + rank(id) + (id === "tab.select" ? ORDER.length : 0) });
  }
  return rows.sort((a, b) => a.rank - b.rank || a.order - b.order);
}

// Where the letters of TERM fall in TEXT, fzf's way: in order, in the
// shortest stretch that holds them (from the first whole match, back from its
// end); smart case: a capital in TERM makes it exact. Null when they aren't
// all there, else { at: each letter's place, score }: letters next to each
// other, at a word's start and early count more.
export function fuzzy(term, text) {
  const exact = /\p{Lu}/u.test(term), s = exact ? text : text.toLowerCase(), w = [...(exact ? term : term.toLowerCase())];
  if (!w.length) return { at: [], score: 0 };
  let i = 0, end = -1;
  for (const c of w) { const j = s.indexOf(c, i); if (j < 0) return null; end = j; i = j + c.length; }
  let k = w.length - 1, start = end;
  for (let j = end; j >= 0 && k >= 0; j--) if (s.startsWith(w[k], j)) { start = j; k--; }
  const at = [];
  for (let n = 0, p = start; n < w.length; n++) { const j = s.indexOf(w[n], p); at.push(j); p = j + w[n].length; }
  let score = 0;
  at.forEach((j, n) => {
    score += 1;
    if (j === 0 || /[\s._:/-]/.test(s[j - 1])) score += 3;
    if (n && at[n - 1] + w[n - 1].length === j) score += 2;
  });
  return { at, score: score - (at[at.length - 1] - at[0] + 1 - w.length) * 0.1 - at[0] * 0.01 };
}

// The rows that QUERY finds, best first: each of its words (spaces part them)
// matches the row's words and area (fuzzy()); the query as the bar writes a
// key (v, T, ^b, <, Space) puts that key's row first. A query that is only
// a key's spelling in keys.json ("space", "shift-c") finds that key too, but
// after the rows whose words have it: "space" is what the spaces' keys do.
// An empty query: every row, in the bar's order. Each: { row, lit (the
// places lit in "words area"), keyLit }.
export function findMatches(rows, query) {
  const q = query.trim(), terms = q.split(/\s+/).filter(Boolean);
  if (!terms.length) return rows.map((row) => ({ row, lit: new Set(), keyLit: false, score: 0, tier: 1 }));
  const out = [];
  for (const row of rows) {
    const text = `${row.words} ${row.area}`, keyLit = row.key === q || row.spellings.includes(q);
    let score = 0;
    const lit = new Set();
    let all = true;
    for (const term of terms) {
      const m = fuzzy(term, text);
      if (!m) { all = false; break; }
      score += m.score;
      const w = [...term];
      m.at.forEach((j, n) => { for (let x = 0; x < w[n].length; x++) lit.add(j + x); });
    }
    // First the key as written (or spelled, its words matching too), then
    // the rows its words find, then a key only spelled so.
    const tier = keyLit && (row.key === q || all) ? 0 : all ? 1 : 2;
    if (all || keyLit) out.push({ row, lit: all ? lit : new Set(), keyLit, score: all ? score : 0, tier });
  }
  return out.sort((a, b) => a.tier - b.tier || b.score - a.score || a.row.rank - b.row.rank || a.row.order - b.row.order);
}

// The key a bound action stands for, as a key event the line takes: of its
// spellings the one character ("<" before "shift-,"), else a shifted letter
// (its capital), else space; else the first, which types nothing (ctrl-b).
export function typedEvent(spellings) {
  const one = spellings.find((k) => [...k].length === 1);
  if (one) return { key: one, keystroke: one, key_char: one, modifiers: {} };
  const cap = spellings.find((k) => /^shift-[a-z]$/.test(k));
  if (cap) return { key: cap.slice(6), keystroke: cap, key_char: cap.slice(6).toUpperCase(), modifiers: { shift: true } };
  if (spellings.includes("space")) return { key: "space", keystroke: "space", key_char: " ", modifiers: {} };
  const k = spellings[0] ?? "", held = k.split("-").slice(0, -1);
  return { key: k.split("-").pop(), keystroke: k,
    modifiers: { control: held.includes("ctrl"), alt: held.includes("alt"), shift: held.includes("shift"), platform: held.includes("cmd") } };
}

export default class Prefix extends View {
  init(_props, cx) {
    ++barOpens;
    this.handle = cx.focus_handle();
    this.handle.focus();
    // (Not once a key opened one of Herdr's over it: HERDR_OPENS, LEAVING. Kept
    // for close(), which cancels it.)
    this.refocus = cx.timer.after(50, () => { if (!this.leaving) this.handle.focus(); });
    this.done = false;
    // When a key that opens one of Herdr's ran (finish()); and whether the bar
    // has gone after it (goAfterOpen()).
    this.leaving = 0;
    this.leftOpen = false;
    // A key ran that may have opened something (finish(): any but QUIET's): the
    // bar's close then leaves RAM's dialogs and comet's monitor be (RAM_KB,
    // MONITOR_KB).
    this.ran = false;
    this.nav = null;
    const sideFocused = Boolean(shared("ram.files.bar") || shared("ram.rift.bar") || shared("ram.side.kb"));
    this.fromComet = Boolean(shared(COMET_TERM_BAR) || (shared(COMET_TERM_ACTIVE) === true && !sideFocused));
    this.fromMatrix = Boolean(shared(MATRIX_BAR));
    this.originTab = here().tab?.id ?? null;
    this.focusComet = false;
    this.focusMatrix = false;
    this.switchedTarget = false;
    this.usedNav = false;
    this.navLeft = false;
    this.navBacked = false;
    // The finder's line while ^b r has it open: { q, at (the cursor), pick (the
    // chosen row), top (the first row shown), wheel }; else null.
    this.finding = null;
    // Opened to find a key (RAM's Keys button, a ⇧-click, opens the bar as
    // its mod.json opens it, with props { find: true }: mod.open takes no
    // props): it opens with its line, as ^b r leaves it.
    if (props()?.find === true) this.startFind();
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (typeof c !== "string") break;
        if (c === "focus") { this.handle.focus(); continue; }
        this.dispatch(c, cx);
        if (!this.done) cx.notify();
      }
    });
  }

  // A prefix key's action (see "How keys arrive" above). In navigate mode it
  // stands for the key it's bound to, and in the finder for what it types.
  dispatch(c, cx) {
    if (c === "cancel") { this.cancel(); return; }
    if (c === "stay") { this.stay(); return; }
    if (this.finding) this.findKey(typedEvent(keysFor(c)), cx);
    else if (this.nav) this.navKey(keysFor(c));
    else if (c === "navigate") this.startNav();
    else if (c === "find") this.startFind();
    else this.finish(c, cx);
  }

  // The one way a key runs: once per bar, then the bar is gone. lazygit and
  // search outside RAM first ask git where the repo is, and the bar stays up for
  // that moment (once it closes, its tasks stop). The command runs before the
  // bar closes, as RAM's right-click menu does it: closing first would hand the
  // keyboard back to a mod block that had it (RAM's side column) before a move
  // away from it ran, and that block would take it back after the move (^b l
  // needed two presses from Files, ^b n left the keys in Files). It closes even
  // when the command throws (Herdr refuses one whose arguments are wrong, such
  // as a pane given as a number): left open, the bar would cover the window and
  // take every key and click until Esc. A key that opens one of Herdr's own
  // (HERDR_OPENS, or ^b x and ^b X closing a space: closesSpace()) keeps it up
  // until that has the keyboard and is drawn.
  finish(c, cx) {
    if (this.done) return;
    this.done = true;
    const base = String(c).split(":")[0];
    this.ran = !QUIET.has(base);
    if (c === "pane.go:left") {
      this.fromComet = false;
      this.fromMatrix = false;
    } else if (c === "pane.go:right") {
      const mOpen = shared(MATRIX_OPEN);
      const curTab = here().tab?.id ?? null;
      if (mOpen && typeof mOpen === "object" && (!mOpen.tab || !curTab || mOpen.tab === curTab)) {
        this.focusMatrix = true;
      } else if (shared(COMET_TERM_ACTIVE) === true) {
        this.focusComet = true;
      }
    } else if (base === "tab.next" || base === "tab.prev" || base === "tab.select"
        || base === "space.next" || base === "space.prev" || base === "agent.next" || base === "agent.prev") {
      this.switchedTarget = true;
    }
    if ((c === "lazygit" || c === "rg") && shared("layout") !== "ram" && cx) {
      cx.spawn(async () => {
        try { await (c === "rg" ? searchHere() : lazygitHere()); } finally { this.hide(); }
      });
      return;
    }
    const name = String(c).split(":")[0];
    if ((HERDR_OPENS.has(name) || (name === "app.help" && shared("layout") !== "ram") || closesSpace(c)) && cx) {
      this.leaving = Date.now();
      try { runCommand(c); } catch (e) { this.hide(); throw e; }
      cx.timer.after(OPENS_WAIT_MS, () => this.goAfterOpen());
      cx.notify();
      return;
    }
    try { runCommand(c); } finally { this.hide(); }
  }

  // Once, after HERDR_OPENS' key: from render() or at OPENS_WAIT_MS.
  goAfterOpen() {
    if (this.leftOpen) return;
    this.leftOpen = true;
    this.hide();
  }

  // ---------------------------------------------------------------- navigate mode

  // It starts on the space, tab and pane you're in: where Esc goes back to.
  startNav() {
    if (this.done || this.nav) return;
    const list = spaces();
    if (!list.length) { this.cancel(); return; }
    const f = focused();
    const here = list.find((s) => s.id === f?.space) ?? list.find((s) => s.active) ?? list[0];
    const tab = here.tabs.find((t) => t.id === f?.tab) ?? here.tabs.find((t) => t.active) ?? null;
    this.origin = { space: here.id, tab: tab?.id ?? null, pane: f?.pane ?? null };
    this.moved = false;
    this.usedNav = true;
    this.navLeft = false;
    this.navBacked = false;
    this.navTab = tab?.id ?? null;
    this.pointAt(here.id);
  }

  pointAt(id) {
    this.nav = id;
    setShared(NAV, { id, at: Date.now() });
  }

  // One key in navigate mode, by its spellings (see the top of this file). The
  // pane keys are H J K L as keys.json spells them (shift-h) or as typed (H).
  navKey(spellings) {
    const is = (...ks) => spellings.some((k) => ks.includes(k));
    const pane = [["shift-h", "H", "left"], ["shift-j", "J", "down"], ["shift-k", "K", "up"], ["shift-l", "L", "right"]]
      .find(([a, b]) => is(a, b));
    if (is("j", "down")) this.moveNav(1);
    else if (is("k", "up")) this.moveNav(-1);
    else if (is("h", "left")) this.moveTab(-1);
    else if (is("l", "right")) this.moveTab(1);
    else if (pane) {
      this.moved = true;
      if (pane[2] === "left") this.navLeft = true;
      else if (pane[2] === "right") this.navLeft = false;
      run("pane.go", { direction: pane[2] });
    }
    else if (is("escape")) this.back();
    else this.stay();
  }

  // BY spaces on, round the ends (from the shown one if its space has gone), and
  // show it (in RAM at its BP, showSpace()). Its tabs start from the one it shows.
  moveNav(by) {
    const list = spaces();
    if (!list.length) return;
    let i = list.findIndex((s) => s.id === this.nav);
    if (i < 0) i = Math.max(0, list.findIndex((s) => s.active));
    const next = list[(((i + by) % list.length) + list.length) % list.length];
    this.pointAt(next.id);
    this.moved = true;
    this.navLeft = false;
    this.navTab = showSpace(next);
  }

  // BY tabs on in the space it's on, round the ends, skipping settled tabs (as
  // tab.next does), and show it.
  moveTab(by) {
    const s = spaces().find((x) => x.id === this.nav);
    const tabs = (s?.tabs ?? []).filter((t) => !t.settled);
    if (!tabs.length) return;
    let i = tabs.findIndex((t) => t.id === this.navTab);
    if (i < 0) i = Math.max(0, tabs.findIndex((t) => t.active));
    const next = tabs[(((i + by) % tabs.length) + tabs.length) % tabs.length];
    this.navTab = next.id;
    this.moved = true;
    this.navLeft = false;
    run("tab.select", { id: next.id });
  }

  // Enter (or any other key, or a click outside the bar): stay where you are.
  stay() {
    this.endNav();
    if (this.done) return;
    this.done = true;
    this.hide();
  }

  // Esc: back to the space, tab and pane it started on (those still there),
  // when it moved at all.
  back() {
    const o = this.origin, moved = this.moved;
    this.navBacked = true;
    this.endNav();
    if (o && moved) {
      const s = spaces().find((x) => x.id === o.space);
      if (s) run("space.select", { id: s.id });
      if (s?.tabs.some((t) => t.id === o.tab)) run("tab.select", { id: o.tab });
      if (o.pane && panes().some((p) => p.pane === o.pane)) run("pane.focus", { pane: o.pane });
    }
    if (this.done) return;
    this.done = true;
    this.hide();
  }

  endNav() {
    if (!this.nav) return;
    this.nav = null;
    setShared(NAV, null);
  }

  // ---------------------------------------------------------------- finding a key (^b r)

  // The line opens empty, every key listed and the first chosen; the rows are
  // worked out as it's drawn, nothing before.
  startFind() {
    if (this.done || this.nav || this.finding) return;
    this.finding = { q: "", at: 0, pick: 0, top: 0, wheel: 0, rows: null, memo: null };
  }

  // What the line finds now, best first (findMatches()); the rows are made
  // once a finder (keys.json and the layout can't change under it), the
  // matches again only when the line does.
  found() {
    const f = this.finding;
    if (!f) return [];
    f.rows ??= findRows(isMac());
    if (f.memo?.q !== f.q) f.memo = { q: f.q, list: findMatches(f.rows, f.q) };
    return f.memo.list;
  }

  // A key E in the line: Enter runs the chosen key, ↑↓ (^j ^k, PgUp PgDn) choose,
  // the rest edit the line as RAM's search field does (keytext.js editLine()).
  findKey(e, cx) {
    const f = this.finding;
    if (!f || this.done) return;
    const ks = e.keystroke ?? e.key;
    if (ks === "enter") { this.choose(this.found()[f.pick], cx); return; }
    if (ks === "down" || ks === "ctrl-j") { this.findMove(1); return; }
    if (ks === "up" || ks === "ctrl-k") { this.findMove(-1); return; }
    if (ks === "pagedown") { this.findMove(FIND_ROWS); return; }
    if (ks === "pageup") { this.findMove(-FIND_ROWS); return; }
    // (Herdr closes the bar on Esc itself; one that comes here does the same.)
    if (ks === "escape") { this.cancel(); return; }
    const got = editLine(f.q, f.at, e, isMac(), () => cx?.read_from_clipboard?.() ?? "");
    if (!got) return;
    f.at = got.at;
    if (got.value !== f.q) { f.q = got.value; f.pick = 0; f.top = 0; }
  }

  // The chosen row BY rows on (back when negative), within the list; the
  // rows shown follow it.
  findMove(by) {
    const f = this.finding, n = this.found().length;
    if (!f || !n) return;
    f.pick = Math.max(0, Math.min(n - 1, f.pick + by));
    if (f.pick < f.top) f.top = f.pick;
    if (f.pick >= f.top + FIND_ROWS) f.top = f.pick - FIND_ROWS + 1;
  }

  // Runs M's key exactly as pressing it would: ^b w turns the bar into
  // navigate mode, the rest run and the bar closes (finish()).
  choose(m, cx) {
    if (!m || this.done || !this.finding) return;
    this.finding = null;
    this.dispatch(m.row.action, cx);
  }

  // The finder drawn: the line (what's typed, its cursor, how many match and
  // the keys), then the rows that fit (fixed, so the line never moves), the
  // chosen one lit, the letters that matched in the accent (RAM's amber) as
  // Files lights what it finds, a click running a row and the wheel choosing.
  findView(t, mac, hint, badge) {
    const f = this.finding, list = this.found(), n = list.length;
    f.pick = Math.max(0, Math.min(f.pick, n - 1));
    f.top = Math.max(0, Math.min(f.top, f.pick, n - FIND_ROWS));
    if (f.pick >= f.top + FIND_ROWS) f.top = f.pick - FIND_ROWS + 1;
    const wash = /^#[0-9a-f]{6}$/i.test(t.accent ?? "") ? `${t.accent}30` : t.selected;
    // TEXT with the places in LIT lit, as pieces (the last one cut short).
    const lit = (id, text, places, from = 0) => {
      const parts = [];
      for (const [k, c] of [...text].entries()) {
        const on = places.has(from + k), last = parts[parts.length - 1];
        if (last && last.on === on) last.s += c; else parts.push({ s: c, on });
      }
      return h_flex().id(id).min_w(0).overflow_hidden().children(parts.map((p, k) => div()
        .when(k < parts.length - 1, (el) => el.flex_none()).when(k === parts.length - 1, (el) => el.min_w(0).truncate())
        .when(p.on, (el) => el.text_color(t.accent).bg(wash).rounded(2)).child(p.s)));
    };
    const fit = 48, start = Math.max(0, Math.min(f.at - fit + 2, f.q.length - fit + 1)), q = f.q.slice(start, start + fit), at = f.at - start;
    const caret = () => div().flex_none().w(1.5).h(16).bg(t.accent);
    const line = h_flex().id("prefix-find-line").gap(10).items_center()
      .child(badge(LABELS.find))
      .child(h_flex().id("prefix-find-field").flex_1().min_w(0).items_center().overflow_hidden()
        .when(!f.q, (el) => el.child(caret()).child(div().flex_none().pl(2).text_color(t.dim).child("type what it does, or its key")))
        .when(Boolean(f.q), (el) => el.child(div().flex_none().text_color(t.foreground).child(q.slice(0, at)))
          .child(caret()).child(div().flex_none().text_color(t.foreground).child(q.slice(at)))))
      .child(div().id("prefix-find-count").flex_none().text_color(t.dim).child(`${n} of ${f.rows.length}`))
      .children([{ keys: ["up down", "ctrl-j ctrl-k"], label: "choose" }, { keys: ["enter"], label: "run it" },
        { keys: ["escape"], label: "close" }].map(hint));
    const row = (m, i) => {
      const r = m.row, on = i === f.pick, cut = [...r.words].length + 1;
      return h_flex().id(`prefix-find-${i}`).h(FIND_ROW).flex_none().px(6).gap(12).items_center().rounded(4).cursor_pointer()
        .when(on, (el) => el.bg(t.selected)).when(!on, (el) => el.hover((st) => st.bg(t.hover)))
        .on_click((_e, cx) => { cx.stop_propagation(); this.choose(m, cx); if (!this.done) cx.notify(); })
        .child(div().id(`prefix-find-key-${i}`).w(FIND_KEY_W).flex_none().flex().font_semibold().text_color(t.accent)
          .child(div().flex_none().when(m.keyLit, (el) => el.bg(wash).rounded(2)).child(r.key)))
        .child(lit(`prefix-find-words-${i}`, r.words, m.lit).flex_1().text_color(on ? t.foreground : t.muted ?? t.foreground))
        .child(lit(`prefix-find-area-${i}`, r.area, m.lit, cut).w(FIND_AREA_W).flex_none().text_color(t.dim));
    };
    const rows = v_flex().id("prefix-find-list").h(FIND_ROWS * FIND_ROW).flex_none().overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        const z = Number(settings()?.zoom) || 1, dy = e?.delta_lines ? e.delta_lines.y : (e?.delta?.y ?? 0) / (FIND_ROW * z);
        f.wheel -= dy;
        const by = Math.trunc(f.wheel);
        if (!by) return;
        f.wheel -= by;
        this.findMove(by);
        cx.notify();
      })
      .children(n ? list.slice(f.top, f.top + FIND_ROWS).map((m, k) => row(m, f.top + k))
        : [div().id("prefix-find-none").h(FIND_ROW).flex_none().px(6).flex().items_center().text_color(t.dim).child("No key matches that")]);
    return [line, rows];
  }

  hide() {
    const id = props()?.overlay;
    if (id) closeOverlay(id);
  }

  // When the bar goes (a key ran, Esc, a click outside), it must never act again,
  // and the layouts stop marking a space. Still navigating means Herdr closed it
  // for Esc (a popup's Esc never reaches on_key_down): back to where it started.
  // The finder's line goes with it. Over comet's monitor, the monitor takes the
  // keyboard back (MONITOR_KB), or comet's settings window over it
  // (COMET_WINDOW); over a dialog of RAM's, that one (RAM_KB); each
  // only when no key ran, or one that opens nothing (RAN, finish(); QUIET):
  // after another, what it opened has it. And only when none of Herdr's own is
  // left on top (overlaysLeft()).
  async close() {
    this.done = true;
    // (Herdr keeps a closing copy while close() waits for its status, and its
    // timers still run (v0.1.21 lifecycle.rs close(), scheduler.rs): the 50 ms
    // focus would take the keyboard from what has it by then, and Herdr would
    // give it to the top dialog's frame (restore_focus() on GPUI's focus-lost);
    // part L-RAM8.)
    this.refocus?.cancel?.();
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    this.finding = null;
    if (this.nav) this.back();
    this.endNav();
    // (Herdr closed it while it waited after HERDR_OPENS' key: it lets go now.)
    if (this.leaving) this.goAfterOpen();
    if (this.ran) return;
    const monitor = shared("layout") === MONITOR, opens = barOpens, left = await overlaysLeft();
    // (A bar opened while Herdr answered has the keyboard now, and its own
    // close decides: a stamp now, the answer's or the fallback's, would hand
    // the keyboard to what's under it; part L-RAM8.)
    if (barOpens !== opens) return;
    if (monitor && (!left || !left.length || left[left.length - 1] === COMET_WINDOW)) setShared(MONITOR_KB, { at: Date.now() });
    const prevTook = shared(RAM_KB);
    const sideTook = Boolean(prevTook && typeof prevTook.n === "number" && Date.now() - (Number(prevTook.at) || 0) < 350);
    if (!left || !left.length || left[left.length - 1] === "ram") setShared(RAM_KB, { at: Date.now(), n: `bar${++barCloses}` });
    const mOpen = shared(MATRIX_OPEN);
    const curTab = here().tab?.id ?? null;
    const actuallySwitched = Boolean(this.switchedTarget && curTab !== this.originTab);
    const wantComet = this.focusComet
      || (this.usedNav && !this.navLeft && (!this.navBacked || this.fromComet))
      || (!this.usedNav && !actuallySwitched && this.fromComet);
    const matrixOnCur = Boolean(mOpen && typeof mOpen === "object" && (!mOpen.tab || !curTab || mOpen.tab === curTab));
    const wantMatrix = this.focusMatrix
      || (this.usedNav && !this.navLeft && (!this.navBacked || this.fromMatrix))
      || (!this.usedNav && !actuallySwitched && this.fromMatrix);
    if ((!left || !left.length) && matrixOnCur && wantMatrix && (this.focusMatrix || !sideTook)) {
      try { run("matrix.focus", {}); } catch (_) {}
    } else if ((!left || !left.length) && !actuallySwitched && shared(COMET_TERM_ACTIVE) === true && wantComet && (this.focusComet || !sideTook)) {
      try { run("comet-term.focus", {}); } catch (_) {}
    }
  }

  cancel() {
    this.endNav();
    if (this.done) return;
    this.done = true;
    this.hide();
  }

  render(cx) {
    // After a key that opened one of Herdr's (HERDR_OPENS): once the keyboard
    // has left the bar, this frame draws the new one too, and the bar goes
    // after its paint (timer 0); until then it looks again a frame on.
    if (this.leaving && !this.leftOpen) {
      if (!this.handle.is_focused?.()) cx.timer.after(0, () => this.goAfterOpen());
      else if (!this.looking) { this.looking = true; cx.timer.after(16, (cx) => { this.looking = false; cx.notify(); }); }
    }
    const t = theme(), mac = isMac();
    const prefix = keyOn(keys().find((k) => k.section === "global" && k.action === `mod.open:${NAME}`)?.keys ?? "ctrl-b", mac);
    const hint = (it) =>
      h_flex().gap(5).flex_none()
        .child(div().text_color(t.accent).font_semibold().child(it.keys.map((k) => keyOn(k, mac)).join(" ")))
        .child(div().text_color(t.foreground).child(it.label));
    const area = ([name, rows]) =>
      h_flex().gap(12).flex_none().items_center()
        .child(div().text_color(t.dim).text_size(12).child(name))
        .children(rows.map(hint));
    const badge = (text) => div().px(6).bg(t.accent).text_color(t.accent_foreground).font_semibold().child(text);
    // Navigate mode: which space and tab it's on, then its keys.
    const list = spaces(), at = list.findIndex((s) => s.id === this.nav), on = list[at];
    const tabs = (on?.tabs ?? []).filter((x) => !x.settled);
    const tab = tabs.find((x) => x.id === this.navTab) ?? tabs.find((x) => x.active);
    const navRow = () => h_flex().id("prefix-nav").gap(10).items_center()
      .child(badge("navigate"))
      .child(div().text_color(t.foreground).font_semibold().child(on ? on.name : "no space"))
      .when(Boolean(on?.machine), (el) => el.child(div().text_color(t.dim).child(`@${on.machine}`)))
      .when(Boolean(on), (el) => el.child(div().text_color(t.dim).child(`${at + 1} of ${list.length}`)))
      .when(Boolean(tab), (el) => el.child(div().text_color(t.foreground).child(`tab ${tab.index}${tab.named ? " " + tab.name : ""}`))
        .child(div().text_color(t.dim).child(`${tabs.indexOf(tab) + 1} of ${tabs.length}`)))
      .child(div().w(18))
      .children([{ keys: ["j k"], label: "space" }, { keys: ["h l"], label: "tab" }, { keys: ["H J K L"], label: "pane" },
        { keys: ["enter"], label: "stay" }, { keys: ["escape"], label: "back" }].map(hint));
    const layer = v_flex()
      .id("prefix-layer")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (["shift", "control", "alt", "platform", "function"].includes(e.key)) return;
        if (this.done) return;
        const action = boundAction(e);
        if (this.finding) {
          cx.stop_propagation();
          // A bound key comes as its action (on_action below, or dispatch()):
          // taking it here too would type it twice.
          if (!action) { this.findKey(e, cx); if (!this.done) cx.notify(); }
          return;
        }
        if (this.nav) {
          cx.stop_propagation();
          // A bound key (j, k) comes as its action, to dispatch(): acting here
          // too would move twice.
          if (!action) { this.navKey([e.keystroke]); cx.notify(); }
          return;
        }
        // Not a prefix key (Esc, a typo): close at once, so nothing typed next can act.
        if (!action) { cx.stop_propagation(); this.cancel(); return; }
        // A prefix key: Herdr hands it to nextCommand(). Should it not arrive, run
        // it here, unless it started navigate mode or the finder meanwhile (^b w, ^b r).
        cx.timer.after(150, (tcx) => { if (!this.nav && !this.finding) this.dispatch(action, tcx); });
      });
    // While the finder's line is open, a key keys.json binds here types what
    // it stands for: the layer claims its action before Herdr's window would
    // send it on (see "Finding a key" at the top). It goes where that action
    // would go from nextCommand() (dispatch()): a key that comes before the
    // bar is drawn again after the line has gone (a click on its navigate
    // row) acts in what the bar is now.
    if (this.finding) {
      const typed = (e, cx) => { this.dispatch(String(e?.action ?? "").slice(ACTION.length), cx); if (!this.done) cx.notify(); };
      for (const a of new Set(keys().filter((k) => k.section === SECTION && k.action.startsWith(ACTION)).map((k) => k.action)))
        layer.on_action(a, typed);
    }
    return layer
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); if (this.nav) this.stay(); else this.cancel(); })
      // Popups size to their content, so the layer asks for more height than any
      // window has: Herdr clips it to the window, and justify_end puts the bar on
      // the bottom edge.
      .w_full()
      .h(4000)
      .justify_end()
      .child(
        v_flex()
          .id("prefix-bar")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .w_full()
          .px(14)
          .pt(9)
          .pb(24) // a blank line's worth of room below the last row
          .gap(6)
          .bg(t.popover)
          .border_t(1)
          .border_color(t.accent)
          .text_size(13)
          // Navigate mode has one row: the space it's on and its keys.
          .when(Boolean(this.nav), (el) => el.child(navRow()))
          // The finder: its line, then the keys it finds.
          .when(Boolean(this.finding), (el) => el.children(this.findView(t, mac, hint, badge)))
          .when(!this.nav && !this.finding, (el) => el
            .child(h_flex().gap(10).items_center()
              .child(badge(prefix))
              .child(div().text_color(t.dim).child("then a key · Esc cancels")))
            .child(h_flex().flex_wrap().gap_x(28).gap_y(6).children(hints().map(area)))),
      );
  }
}
