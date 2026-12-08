// RAM: the window as a computer's memory, in two views, each with its own
// place, as a stack has two pointers (pointers.js). A strip on top (the map
// copy) shows the current space's tabs and the views' buttons, SP▸ and BP▸.
// (In the code the SP view is the level "meta", the BP view "space".)
//   SP view   SP, the stack pointer: the one that jumps. The terminal on top
//             shows its tab, and under it every space is a stick of memory
//             (role "rams"); the side column is the main stick (0x00 @,
//             all.js), every space and agent at once. follow (ctrl-b f, the
//             settings window) moves SP to each agent that needs you, then
//             back to its return address (a dim RET▸ on that frame meanwhile);
//             it works in the SP view only.
//   BP view   BP, the base pointer: each space's work tab, which stays. The
//             terminal gets the room; the side column has the STACK (every
//             space, growing down from the top) over HEAP (this space's
//             agents and the commands running in its tabs, procs.js, growing
//             up from its label), each a half of one height that scrolls
//             (halves.js), .rodata (other machines), GIT (a click or ctrl-b g opens
//             lazygit; in a folder that isn't a repo, its dialog, gitinit.js)
//             and LANG (its languages, langs.js).
// The view is shared "ram.zoom". Changing it shows that view's place (the
// map copy's applyLevel()). lazygit and the clipboard's editor open in tabs
// of their own in the space on screen, in the view you're in (SP's space in
// the SP view, the BP view's space in the BP view; toolSpace()), lazygit for
// the repo that space is named after. Search (ctrl-b /, the BP view's /
// search) is a window over the window (search.js), for the terminal you're in.
// Roles "lang", "git-init", "search", "credits", "settings" and
// "file-preview" are dialogs ("search" is also ram-search's tab); "file-menu"
// is Files' right-click menu (files.js). A click on the strip's space
// name (top left) or ctrl-b R opens the credits (credits.js). The side
// column's Settings button (bottom left) opens Herdr's settings (ctrl-b s),
// and a ⇧-click RAM's (ctrl-b o, settings.js). The side column's top switches
// it between its stack and Files, a file manager (files.js; ctrl-b F), in
// each view.
// The model, exit history and git info are night-city's (model.js, git.js).
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { run, setAgentOrder, exec, hc, openOverlay, notify, nextCommand, home, layout, readTextFile, machines } from "herdr";
import { scene, remember, confirm, towers, ghosts, heapOf, faultsIn, doneIn } from "./model.js";
import { Git, COMMON, place, PLAIN_MS } from "./git.js";
import { AllStick } from "./all.js";
import { LangData, LangView, INCLUDE, LANG_W, summarize, langBar } from "./langs.js";
import { AMBER, CYAN, GREEN, RED, ROM, ROM_LINE, ROM_BG, ROM_HOVER, U, CELL, LED, STATUS, RANK, ADDR, REF, stop, textW,
  keyText, tipOf, shortcut, terminalKey, led, fault, finished, finishedW, DONE_BG, BP_ON, RET_DIM, marks, headGroup, navigating,
  sameDir, ago, hint, hintNow, keyPart, HINT, HINT_TEXT, MENU_HINT, beginHints, endHints, EDITOR_SH, KB_TOOK, agents, spaces,
  panes, terminals, props, theme, window, settings, shared, setShared, focused, once, beginFrame, endFrame, ownProps, Ticker, BAR } from "./ui.js";
import { SP, BP, FRAME, CAME, GOTO, RET, live, spPlace, bpTab, frameSpace, bpPlace, show, goTo } from "./pointers.js";
import { PROCS, Tail, track, sameProcs, procRows } from "./procs.js";
import { GitInit, TOOL_OPEN } from "./gitinit.js";
import { SearchView, openSearch } from "./search.js";
import { Credits, openCredits } from "./credits.js";
import { Settings, openSettings } from "./settings.js";
import { Files, FileMenu, FileAsk, FilePreview, FileJump, filesOn, setFilesOn, FILES_BAR } from "./files.js";
import { Rift, RiftError, RiftMenu, RiftAsk, riftOn, setRiftOn, RIFT_BAR, CLIP_DRAG, outDir, writeOut, hash, MAX_OUT } from "./rift.js";
import { KeysView, openKeys } from "./keys.js";
import { Half, half, divider, DIVIDER_H, Screen, goldPins, pinsFit, PIN_W, PIN_GAP, PIN_PAD } from "./halves.js";

// The hint bar's keys with the pointer on nothing: the view you're in's main
// ones, [key, what], those keys.json has (filter(([k]) => k): no key, no hint).
function mainKeys(lvl) {
  const k = command => keyText(shortcut(command));
  // Whichever key changes the side column: the SP view's own panel is Rift
  // (^b d), the BP view's is Files (^b F); ^b S brings the stack back.
  const side = sidePanel(lvl) !== "stack" ? [k("ram.stack"), "stack"]
    : lvl === "meta" ? [k("ram.changes"), "rift"] : [k("ram.files"), "files"];
  const list = lvl === "meta"
    ? [[k("ram.space"), "BP view"], [k("ram.follow"), "follow"], [k("ram.bp"), "BP here"], side,
      [k("rg"), "search"], [k("navigate"), "navigate"], [settingsKey(), "settings"], [k("find"), "find a key"], [k("app.help"), "all keys"]]
    : [[k("ram.meta"), "SP view"], [k("pane.go:left"), "side column"], [k("navigate"), "navigate"], [k("rg"), "search"],
      side, [k("lazygit"), "lazygit"], [settingsKey(), "settings"], [k("find"), "find a key"], [k("app.help"), "all keys"]];
  return list.filter(([key]) => key);
}
// Two keys as one: "^b s" and "^b o" (the same prefix) are "^b s|o"; either
// alone when the other has none.
export function bothKeys(a, b) {
  if (!a || !b) return a || b;
  const i = a.lastIndexOf(" "), j = b.lastIndexOf(" ");
  return i > 0 && j > 0 && a.slice(0, i) === b.slice(0, j) ? `${a}|${b.slice(j + 1)}` : `${a}|${b}`;
}
// The Settings button's keys (the side column's bottom left): Herdr's
// settings (^b s, a click) and RAM's (^b o, a ⇧-click), "^b s|o".
const settingsKey = () => bothKeys(keyText(shortcut("app.settings")), keyText(shortcut("ram.settings")));
// The Keys button's: every key (^b ?, a click) and the ^b bar's line that
// finds one (^b r, a ⇧-click), "^b ?|r".
const keysKey = () => bothKeys(keyText(shortcut("app.help")), keyText(shortcut("find")));
// The ^b bar's line that finds a key (^b r), by the mouse: the bar opens as
// ctrl-b opens it (BAR_OVERLAY: the overlay its mod.json gives mod.open),
// told to open with its line (props { find: true }: mod.open takes no props;
// mods/prefix/main.js init()). The Keys button's ⇧-click.
const BAR_OVERLAY = { kind: "popup", at: "top", offset: 0, width: 0.999, height: 0.999, frame: "none" };
function openFinder() {
  openOverlay({ mod: BAR, ...BAR_OVERLAY, props: { find: true } });
}

// The space sticks (regions) in meta, under the terminal.
const HEADER_H = 19 * U, LABELS_H = 13 * U, FRAME_H = 18 * U, BOTTOM_H = 21 * U, PINS_H = 6 * U, HEAP_H = 20 * U;
const BLOCK_H = 14 * U, KID_H = 12 * U, CHAR_W = 7 * U;
const REGION_MIN_W = 160 * U, REGION_GAP = 14 * U, NEW_W = 30 * U;
// How long SP▸ on the sticks pulses after SP moves or the window becomes
// active (spPulse()); then it stays still.
const SP_PULSE_MS = 3000;
// A copy's timer (tick()): first run this long after what woke it (a draw,
// a batch), and never within TICK_GAP of its last run; its jobs' own times.
const TICK_SOON = 50, TICK_GAP = 250, CLIP_MS = 1000, TAILS_MS = 2000, LAYOUT_MS = 250, MACHINES_MS = 15000;
// A clipboard's editor that never opened is let go this long after it was asked for (clipBack()).
const CLIP_LET_GO = 20000;
// What an editor saved, written on the clipboard through Herdr (clipFlush()): read back this
// long after a write that wasn't there at once, written again that often CLIP_TRIES times
// while the window stays active, then each CLIP_MS until it's there.
const CLIP_CHECK = 250, CLIP_TRIES = 8;
// A clipboard of more than MAX_OUT characters (the most a file Rift writes
// holds: rift.js writeOut()) is neither edited nor dragged, nor hashed for
// its file's name (Herdr's engine hashes 128 KB in 22 ms: a few MB went past
// its 500 ms for a handler or a task). The most, as the button and ^b y say it.
const CLIP_MAX = String(MAX_OUT).replace(/\B(?=(\d{3})+$)/g, ",");
// Core asked about an agent gone (checkExits()): EXITS_MS after the last ask
// while one just went; one core didn't list, again UNLISTED_MS after.
const EXITS_MS = 10000, UNLISTED_MS = 60000;
// Herdr's own list of the machines (name, and whether its document is ready), as one string.
const machinesKey = () => JSON.stringify((machines() ?? []).map(m => [m.name ?? null, m.layout ?? null]));
// SP_W: room for a frame's pointer mark, up to RET▸.
const SP_W = 26 * U, NUM_W = 26 * U, ARROW_W = 26 * U;
// The head of a frame's arrow (its line is a div): drawn, so it sits exactly on the line.
const ARROW_HEAD = "mods/ram/arrow.svg";
// A frame row in a narrow stick: its arrow shortens down to ARROW_MIN, then
// its blocks narrow; BLOCK_GAP is the row's gap. fitBlocks() keeps it all
// inside the stick. BLOCK_MIN / KID_MIN: a block with only its light.
const ARROW_MIN = 12 * U, BLOCK_GAP = 4 * U, BLOCK_MIN = 20 * U, KID_MIN = 19 * U;
// The "+n" that stands for the blocks that don't fit.
const moreW = n => textW(`+${n}`, 10 * U) + 2 * U;
// A frame's blocks in ROOM px (what's left of the row after SP and &n).
// ITEMS: each block's { natural, readable (a few letters of its name), least
// (its light only) } width. All at their own width when they fit, with the
// arrow as long as there's room (it gives way first, down to ARROW_MIN). Else
// as many as fit with a readable name, in order, sharing what's left up to
// their own widths, and +n for the rest; when not even one fits with a
// readable name, the first keeps just its light (and +n counts the rest).
// Returns { arrow, widths, more }.
export function fitBlocks(items, room) {
  const n = items.length;
  const span = (ws, more) => (ws.length ? BLOCK_GAP * ws.length + ws.reduce((sum, w) => sum + w, 0) : 0)
    + (more ? BLOCK_GAP + moreW(more) : 0);
  const natural = items.map(x => x.natural);
  if (span(natural, 0) <= room - ARROW_MIN)
    return { arrow: Math.min(ARROW_W, room - span(natural, 0)), widths: natural, more: 0 };
  const area = room - ARROW_MIN;
  let k = n;
  while (k > 0 && span(items.slice(0, k).map(x => x.readable), n - k) > area) k--;
  let widths = items.slice(0, k).map(x => x.readable);
  if (!k && n && span([items[0].least], n - 1) <= area) { k = 1; widths = [items[0].least]; }
  // What's left past those widths, shared out evenly up to each one's own width.
  let free = area - span(widths, n - k), open = widths.map((_, i) => i).filter(i => widths[i] < natural[i]);
  while (free > 0.01 && open.length) {
    const share = free / open.length;
    for (const i of open) { const add = Math.min(share, natural[i] - widths[i]); widths[i] += add; free -= add; }
    open = open.filter(i => widths[i] < natural[i] - 0.01);
  }
  return { arrow: Math.max(ARROW_MIN, Math.min(ARROW_W, room - span(widths, n - k))), widths, more: n - k };
}
// A stick's least height: its fixed parts and a block's row in each half
// (a frame is a little shorter), with the box's border (region() keeps to
// that). The ram-rams block's min (layouts/ram.json) leaves room for it and
// the padding around the sticks (24 * U).
const REGION_MIN_H = HEADER_H + 2 * LABELS_H + DIVIDER_H + 8 * U + BOTTOM_H + PINS_H + 2 * HEAP_H + 2;
// Fixed sizes: a space's chip on the strip, a region (it narrows when many
// don't fit), a level button. Names truncate; the full name is in the hint.
const CHIP_W = 118 * U, CHIP_H = 23 * U, REGION_W = 200 * U, LEVEL_W = 40 * U;
// The most sticks a row draws whole (rams(), shownSticks()).
const STICKS_WHOLE = 32;
// Where a scroll area is scrolled to sideways, as Herdr has it now (0 before it's laid out).
const scrollX = h => { try { return Number(h?.offset?.()?.x) || 0; } catch (_) { return 0; } };
// The side column's fixed parts, as drawn, so it knows how much room is left
// for the stack and heap rows: GIT (its status line, then a line per file
// GIT_GAP apart), .rodata (its header, then a chip and its pins per machine)
// and the keys row. Each has a 1 px top border.
const GIT_PAD = 7 * U, GIT_GAP = 3 * U, GIT_TOP = 19 * U, GIT_LINE = 17 * U;
const KEY_H = 28 * U, KEY_PAD = 3 * U, KEYS_H = 1 + 2 * KEY_PAD + KEY_H;
// The Stack | Files switch at the side column's top (its bottom border included).
const SWITCH_H = 28 * U;
// The side column's key context, where its Tab is bound (bindSide()).
const SIDE_CONTEXT = "RamSide";
const shownFiles = (g, max) => Math.min(g?.files?.length ?? 0, max);
const moreFiles = (g, shown) => (g.files?.length ?? 0) > shown || g.dirty > shown;
function gitHeight(g, max) {
  const files = shownFiles(g, max);
  const lines = g ? files + (moreFiles(g, files) ? 1 : 0) : 0;
  return 1 + 2 * GIT_PAD + GIT_TOP + lines * (GIT_GAP + GIT_LINE);
}
const machinesHeight = n => 1 + (12 + 18 + 33 * n) * U;
// The BP view's STACK and HEAP (side()): a space's row, an agent's (or a
// command's) row and their labels; the halves' part is never shorter than
// its labels, the divider and a space's row in each half (halves.js; a heap
// row is a little taller: it scrolls there).
const SIDE_STACK_ROW = 24 * U, SIDE_HEAP_ROW = 26 * U, SIDE_LABEL_H = 20 * U;
const MEMORY_MIN = 2 * SIDE_LABEL_H + DIVIDER_H + 2 * SIDE_STACK_ROW;
// LANG (the space level, under GIT): its line (how many languages, how many
// files with no extension, the ext button), then the bar, LANG_GAP apart. It
// has a 1 px top border.
const LANG_PAD = 6 * U, LANG_TOP = 17 * U, LANG_BAR = 6 * U, LANG_GAP = 4 * U;
const langHeight = bar => 1 + 2 * LANG_PAD + LANG_TOP + (bar ? LANG_GAP + LANG_BAR : 0);
// What each level gives the layout's blocks (their ids are in layouts/ram.json).
// The side column is "sidebar", the id ctrl-b b (layout.toggle:sidebar) shows and hides.
// The strip (ram-map) is on top in both levels. meta: the main stick in the
// side column, the terminal over the space sticks (ram-rams).
// Each level keeps its own side column shown or hidden (shared SIDE_HIDDEN:
// { meta: true } while you hid it in meta; applyLevel(), watchHidden()), and P
// (^b P) hides meta's sticks (shared STICKS false); in the space level it does
// nothing (nothing is under its terminal).
export const LEVELS = {
  meta: { map: { px: 74 }, side: 390, rams: true },
  space: { map: { px: 74 }, side: 340, rams: false },
};
const SIDE_HIDDEN = "ram.side.hidden", STICKS = "ram.sticks";
// When ^b F or ^b d last asked for Files or Rift with the keyboard
// (sideShow(), a time).
const FILES_CLAIM = "ram.files.claim", RIFT_CLAIM = "ram.rift.claim";
// How long a click on another space's file in the main stick waits for SP to
// get to that space before Rift asks for the keyboard (rift.js MOVE_MS).
const CLAIM_MS = 5000;
// The clipboard's button (left of SP▸ and BP▸): its editor tabs are labelled
// with the file they edit (CLIP_LABEL), and each file being edited is kept
// (CLIP_EDITS: path -> { at, nl, seen }) until its editor quits, when what's
// in it goes back on the clipboard.
const CLIP_LABEL = "ram.clip", CLIP_EDITS = "ram.clip.edits", CLIP_ICON = "mods/ram/icons/clipboard.svg";
// What an editor saved, on Linux: on Wayland with wl-clipboard there
// (wl-copy and wl-paste on PATH), put on the clipboard by wl-copy from the
// editor's own file ($1, RAM's; $2 1: without its last newline, as the
// clipboard had none), then read back by wl-paste. wl-copy sets the clipboard
// through the compositor's data-control, which needs no key press and no
// focus, so it's there with Herdr in front or in the back, and wl-paste says
// what every app pastes (Herdr's own read, in the back, says what the
// clipboard held as the window went). The text goes by the file, never on a
// command line; wl-copy keeps running in the background with it (its stdout
// and stderr away from Herdr's, which waits for them to close) until
// something else is copied. Says ok (there), other (something else is there:
// copied meanwhile), failed (wl-copy couldn't), x11 (not Wayland), nowl (no
// wl-copy or wl-paste) or gone (no such file).
export const WL_CLIP_SH = [
  '[ -n "${WAYLAND_DISPLAY:-}" ] || { echo x11; exit 0; }',
  'command -v wl-copy >/dev/null 2>&1 && command -v wl-paste >/dev/null 2>&1 || { echo nowl; exit 0; }',
  '[ -f "$1" ] && [ ! -L "$1" ] || { echo gone; exit 0; }',
  't=; command -v timeout >/dev/null 2>&1 && t="timeout 5"',
  'n=; [ "$2" = 1 ] && n=-n',
  "$t wl-copy $n -t 'text/plain;charset=utf-8' < \"$1\" > /dev/null 2>&1 || { echo failed; exit 0; }",
  'want=$(cksum < "$1")',
  'i=0',
  'while [ "$i" -lt 4 ]; do',
  '  [ "$i" -gt 0 ] && sleep 0.1',
  '  if [ "$2" = 1 ]; then got=$( { $t wl-paste -n -t text 2>/dev/null; echo; } | cksum)',
  '  else got=$($t wl-paste -n -t text 2>/dev/null | cksum); fi',
  '  [ "$got" = "$want" ] && { echo ok; exit 0; }',
  '  i=$((i + 1))',
  'done',
  'echo other'].join("\n");
// WL_CLIP_SH on the file PATH (TRIM: its last newline left out): what it said.
async function clipWayland(path, trim) {
  try {
    const r = await exec("sh", ["-c", WL_CLIP_SH, "sh", path, trim ? "1" : "0"], { timeout: 20000 });
    return String(r?.stdout ?? "").trim() || "failed";
  } catch (_) { return "failed"; }
}
// The tab RAM just made for a tool (lazygit, the clipboard's editor),
// { tab, at }: a tool's tab before Herdr lists its label (track()).
const TOOL_MADE = "ram.tool.made";
// What the side column shows in view LVL: the stack it always had, Files (the
// BP view's, files.js) or Rift (the SP view's, rift.js). Each view keeps its
// own, and the keys take you to the view a panel belongs to.
export const sidePanel = lvl => lvl === "meta" ? (riftOn(lvl) ? "rift" : "stack") : (filesOn(lvl) ? "files" : "stack");
// Whether level LVL keeps its side column hidden.
export const sideHidden = lvl => shared(SIDE_HIDDEN)?.[lvl] === true;
// Whether the space sticks show: in meta, unless P hid them.
export const sticksShown = () => LEVELS[level()].rams && shared(STICKS) !== false;
// Keep the side column shown or hidden for level LVL.
function keepHidden(lvl, hidden) {
  const kept = { ...(shared(SIDE_HIDDEN) ?? {}) };
  if ((kept[lvl] === true) === hidden) return;
  if (hidden) kept[lvl] = true; else delete kept[lvl];
  setShared(SIDE_HIDDEN, kept);
}
// The side column's edge drags (the ram-work row is resizable), down to its
// min in layouts/ram.json. Each level keeps the width you dragged it to
// (shared "ram.side"); the strip's copy gives each level its width.
const SIDE_MIN = 240;
export function sideWidth(lvl) {
  const kept = Number(shared("ram.side")?.[lvl]);
  return Number.isFinite(kept) && kept >= SIDE_MIN ? kept : LEVELS[lvl].side;
}
// A node of the shown layout by id. layout() is live: a drag on an edge
// changes the node's size there, as Herdr's own sidebar mods read it.
function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}
// The side column's width as the layout has it now (design px), or null.
const sidebarPx = () => {
  const px = Number(findNode(layout(), "sidebar")?.size?.px);
  return Number.isFinite(px) && px > 0 ? px : null;
};
// Whether the layout has the side column hidden now, or null (no layout).
const sidebarHidden = () => {
  const node = findNode(layout(), "sidebar");
  return node ? node.hidden === true : null;
};
// The model, and its procs: the commands running in your tabs (procs.js), for
// HEAP only: not agents (follow, faults, agent.next and the exit history are
// the agents'). VIEW: the copy reading it, whose own last lines (its Tail) the
// running ones show.
// What the sticks draw of the agents gone (their freed blocks): as text, to
// tell whether the 10 s look changed it.
const ghostsKey = history => JSON.stringify(ghosts(history));
const readScene = (view = null) => {
  const data = scene(spaces(), panes(), agents(), terminals());
  data.procs = procRows(shared(PROCS), data.spaces, data.panes, view?.tail?.lines ?? {}, data.mapped);
  return data;
};
// (What a HEAP shows for a space, and how many there need you or are done:
// model.js heapOf(), faultsIn(), doneIn(), each grouped once per scene.)
// When a row was allocated, for a heap's order: an agent's terminal's start, a command's.
const bornOf = data => a => a.proc ? a.since : data.rawByAddress.get(a.address)?.created_ms ?? 0;
// The scene's spaces' ids in order (a drag's line asks where each is), once per scene.
const orderOf = data => data.order ??= data.spaces.map(x => x.id);
const blockText = a => a.status === "dead" ? "freed" : a.status === "unavailable" ? "?"
  : (a.program?.name || (a.status === "mod" ? (a.title || "mod") : "sh"));

// The tools RAM opens in a tab of their own, in the space on screen
// (toolSpace()), at the repo it's named after (else that folder): lazygit
// (GIT's click, ctrl-b g). Herdr starts them in the login shell; `exec`
// makes quitting them close the tab. Their terminals are labelled with the
// folder they're for (ram.lazygit=<folder>), so each folder has its own.
// The clipboard's editor is a tool's tab too (CLIP_LABEL, openClip()).
const TOOLS = {
  lazygit: { name: "lazygit", argv: ["exec", "lazygit"], label: "ram.lazygit" },
};
const labelled = label => new Set(terminals().filter(t => t.labels?.[label]).map(t => t.address));
// The tabs with a terminal labelled LABEL (a tool's), worked out once a
// render (ui.js once()): every frame, chip and stick asks.
const toolTabs = label => once(`tabs\u0000${label}`, () => {
  const tools = labelled(label);
  return new Set(panes().filter(p => p.terminal && tools.has(p.terminal)).map(p => p.tab));
});
const isLazygitTab = tabId => toolTabs(TOOLS.lazygit.label).has(tabId);
const isClipTab = tabId => toolTabs(CLIP_LABEL).has(tabId);
// A tool's tab: never a BP, and quitting it goes back where you came from.
const isToolTab = tabId => isLazygitTab(tabId) || isClipTab(tabId);
// Whether a clipboard's editor is open (a terminal labelled CLIP_LABEL), once a render.
const clipEditing = () => once("clip-editing", () => labelled(CLIP_LABEL).size > 0);
// The folder a tool's tab is for: its label's (an old "1": where it runs), or null.
function toolFolderOf(tabId, label) {
  for (const p of panes()) {
    if (p.tab !== tabId || !p.terminal) continue;
    const v = terminals().find(t => t.address === p.terminal)?.labels?.[label];
    if (v) return v === "1" ? p.cwd ?? null : v;
  }
  return null;
}
const activeSpace = () => spaces().find(s => s.active);
const shownTab = () => activeSpace()?.tabs.find(t => t.active) ?? null;
// The place that shows: its space, tab and focused pane.
function shownPlace() {
  const s = activeSpace(), t = s?.tabs.find(x => x.active);
  return s && t ? { space: s.id, tab: t.id, pane: focused()?.pane ?? null } : null;
}
// The agents in a tab that need you (not sub-agents).
const askingIn = (data, tabId) => data.list.filter(a => a.tab === tabId && a.status === "blocked" && !a.child);
// Room on the left for macOS's window buttons. They sit at the layout's
// traffic_lights spot in screen points and don't grow with zoom, so this is
// about 100 points whatever the zoom; other systems need only a margin.
const inset = () => window()?.platform === "macos" ? Math.ceil(100 / (settings()?.zoom || 1)) : 16 * U;
export const level = () => shared("ram.zoom") === "meta" ? "meta" : "space";
// A space's work tab (its BP), never a tool's.
const workTab = s => bpTab(s, isToolTab);
// A tool's tab is being opened (for 15 s at most, in case that was interrupted).
function opening() {
  const o = shared("ram.opening");
  return Boolean(o && Date.now() - (o.at ?? 0) < 15000);
}
// Each dialog's or menu's role, and where its copy keeps it (keepKeys()).
const DIALOGS = { lang: "langView", "git-init": "gitView", search: "searchView", credits: "creditsView",
  settings: "settingsView", "file-menu": "fileMenu", "file-ask": "askView", "file-preview": "previewView", "file-jump": "jumpView",
  keys: "keysView", "rift-error": "riftError", "rift-menu": "riftMenu", "rift-ask": "riftAsk" };

export default class Ram extends View {
  init(_props, cx) {
    // When this copy started: a dialog's or a menu's, when it opened (keepKeys()).
    this.openedAt = Date.now();
    this.size = { width: 1200, height: 160 };
    this.history = [];
    this.busy = false;
    this.lastCheck = 0;
    this.lastSaved = 0;
    this.applied = null;
    this.drag = null;
    // Which copy this is: its own props, asked of Herdr (init's first
    // argument is none of them: Herdr gives a layout's or an overlay's copy
    // nothing there), never another render's kept answers.
    const role = ownProps()?.role;
    if (role === "lang") { this.langView = new LangView(cx); return; }
    if (role === "git-init") { this.gitView = new GitInit(cx); return; }
    if (role === "search") { this.searchView = new SearchView(cx); return; }
    if (role === "credits") { this.creditsView = new Credits(cx); return; }
    if (role === "settings") { this.settingsView = new Settings(cx, { level, sidebarHidden, sideHidden, keepHidden }); return; }
    if (role === "file-menu") { this.fileMenu = new FileMenu(cx); return; }
    if (role === "file-ask") { this.askView = new FileAsk(cx); return; }
    if (role === "file-preview") { this.previewView = new FilePreview(cx); return; }
    if (role === "file-jump") { this.jumpView = new FileJump(cx); return; }
    if (role === "keys") { this.keysView = new KeysView(cx); return; }
    if (role === "rift-error") { this.riftError = new RiftError(cx); return; }
    if (role === "rift-menu") { this.riftMenu = new RiftMenu(cx); return; }
    if (role === "rift-ask") { this.riftAsk = new RiftAsk(cx); return; }
    // The hint bar along the bottom (hintBar()): it only draws. Hints left
    // from before (the list is kept with the shared state) go, and so does
    // Files' key row (files.js shareBar()).
    if (role === "hint") {
      if ((shared(HINT) ?? []).length) setShared(HINT, []);
      if (shared(FILES_BAR)) setShared(FILES_BAR, null);
      if (shared(RIFT_BAR)) setShared(RIFT_BAR, null);
      if (shared(MENU_HINT)) setShared(MENU_HINT, null);
      // ctrl-b j from the side column (or from a terminal with nothing under
      // it) lands here: hand the keyboard straight back.
      this.bounce("up", cx);
      return;
    }
    // With "focusable" (mod.json), ctrl-b h j k l can give a copy the keyboard.
    // The side column takes it (its rows, keyboard()); the strip, the sticks
    // and the hint bar hand it straight back the way it came.
    // Its jobs (its git, and per copy LANG, Files, Rift, .rodata's machines,
    // the commands' last lines, the gone agents, the side column's edge, the
    // clipboard) run on one timer that runs only when one of them can find
    // something (tick()): woken as the copy draws (render()) and as a batch
    // of a repo it watches comes (git.js), it runs again when its soonest job
    // falls due by the clock, and not at all while none does.
    this.role = role ?? "";
    this.ticks = new Ticker(this.role || "strip", cx => this.tick(cx));
    this.gitInfo = new Git({ polls: role === "side", common: COMMON, wake: (cx, ms) => this.wakeTick(cx, ms) });
    // Whose git each copy keeps: the side column every space's (in meta it is
    // the main stick, which lists them all, so it's ready when meta shows), the
    // space sticks (rams) every space's while they show (sticksShown()), and the
    // strip (the map copy) every space's too, for the tools it opens where you work.
    // A repo whose work tree can't be watched is polled by the side column's
    // copy alone (Rift reads its git); the others wait for the fallback. What
    // one copy finds, the others take (git.js COMMON): one look a place.
    // Herdr is read only when something can have changed (gitJob()).
    if (role === "side") {
      // Other machines, as Traveler lists them: `hc machine ls` (machinesJob()).
      this.machines = [];
      this.machinesKey = machinesKey();
      this.refreshMachines(cx);
      // In meta this column is the main stick (all.js).
      this.all = new AllStick(this);
      // The BP view's STACK and HEAP halves' scroll positions (halves.js):
      // made here, as a scroll position can't be made while drawing.
      this.stackHalf = new Half(ScrollHandle.new());
      this.heapHalf = new Half(ScrollHandle.new());
      // The screen's scale, for where Herdr lays the halves' rows out (halves.js Screen).
      this.screen = new Screen();
      this.langs = new LangData();
      // Files: the column's other half in the BP view (the switch at its
      // top, ^b F), files.js; Rift is the SP view's (^b d), rift.js.
      this.files = new Files(this, { level });
      this.rift = new Rift(this, { level });
      // The running commands' last lines, for its heap's rows (the space level's: tailsJob()).
      this.tail = new Tail();
      // The keyboard, while ctrl-b h (or a click in Files, files.js claim())
      // has given it to this column (keyboard()).
      this.handle = cx.focus_handle();
      this.kb = null;
      this.leaveAt = 0;
      // The newest ^b F this copy acted on (filesSide()). A copy that starts
      // just after one (the column was hidden since Herdr opened: ^b F shows
      // it, and only then does Herdr start its copy) still acts on it.
      this.claimSeen = 0;
      this.riftSeen = 0;
      this.bindSide(cx);
      cx.spawn(async cx => {
        for (;;) {
          const c = await nextCommand();
          // ^b S gives the keyboard to the terminal. Herdr hands it back here
          // as the key bar closes (the column had it when the bar opened), just
          // after "stack": that one is passed on instead of taken.
          if (c === "stack") { this.leaveAt = Date.now(); continue; }
          if (c !== "focus") continue;
          if (Date.now() - this.leaveAt < 500) { this.leaveAt = 0; this.kbLeave(); cx.notify(); continue; }
          // Handed back as ^b's bar closed after a view change: the column had
          // the keyboard in the view left (kbView()). kbFrom lives until
          // kbBack, 400 ms after the change; the 1 s here is only a bound.
          this.kbHanded = Date.now();
          // (One that answers a click's claim since the change isn't that.)
          if (this.kbFrom && Date.now() - this.kbFrom.at < 1000 && !((this.kbClaimed ?? 0) >= this.kbFrom.at)) this.kbIn[this.kbFrom.was] = true;
          this.kb = { at: this.kb?.at ?? 0, since: Date.now() };
          this.bindSide(cx);
          // A line being typed in the panel shown (Rift's or Files' find, a
          // filter, a name) keeps the keys: Herdr hands them back here as a
          // menu over the column closes, which can come after that menu's
          // pick started the line (Rift's magnifier: Find…, Filter…).
          const line = this.typingLine();
          if (line) line.state.focus(); else this.handle.focus();
          this.tookKeys();
          cx.notify();
        }
      });
      return;
    }
    if (role === "rams") {
      // The space sticks show the agents that just ended too (their blocks
      // "freed"), from this exit history.
      try {
        const stored = JSON.parse(localStorage.getItem("ram.history.v1") ?? "[]");
        if (Array.isArray(stored)) this.history = stored;
      } catch (_) { this.history = []; }
      // The agents gone, asked of core (exitsJob()); the running commands'
      // last lines, for the sticks' heaps while they show (tailsJob()).
      this.tail = new Tail();
      // Each stick's halves' scroll positions, for the spaces there are (and
      // those its history still draws), before the first drawing.
      this.sticksHalves([...spaces().map(s => s.id), ...this.history.map(a => a.space)].filter(Boolean));
      // The row of sticks' scroll position (a long row draws the sticks near what shows: shownSticks()).
      this.sticksScroll = ScrollHandle.new();
      // The screen's scale, for where Herdr lays the halves' rows out (halves.js Screen).
      this.screen = new Screen();
      this.bounce("up", cx);
      return;
    }
    if (role) return;
    // A drag on the side column's edge is kept for the level it was made in
    // (watchSide, keepSide), and so is showing or hiding it (watchHidden). Only
    // an active window can be dragged.
    // follow's trip (where it took SP, and where SP was before) and its move
    // back while that hasn't shown yet (follow(), goBack()).
    this.trip = null;
    this.backTo = null;
    // Herdr publishes the layout when a drag ends (and on a toggle): the
    // strip draws again then, and its draw looks (draw(): watchSide(),
    // watchHidden()); what waits on time is layoutJob()'s.
    // The commands running in your tabs (procs.js): kept here (as it draws:
    // Herdr draws the strip again when a terminal starts or ends a command),
    // shared with the other copies as "ram.procs"; their last lines are
    // read here too, so a command that ends keeps its last one.
    this.tail = new Tail();
    // The clipboard (Herdr has no event for it: clipJob()), and the
    // clipboard's editors that quit (clipBack()).
    // A drag of the clipboard left over from before.
    if (shared(CLIP_DRAG)) setShared(CLIP_DRAG, null);
    // Commands for keys or the CLI (every copy hears them; this one acts):
    // ram.meta (meta at SP; again: the space level), ram.space (the space level
    // at the bright BP), ram.git (lazygit, in the space on screen), ram.rg
    // (search, search.js), ram.follow, ram.bp (BP moves to SP), ram.peek (P:
    // meta's sticks, on or off; nothing in the space level), ram.changes (Rift
    // in the SP view's side column), ram.credits (credits.js), ram.settings
    // (settings.js), ram.files and ram.stack (the side column's Files or its
    // stack, in the view you're in: sideShow(); files.js), ram.keys (RAM's key
    // list, keys.js; ^b ? asks for it in RAM), ram.clip (the clipboard in
    // $EDITOR, ^b y), ram.zoom, ram.back (from a tool's tab, back where you
    // came from). "focus": the keyboard, handed straight back.
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        const lvl = level();
        if (c === "focus") { run("pane.go", { direction: "down" }); continue; }
        if (c === "meta" || c === "zoom") this.goMeta();
        else if (c === "space") this.enter();
        else if (c === "git") { const s = this.toolSpace(); if (s) this.openLazygit(s, cx); }
        else if (c === "rg") this.search(cx);
        else if (c === "follow") this.toggleFollow();
        else if (c === "bp") this.bpHere();
        // ^b P: the sticks under the SP view's terminal (the BP view has
        // nothing under its own).
        else if (c === "peek") { if (lvl === "meta") setShared(STICKS, shared(STICKS) === false); }
        // ^b d: Rift in the SP view's side column, with the keyboard, as ^b F
        // shows Files (^b S brings the main stick back). From the BP view it
        // goes to the SP view and shows Rift.
        else if (c === "changes") this.sideShow("rift");
        else if (c === "back") this.back(cx);
        else if (c === "credits") openCredits();
        else if (c === "settings") openSettings();
        else if (c === "files" || c === "stack") this.sideShow(c);
        else if (c === "keys") openKeys();
        else if (c === "clip") this.editClip(cx);
        cx.notify();
      }
    });
  }

  // The keyboard came here (ctrl-b j, k): give it straight back, toward DIR.
  bounce(dir, cx) {
    cx.spawn(async () => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus") run("pane.go", { direction: dir });
      }
    });
  }

  // ^b F, ^b d and ^b S: the side column's Files, Rift or its stack (the
  // column shown too, if this view had it hidden). Each panel belongs to one
  // view, so its key takes you there: Files to the BP view, Rift to the SP
  // view. They come with the keyboard, as a click in them does: the side
  // column's copy claims it the next time it draws the panel (FILES_CLAIM,
  // RIFT_CLAIM), when the column is on screen for Herdr's pane.go to find.
  // The stack leaves the keyboard with the terminal (the side copy's
  // "stack": if the column had it, it passes it on).
  sideShow(what) {
    let lvl = level();
    if (what === "files" && lvl === "meta") { keepHidden("space", false); setShared("ram.zoom", "space"); lvl = "space"; }
    if (what === "rift" && lvl !== "meta") { keepHidden("meta", false); setShared("ram.zoom", "meta"); lvl = "meta"; }
    if (lvl === "meta") setRiftOn(lvl, what === "rift");
    else setFilesOn(lvl, what === "files");
    if (sidebarHidden()) { keepHidden(lvl, false); run("layout.show", { id: "sidebar" }); }
    // A new time each press (two in one millisecond would read as one).
    const claim = key => setShared(key, Math.max(Date.now(), (Number(shared(key)) || 0) + 1));
    if (what === "files") claim(FILES_CLAIM);
    if (what === "rift") claim(RIFT_CLAIM);
  }

  // ---------------------------------------------------------------- the copy's jobs, on one timer

  // A copy's timer runs only when one of its jobs can find something (in
  // Herdr's engine every timer call costs, finding something or not): as
  // the copy draws (render(): Herdr draws a copy again when what it read
  // changed, in its timers too) and as a batch of a repo it watches comes
  // (git.js), never sooner than TICK_SOON after that, nor than TICK_GAP
  // after its last run (a burst of draws or batches is one run, as one tick
  // of the old 250 ms timer was), plus MS (paths git is being asked about:
  // its answer first).
  wakeTick(cx, ms = 0) {
    this.ticks?.wake(cx, Math.max(Date.now() + TICK_SOON + ms, this.ticks.last + TICK_GAP));
  }
  // The copy's jobs, each run when it can find something; when the soonest
  // of them can next (none: only when woken again). Each job runs whatever
  // another one did (one that throws, or says no time, is thrown after the
  // rest ran: the timer runs them all again a moment on, ui.js Ticker).
  tick(cx) {
    const role = this.role, jobs = [["git", () => this.gitJob(cx)]];
    // (The side column hidden, ^b b: Herdr doesn't draw it, so the panel it
    // showed reads nothing until it's drawn again: no folder listed, no diff
    // read and no other machine asked every few seconds for a panel nobody
    // sees. Rift stops as it does when the column shows something else (its
    // marks and open diffs kept). Files keeps its place, what's marked, the
    // cursor, a filter and a find: its job just doesn't run, and its keys
    // leave the hint bar; drawn again, it shows as it was, and its next tick
    // reads what changed meanwhile (on this computer its folder's watch said
    // so; another machine's folder is read again).)
    const hidden = role === "side" && sidebarHidden() === true;
    if (hidden) { this.files?.dropBar(); this.rift?.hide(); }
    if (role === "side") jobs.push(["LANG", () => this.langJob(cx)], ["Files", () => hidden ? Infinity : this.files?.tick(cx) ?? Infinity],
      ["Rift", () => this.rift?.tick(cx) ?? Infinity], ["machines", () => this.machinesJob(cx)], ["tails", () => this.tailsJob(cx)],
      ["plain", () => this.plainJob(cx)]);
    else if (role === "rams") jobs.push(["exits", () => this.exitsJob(cx)], ["tails", () => this.tailsJob(cx)], ["halves", () => this.halvesJob()]);
    else if (!role) jobs.push(["layout", () => this.layoutJob(cx)], ["clip", () => this.clipJob(cx)], ["tails", () => this.tailsJob(cx)]);
    let next = Infinity, failed = null;
    for (const [name, job] of jobs) {
      try {
        const at = job();
        if (typeof at !== "number" || Number.isNaN(at)) throw new Error(`RAM's ${name} job (${role || "strip"}) said no time to run next: ${at}`);
        next = Math.min(next, at);
      } catch (e) { failed ??= e; }
    }
    if (failed) throw failed;
    return next;
  }
  // Its git (git.js): Herdr is read only when something can have changed:
  // the copy drew since (its draw saw what Herdr changed: render()), or
  // git.js has something for it (Git.wants(): a batch, a look due); else it
  // only takes what other copies found (Git.take()). Not drawn since its
  // last tick (hidden), the tick reads the spaces itself.
  gitJob(cx) {
    const g = this.gitInfo;
    const drew = this.draws !== this.gitDraws;
    if (drew || g.wants()) {
      this.gitDraws = this.draws;
      // (The sticks hidden: their copy stops watching the repos too, and
      // reads nothing more until it's drawn again.)
      if (this.role === "rams" && !sticksShown()) { g.idle(); return Infinity; }
      const seen = drew && this.sawDraws === this.draws;
      g.tick(seen ? null : spaces(), seen ? null : panes(), cx);
    } else if (!g.idling) g.take(cx);
    return g.nextAt();
  }

  // The BP view's GIT line on a folder of this computer that git.js found
  // isn't a repository (side() notes it as it draws that line: gitPlain).
  // git init there from anywhere but a command ending in that folder's own
  // terminal or GIT's dialog makes a git folder nothing tells git.js about
  // (it watches repositories only), so while the column shows that line
  // (the BP view, the column not hidden, the window active) the folder is
  // looked at for one every PLAIN_MS, as Rift looks at the folders it shows
  // (git.js lookForGit(): a file read, no git run; one there, git.js looks,
  // and GIT says it). When next.
  plainJob(cx) {
    if (!this.gitPlain || level() !== "space" || !window()?.active) return Infinity;
    // (Hidden, the column isn't drawn: nothing clears gitPlain, and no GIT line shows.)
    if (sidebarHidden() === true) return Infinity;
    const now = Date.now();
    if (now - (this.plainAt ?? 0) >= PLAIN_MS) { this.plainAt = now; this.gitInfo.lookForGit([this.gitPlain], cx); }
    return this.plainAt + PLAIN_MS + 1;
  }

  // .rodata's machines, from `hc machine ls` (their states and why): asked
  // again when Herdr's own list of them changes (machines(): one added or
  // gone, its document loading, ready or unavailable; Herdr draws this copy
  // again then, as this reads it), and every MACHINES_MS while the window
  // is active and one isn't both connected and ready (the words for one
  // that's down change without that list: needs login, needs an update;
  // and one connected whose document isn't ready can drop without it
  // changing), or hc hasn't answered the last ask (it failed: core busy, a
  // restart). When next.
  machinesJob(cx) {
    const key = machinesKey(), now = Date.now();
    if (key !== this.machinesKey) { this.machinesKey = key; this.refreshMachines(cx); }
    if (!window()?.active || this.machinesSettled()) return Infinity;
    if (now - (this.machinesAt ?? 0) >= MACHINES_MS) this.refreshMachines(cx);
    return this.machinesAt + MACHINES_MS;
  }
  // Every machine connected (hc's word) with its document ready (Herdr's),
  // as hc answered the newest ask (machinesOk: not while it's on its way,
  // nor once it failed): then any change to one changes Herdr's list.
  machinesSettled() {
    return this.machinesOk === true && (this.machines ?? []).every(m => m.state === "connected") && (machines() ?? []).every(m => !m.name || m.layout === "ready");
  }
  refreshMachines(cx) {
    this.machinesAt = Date.now();
    // (An older ask's answer that lands after this one was made is dropped.)
    const ask = this.machinesAsk = (this.machinesAsk ?? 0) + 1;
    this.machinesOk = false;
    cx.spawn(async cx => {
      try {
        const r = await hc(["machine", "ls", "--json"]);
        if (r.code === 0 && ask === this.machinesAsk) {
          const list = (JSON.parse(r.stdout).machines ?? []).filter(m => !m.temporary);
          this.machinesOk = true;
          // Drawn again only when the list says something else.
          if (JSON.stringify(list) !== JSON.stringify(this.machines)) { this.machines = list; cx.notify(); }
        }
      } catch (_) { /* keep the last list */ }
    });
  }

  // The running commands' last lines (procs.js Tail): every TAILS_MS while
  // one runs, the window is active and this copy shows them (the side
  // column's heap in the BP view, the column not hidden; the sticks while
  // they show; the strip keeps a command's last line for when it ends). A
  // command starting or ending changes PROCS (shared), which draws every
  // copy again: that wakes this. When next.
  tailsJob(cx) {
    const state = shared(PROCS) ?? {};
    const on = window()?.active === true && (this.role === "side" ? level() === "space" && sidebarHidden() !== true
      : this.role === "rams" ? sticksShown() : true);
    if (!on || !Object.values(state).some(e => !e.done)) { this.tail.tick([], new Set(Object.keys(state)), cx); return Infinity; }
    const now = Date.now();
    if (now - (this.tailsAt ?? 0) >= TAILS_MS) {
      this.tailsAt = now;
      this.readTails(cx, this.role === "side" ? () => activeSpace()?.id ?? "" : null);
    }
    return this.tailsAt + TAILS_MS;
  }

  // LANG (the BP view's side column): the shown space's repo read again
  // when its HEAD moves (langs.js). Herdr is read only when the column drew
  // since (another space shown, another view) or git's look at that place
  // changed (a commit: another HEAD), or a read of that repo git couldn't
  // answer is due again (a minute on, while it shows: one of a repo you've
  // left waits until it shows again). When next.
  langJob(cx) {
    if (!this.langs) return Infinity;
    const g0 = this.langKey ? this.gitInfo.found(this.langKey) : undefined;
    const due = this.langs.dueAt(this.langOn, this.langTop);
    if (this.draws === this.langDraws && g0 === this.langGit && Date.now() < due) return due;
    this.langDraws = this.draws;
    const s = level() === "space" ? activeSpace() : null, ps = s ? panes() : [];
    const d = s ? place(s, ps) : null;
    this.langKey = d ? JSON.stringify([s.machine ?? null, d]) : null;
    const g = this.langKey ? this.gitInfo.found(this.langKey) : undefined;
    this.langGit = g;
    this.langOn = s?.machine ?? null;
    this.langTop = g?.top ?? null;
    if (g?.top) this.langs.tick(s.machine, g.top, g.oid ?? g.branch, cx);
    return this.langs.dueAt(this.langOn, this.langTop);
  }

  update(data) {
    this.history = remember(this.history, data.list, [...data.rawByAddress.values()], Date.now());
    if (Date.now() - this.lastSaved >= 5000) this.save();
  }

  save() {
    localStorage.setItem("ram.history.v1", JSON.stringify(this.history));
    this.lastSaved = Date.now();
  }

  // The agents gone from the sticks (missing: no terminal of Herdr's has
  // them) told apart: ended (dead, `hc ls --all` lists them finished) or
  // unavailable (core didn't list them). Asked while one hasn't ended
  // (exitsDue()): one just gone EXITS_MS after the last ask, one core
  // didn't list again a minute after (UNLISTED_MS: its machine may come
  // back with it finished), or at once when its machine comes back; one
  // that ended stays so. Drawn again only when that says something else.
  checkExits(cx) {
    if (this.busy || !window()?.active || Date.now() < this.exitsDue()) return;
    this.busy = true;
    this.lastCheck = Date.now();
    cx.spawn(async cx => {
      let listing = null;
      try {
        // Inherit the app's core session from its launch environment.
        const r = await exec("hc", ["ls", "--all", "--json"]);
        if (r.code === 0) listing = JSON.parse(r.stdout);
      } catch (_) { /* Missing, offline or malformed is unavailable, never proof of exit. */ }
      const was = ghostsKey(this.history);
      this.history = confirm(this.history, listing, Date.now());
      this.save();
      this.busy = false;
      if (ghostsKey(this.history) !== was) cx.notify();
    });
  }
  // When core is next asked about the agents gone (Infinity: every one
  // ended): one never asked, or listed live, EXITS_MS after the last ask;
  // one the listing didn't have UNLISTED_MS after that listing; never
  // sooner than EXITS_MS after the last ask (core unreachable: no listing
  // comes, and the ask isn't made again at once).
  exitsDue() {
    let at = Infinity;
    for (const a of this.history) {
      if (!a.missing || a.dead) continue;
      at = Math.min(at, Math.max(this.lastCheck + EXITS_MS, a.asked ? a.asked + UNLISTED_MS : 0));
    }
    return at;
  }
  // The sticks' gone agents while they show and the window is active: a
  // machine back (Herdr's machines(): its document ready again) has its
  // unlisted ones asked about at once; core is asked when due. When next.
  exitsJob(cx) {
    if (!window()?.active || !sticksShown()) return Infinity;
    const ready = new Set(machines().filter(m => m.layout === "ready").map(m => m.name ?? ""));
    const back = [...ready].filter(m => this.exitsReady && !this.exitsReady.has(m));
    this.exitsReady = ready;
    if (back.length) this.history = this.history.map(a => a.missing && !a.dead && back.includes(a.machine ?? "") ? { ...a, asked: null } : a);
    if (back.length) this.lastCheck = 0;
    if (Date.now() >= this.exitsDue() && !this.busy) {
      this.update(readScene(this));
      this.checkExits(cx);
    }
    return this.exitsDue();
  }

  // A level's own resize or show/hide on its way (2 s at most), a dragged
  // width holding still (300 ms): looked at every LAYOUT_MS while one waits
  // and the window is active (only an active window can be dragged; the
  // strip draws again as it becomes active); nothing otherwise. When next.
  layoutJob(_cx) {
    if (!this.sideWant && !this.hideWant && !this.sideDrag) return Infinity;
    if (!window()?.active) return Infinity;
    const now = Date.now();
    if (now - (this.layoutAt ?? 0) >= LAYOUT_MS) {
      this.layoutAt = now;
      this.watchSide(level());
      this.keepSide();
      this.watchHidden(level());
    }
    return this.sideWant || this.hideWant || this.sideDrag ? this.layoutAt + LAYOUT_MS : Infinity;
  }

  // The clipboard (Herdr has no event for it): read each CLIP_MS while the
  // window is active, so the button turns red at most a second after a
  // copy; never while it isn't (Herdr draws the strip again as the window
  // becomes active, and that first tick reads it at once). Its editors that
  // quit (clipBack()): looked at each tick, so as the strip draws (an
  // editor's terminal that goes draws it again: its draw reads terminals()),
  // inactive too; one's text not on the clipboard yet (clipFlush()): written
  // again a moment on, or once the window is active again. When next.
  clipJob(cx) {
    let next = Math.min(this.clipBack(cx), this.clipFlush(cx));
    if (window()?.active) {
      const now = Date.now();
      if (now - (this.clipAt ?? 0) >= CLIP_MS) { this.clipAt = now; this.watchClip(cx, true); }
      next = Math.min(next, this.clipAt + CLIP_MS);
    }
    return next;
  }

  // Animations pause while the window is inactive.
  motion() { return window()?.active === true; }

  // A command's key after the prefix ("d" for ^b d), from keys.json, as RAM writes it.
  key(command) { return keyText(shortcut(command).split(" ").slice(1).join(" ")); }

  // ---------------------------------------------------------------- levels

  // The map copy sizes the layout for the level it sees (once per change).
  // The side column gets the level's width (sideWidth()); a drag on its edge
  // that wasn't kept yet belongs to the level being left, so it's kept first.
  // It shows or hides as the level keeps it (sideHidden(); a show or hide of
  // yours not kept yet is the level being left's too). At the start it stays as
  // the layout has it, which the level then keeps (watchHidden()).
  // Then the level's place shows (restore()): not at the start, where Herdr
  // shows what it showed, nor while a tool's tab is being opened (it shows that).
  applyLevel(lvl, cx) {
    if (this.applied === lvl) return;
    const was = this.applied;
    if (was) { this.watchSide(was); this.keepSide(true); this.watchHidden(was); }
    this.applied = lvl;
    const L = LEVELS[lvl], side = sideWidth(lvl);
    this.sideWant = { px: side, at: Date.now() };
    // Where the side column is going: an own show or hide still on its way
    // decides (watchHidden() above dropped one that landed or went stale), else
    // the layout. The level's own goes after it.
    const pending = this.hideWant;
    const now = pending ? pending.hidden : sidebarHidden(), hide = was ? sideHidden(lvl) : now;
    const toggle = now !== null && hide !== now ? (hide ? "layout.hide" : "layout.show") : null;
    if (toggle) this.hideWant = { hidden: hide, at: Date.now() };
    cx.spawn(async () => {
      run("layout.resize", { id: "ram-map", ...L.map });
      run("layout.resize", { id: "sidebar", px: side });
      if (toggle) run(toggle, { id: "sidebar" });
    });
    if (was && !opening()) this.restore(lvl, cx);
  }

  // The space sticks' block (ram-rams): shown while they show (sticksShown():
  // meta, unless P hid them).
  applySticks(cx) {
    const want = sticksShown();
    if (this.sticksOn === want) return;
    this.sticksOn = want;
    cx.spawn(async () => run(want ? "layout.show" : "layout.hide", { id: "ram-rams" }));
  }

  // Whether you showed or hid the side column (^b b, the b square): the layout's
  // flag for it moved away from where it settled after the level's own show or
  // hide (that one is waited for, up to 2 s, so it never counts as yours). The
  // level keeps it (keepHidden()); the first look keeps what the layout has.
  watchHidden(lvl) {
    const hidden = sidebarHidden();
    if (hidden === null || this.applied !== lvl) return;
    const want = this.hideWant;
    if (want) {
      if (hidden !== want.hidden && Date.now() - want.at < 2000) return;
      this.hideWant = null;
      this.hiddenBase = hidden;
      return;
    }
    if (hidden === this.hiddenBase) return;
    this.hiddenBase = hidden;
    keepHidden(lvl, hidden);
  }

  // A level change shows that level's place: SP for meta, the bright BP for
  // the space level, or a fresh ram.goto instead. Until it shows (3 s at most)
  // nothing is tracked, so the place being left isn't taken for the new one's.
  restore(lvl, cx) {
    const asked = shared(GOTO);
    let to = asked && Date.now() - (asked.at ?? 0) < 3000 ? live(asked) : null;
    if (asked) cx.spawn(async () => setShared(GOTO, null));
    to ??= lvl === "meta" ? spPlace() : bpPlace(isToolTab);
    const now = shownPlace();
    if (!to || (to.tab === now?.tab && (!to.pane || to.pane === now?.pane))) return;
    this.restoring = { tab: to.tab, at: Date.now() };
    cx.spawn(async () => show(to));
  }

  // Whether the side column's edge was dragged: the layout's width for it
  // moved away from where it settled after the level's own resize (that one
  // is waited for, up to 2 s, so it never counts as a drag).
  watchSide(lvl) {
    const px = sidebarPx();
    if (px === null || this.applied !== lvl) return;
    const want = this.sideWant;
    if (want) {
      if (Math.abs(px - want.px) >= 1 && Date.now() - want.at < 2000) return;
      this.sideWant = null;
      this.sideBase = px;
      return;
    }
    if (this.sideBase == null) this.sideBase = px;
    if (Math.abs(px - this.sideBase) < 1) { this.sideDrag = null; return; }
    const r = Math.round(px);
    if (this.sideDrag?.px !== r || this.sideDrag.level !== lvl) this.sideDrag = { level: lvl, px: r, at: Date.now() };
  }

  // Keep a dragged width for its level once it has held still (or NOW). The
  // level's own width needs no keeping: dragging back to it forgets the drag.
  keepSide(now = false) {
    const d = this.sideDrag;
    if (!d || (!now && Date.now() - d.at < 300)) return;
    this.sideDrag = null;
    this.sideBase = d.px;
    if (d.px < SIDE_MIN) return;
    const kept = { ...(shared("ram.side") ?? {}) };
    if (d.px === LEVELS[d.level].side) delete kept[d.level]; else kept[d.level] = d.px;
    setShared("ram.side", kept);
  }

  // ---------------------------------------------------------------- the pointers (pointers.js)

  // What shows is the level's place: in meta SP follows it, in the space level
  // the frame (the space you work in) and its BP do (a tool's tab is never a BP).
  // When a tool's tab shows, where you were is kept (came); when it closes (the
  // tool quit) you go back there. Nothing is tracked while a tool's tab is
  // being opened, or until a level's place shows (restore()).
  track(lvl, cx) {
    const now = shownPlace();
    if (!now || opening()) return;
    if (this.restoring) {
      if (now.tab !== this.restoring.tab && Date.now() - this.restoring.at < 3000) return;
      this.restoring = null;
    }
    // A tool's tab is known by its terminal's label, which Herdr tells mods
    // only on its next look at the terminals (twice a second), after the tab
    // already shows: the tab RAM just made for a tool (TOOL_MADE) is a tool's
    // from the start. And a tool's tab on screen stays one until it goes: a
    // tool that quits can leave Herdr's list of terminals a moment before
    // its tab closes.
    const m = shared(TOOL_MADE), made = m && Date.now() - (Number(m.at) || 0) < 5000 ? m.tab : null, was = this.shown;
    const tool = isToolTab(now.tab) || now.tab === made || (was?.tool === true && was.tab === now.tab);
    const set = (k, v) => cx.spawn(async () => setShared(k, v));
    this.shown = { ...now, level: lvl, tool };
    if (was?.tool && was.tab !== now.tab && !live(was)) { if (this.backFromTool(lvl, was, cx)) return; }
    else if (tool && was && !was.tool && was.tab !== now.tab) set(CAME, { level: was.level, space: was.space, tab: was.tab, pane: was.pane });
    else if (!tool && was?.tool && shared(CAME)) set(CAME, null);
    if (lvl === "meta") {
      const sp = shared(SP);
      if (sp?.space !== now.space || sp?.tab !== now.tab || (sp?.pane ?? null) !== now.pane) set(SP, { space: now.space, tab: now.tab, pane: now.pane });
    } else {
      if (shared(FRAME) !== now.space) set(FRAME, now.space);
      const bp = shared(BP) ?? {};
      if (!tool && bp[now.space] !== now.tab) set(BP, { ...bp, [now.space]: now.tab });
    }
  }

  // The tool's tab that showed has closed: back where you came from, in that
  // level (else, in the space level, the space's BP). False when there's
  // nowhere to go, and Herdr's choice stands.
  backFromTool(lvl, was, cx) {
    const came = shared(CAME);
    if (came) cx.spawn(async () => setShared(CAME, null));
    let to = live(came), into = came?.level ?? lvl;
    if (!to && lvl === "space") {
      const s = spaces().find(x => x.id === was.space), tab = workTab(s);
      to = tab ? { space: s.id, tab: tab.id, pane: null } : null;
      into = "space";
    }
    if (!to) return false;
    this.restoring = { tab: to.tab, at: Date.now() };
    cx.spawn(async () => {
      if (into !== lvl) { goTo(to); setShared("ram.zoom", into); }
      else show(to);
    });
    return true;
  }

  // Show a space (and one of its tabs) without changing the level: clicks in
  // meta move SP and stay in meta; in the space level they move the BP. A
  // space alone shows its BP tab (a stick or a STACK row: where its mark is).
  go(spaceId, tabId) {
    const s = spaces().find(x => x.id === spaceId);
    if (!s) return;
    const tab = tabId ?? workTab(s)?.id;
    if (tab) run("tab.select", { id: tab }); else run("space.select", { id: s.id });
  }

  // The space level (the space button, ^b i), at the bright BP; with a space
  // (and a tab), there instead.
  enter(spaceId, tabId) {
    const s = spaceId ? spaces().find(x => x.id === spaceId) : null;
    if (s) goTo({ tab: tabId ?? workTab(s)?.id });
    setShared("ram.zoom", "space");
  }

  // meta (^b m, its button), at SP; in meta, the space level.
  goMeta() {
    if (level() === "meta") this.enter(); else setShared("ram.zoom", "meta");
  }

  // ^b I, a click on SP's mark: the bright BP moves to SP's tab (its space is
  // now the one you work in; a tool's tab never is a BP, so then only the
  // space changes). In the space level that shows it; in meta you stay (the
  // space level shows it when you go there).
  bpHere() {
    const sp = spPlace();
    if (!sp) return;
    setShared(FRAME, sp.space);
    if (!isToolTab(sp.tab)) setShared(BP, { ...(shared(BP) ?? {}), [sp.space]: sp.tab });
    if (level() === "space") show(sp);
  }

  // ---------------------------------------------------------------- tools

  // The space a tool opens in: the one on screen, in the view you're in: SP's
  // in the SP view (the tab it shows), the frame's in the BP view (the space
  // it shows, the one you work in). The tool shows in that view (in the SP
  // view SP moves onto it), and quitting it goes back where you were (track()).
  toolSpace() {
    if (level() !== "meta") return frameSpace();
    const sp = spPlace();
    return (sp && spaces().find(s => s.id === sp.space)) ?? activeSpace() ?? null;
  }

  // Show a tool's open tab, in the view you're in.
  showTool(tabId) {
    if (tabId) run("tab.select", { id: tabId });
  }

  // What a space's tools open on: the top of the repo it's named after, else
  // that folder (lazygit's dialog offers to make it a repo; search looks there
  // when the keyboard isn't in a terminal).
  // undefined while git hasn't looked at it yet; "" when there's no folder.
  toolFolder(s) {
    const ps = panes(), g = this.gitInfo?.info(s, ps);
    if (g === undefined) return undefined;
    return g?.top || this.gitInfo?.folders(s, ps)[0] || s.folder || "";
  }
  // Where Files starts in space S: its tools' folder, else where its first
  // terminal is, else its own ("": its machine's home).
  spaceFolder(s) { return this.toolFolder(s) || place(s, panes()) || s.folder || ""; }

  // A tool (TOOLS) in space S, at toolFolder(). lazygit in a folder that isn't
  // in a repo first asks what lazygit would ask (its dialog, gitinit.js), unless
  // a lazygit tab is open there already.
  openTool(s, cx, kind) {
    const tool = TOOLS[kind], folder = this.toolFolder(s);
    if (folder === undefined) { this.checking(s); return; }
    if (!folder) { notify({ title: `Nowhere for ${tool.name}`, body: `${s.name} has no folder yet.`, level: "info", timeout: 4000 }); return; }
    if (kind === "lazygit" && this.gitInfo?.info(s, panes()) === null && !this.toolTab(s, tool, folder)) {
      // (A git too old for RAM's reads says nothing of the folder: not GIT's
      // dialog, whose git init would be for a folder that may be a repo.)
      if (this.gitInfo.common.tooOld(s.machine)) {
        notify({ title: "git is too old here", body: `${this.gitInfo.common.gitWords(s.machine)}.`, level: "info", timeout: 5000 });
        return;
      }
      this.gitInit(s, folder);
      return;
    }
    this.openToolAt(s, cx, kind, folder);
  }

  // A tool's open tab in space S for FOLDER, or null.
  toolTab(s, tool, folder) { return s.tabs.find(t => sameDir(toolFolderOf(t.id, tool.label), folder)) ?? null; }

  // A tool (TOOLS) at FOLDER in space S: its tab for that folder if one is open,
  // else a new tab there, named after the tool and the folder and labelled for
  // RAM. It shows in the view you're in (a new tab shows as Herdr makes it;
  // ram.opening keeps RAM from moving anything meanwhile).
  openToolAt(s, cx, kind, folder) {
    const tool = TOOLS[kind], open = this.toolTab(s, tool, folder);
    if (open) { this.showTool(open.id); return; }
    if (opening()) return;
    const name = `${tool.name} ${folder.replace(/\/+$/, "").split("/").pop()}`;
    setShared("ram.opening", { space: s.id, at: Date.now() });
    cx.spawn(async cx => {
      const fail = body => notify({ title: `Couldn't open ${tool.name}`, body, level: "error" });
      try {
        const r = await exec("herdr-app", ["do", "tab.new", "--space", s.id, "--name", name, "--folder", folder,
          "--argv", JSON.stringify(tool.argv)]);
        let made = {};
        try { made = JSON.parse(r.stdout || "{}"); } catch (_) { made = {}; }
        if (r.code !== 0 || made.error || !made.terminal) fail(made.error || r.stderr.trim() || "herdr-app do tab.new failed");
        else {
          // Its label reaches RAM only after the tab shows: track() knows the tab now.
          if (made.tab) setShared(TOOL_MADE, { tab: made.tab, at: Date.now() });
          if (!tool.own) await hc(["label", made.terminal, `${tool.label}=${folder}`]);
        }
      } catch (e) { fail(String(e?.message ?? e)); }
      setShared("ram.opening", null);
      cx.notify();
    });
  }

  openLazygit(s, cx) { this.openTool(s, cx, "lazygit"); }

  // GIT's dialog for space S's FOLDER, not in a repo (gitinit.js).
  gitInit(s, folder) {
    openOverlay({ mod: "ram", kind: "dialog", width: 520, height: 340,
      props: { role: "git-init", space: s.id, name: s.name, folder, machine: s.machine ?? null } });
  }

  // What the dialog picked (shared TOOL_OPEN, taken once, fresh ones only):
  // lazygit at that folder, in that space.
  takeToolRequest(cx) {
    const req = shared(TOOL_OPEN);
    if (!req || req.at === this.toolReq || Date.now() - (req.at ?? 0) > 10000) return;
    this.toolReq = req.at;
    cx.spawn(async () => setShared(TOOL_OPEN, null));
    const s = spaces().find(x => x.id === req.space);
    if (s && TOOLS[req.kind] && req.folder) this.openToolAt(s, cx, req.kind, req.folder);
  }

  // ^b / (ram.rg) and the space level's / search: the search window
  // (search.js) for the terminal you're in, in its space; S: the button's
  // space, where the terminal you're in is unless the keyboard is elsewhere.
  search(cx, s = null) {
    const f = focused();
    const space = s ?? spaces().find(x => x.id === f?.space) ?? frameSpace();
    if (!space) return;
    const from = f?.space === space.id ? f : null;
    cx.spawn(async () => openSearch(space, from, this.toolFolder(space) || ""));
  }

  // A stick's git line: lazygit for that stick's space.
  openLazygitIn(s, cx) { this.openLazygit(spaces().find(x => x.id === s.id) ?? s, cx); }

  // ^b g or GIT while git hasn't looked at the space's folder yet (it takes a
  // moment after a cd): say so.
  checking(s) {
    const folder = this.gitInfo?.folders(s, panes())[0] ?? s.folder ?? "";
    const where = folder && folder.startsWith(home()) ? "~" + folder.slice(home().length) : folder || s.name;
    notify({ title: "Checking git", body: `Still looking at ${where}. Try again in a moment.`, level: "info", timeout: 3000 });
  }

  // ram.back, on a tool's tab: back where you came from, in that level; else,
  // in the space level, the space's BP.
  back(cx) {
    const came = shared(CAME), to = live(came);
    if (to) {
      cx.spawn(async () => setShared(CAME, null));
      if ((came.level ?? level()) !== level()) { goTo(to); setShared("ram.zoom", came.level); }
      else show(to);
      return;
    }
    const s = activeSpace(), tab = workTab(s);
    if (tab && tab.id !== shownTab()?.id) run("tab.select", { id: tab.id });
  }

  // follow (^b f, the settings window's Always on). On: shared "ram.follow". It
  // works in the SP view only; turning it on never changes the view.
  toggleFollow() {
    setShared("ram.follow", shared("ram.follow") !== true);
  }

  // With follow on, in the SP view, an agent that starts needing you gets SP:
  // its space and tab show (its stick lights up, the terminal is that agent).
  // In the BP view follow does nothing (the user's ask); coming back into the
  // SP view counts every agent that needs you as new, as turning it on does,
  // so SP goes straight to the one waiting longest. While the agent on SP's
  // tab needs you too, follow waits, and moves on to the next once you've
  // answered (the one waiting longest first). When you answer the last one,
  // SP goes straight back to where it was before follow's first move
  // (this.trip), unless that tab has closed: then it stays. An agent that asks
  // again gets SP again at once, even if it asks before the move back has
  // shown (this.backTo). It only acts on those changes, so moving SP yourself
  // is never undone: that also drops a wait and the way back. The main stick
  // never moves.
  follow(data, cx) {
    const on = shared("ram.follow") === true && level() === "meta";
    // A level change into the SP view hasn't shown SP yet (restore()): what shows
    // isn't SP, so nothing is decided until it is (the next render looks again).
    if (on && this.restoring) return;
    const now = new Map(data.list.filter(a => a.status === "blocked" && !a.child && a.pane)
      .map(a => [a.address, a.status_ms ?? 0]));
    // Turning follow on (or coming into the SP view with it on) counts every agent
    // that needs you as new.
    const seen = on && !this.followOn ? new Map() : this.followSeen ?? new Map();
    this.followSeen = now;
    this.followOn = on;
    if (!on) { this.followWait = null; this.trip = null; this.backTo = null; return; }
    // SP: the tab that shows.
    const sp = shownPlace();
    // The move back hasn't shown yet: nothing is decided on the tab it's
    // leaving. Once it shows (or 3 s on, if it never does), follow looks at
    // everything that needs you again, so an ask in between isn't missed.
    let again = false;
    if (this.backTo) {
      if (sp?.tab !== this.backTo.tab && Date.now() - this.backTo.sent < 3000) return;
      this.backTo = null;
      again = true;
    }
    this.watchTrip(sp?.tab);
    // On the tab follow took SP to, with nothing needing you any more (you
    // answered, or it was answered before SP got there): straight back.
    if (this.trip?.arrived && !now.size) { this.followWait = null; this.goBack(cx); return; }
    if (this.followWait && sp?.tab !== this.followWait) this.followWait = null;
    const fresh = [...now].some(([address, ms]) => seen.get(address) !== ms);
    const answered = [...seen.keys()].some(address => !now.has(address));
    if (!fresh && !answered && !this.followWait && !again) return;
    const blocked = data.list.filter(a => now.has(a.address));
    if (!blocked.length) { this.followWait = null; return; }
    if (sp && blocked.some(a => a.tab === sp.tab)) { this.followWait = sp.tab; return; }
    this.followWait = null;
    const next = blocked.sort((a, b) => (a.status_ms ?? 0) - (b.status_ms ?? 0) || a.address.localeCompare(b.address))[0];
    // The first move remembers where SP was; the moves after it keep that.
    if (!this.trip && sp) this.trip = { home: sp };
    if (this.trip) Object.assign(this.trip, { to: next.tab, arrived: false, sent: Date.now() });
    cx.spawn(async () => run("agent.focus", { terminal: next.address }));
  }

  // The tab follow's last move took SP to: arrived once SP is on it. SP on any
  // other tab after that (or 3 s on, if the move never landed) is your own
  // move, so follow won't take it back.
  watchTrip(tab) {
    const trip = this.trip;
    if (!trip) return;
    if (tab && tab === trip.to) { trip.arrived = true; return; }
    if (trip.arrived || Date.now() - trip.sent > 3000) this.trip = null;
  }

  // You answered the last agent that needed you, on the tab follow took SP to
  // (or it was answered before SP got there): SP goes back to where it was
  // before follow's first move, unless that tab has closed.
  goBack(cx) {
    const trip = this.trip;
    this.trip = null;
    const home = live(trip.home);
    if (!home) return;
    this.backTo = { tab: home.tab, sent: Date.now() };
    cx.spawn(async () => show(home));
  }

  // follow's return address for the sticks (shared RET, their dim RET▸): where
  // SP goes back to, while follow is away; null once it's home (or gave up).
  shareRet(cx) {
    const want = this.trip?.home ?? null;
    if (JSON.stringify(want) !== JSON.stringify(shared(RET) ?? null)) cx.spawn(async () => setShared(RET, want));
  }

  // ---------------------------------------------------------------- the commands in HEAP (procs.js)

  // The commands running in your tabs, counted and kept (procs.js track()): one
  // that ends while its tab is on screen in an active window is seen.
  trackProcs() {
    const prev = shared(PROCS) ?? {};
    const tab = window()?.active ? shownTab() : null;
    const next = track(prev, terminals(), panes(), new Set(tab ? [tab.id] : []), this.tail.lines, Date.now());
    if (!sameProcs(prev, next)) setShared(PROCS, next);
  }

  // Read the running commands' last lines (Tail): those in the space ONLY()
  // names (null: every space; the strip's copy keeps a command's last line
  // for when it ends). Nothing running (the usual case): only the shared
  // list is read.
  readTails(cx, only = null) {
    const state = shared(PROCS) ?? {};
    const keep = new Set(Object.keys(state));
    if (!Object.values(state).some(e => !e.done)) { this.tail.tick([], keep, cx); return; }
    const ps = panes(), all = spaces(), spaceId = only ? only() : null;
    // (Each terminal's pane and each tab's space, found once for every command.)
    const paneOf = new Map(), spaceOfTab = new Map();
    if (spaceId !== null) {
      for (const p of ps) if (!paneOf.has(p.terminal)) paneOf.set(p.terminal, p);
      for (const s of all) for (const t of s.tabs ?? []) if (!spaceOfTab.has(t.id)) spaceOfTab.set(t.id, s.id);
    }
    const spaceOf = address => {
      const p = paneOf.get(address);
      return p ? spaceOfTab.get(p.tab) ?? null : null;
    };
    const want = Object.entries(state).filter(([address, e]) => !e.done && (spaceId === null || spaceOf(address) === spaceId)).map(([a]) => a);
    this.tail.tick(want, keep, cx);
  }

  // A command's row was opened (a peek at it): one that ended is seen now.
  seeProc(a) {
    const state = shared(PROCS) ?? {};
    if (!state[a.address]?.done) return;
    const next = { ...state };
    delete next[a.address];
    setShared(PROCS, next);
  }

  // Top right: the clipboard's button, then the two views by their pointers,
  // SP▸ (the SP view: every space as a stick) and BP▸ (the BP view: the space
  // you work in, at its BP), the one you're in lit. While SP is on an agent
  // that needs you, SP▸ turns red and pulses. Their hints say where a click
  // goes. (RAM's settings are the side column's Settings button's ⇧-click.)
  levelButtons(data) {
    const t = theme(), lvl = level(), s = frameSpace();
    const sp = spPlace(), asking = sp ? askingIn(data, sp.tab).length : 0;
    const button = (id, mark, here, markColor, action, tip, key, alarm = false) => {
      const el = hint(h_flex().id(id).relative().w(LEVEL_W).h(26 * U).flex_none()
        .items_center().justify_center().rounded(2).border(1)
        .border_color(alarm ? RED : here ? AMBER : t.input).when(alarm, b => b.bg("#3a1118")).when(here && !alarm, b => b.bg(AMBER + "1f"))
        .cursor_pointer().hover(st => st.bg(t.hover)), id, tip, key)
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); action(cx); })
        .child(div().text_size(12 * U).font_semibold().text_color(alarm ? "#ffd0d4" : markColor).child(mark));
      if (alarm) {
        const pulse = div().absolute().top(0).left(0).right(0).bottom(0).rounded(2).border(1).border_color(RED);
        if (this.motion()) pulse.loop("opacity", { from: 0.2, to: 1, period: 900 });
        el.child(pulse);
      }
      return el;
    };
    const spSays = asking ? `SP is on ${asking === 1 ? "an agent that needs" : `${asking} agents that need`} you`
      : "every space at once, at SP (the pointer that jumps)";
    const bpSays = s ? `${s.name}, at its BP (your work tab)` : "no space yet";
    const inIt = here => here ? " (you're in it)" : "";
    return h_flex().id("ram-levels").flex_none().gap(6 * U).items_center()
      .child(this.clipButton(t))
      .child(button("ram-level-meta", "SP\u25b8", lvl === "meta", AMBER, () => this.goMeta(),
        `SP view${inIt(lvl === "meta")}: ${spSays} \u00b7 Click: ${lvl === "meta" ? "the BP view" : "go there"}`, shortcut("ram.meta"), asking > 0))
      .child(button("ram-level-space", "BP\u25b8", lvl === "space", BP_ON, () => this.enter(),
        `BP view${inIt(lvl === "space")}: ${bpSays}${lvl === "space" ? "" : " \u00b7 Click: go there"}`, shortcut("ram.space")));
  }

  // ---------------------------------------------------------------- the clipboard

  // The clipboard's button, in one of three looks: plain; lit (amber) while
  // its editor is open (clipEditing()); red while the clipboard holds
  // something new (clipFresh()): other text than it held when the button was
  // last seen (the pointer on it, a click or ^b y, a press to drag it) or its
  // editor last put back. Drag it onto a Rift line and that text goes there,
  // waiting, as a paste does (over the marked lines when there are some;
  // Rift sees the drag through CLIP_DRAG); onto a
  // terminal, Herdr types the path of a file holding it (written as the
  // pointer reaches the button). A click (^b y) opens it in $EDITOR, in a tab
  // of its own; when the editor quits, what's in the file goes back on the
  // clipboard. A selection in a terminal copies itself (Herdr's
  // copy_on_select), so the button needs no copy of its own. A clipboard
  // too big for a file of Rift's (clipBig) is neither dragged nor edited,
  // and the hint says so.
  clipButton(t) {
    const has = this.clipHas === true, editing = clipEditing(), fresh = this.clipFresh(), big = has && this.clipBig === true;
    const file = has && this.clipFile?.text === this.clipText ? this.clipFile.path : null;
    const n = has ? this.clipLines : 0;
    const color = fresh ? RED : editing ? AMBER : null;
    // The looks in words, for the hint bar (new: also while the pointer that
    // saw it new stays on the button, which is plain again by then).
    const notes = [has && (fresh || this.clipNewHover) && "new since you last looked", editing && "its editor is open"].filter(Boolean);
    const said = notes.length ? ` (${notes.join("; ")})` : "";
    const el = hint(div().id("ram-clip").size(26 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(color ?? t.input).when(fresh, b => b.bg("#3a1118")).when(!fresh && editing, b => b.bg(AMBER + "1f"))
      .cursor_pointer().hover(st => st.bg(t.hover)), "ram-clip",
      has ? `The clipboard: ${n} ${n === 1 ? "line" : "lines"}${said}` + (big ? ` \u00b7 Too big to edit or drag (more than ${CLIP_MAX} characters)`
        : " \u00b7 Click: edit it in your editor (it goes back on the clipboard when you quit)"
        + " \u00b7 Drag: onto a Rift line to paste it there (over the marked lines, if any), onto a terminal to type the path of a file holding it")
        : `The clipboard is empty${said} \u00b7 A selection in a terminal copies itself`, shortcut("ram.clip"), 0,
      (on, cx) => this.hoverClip(on, cx))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.seeClip(cx); if (has && !big) setShared(CLIP_DRAG, { at: Date.now() }); })
      .on_click((_e, cx) => { cx.stop_propagation(); if (shared(CLIP_DRAG)) setShared(CLIP_DRAG, null); this.editClip(cx); })
      .child(svg(CLIP_ICON).size(14 * U).flex_none().text_color(color ?? t.muted));
    return file ? el.drag_paths([file], { on: null }) : el;
  }
  // Whether the clipboard holds something new: other text than what counts
  // as seen (clipSeen).
  clipFresh() { return this.clipHas === true && this.clipSeen !== undefined && this.clipText !== this.clipSeen; }
  // What the clipboard holds now counts as seen: the button isn't red.
  seeClip(cx) {
    if (this.clipSeen === this.clipText) return;
    this.clipSeen = this.clipText;
    cx.notify();
  }
  // The pointer comes onto the button (ON) or leaves it. On it: the clipboard
  // read and its file written (prepClip()), and what it holds is seen; the
  // hint says it was new while the pointer stays.
  hoverClip(on, cx) {
    this.clipHover = on;
    if (!on) {
      if (this.clipNewHover) { this.clipNewHover = false; cx.notify(); }
      return;
    }
    this.prepClip(cx);
    this.clipNewHover = this.clipFresh();
    this.seeClip(cx);
  }
  // Every second while the window is active: what the clipboard holds. Its
  // first look counts as seen (nothing is new yet), and so does any while
  // the pointer is on the button.
  watchClip(cx, active = window()?.active) {
    if (!active) return;
    this.clipSure = false;
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    text = String(text);
    if (this.clipSeen === undefined || this.clipHover || this.clipPending?.text === text) this.clipSeen = text;
    if (this.clipIs(text)) cx.notify();
  }
  // What the clipboard holds (TEXT, as read), kept with its count of lines
  // (as a person counts them: a last newline ends the last line) and whether
  // it's too big to edit or drag (over MAX_OUT), worked out once a text (a
  // copied log of a few MB is 6 to 19 ms of Herdr's engine, too long for
  // every draw of the strip). Whether that changed.
  clipIs(text) {
    const has = text.length > 0;
    if (has === this.clipHas && (!has || text === this.clipText)) return false;
    this.clipHas = has;
    this.clipText = has ? text : "";
    this.clipLines = has ? text.split("\n").length - (text.endsWith("\n") ? 1 : 0) : 0;
    this.clipBig = text.length > MAX_OUT;
    return true;
  }
  // The pointer reached the button: the file a drag carries, written now
  // (named after what's in it, so the same text is the same file; one too
  // big for it is neither written nor hashed). What
  // wl-copy put there for its editor with the window in the back (clipSure)
  // stays what it holds until the window is active again: Herdr's read in the
  // back on Wayland says what the clipboard held as the window went.
  prepClip(cx) {
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    text = String(text);
    if (this.clipSure && window()?.active !== true) text = this.clipText;
    if (this.clipIs(text)) cx.notify();
    if (!this.clipHas || this.clipBig || this.clipFile?.text === text || this.clipWriting === text) return;
    this.clipWriting = text;
    cx.spawn(async cx => {
      const d = await outDir(null);
      const w = d.dir ? await writeOut(d.dir, `clip-${hash(text)}.txt`, text, null) : null;
      if (this.clipWriting === text) this.clipWriting = null;
      if (w?.path && this.clipText === text) { this.clipFile = { text, path: w.path }; cx.notify(); }
    });
  }
  // A click (^b y): the clipboard in $EDITOR, in the space on screen
  // (toolSpace()), as a tool's tab (quitting it goes back where you were).
  // What it holds is seen. One too big for a file of Rift's is said, at once.
  editClip(cx) {
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    text = String(text);
    if (this.clipIs(text)) cx.notify();
    this.seeClip(cx);
    if (!text.length) { notify({ title: "The clipboard is empty", body: "Copy something first.", level: "info", timeout: 3000 }); return; }
    if (text.length > MAX_OUT) {
      notify({ title: "The clipboard is too big to edit", body: `RAM edits and drags up to ${CLIP_MAX} characters.`, level: "info", timeout: 4000 });
      return;
    }
    cx.spawn(async cx => {
      const d = await outDir(null), h = d.dir ? hash(text) : "";
      const w = d.dir ? await writeOut(d.dir, `clip-${h}.txt`, text, null) : null;
      if (!w?.path) { notify({ title: "Couldn't open the clipboard", body: d.error ?? w?.error ?? "", level: "error" }); return; }
      this.openClip(w.path, text, h, cx);
    });
  }
  // (H: TEXT's hash, as its file is named.)
  openClip(path, text, h, cx) {
    const s = this.toolSpace();
    if (!s) return;
    const open = s.tabs.find(t => toolFolderOf(t.id, CLIP_LABEL) === path);
    if (open) { this.showTool(open.id); return; }
    if (opening()) return;
    // What it was, so quitting without a change puts nothing back (what you
    // copied meanwhile stays on the clipboard).
    setShared(CLIP_EDITS, { ...(shared(CLIP_EDITS) ?? {}), [path]: { at: Date.now(), nl: text.endsWith("\n"), seen: false, hash: h } });
    const dir = path.replace(/\/[^/]*$/, "") || "/";
    setShared("ram.opening", { space: s.id, at: Date.now() });
    cx.spawn(async cx => {
      const fail = body => notify({ title: "Couldn't open the clipboard", body, level: "error" });
      try {
        const r = await exec("herdr-app", ["do", "tab.new", "--space", s.id, "--name", "clipboard", "--folder", dir,
          "--argv", JSON.stringify(["exec", "sh", "-c", EDITOR_SH, "sh", path])]);
        let made = {};
        try { made = JSON.parse(r.stdout || "{}"); } catch (_) { made = {}; }
        if (r.code !== 0 || made.error || !made.terminal) fail(made.error || r.stderr.trim() || "herdr-app do tab.new failed");
        else {
          // Its label reaches RAM only after the tab shows: track() knows the tab now.
          if (made.tab) setShared(TOOL_MADE, { tab: made.tab, at: Date.now() });
          await hc(["label", made.terminal, `${CLIP_LABEL}=${path}`]);
        }
      } catch (e) { fail(String(e?.message ?? e)); }
      setShared("ram.opening", null);
      cx.notify();
    });
  }
  // Each clipboard being edited: once its editor's terminal is gone, what's
  // in the file goes back on the clipboard (without a last newline the
  // editor added when the clipboard had none), unless it's what was opened:
  // then nothing changed, and what you copied since stays. One that never
  // opened is let go after CLIP_LET_GO. When one may be let go next.
  clipBack(cx) {
    const edits = shared(CLIP_EDITS) ?? {}, paths = Object.keys(edits);
    if (!paths.length) return Infinity;
    const live = new Set(terminals().filter(t => t.labels?.[CLIP_LABEL]).map(t => t.labels[CLIP_LABEL]));
    let next = null, at = Infinity;
    for (const path of paths) {
      const e = edits[path];
      if (live.has(path)) { if (!e.seen) { next ??= { ...edits }; next[path] = { ...e, seen: true }; } continue; }
      if (!e.seen && Date.now() - (e.at ?? 0) < CLIP_LET_GO) { at = Math.min(at, (e.at ?? 0) + CLIP_LET_GO); continue; }
      next ??= { ...edits };
      delete next[path];
      if (e.seen) this.saveClip(path, e, cx);
    }
    if (next) setShared(CLIP_EDITS, next);
    return at;
  }
  saveClip(path, e, cx) {
    cx.spawn(async cx => {
      let text = null;
      try { text = await readTextFile(path); } catch (_) { text = null; }
      if (text === null) {
        try { const r = await exec("cat", ["--", path]); text = r.code === 0 ? r.stdout : null; } catch (_) { text = null; }
      }
      if (text === null) return;
      const trim = !e.nl && text.endsWith("\n");
      if (trim) text = text.slice(0, -1);
      // (What was opened is at most MAX_OUT long, writeOut()'s most: a longer
      // text is a change, and isn't hashed.)
      if (e.hash && text.length <= MAX_OUT && hash(text) === e.hash) return;
      // On Linux, by wl-copy when it's Wayland's and wl-clipboard is there
      // (WL_CLIP_SH: there at once, front or back, or something else was
      // copied meanwhile, which stays). Elsewhere, and when wl-copy can't, by
      // Herdr (clipFlush()): at once, and read back; on Wayland only while
      // the window is active.
      const how = window()?.platform === "macos" ? "mac" : await clipWayland(path, trim);
      if (how === "ok") {
        this.clipSaved(text, cx);
        // (In the back Herdr's read can't see it: prepClip().)
        this.clipSure = window()?.active !== true;
        return;
      }
      if (how === "other") { this.clipPending = null; return; }
      this.clipPending = { text, seen: undefined, at: 0, tries: 0, away: false, wayland: how !== "mac" && how !== "x11" };
      const next = this.clipFlush(cx);
      if (Number.isFinite(next)) this.ticks?.wake(cx, next);
    });
  }
  // What an editor saved, on the clipboard through Herdr (saveClip()):
  // written, and read back. A Mac's and X11's clipboards take a write from
  // the back too and say at once what they hold: it's there then. On Wayland
  // a window knows the clipboard only while it has the keyboard (the
  // compositor tells it of a change only then: in the back its read says
  // what the clipboard held as it went, from Herdr's own memory when the
  // last copy was Herdr's), and Herdr's write does nothing in the back
  // without the pointer (the Linux PC's run 4c): so it's written, and a read
  // believed, only while the window is active; in the back it waits for the
  // window to be active again (Herdr draws the strip then, and its tick
  // comes: clipJob()). In front a write is there a moment on (the
  // compositor's answer): read again CLIP_CHECK on, and written again that
  // often CLIP_TRIES times, then each CLIP_MS until it's there (a compositor
  // that wants a newer key press or click, as wlroots' do, takes it after
  // the next one; coming back to the front starts the quick ones again).
  // Something else copied meanwhile stays, and ours is dropped: SEEN, what
  // the clipboard held before ours (on Wayland as the window last saw it).
  // An empty read is no copy, and says nothing of what was there before (it
  // is also what Herdr's read says when it knows nothing): the next text
  // read is taken for that. When next.
  clipFlush(cx) {
    const p = this.clipPending;
    if (!p) return Infinity;
    const read = () => { try { return String(cx.read_from_clipboard() ?? ""); } catch (_) { return ""; } };
    const active = window()?.active === true, now = Date.now();
    if (p.wayland && !active) {
      if (p.seen === undefined) p.seen = read() || null;
      p.away = true;
      return Infinity;
    }
    if (p.seen === undefined) p.seen = read() || null;
    else {
      const was = read();
      if (was === p.text) return this.clipSaved(p.text, cx);
      if (was && p.seen !== null && was !== p.seen) { this.clipPending = null; return Infinity; }
      if (p.seen === null) p.seen = was || null;
      if (!active) { p.away = true; return Infinity; }
      if (p.away) p.tries = 0;
      else if (p.tries) {
        const gap = p.tries < CLIP_TRIES ? CLIP_CHECK : CLIP_MS;
        if (now - p.at < gap) return p.at + gap;
      }
    }
    p.at = now; p.tries++; p.away = false;
    cx.write_to_clipboard(p.text);
    if (read() === p.text) return this.clipSaved(p.text, cx);
    if (!active) { p.away = true; return Infinity; }
    return now + CLIP_CHECK;
  }
  // It's there: what its editor put back is seen (nothing new).
  clipSaved(text, cx) {
    this.clipPending = null;
    this.clipIs(text);
    this.clipSeen = this.clipText;
    cx.notify();
    return Infinity;
  }

  // ---------------------------------------------------------------- the keyboard in the side column

  // ctrl-b h moves the keyboard into the side column (it's "focusable", and
  // pane.go sends it "focus"). Its clickable parts are listed as they're drawn
  // (reach()), one outlined: ↑↓ (or j k) move, Enter does what a click does,
  // r renames, ← → fold the main stick's spaces, and Esc gives the keyboard
  // back to the terminal. While it has the keyboard, the
  // keys row shows the keys for the outlined part instead.
  kbStart() { this.kbList = []; }

  // Whether this column has the keyboard (a moment's grace while it arrives).
  kbOn() {
    if (!this.kb) return false;
    if (this.handle?.is_focused?.() || Date.now() - this.kb.since < 500) return true;
    this.kb = null;
    return false;
  }
  // The keyboard comes here (a rename that ended: Herdr already has it here).
  kbTake() {
    if (!this.handle) return;
    this.kb = { at: this.kb?.at ?? 0, since: Date.now() };
    this.handle.focus();
    this.tookKeys();
  }
  // The line being typed in the panel the view you're in shows (Rift's or
  // Files'), while it's open: the keys the column gets go to it.
  typingLine() {
    const panel = sidePanel(level());
    const row = panel === "rift" ? this.rift?.typing : panel === "files" ? this.files?.typing : null;
    return row && !row.done && row.state ? row : null;
  }
  // The column took the keyboard: a dialog or menu open since before this
  // takes it back (keepKeys()), as this may have taken it from one. When,
  // and a count, so two in one millisecond are two.
  tookKeys() { this.tookN = (this.tookN ?? 0) + 1; setShared(KB_TOOK, { at: Date.now(), n: this.tookN }); }
  // A click in Files (or ^b F, the switch's Files) gives the column the
  // keyboard, as ctrl-b h does: Herdr moves it here from the terminal
  // (pane.go left; in a tab split side by side, one step per pane), so it
  // knows where the keys are, hands them back here when its own windows
  // close, and ^b l and Esc take them back to the terminal. A zoomed tab's
  // panes would change instead: there the column takes the keys itself.
  kbClaim() {
    // When (a click in the column, a key that takes it there): a claim made
    // after a view change wins over what that view's column had (kbBack).
    this.kbClaimed = Date.now();
    if (!this.handle || this.kbOn()) return;
    const tab = activeSpace()?.tabs.find(t => t.active);
    if (tab?.zoomed) { this.kbTake(); return; }
    for (let i = 0; i < Math.max(1, Number(tab?.panes) || 1); i++) run("pane.go", { direction: "left" });
  }

  // Each view keeps whether its side column had the keyboard (the user's
  // ask: Rift had it in the SP view, a trip to the BP view and back left it
  // with the terminal, since showing a view's place focuses its pane). When
  // the view changes: the column had it in the view left if it has it now
  // (a click on SP▸ or BP▸) or Herdr hands it back as ^b's bar closes
  // ("focus", just before or after). Once the new view's place shows, its
  // column gets the keyboard back if it had it there, else the terminal
  // keeps it. A claim since (^b d, ^b F, a click in the column) wins, and so
  // does follow taking SP to an agent that needs you.
  kbView(cx) {
    const lvl = level();
    if (this.kbLvl === undefined) { this.kbLvl = lvl; this.kbIn = {}; return; }
    if (this.kbLvl === lvl) return;
    const was = this.kbLvl;
    this.kbLvl = lvl;
    this.kbIn[was] = this.kbOn() || Date.now() - (this.kbHanded ?? 0) < 600;
    this.kbFrom = { was, at: Date.now() };
    cx.timer.after(400, cx => this.kbBack(lvl, cx));
  }
  kbBack(lvl, cx) {
    if (level() !== lvl) return;
    // The change is settled: a "focus" from now on answers a claim (this
    // one's, ^b d's), not ^b's bar closing after the change.
    const from = this.kbFrom;
    this.kbFrom = null;
    const claimed = Math.max(Number(shared(RIFT_CLAIM)) || 0, Number(shared(FILES_CLAIM)) || 0);
    if (claimed >= (from?.at ?? 0) - 1000) return;
    // A click in the column since the change: the keyboard stays where it put it.
    if ((this.kbClaimed ?? 0) >= (from?.at ?? Infinity)) return;
    if (lvl === "meta" && shared("ram.follow") === true && agents().some(a => a.status === "blocked")) return;
    if (this.kbIn[lvl] === true && !sidebarHidden()) { if (!this.kbOn()) this.kbClaim(); }
    else if (this.kbOn()) this.kbLeave();
    cx.notify();
  }

  // A clickable part, ACT its keys: { open, rename, fold(open), scroll, hint }.
  // The outlined one is drawn with a cyan outline over it.
  reach(el, id, act) {
    const at = this.kbList?.length ?? 0;
    this.kbList?.push({ id, ...act });
    if (!this.kbOn() || this.kb.at !== at) return el;
    return el.relative().child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(2).border(1).border_color(CYAN));
  }

  // The column's root takes the keys while it has the keyboard. Tab never
  // comes as a key (the UI kit's root takes it to move between controls), so
  // it is bound in the column's own key context (bindSide()), as the search
  // window binds its own: Files' Tab is its preview.
  kbRoot(el, cx) {
    if (!this.handle) return el;
    return el.key_context(SIDE_CONTEXT).track_focus(this.handle).on_key_down((e, cx) => this.kbKey(e, cx))
      // ⇧ going down or up mid-drag says what a drag of Rift's lines carries
      // (rift.js modifiers()): Herdr tells only the element with the
      // keyboard and those around it, and a press in Rift asks for it.
      .on_modifiers_changed((e, cx) => { if (this.rift && sidePanel(level()) === "rift") this.rift.modifiers(e, cx); })
      .on_action("ram_side.tab", (_e, cx) => this.kbKey({ key: "tab", keystroke: "tab", modifiers: {} }, cx));
  }
  // A keys.json reload drops a script's bindings, so this runs at each ^b h too.
  bindSide(cx) {
    try { cx.bind_keys?.([{ keystroke: "tab", action: "ram_side.tab", context: SIDE_CONTEXT }]); } catch (_) { /* Tab stays the UI kit's */ }
  }

  kbKey(e, cx) {
    // In Files (files.js) the keys are its own (yazi's): it says which it
    // used. A line being typed there takes its own keys too, so this runs
    // even without the keyboard's grace period.
    const panel = sidePanel(level());
    if (this.files && panel === "files" && (this.kbOn() || this.files.typing)) {
      if (this.files.key(e, cx)) { cx.stop_propagation(); cx.notify(); }
      return;
    }
    // In Rift (rift.js) likewise: its keys follow Files' wherever they do
    // the same thing.
    if (this.rift && panel === "rift" && (this.kbOn() || this.rift.typing)) {
      if (this.rift.key(e, cx)) { cx.stop_propagation(); cx.notify(); }
      return;
    }
    if (!this.kbOn()) return;
    const list = this.kbList ?? [], k = e.key;
    if (k === "escape") {
      this.kbLeave();
      cx.stop_propagation();
      cx.notify();
      return;
    }
    this.kb.at = Math.max(0, Math.min(this.kb.at, list.length - 1));
    const it = list[this.kb.at];
    if (k === "down" || k === "j") this.kb.at = Math.min(list.length - 1, this.kb.at + 1);
    else if (k === "up" || k === "k") this.kb.at = Math.max(0, this.kb.at - 1);
    else if (k === "enter") it?.open?.(cx);
    else if (k === "r") it?.rename?.(cx);
    else if (k === "left" || k === "right") it?.fold?.(k === "right", cx);
    else return;
    if (this.kb) list[this.kb.at]?.scroll?.();
    cx.stop_propagation();
    cx.notify();
  }

  // The keyboard back to the terminal (Esc, Files' q, ^b S): to the pane the
  // tab shown has focused, which is where it came from (a click or ctrl-b h),
  // whether or not Herdr knows the column had it.
  kbLeave() {
    this.kb = null;
    const f = focused();
    if (f?.pane) run("pane.focus", { pane: f.pane });
    else if (f?.terminal) run("pane.focus", { terminal: f.terminal });
    else run("pane.go", { direction: "right" });
  }

  // The bottom row: Settings / Keys / Commands / Find. In Files the keys are
  // in the window's hint bar instead (the user's ask), so this row stays.
  kbBottom(compact) {
    // A panel's own keys go on the window's hint bar, so this row stays as
    // it is; the stack's rows put theirs here instead.
    if (!this.kbOn() || sidePanel(level()) !== "stack") return this.keysRow(compact);
    const t = theme(), it = (this.kbList ?? [])[Math.max(0, Math.min(this.kb.at, (this.kbList ?? []).length - 1))];
    const part = (k, what) => h_flex().gap(4 * U).flex_none().items_center()
      .child(div().text_size(10.5 * U).font_semibold().text_color(AMBER).child(keyText(k)))
      .child(div().text_size(10.5 * U).text_color(t.muted).child(what));
    const row = h_flex().id("ram-kb-keys").h(KEYS_H).flex_none().px(10 * U).gap(10 * U).items_center().overflow_hidden()
      .border_t(1).border_color(CYAN);
    return row
      .child(part("up down", "move"))
      .when(Boolean(it?.open), el => el.child(part("enter", it.hint ?? "open")))
      .when(Boolean(it?.rename), el => el.child(part("r", "rename")))
      .when(Boolean(it?.fold), el => el.child(part("left right", "fold")))
      .child(part("escape", "back"));
  }

  // ---------------------------------------------------------------- shared parts

  control(id, label, action) {
    const t = theme();
    return div().id(id).px(9 * U).h(24 * U).flex_none().rounded(3).flex().items_center()
      .border(1).border_color(t.border).text_size(12 * U).text_color(t.foreground)
      .cursor_pointer().hover(s => s.bg(t.raised))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); action(); }).child(label);
  }

  // A small button: 22 x 15, or a square of `side` px. TIP: its hint (KEY its
  // key, DEPTH how deep it sits in parts with hints of their own).
  mini(id, label, tip, action, side = null, key = "", depth = 0) {
    const t = theme();
    return hint(div().id(id).w(side ?? 22 * U).h(side ?? 15 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(t.input).text_size((side ? 13 : 12) * U).text_color(t.muted).cursor_pointer(), id, tip, key, depth)
      .hover(st => st.bg(t.hover).text_color(AMBER))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); action(cx); }).child(label);
  }

  // Search's button for space S, drawn as meta's d diff: its ^b key in amber,
  // then "search" (the window over the window, search.js).
  searchButton(s) {
    const t = theme(), k = this.key("rg"), full = shortcut("rg");
    return h_flex().id("ram-rg").h(15 * U).px(5 * U).gap(4 * U).flex_none().items_center().rounded(2)
      .border(1).border_color(t.input)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, "ram-rg", `Search ${s.name} \u00b7 Click: the search window, at the terminal you're in`, full))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.search(cx, s); })
      .children(k ? [div().text_size(10 * U).font_semibold().text_color(AMBER).child(k)] : [])
      .child(div().text_size(10 * U).text_color(t.muted).child("search"));
  }

  windowButtons() {
    if (!window()?.buttons) return [];
    return [["min", "_", "window.minimize"], ["max", "[]", "window.maximize"], ["close", "x", "window.close"]]
      .map(([id, text, command]) => this.control(`ram-${id}`, text, () => run(command)));
  }

  newSpace(size = NEW_W) {
    const t = theme(), k = shortcut("space.new");
    return div().id("ram-new-space").w(size).h(size).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_dashed().border_color(t.input).text_size(15 * U).text_color(t.muted).cursor_pointer()
      .hover(st => st.bg(t.hover).text_color(AMBER))
      .when(true, el => hint(el, "ram-new-space", "New space \u00b7 Click: push a new space onto the stack", k))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); run("space.new"); }).child("+");
  }

  menu(spec, cx) {
    cx.stop_propagation();
    openOverlay({ mod: "menu", kind: "popup", width: 200, ...spec });
  }

  // + for a space's tabs: push a frame (the new-tab menu in that space).
  // A square of SIDE px.
  pushTab(s, side) {
    const k = shortcut("newmenu");
    return this.mini(`tab-new-${s.id}`, "+", `Push a frame: a new tab in ${s.name} \u00b7 Click: the menu of what to start (a terminal or an agent)`, () => {
      run("space.select", { id: s.id });
      openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 });
    }, side, k);
  }

  // A tab's own x, shown while the pointer is on that tab: closes it, as
  // Herdr's tab bar does (Herdr asks first only for a space's last tab).
  // Hidden, its spot is part of the tab (a click there shows the tab).
  closeX(id, tabId, size, shown) {
    const t = theme();
    return div().id(id).size(size).flex_none().flex().items_center().justify_center().rounded(2)
      .text_color(shown ? t.muted : "#00000000")
      .when(shown, el => hint(el.cursor_pointer().hover(st => st.bg(t.hover).text_color(RED)), id,
        "Close this tab \u00b7 Click: close it (Herdr asks first only for a space's last tab)", shortcut("tab.close"), 1))
      .on_mouse_down("left", (_e, cx) => { if (!shown) return; cx.stop_propagation(); })
      .on_click((_e, cx) => { if (!shown) return; cx.stop_propagation(); run("tab.close", { id: tabId }); })
      .child(svg("mods/pane/close.svg").size(size * 0.7));
  }

  // Which tab the pointer is on (its x shows). (A drawing of the sticks
  // notes the frames it draws: rams() lets go of one it no longer draws.)
  hovering(id) {
    this.hoverable?.add(id);
    return (hovered, cx) => {
      if (hovered) this.hoverTab = id;
      else if (this.hoverTab === id) this.hoverTab = null;
      cx.notify();
    };
  }

  // ---------------------------------------------------------------- drag to reorder

  // As Herdr's own lists do it: press a space (or a tab), move onto another of
  // its group (spaces on the same machine, tabs of the same space) and let go
  // there to move it to that spot. A line shows where it will land; a click
  // without moving still just goes in. this.drag = { kind, id, group, over }.
  grab(kind, id, group) { this.drag = { kind, id, group, over: id }; }

  // A space or tab others can be dropped on: MOVE(from) puts FROM at its spot.
  // A drag needs the button still down: a press whose release this part never
  // heard about (a plain click on a STACK row left the drag on, so moving the
  // pointer drew the drop line) ends on the next move without it.
  droppable(el, kind, id, group, move) {
    return el
      .on_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d || d.kind !== kind) return;
        if (e?.pressed_button !== "left") { this.drag = null; cx.notify(); return; }
        const over = d.group === group ? id : null;
        if (d.over !== over) { d.over = over; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const d = this.drag;
        if (!d || d.kind !== kind) return;
        this.drag = null;
        if (d.over === id && d.id !== id) move(d.id);
        cx.notify();
      });
  }

  // While dragging, the dragged one dims and the one under the pointer gets a
  // line on the side it will land: before it when moving up (or left), after
  // it otherwise. ORDER: the ids as they are now. AXIS: "y" a column, "x" a row.
  dragMarks(el, kind, id, order, axis) {
    const d = this.drag;
    if (!d || d.kind !== kind || d.over === d.id) return el;
    if (d.id === id) return el.opacity(0.5);
    if (d.over !== id) return el;
    const before = order.indexOf(d.id) > order.indexOf(id);
    const line = div().absolute().bg(AMBER);
    return el.child(axis === "y"
      ? line.left(0).right(0).h(2).when(before, l => l.top(0)).when(!before, l => l.bottom(0))
      : line.top(0).bottom(0).w(2).when(before, l => l.left(0)).when(!before, l => l.right(0)));
  }

  moveSpace(from, to) {
    const index = spaces().findIndex(x => x.id === to);
    if (index !== -1) run("space.move", { id: from, index: index + 1 });
  }

  moveTab(spaceId, from, to) {
    const index = spaces().find(x => x.id === spaceId)?.tabs.findIndex(x => x.id === to) ?? -1;
    if (index !== -1) run("tab.move", { id: from, index: index + 1 });
  }

  // A heap row or a block: the agent (its pane, or a peek for a sub-agent); a
  // command: a peek at its output, over the tab you're on.
  open(a) {
    if (a.proc) { this.seeProc(a); run("terminal.peek", { terminal: a.address }); return; }
    if (a.status === "dead" || a.status === "unavailable") return;
    if (a.child) run("terminal.peek", { terminal: a.address });
    else if (a.address && !["shell", "mod"].includes(a.status)) run("agent.focus", { terminal: a.address });
    else if (a.pane) run("pane.focus", { pane: a.pane });
  }

  // ---------------------------------------------------------------- meta: the space sticks

  // A block's own width: room for its light and its name, up to CHARS letters.
  blockW(a, small = false, chars = small ? 6 : 12) {
    return (small ? 10 : 18) * U + Math.min(chars, blockText(a).length) * CHAR_W;
  }

  // One heap block on the map: an agent, a terminal or a mod running in a tab.
  // WIDTH: as fitBlocks() gave it room (its name truncates), else its own.
  block(a, data, small = false, width = null) {
    const t = theme(), state = a.status ?? "shell";
    return h_flex().id(`block-${a.address || a.pane}`).h(small ? KID_H : BLOCK_H).w(width ?? this.blockW(a, small)).flex_none()
      .px(4 * U).gap(4 * U).items_center().rounded(2).overflow_hidden()
      .bg(CELL[state] ?? CELL.shell).border(1).border_color(a.focused ? AMBER : state === "done" ? CYAN : (LED[state] ?? LED.shell) + "66")
      .when(true, el => hint(el, `block-${a.address || a.pane}`, tipOf(a), "", 1))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.open(a); })
      .child(led(a, small ? 5 : 6, this.motion()))
      .child(div().min_w(0).truncate().text_size((small ? 10 : 11) * U)
        .text_color(state === "blocked" ? "#ffd0d4" : state === "dead" ? t.dim : t.foreground).child(blockText(a)));
  }

  // A space as a stick of memory, as tall as its block: STACK frames (tabs,
  // each pointing at its blocks) over the dashed divider, HEAP (its agents,
  // the oldest at the bottom) growing up under it, each in a half of its own
  // that scrolls (halves.js), its git line, and the gold pins.
  region(s, i, data, width, sum, height) {
    const t = theme(), live = data.spaceById.get(s.id);
    const blocked = faultsIn(data, s.id);
    const done = doneIn(data, s.id);
    // Every row fits inside the stick: its border (1 px each side) and a row's
    // padding (6 * U each side) leave INNER px, and each row's parts are sized
    // to it here, so nothing is cut off at the stick's edge.
    const inner = width - 2 - 12 * U, GAP = 6 * U;
    // The header: address, name (a few letters at least), @machine, faults,
    // finished agents (+n). In a narrow stick FAULT n becomes !n, +n goes, then
    // @machine truncates and goes (the hint and the dashed outline still say
    // where the space is).
    const faultW = compact => textW(compact ? `!${blocked}` : `FAULT ${blocked}`, (compact ? 10 : 10.5) * U) + (compact ? 6 : 8) * U + 2;
    const headUsed = (compact, withDone = done > 0) => textW(ADDR(i), 11 * U) + GAP + Math.min(textW(s.name ?? "", 12 * U), textW("abc", 12 * U))
      + (blocked ? GAP + faultW(compact) : 0) + (withDone ? GAP + finishedW(done) : 0);
    const tight = blocked > 0 && headUsed(false) > inner;
    const showDone = done > 0 && headUsed(tight) <= inner;
    const machineW = s.machine ? Math.min(textW(`@${s.machine}`, 10.5 * U), 70 * U, inner - headUsed(tight, showDone) - GAP) : 0;
    const header = h_flex().id(`head-${s.id}`).h(HEADER_H).flex_none().px(6 * U).gap(GAP).items_center().border_b(1).border_color(t.border)
      .cursor_pointer()
      .when(true, el => hint(el, `head-${s.id}`, `${ADDR(i)} ${s.name}${s.machine ? " @" + s.machine : ""} \u00b7 Click: show it, at its BP \u00b7 Drag: move it`))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); if (live) this.grab("space", s.id, s.machine ?? ""); })
      .on_click(() => { if (live) this.go(s.id); })
      .child(div().flex_none().text_size(11 * U).text_color(CYAN).child(ADDR(i)))
      .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(s.active ? AMBER : t.foreground).child(s.name))
      .when(machineW >= textW("@ab", 10.5 * U), el => el.child(div().flex_none().max_w(machineW).truncate().text_size(10.5 * U)
        .text_color(t.dim).child(`@${s.machine}`)))
      .when(blocked > 0, el => el.child(fault(blocked, tight, `headfault-${s.id}`)))
      .when(showDone, el => el.child(finished(done, `headdone-${s.id}`)));
    const label = text => div().h(LABELS_H).flex_none().px(6 * U).text_size(10 * U).text_color(t.dim).child(text);
    // STACK's frames over HEAP's blocks (the newest on top, the oldest at the
    // bottom), each half as tall as the other whatever it holds (halves.js):
    // the box's inside less its fixed parts (the header, both labels, the
    // divider, the gap and the git line), shared out equally. Each half
    // scrolls; its labels count them all.
    const born = bornOf(data);
    const heap = heapOf(data, s.id).sort((a, b) => born(b) - born(a));
    const room = Math.max(0, height - PINS_H - 2 - (HEADER_H + 2 * LABELS_H + DIVIDER_H + 8 * U + BOTTOM_H)) / 2;
    // A frame row: its pointers' mark, &n (*n where a pointer points), then the
    // arrow and the blocks (fitBlocks). SP is on one frame in all the sticks;
    // each stick's BP is on its work tab, white on the space you work in and dim
    // on the others; while follow is away, a dim RET on its return address. One
    // pointer is written out (SP\u25b8, BP\u25b8, RET\u25b8), two by their initials
    // (SB\u25b8, BR\u25b8), each in its color. A command's block (procs.js) shows
    // its state as an agent's does.
    const frameRoom = inner - SP_W - NUM_W - 2 * BLOCK_GAP;
    const spTab = this.spAt?.tab ?? null, retTab = this.retAt?.tab ?? null;
    const bpId = live ? workTab(live)?.id : null, bright = Boolean(live) && this.frameId === s.id;
    const bpColor = bright ? BP_ON : t.dim;
    // (The commands by terminal, found once for every stick.)
    const procOf = data.procOf ??= new Map(data.procs.map(p => [p.address, p]));
    const frameRow = f => {
      const real = live && live.tabs?.some(x => x.id === f.id);
      const isSP = f.id === spTab, isBP = f.id === bpId, isRET = f.id === retTab, here = isSP;
      const lazygit = Boolean(real && isLazygitTab(f.id));
      const items = lazygit ? [] : f.windows.flatMap(a => [{ a: procOf.get(a.address) ?? a, small: false },
        ...(data.descendants.get(a.address) ?? []).map(kid => ({ a: kid, small: true }))]);
      const running = items.some(x => !x.small && x.a.status === "working");
      const fitted = fitBlocks(items.map(x => ({ natural: this.blockW(x.a, x.small), readable: this.blockW(x.a, x.small, 3),
        least: x.small ? KID_MIN : BLOCK_MIN })), frameRoom);
      const arrowW = fitted.arrow;
      const ptrs = [isSP && ["S", "SP", AMBER], isBP && ["B", "BP", bpColor], isRET && ["R", "RET", RET_DIM]].filter(Boolean);
      const sp = h_flex().id(`ptr-${f.id}`).w(SP_W).flex_none().items_center().text_size(10.5 * U).font_semibold();
      if (ptrs.length === 1) sp.child(div().text_color(ptrs[0][2]).child(`${ptrs[0][1]}\u25b8`));
      else if (ptrs.length) sp.children(ptrs.map(([k, , c]) => div().text_color(c).child(k))).child(div().text_color(ptrs[0][2]).child("\u25b8"));
      const bpTip = bright ? "BP\u25b8: your work tab here, the one the BP view shows" : `BP\u25b8: ${s.name}'s work tab`;
      const ptrTip = isSP ? `SP\u25b8${isBP ? " and BP\u25b8" : ""}: the tab the SP view shows \u00b7 Click: BP here`
        : [isBP && bpTip, isRET && "RET\u25b8: follow takes SP back here once you've answered"].filter(Boolean).join(" \u00b7 ");
      if (ptrTip) hint(sp, `ptr-${f.id}`, ptrTip, isSP ? shortcut("ram.bp") : "", 1);
      if (isSP) sp.cursor_pointer().on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); this.bpHere(); });
      if (isSP && this.spPulsing) sp.loop("opacity", { from: 0.45, to: 1, period: 1000 });
      // The arrow from &n to its blocks: a line, then the drawn head (it carries the
      // line on to its tip), both centered on the row so they meet; a working tab
      // sends a green dot along it.
      const arrow = h_flex().relative().w(arrowW).h(FRAME_H).flex_none().items_center()
        .child(div().flex_1().h(1 * U).bg(t.dim))
        .child(svg(ARROW_HEAD).w(5 * U).h(8 * U).flex_none().text_color(t.dim));
      if (running && this.motion()) arrow.child(div().absolute().top(FRAME_H / 2 - 2 * U).size(4 * U).rounded_full().bg(GREEN)
        .loop("left", { from: 0, to: arrowW - 9 * U, period: 900 }));
      const row = h_flex().id(`frame-${f.id}`).relative().h(FRAME_H).flex_none().px(6 * U).gap(BLOCK_GAP).items_center().overflow_hidden()
        .when(here, el => el.bg(AMBER + "14"))
        .when(true, el => hint(el, `frame-${f.id}`, `${s.name} / ${REF(f.index, isSP || isBP || isRET)} ${f.name}${!real ? " (closed)"
          : `${f.settled ? " (settled)" : ""} \u00b7 Click: show it \u00b7 Drag: move it \u00b7 Right-click: its menu`}`, "", 0, real ? this.hovering(f.id) : null))
        .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); if (real) this.grab("tab", f.id, s.id); })
        .on_click(() => { if (real) this.go(s.id, f.id); })
        .when(Boolean(real), el => el.on_mouse_down("right", (_e, cx) =>
          this.menu({ props: { tab: "tab", target: { id: f.id, space: s.id } } }, cx)))
        .child(sp)
        .child(div().w(NUM_W).flex_none().text_size(11 * U).text_color(isSP ? AMBER : isBP ? (bright ? BP_ON : t.muted) : isRET ? RET_DIM : t.dim)
          .child(REF(f.index, isSP || isBP || isRET)))
        .child(arrow);
      if (lazygit) row.child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(CYAN).child(f.named ? f.name : "lazygit"));
      fitted.widths.forEach((w, k) => row.child(this.block(items[k].a, data, items[k].small, w)));
      if (fitted.more) {
        const left = items.slice(fitted.widths.length).map(x => blockText(x.a));
        row.child(hint(div().id(`more-${f.id}`).w(moreW(fitted.more)).flex_none().text_size(10 * U).text_color(t.dim),
          `more-${f.id}`, `+${fitted.more} more: ${left.join(", ")}`, "", 1).child(`+${fitted.more}`));
      }
      if (real && this.hoverTab === f.id) row.child(div().absolute().right(2 * U).top(1 * U).bg(t.background).rounded(2)
        .child(this.closeX(`framex-${f.id}`, f.id, FRAME_H - 2 * U, true)));
      if (!real) return row;
      return this.dragMarks(this.droppable(row, "tab", f.id, s.id, from => this.moveTab(s.id, from, f.id)),
        "tab", f.id, live.tabs.map(x => x.id), "y");
    };
    const heapRow = a => {
      const red = a.status === "blocked", fin = a.status === "done", ptr = a.tab === spTab || a.tab === bpId;
      const ref = REF(a.tab_index, ptr), name = `${a.program?.name || "agent"}${a.child ? " \u21b3" : ""}`, status = STATUS[a.status] ?? "";
      // Its light, &n, name, what it's doing and its state, in INNER px: in a
      // narrow stick the state's word goes first (the light and the row's color
      // still say it, the hint in words), then the name truncates.
      const nameW = Math.min(textW(name, 11.5 * U), 110 * U), statusW = status ? textW(status, 10.5 * U) : 0;
      const fixed = n => 6 * U + textW(ref, 10.5 * U) + n * GAP;
      const showStatus = Boolean(status) && inner - fixed(4) - statusW >= Math.min(nameW, textW("abc", 11.5 * U));
      const nameMax = Math.max(0, Math.min(110 * U, inner - (showStatus ? fixed(4) + statusW : fixed(3))));
      return h_flex().id(`alloc-${a.address}`).h(HEAP_H).flex_none().px(6 * U).gap(GAP).items_center().cursor_pointer()
        .when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa")).hover(st => st.bg(red ? "#3a1520" : t.hover))
        .when(true, el => hint(el, `alloc-${a.address}`, tipOf(a)))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.open(a); })
        .child(led(a, 6, this.motion()))
        .child(div().flex_none().text_size(10.5 * U).text_color(a.tab === spTab ? AMBER : a.tab === bpId && bright ? BP_ON : t.dim).child(ref))
        .child(div().flex_none().max_w(nameMax).truncate().text_size(11.5 * U).text_color(red ? "#ffd0d4" : t.foreground).child(name))
        .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.dim).child(besides(a)))
        .when(showStatus, el => el.child(div().flex_none().text_size(10.5 * U).when(fin, d => d.font_semibold())
          .text_color(red ? RED : fin ? CYAN : t[a.status] ?? t.dim).child(status)));
    };
    // What each half brings into view (halves.js), as SP or BP moves there
    // (follow too): the frame SP is on in this space, else the stick's BP,
    // and that tab's agent (one that needs you first).
    const pointed = s.floors.some(f => f.id === spTab) ? spTab : bpId;
    const pointedHeap = heap.filter(a => a.tab === pointed);
    const heapAt = pointedHeap.find(a => a.status === "blocked") ?? pointedHeap[0] ?? null;
    const hv = this.halvesOf(s.id), zoom = settings()?.zoom;
    const stackHalf = half(hv.stack, { id: `region-stack-${s.id}`, room, zoom, scale: this.screen?.scale,
      target: pointed && s.floors.some(f => f.id === pointed) ? `frame-${pointed}` : null,
      items: s.floors.map(f => ({ key: `frame-${f.id}`, h: FRAME_H, draw: () => frameRow(f) })) });
    const heapHalf = half(hv.heap, { id: `region-heap-${s.id}`, room, zoom, scale: this.screen?.scale, bottom: true,
      target: heapAt ? `alloc-${heapAt.address}` : null,
      items: heap.map(a => ({ key: `alloc-${a.address}`, h: HEAP_H, draw: () => heapRow(a) })) });
    // Its git as marks (↑2 ±3 ⌂, or ✓); the hint says them in words on one line.
    const repo = Boolean(live && sum?.repo);
    const bottom = h_flex().h(BOTTOM_H).flex_none().px(6 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
      .child(h_flex().id(`git-${s.id}`).flex_1().min_w(0).h_full().gap(6 * U).items_center().overflow_hidden().text_size(11 * U)
        .when(repo, el => hint(el.cursor_pointer().hover(st => st.bg(t.hover)), `git-${s.id}`, `${sum.tip} \u00b7 Click: lazygit`, shortcut("lazygit"))
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.openLazygitIn(live, cx); }))
        .when(Boolean(sum?.head?.text), el => el.child(headGroup(sum.head, t.muted)))
        .children(marks(sum)))
      .when(Boolean(live), el => el.child(this.pushTab(s, 17 * U)));
    // Its outline: cyan while ^b w's navigate mode is on it, amber for the space you're in.
    const box = v_flex().relative().w(width).flex_1().min_h(0).rounded(2).bg(s.active ? "#0f1c15" : "#0b130f")
      .border(1).border_color(navigating() === s.id ? CYAN : s.active ? AMBER : t.border)
      .when(Boolean(s.machine), el => el.border_dashed())
      .child(header).child(label(`STACK \u2193  ${s.floors.length}`)).child(stackHalf)
      .child(divider(`region-divider-${s.id}`, t, 12 * U, i === 1 ? this.screen : null, zoom))
      .child(heapHalf)
      .child(label(`HEAP \u2191${heap.length ? "  " + heap.length : ""}`))
      .child(div().h(8 * U).flex_none())
      .child(bottom);
    if (blocked) {
      // A fault: the region's outline flashes red.
      const flash = div().absolute().top(0).left(0).w(width).h_full().rounded(2).border(1).border_color(RED);
      if (this.motion()) flash.loop("opacity", { from: 0.15, to: 1, period: 900 });
      box.child(flash);
    }
    // Gold contact pins along the bottom edge, with the key notch (halves.js
    // goldPins(): as many as fit inside its border on the screen's pixels).
    const pins = goldPins(width, PINS_H, settings()?.zoom, this.screen?.scale);
    const region = v_flex().id(`region-${s.id}`).relative().w(width).h(height).flex_none().gap(0)
      .when(Boolean(live), el => el.on_mouse_down("right", (_e, cx) =>
        this.menu({ height: 260, props: { tab: "space", target: { id: s.id } } }, cx)))
      .child(box).child(pins);
    // Drag a region by its name onto another to move that space there.
    if (!live) return region;
    return this.dragMarks(this.droppable(region, "space", s.id, s.machine ?? "", from => this.moveSpace(from, s.id)),
      "space", s.id, orderOf(data), "x");
  }

  // Sizes come in screen points; the parts are drawn in px that zoom scales.
  // Each copy's root: its size (in design px), and a drag ends when the button
  // goes up anywhere in it (not on a spot to drop) or the pointer leaves it.
  // Leaving doesn't end Files' own: Herdr's file drag comes with it and makes
  // the pointer read as gone, so Files ends that one itself (dragAway()).
  sized(el) {
    const off = cx => { if (this.drag) { this.drag = null; cx.notify(); } };
    return el.on_size_change((size, cx) => {
      const z = settings()?.zoom || 1, w = size.width / z, h = size.height / z;
      if (w !== this.size.width || h !== this.size.height) { this.size = { width: w, height: h }; cx.notify(); }
    })
      .on_mouse_up("left", (_e, cx) => off(cx))
      .on_hover((hovered, cx) => { if (!hovered && this.drag?.kind !== "files") off(cx); });
  }

  // SP▸ on the sticks pulses for SP_PULSE_MS after SP moves (to another tab
  // or space) and after the window becomes active (and when the sticks first
  // draw), then stays still, solid amber: a pulse that never stops kept an
  // idle window redrawing about 30 times a second (round 17, N3). Whether it
  // pulses in this drawing; each pulse has a timer that draws the sticks once
  // more as it ends, so the loop goes. That timer is made before the one
  // before it is cancelled, and a drawing that finds its pulse without one
  // makes it: a render Herdr cuts off (at 50 ms: uncatchable) between the
  // pulse and its timer still leaves a timer to end what's on screen.
  spPulse(cx) {
    const sp = this.spAt, at = sp ? `${sp.space}\u0000${sp.tab}` : "", active = this.motion();
    if (at !== this.pulseAt || (active && this.pulseActive !== true)) {
      this.pulseAt = at;
      this.pulseUntil = Date.now() + SP_PULSE_MS;
    }
    this.pulseActive = active;
    const on = active && Date.now() < this.pulseUntil;
    if (on && this.pulseEnds !== this.pulseUntil) {
      const before = this.pulseTask;
      this.pulseTask = cx.timer.after(this.pulseUntil - Date.now(), cx => { this.pulseTask = null; cx.notify(); });
      this.pulseEnds = this.pulseUntil;
      before?.cancel?.();
    }
    return on;
  }

  // A stick's two halves (halves.js), kept by its space's id. Their scroll
  // positions can't be made while drawing (Herdr refuses it): init makes
  // them for the spaces there are then (sticksHalves()), and the copy's
  // timer for a stick drawn without them since (halvesJob()); until then it
  // scrolls as any list does, without bringing rows into view.
  halvesOf(id) {
    this.halves ??= new Map();
    let hv = this.halves.get(id);
    if (!hv) { hv = { stack: new Half(), heap: new Half() }; this.halves.set(id, hv); }
    this.drawingHalves?.add(id);
    return hv;
  }
  sticksHalves(ids) {
    this.halves ??= new Map();
    for (const id of ids) if (!this.halves.has(id)) this.halves.set(id, { stack: new Half(ScrollHandle.new()), heap: new Half(ScrollHandle.new()) });
  }
  // The sticks' scroll positions (the copy's timer, after it draws): made
  // for the halves of the sticks drawn without one, and let go for the
  // sticks its last whole drawing no longer drew (a space gone). It draws
  // nothing (the next drawing takes them) and reads nothing of Herdr's;
  // nothing to do by the clock.
  halvesJob() {
    for (const [id, hv] of this.halves ?? []) {
      if (this.drewHalves && !this.drewHalves.has(id)) {
        for (const x of [hv.stack, hv.heap]) { try { x.handle?.release?.(); } catch (_) { /* let go already */ } }
        this.halves.delete(id);
        continue;
      }
      for (const x of [hv.stack, hv.heap]) if (!x.handle) x.handle = ScrollHandle.new();
    }
    return Infinity;
  }

  // meta, under the terminal: every space as a stick of memory, side by side,
  // as tall as this block, all the same width (narrowing to 80% of the least
  // before they scroll sideways). Nothing sweeps across them (the scan line
  // went, the user's ask). The main stick (0x00 @) is the side column in meta
  // (metaSide()).
  rams(cx) {
    const t = theme(), ps = panes(), data = readScene(this);
    // The exit history only shows here (agents that just ended, as "freed").
    this.update(data);
    this.checkExits(cx);
    const width = this.size.width;
    // One width for every region, narrower (down to 80% of the least) so they
    // all fit, and the row's width (each stick and its gap, added one by one).
    const fit = n => {
      const avail = width - (32 * U + NEW_W + REGION_GAP * n);
      const each = Math.max(REGION_MIN_W * 0.8, Math.min(REGION_W, Math.floor(avail / Math.max(1, n))));
      let w = 0;
      for (let k = 0; k < n; k++) w = w + each + REGION_GAP;
      return { each, contentW: w + NEW_W + 32 * U };
    };
    // A row of more than STICKS_WHOLE sticks wider than the copy draws only
    // the sticks within its width of what shows, each way (shownSticks()),
    // the others as empty boxes of their size, whose towers aren't worked
    // out either: a stick costs 0.2 to 0.6 ms in Herdr's engine (the
    // Mac's), so 400 drawn whole were over Herdr's 50 ms, and it stays the
    // same however many there are. Up to that many every stick draws, as
    // always.
    let size = null, shown = null;
    const sized = n => { if (!shown) { size = fit(n); shown = this.shownSticks(n, size.each, width, size.contentW); } return shown; };
    // Each space and its tabs.
    const blocks = towers(data, this.history, (k, n) => { const w = sized(n); return k >= w.lo && k < w.hi; });
    sized(blocks.length);
    // The pointers, once for every stick (region()), and whether SP's mark pulses.
    this.spAt = spPlace();
    this.retAt = live(shared(RET));
    this.frameId = frameSpace()?.id ?? null;
    this.spPulsing = this.spPulse(cx);
    const items = blocks.map((s, i) => ({ s, i: i + 1, w: size.each }));
    const regionH = Math.max(REGION_MIN_H, this.size.height - 24 * U);
    const contentW = size.contentW;
    // The sticks this drawing draws (halvesOf()), kept once it's whole: the
    // timer lets go of the scroll positions of those it no longer draws (a
    // stick only out of sight keeps its own).
    this.drawingHalves = new Set();
    // The frames it draws (hovering()): a frame under the pointer that isn't
    // drawn any more (its half scrolled it into an empty box, or its stick
    // out of the row's drawing) never hears the pointer leave it.
    this.hoverable = new Set();
    const regions = h_flex().id("ram-regions").w(Math.max(width, contentW)).h(regionH + 24 * U).justify_center().items_start()
      .gap(REGION_GAP).px(16 * U).py(12 * U)
      .children(items.map((x, k) => {
        if (k >= shown.lo && k < shown.hi) return this.region(x.s, x.i, data, x.w, this.gitInfo ? this.gitInfo.summary(x.s, ps) : null, regionH);
        this.drawingHalves.add(x.s.id);
        return div().w(x.w).h(regionH).flex_none();
      }))
      .when(!blocks.length, el => el.child(div().text_size(13 * U).text_color(t.muted).child("No regions yet: open a space to allocate one.")))
      // + (a new space): a square as wide as NEW_W. (follow and e are in the settings window.)
      .child(v_flex().id("ram-stick-buttons").flex_none().gap(6 * U).child(this.newSpace()));
    this.drewHalves = this.drawingHalves;
    this.drawingHalves = null;
    // What the row shows is this drawing's only once it's whole (a drawing
    // Herdr cuts off leaves the last one on screen, the one the wheel and the
    // pointer move over: sticksMoved()).
    this.sticksDrawn = shown.drawn;
    if (this.hoverTab && !this.hoverable.has(this.hoverTab)) this.hoverTab = null;
    this.hoverable = null;
    // (Its scroll position is always the copy's own handle's: a row drawn
    // whole too, or Herdr keeps it in one of its own, and the row jumped to
    // the other's as it went past STICKS_WHOLE sticks or back. A row drawn
    // in part: drawn again when what comes on screen wasn't drawn, the
    // wheel's step, or any pointer move or left release in the window (window
    // observers: while its scrollbar's thumb is dragged, the pointer on the
    // row or off it, gpui-base's scrollbar stops each move before the row's
    // own listeners hear it, and a press on its track jumps the row with no
    // move at all; the release after it is heard): sticksMoved().)
    const scroller = div().id("ram-rams-scroll").size_full().overflow_x_scrollbar()
      .when(Boolean(this.sticksScroll), el => el.track_scroll(this.sticksScroll))
      .when(shown.windowed, el => el.on_scroll_wheel((e, cx) => this.sticksMoved(e, cx))
        .on_window_mouse_move((_e, cx) => this.sticksMoved(null, cx))
        .on_window_mouse_up("left", (_e, cx) => this.sticksMoved(null, cx)));
    return this.sized(v_flex().id("ram-rams").relative().size_full().overflow_hidden())
      .child(scroller.child(regions));
  }
  // Which of N sticks (EACH wide, REGION_GAP apart, 16 * U in) this drawing
  // draws: { lo, hi } (from lo up to, not with, hi), all of them in a row
  // of up to STICKS_WHOLE or one that fits; past that, the ones within a
  // width of the copy's (WIDTH) of what shows each way, as its scroll
  // position has it now, and what that is (drawn: rams() keeps it once the
  // drawing is whole, for sticksMoved()).
  shownSticks(n, each, width, contentW) {
    const h = this.sticksScroll;
    const all = { lo: 0, hi: n, windowed: false, drawn: null };
    if (n <= STICKS_WHOLE || contentW <= width || !h) return all;
    const x = Math.max(0, Math.min(contentW - width, scrollX(h))), step = each + REGION_GAP, first = 16 * U;
    const lo = Math.max(0, Math.floor((x - width - first) / step)), hi = Math.min(n, Math.ceil((x + 2 * width - first) / step));
    return { lo, hi, windowed: true, drawn: { lo, hi, n, width, contentW, left: first + lo * step, right: first + hi * step - REGION_GAP } };
  }
  // The row of sticks scrolled (E: the wheel's step; null: the pointer
  // moved anywhere in the window, as while its scrollbar's thumb is
  // dragged, or the left button went up, as after a press on its track):
  // drawn again when what shows, or what this step brings on screen, wasn't
  // drawn. (Herdr's zoom is read for a wheel's step only: a pointer move
  // costs a look at where the row is.)
  sticksMoved(e, cx) {
    const d = this.sticksDrawn;
    if (!d) return;
    const x = Math.max(0, Math.min(d.contentW - d.width, scrollX(this.sticksScroll)));
    const step = e ? Math.max(Math.abs(Number(e?.delta?.x) || 0), Math.abs(Number(e?.delta?.y) || 0)) / (Number(settings()?.zoom) || 1) : 0;
    if ((d.lo > 0 && x - step < d.left) || (d.hi < d.n && x + d.width + step > d.right)) cx.notify();
  }

  // meta's side column: the main stick (0x00 @, all.js) over .rodata and the
  // keys. The main stick has what the space level's column shows (the spaces,
  // the agents, the git) for every space at once; lazygit is on each space
  // stick's git line and ^b g.
  metaSide(cx) {
    const t = theme(), data = readScene(this);
    const pad = 6 * U, below = machinesHeight((this.machines ?? []).length) + KEYS_H;
    const w = Math.max(160 * U, this.size.width - 2 - 2 * pad), h = Math.max(150 * U, this.size.height - 2 - SWITCH_H - below - 2 * pad);
    this.kbStart();
    return this.sized(this.kbRoot(v_flex().id("ram-side").size_full().bg(t.chrome).rounded(2).border(1).border_color(t.border).overflow_hidden(), cx))
      .child(this.sideSwitch())
      .child(div().id("ram-side-all").flex_1().min_h(0).p(pad).overflow_hidden().child(this.all.render(data, w, h, cx)))
      .child(this.machinesRegion(false))
      .child(this.kbBottom(false));
  }

  // The side column's top: Stack | Files (^b S, ^b F), the view you're in's
  // own. Stack is what the column always had (the main stick in the SP
  // view); Files is the file manager (files.js). Files comes with the
  // keyboard, as a click in it does; the stack leaves it with the terminal.
  sideSwitch() {
    const t = theme(), lvl = level(), panel = sidePanel(lvl);
    // The SP view's own panel is Rift (the diffs), the BP view's is Files.
    const mine = lvl === "meta" ? "rift" : "files";
    const WORDS = { rift: "the diffs here, with the keys", files: "the files here, with the keys", stack: "the stack again" };
    const seg = (id, label, what) => {
      const here = panel === what;
      return hint(h_flex().id(id).flex_1().h_full().items_center().justify_center().rounded(2)
        .text_size(11 * U).text_color(here ? t.foreground : t.dim).when(here, el => el.bg(t.raised).font_semibold())
        .when(!here, el => el.cursor_pointer().hover(st => st.bg(t.hover).text_color(t.muted))), id,
        here ? `${label}: shown` : `${label} \u00b7 Click: show ${WORDS[what]}`,
        shortcut(what === "stack" ? "ram.stack" : what === "rift" ? "ram.changes" : "ram.files"))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => {
          cx.stop_propagation();
          // A click on the panel already shown still asks for the keyboard
          // (the user's ask, as a click inside Files does).
          if (!here) {
            if (lvl === "meta") setRiftOn(lvl, what === "rift"); else setFilesOn(lvl, what === "files");
          }
          if (what === "stack") { if (this.kbOn()) this.kbLeave(); } else this.kbClaim();
          cx.notify();
        })
        .child(label);
    };
    return h_flex().id("ram-side-switch").h(SWITCH_H).flex_none().px(6 * U).py(4 * U).border_b(1).border_color(t.border)
      .child(h_flex().flex_1().h_full().p(2).gap(2).rounded(3).border(1).border_color(t.border)
        .child(seg("ram-side-stack", "Stack", "stack"))
        .child(mine === "rift" ? seg("ram-side-rift", "Rift", "rift") : seg("ram-side-files", "Files", "files")));
  }

  // The side column in Rift (the SP view): the switch, the panel (rift.js)
  // and the keys. ^b d asks for it with the keyboard, as ^b F does for Files;
  // so does a click on another space's file in the main stick, once SP is on
  // that space's tab (openInRift()).
  riftSide(cx) {
    const t = theme();
    this.kbStart();
    this.claimThere(cx);
    const claim = Number(shared(RIFT_CLAIM)) || 0;
    if (claim > this.riftSeen && Date.now() - claim < 3000) {
      this.riftSeen = claim;
      cx.timer.after(0, () => this.kbClaim());
    }
    const h = Math.max(120 * U, this.size.height - 2 - SWITCH_H - KEYS_H);
    return this.sized(this.kbRoot(v_flex().id("ram-side").size_full().bg(t.chrome).rounded(2).border(1).border_color(t.border).overflow_hidden(), cx))
      .child(this.sideSwitch())
      .child(this.rift.render(this.size.width - 2, h, cx))
      .child(this.kbBottom(false));
  }

  // A changed file clicked in the main stick: Rift takes the column and
  // opens that file's diff, the cursor on it, with the keyboard. A file of a
  // space Rift doesn't show: SP goes to that space first, as a click on that
  // space's row does (go()), and the file opens once Rift shows that space;
  // the keyboard comes once SP is on that space's tab (claimThere()): Herdr
  // gives a tab it shows the keyboard in its terminal, and pane.go finds the
  // column only from a tab it has drawn.
  openInRift(at, cx) {
    setRiftOn("meta", true);
    const away = Boolean(this.rift) && !this.rift.shownSpaces().some(s => s.id === at.space);
    if (away) this.go(at.space);
    this.rift?.openPath(away ? { ...at, move: true } : at, cx);
    this.claimAt = away ? { space: at.space, at: Date.now() } : null;
    if (!away) this.kbClaim();
    cx?.notify?.();
  }
  // SP on the tab of the space a file was clicked in (openInRift()), in the
  // SP view: Rift asks for the keyboard as ^b d does (RIFT_CLAIM), just after
  // this drawing. Not after CLAIM_MS (SP never got there), nor once the view
  // changed.
  claimThere(cx) {
    const c = this.claimAt;
    if (!c) return;
    if (level() !== "meta" || Date.now() - c.at > CLAIM_MS) { this.claimAt = null; return; }
    const sp = spPlace(), shown = activeSpace()?.tabs.find(t => t.active)?.id;
    if (sp?.space !== c.space || !sp.tab || sp.tab !== shown) return;
    this.claimAt = null;
    const when = Math.max(Date.now(), (Number(shared(RIFT_CLAIM)) || 0) + 1);
    this.riftSeen = when;
    cx.timer.after(0, () => {
      setShared(RIFT_CLAIM, when);
      // (The keyboard Herdr gave that tab's terminal isn't the column's.)
      if (!this.handle?.is_focused?.()) this.kb = null;
      this.kbClaim();
    });
  }

  // The side column in Files (either view): the switch, the file manager
  // (files.js) and the keys; while the column has the keyboard, the file keys.
  filesSide(cx) {
    const t = theme();
    this.kbStart();
    // ^b F asked for Files with the keyboard (sideShow()): it's on screen now,
    // so Herdr's pane.go can find the column, just after this drawing.
    const claim = Number(shared(FILES_CLAIM)) || 0;
    if (claim > this.claimSeen && Date.now() - claim < 3000) {
      this.claimSeen = claim;
      cx.timer.after(0, () => this.kbClaim());
    }
    const h = Math.max(120 * U, this.size.height - 2 - SWITCH_H - KEYS_H);
    return this.sized(this.kbRoot(v_flex().id("ram-side").size_full().bg(t.chrome).rounded(2).border(1).border_color(t.border).overflow_hidden(), cx))
      .child(this.sideSwitch())
      .child(this.files.render(this.size.width - 2, h, cx))
      .child(this.kbBottom(false));
  }

  // A tab on the strip: its &n / *n, its name (or what runs in it), a light
  // per agent in it or its faults (!n), and an x while the pointer is on it.
  // Click shows it; double-click renames it; drag it onto another tab to move
  // it there; right-click is the tab menu.
  // MINE: the space's agents by tab (strip(): found once for every chip).
  tabChip(s, f, data, mine) {
    const t = theme(), here = f.active, tab = s.tabs.find(x => x.id === f.id);
    const toolTab = isLazygitTab(f.id);
    const name = tab?.named ? tab.name : isLazygitTab(f.id) ? "lazygit" : (f.windows.map(blockText).join(" \u00b7 ") || "empty");
    const list = mine.get(f.id) ?? [];
    const blocked = list.filter(a => a.status === "blocked").length;
    const chip = h_flex().id(`tabchip-${f.id}`).relative().w(CHIP_W).h(CHIP_H).pl(7 * U).pr(3 * U).gap(5 * U).flex_none().items_center().rounded(2).overflow_hidden()
      .bg(here ? "#0f1c15" : "#0b130f").border(1).border_color(here ? AMBER : t.border)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `tabchip-${f.id}`,
        `${s.name} / ${REF(f.index, here)} ${name} \u00b7 Click: show it \u00b7 Double-click: rename \u00b7 Drag: move \u00b7 Right-click: its menu`,
        f.index <= 9 ? shortcut(`tab.select:${f.index}`) : "", 0, this.hovering(f.id)))
      // As in Traveler: a double-click renames the tab (Herdr asks for the name).
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        this.grab("tab", f.id, s.id);
        if (e.click_count === 2) run("tab.rename", { id: f.id });
      })
      .on_click(() => run("tab.select", { id: f.id }))
      .on_mouse_down("right", (_e, cx) => this.menu({ props: { tab: "tab", target: { id: f.id, space: s.id } } }, cx))
      .child(div().flex_none().text_size(10.5 * U).text_color(here ? AMBER : t.dim).child(REF(f.index, here)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold()
        .text_color(toolTab ? CYAN : here ? AMBER : t.foreground).child(name))
      .when(list.length > 0 && !blocked, el => el.child(h_flex().flex_none().gap(2 * U).items_center().children(list.slice(0, 3).map(a => led(a, 5, this.motion())))))
      // A small chip has room for the count only: !1 (FAULT 1 in its hint).
      .when(blocked > 0, el => el.child(fault(blocked, true, `tabfault-${f.id}`)))
      .child(this.closeX(`tabx-${f.id}`, f.id, 15 * U, this.hoverTab === f.id));
    return this.dragMarks(this.droppable(chip, "tab", f.id, s.id, from => this.moveTab(s.id, from, f.id)),
      "tab", f.id, s.tabs.map(x => x.id), "x");
  }

  // The strip, on top in every level: the current space's name (a click opens
  // the credits, credits.js), then its tabs as one strip of chips (each closes
  // with its own x) and + to push a new tab; the level buttons right.
  strip(data) {
    const t = theme(), width = this.size.width;
    const pl = inset(), s = data.spaces.find(x => x.active);
    const ruler = h_flex().h(12 * U).flex_none().pl(pl).overflow_hidden()
      .children(Array.from({ length: Math.max(1, Math.floor((width - pl) / (120 * U))) }, (_, k) =>
        div().w(120 * U).flex_none().text_size(9 * U).text_color("#3f5a49").child("0x" + (k * 0x400).toString(16).toUpperCase().padStart(4, "0"))));
    const row = h_flex().flex_1().min_h(0).pl(pl).pr(12 * U).gap(10 * U).items_center();
    if (s) {
      const i = data.spaces.indexOf(s) + 1, credits = shortcut("ram.credits");
      // (Its own tower only: towers() of every space was the strip's biggest cost.)
      const tower = towers({ ...data, spaces: [s] }, [])[0];
      // Its agents by tab, in the scene's order, once for every chip (each
      // chip looking through every agent read the space once per agent).
      const sid = s.id, mine = new Map();
      for (const a of data.list) {
        if (a.space !== sid) continue;
        const list = mine.get(a.tab);
        if (list) list.push(a); else mine.set(a.tab, [a]);
      }
      row.child(h_flex().id("ram-strip-space").flex_none().max_w(150 * U).gap(6 * U).items_center()
          .cursor_pointer().hover(st => st.opacity(0.8))
          .when(true, el => hint(el, "ram-strip-space", `${ADDR(i)} ${s.name}${s.machine ? " @" + s.machine : ""} \u00b7 Click: credits`, credits))
          // The press stays here: on the strip it would start a window drag.
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); openCredits(); })
          .child(div().flex_none().text_size(10.5 * U).text_color(CYAN).child(ADDR(i)))
          .child(div().min_w(0).truncate().text_size(12.5 * U).font_semibold().text_color(AMBER).child(s.name)))
        // Its tabs.
        .child(h_flex().id("ram-strip-scroll").flex_1().min_w(0).h_full().gap(8 * U).items_center().overflow_x_scrollbar()
          .children((tower?.floors ?? []).map(f => this.tabChip(s, f, data, mine)))
          .child(this.pushTab(s, CHIP_H)));
    } else row.child(div().flex_1());
    return this.sized(v_flex().id("ram-strip").relative().size_full().overflow_hidden().border_b(1).border_color(t.border))
      // A drag of the clipboard ends with any release in the window: just
      // after, so a Rift line it was let go on takes it first.
      .on_window_mouse_up("left", (_e, cx) => {
        if (shared(CLIP_DRAG)) cx.timer.after(60, () => { if (shared(CLIP_DRAG)) setShared(CLIP_DRAG, null); });
      })
      .child(ruler)
      .child(row.child(this.levelButtons(data)).children(this.windowButtons()));
  }

  // ---------------------------------------------------------------- the side column

  // STACK (every space, 0x01 at the top, growing down; SP points at the one
  // you're in) over HEAP (that space's agents, growing up to its label), two
  // halves of one height with the dashed divider halfway (halves.js), each
  // scrolling on its own; then .rodata, GIT, LANG and Settings / Keys /
  // Commands / Find. Both labels count their rows.
  side(cx) {
    this.kbView(cx);
    // (The GIT line's folder to look at for a git folder: the BP view's
    // stack only, below; plainJob().)
    this.gitPlain = null;
    // The panel the view you're in shows (sidePanel()), else the stack (or,
    // in the SP view, the main stick).
    const panel = sidePanel(level());
    this.files?.take(cx);
    if (this.files && panel === "files") { this.rift?.hide(); return this.filesSide(cx); }
    this.files?.hide();
    if (this.rift && panel === "rift") return this.riftSide(cx);
    this.rift?.hide();
    if (level() === "meta") return this.metaSide(cx);
    const t = theme(), compact = false;
    const data = readScene(this), s = data.spaces.find(x => x.active);
    this.kbStart();
    const shell = this.kbRoot(v_flex().id("ram-side").size_full().bg(t.chrome).rounded(2).border(1).border_color(t.border).overflow_hidden(), cx);
    const label = (text, extra = []) => h_flex().h(SIDE_LABEL_H).flex_none().px(10 * U).gap(5 * U).items_center()
      .child(div().flex_1().text_size(10.5 * U).text_color(t.dim).child(text)).children(extra);
    const count = n => n ? "  " + n : "";
    // The top row: STACK, its key (^b w, where it fits), search's button (as
    // meta's main stick has d diff) and + for a new space.
    const stackText = `STACK \u2193${count(data.spaces.length)}`, navKey = keyText(shortcut("navigate"));
    const rgW = s ? 10 * U + textW(this.key("rg"), 10 * U) + 4 * U + textW("search", 10 * U) + 2 : 0;
    const keyFits = Boolean(navKey) && 20 * U + textW(stackText, 10.5 * U) + 3 * 5 * U + rgW + 22 * U + textW(navKey, 10 * U) + 2 <= this.size.width - 2;
    const stackLabel = label(stackText, [
      ...(keyFits ? [div().flex_none().text_size(10 * U).text_color(t.dim).child(navKey)] : []),
      ...(s ? [this.reach(this.searchButton(s), "ram-rg", { open: cx => this.search(cx, s), hint: "search" })] : []),
      this.reach(this.mini("ram-space-new", "+", "New space \u00b7 Click: push a new space onto the stack", () => run("space.new"), null,
        shortcut("space.new")), "ram-space-new", { open: () => run("space.new"), hint: "new space" })]);
    const current = s?.tabs.find(x => x.active) ?? null;
    // HEAP: the space's agents and their sub-agents, and the commands running in
    // its tabs (procs.js), oldest at the bottom.
    const born = bornOf(data);
    const heap = s ? heapOf(data, s.id).sort((a, b) => born(b) - born(a)) : [];
    // The parts under the halves (.rodata, GIT, LANG, the keys) take what
    // they need, the halves the rest. LANG (with a repo: its line and its
    // bar; the languages themselves are in the window a click on it opens)
    // gives way, so the halves keep room for a few rows; then GIT's file
    // names, once the halves are down to a space's row each (MEMORY_MIN);
    // past that .rodata, GIT and LANG scroll. The keys always show.
    const g = s ? this.gitInfo?.info(s, panes()) : null;
    // (Its folder, of this computer, when git.js found it isn't a
    // repository: looked at for a git folder while this shows it.)
    const plainDir = s && g === null && !s.machine ? place(s, panes()) : null;
    if (plainDir) this.gitPlain = [JSON.stringify([null, plainDir]), plainDir];
    const langFiles = g ? this.langs?.files(s.machine, g.top) : undefined;
    const langList = langFiles ? summarize(langFiles, shared(INCLUDE) ?? []) : [];
    let langOn = Boolean(g);
    const langH = () => langOn ? langHeight(langList.length > 0) : 0;
    const machinesH = machinesHeight((this.machines ?? []).length);
    const gitH = files => s ? gitHeight(g, files) : 0;
    const fixed = files => 2 + SWITCH_H + 2 * SIDE_LABEL_H + DIVIDER_H + machinesH + gitH(files) + langH() + KEYS_H;
    let gitFiles = 4;
    const enough = 3 * SIDE_STACK_ROW + 2 * SIDE_HEAP_ROW;
    if (langOn && this.size.height - fixed(gitFiles) < enough) langOn = false;
    if (this.size.height - fixed(gitFiles) < 2 * SIDE_STACK_ROW) gitFiles = 0;
    const nav = navigating();
    const spaceOrder = data.spaces.map(x => x.id);
    const stackRow = sp => {
      const i = data.spaces.indexOf(sp) + 1, here = sp.active, group = sp.machine ?? "";
      const blocked = faultsIn(data, sp.id);
      const done = doneIn(data, sp.id);
      // Every row has the same columns, BP last (only the space you work in
      // says it), so the names line up. Drag a row onto another to move that space.
      const row = h_flex().id(`stack-${sp.id}`).relative().h(SIDE_STACK_ROW).flex_none().px(10 * U).gap(6 * U).items_center().cursor_pointer()
        .when(here, el => el.bg(AMBER + "14")).hover(st => st.bg(t.hover))
        .when(nav === sp.id, el => el.border(1).border_color(CYAN))
        .when(true, el => hint(el, `stack-${sp.id}`, `${ADDR(i)} ${sp.name}${sp.machine ? " @" + sp.machine : ""}`
          + `${here ? " (you're in it)" : ""} \u00b7 Click: show it, at its BP \u00b7 Double-click: rename \u00b7 Drag: move it \u00b7 Right-click: its menu`))
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          this.grab("space", sp.id, group);
          if (e.click_count === 2) run("space.rename", { id: sp.id });
        })
        .on_click(() => this.go(sp.id))
        .on_mouse_down("right", (_e, cx) => this.menu({ height: 260, props: { tab: "space", target: { id: sp.id } } }, cx))
        .child(div().w(34 * U).flex_none().text_size(11 * U).text_color(here ? AMBER : CYAN).child(ADDR(i)))
        .child(div().flex_1().min_w(0).truncate().text_size(12 * U).text_color(here ? AMBER : t.foreground)
          .when(here, el => el.font_semibold()).child(sp.name))
        .when(Boolean(sp.machine) && !compact, el => el.child(div().flex_none().max_w(70 * U).truncate().text_size(10.5 * U)
          .text_color(t.dim).child(`@${sp.machine}`)))
        .when(blocked > 0, el => el.child(fault(blocked, false, `stackfault-${sp.id}`)))
        .when(done > 0, el => el.child(finished(done, `stackdone-${sp.id}`)))
        .child(div().w(30 * U).flex_none().text_size(10.5 * U).font_semibold().text_color(BP_ON).child(here ? "\u25c2BP" : ""));
      return this.dragMarks(this.droppable(row, "space", sp.id, group, from => this.moveSpace(from, sp.id)), "space", sp.id, spaceOrder, "y");
    };
    const heapRow = a => {
      const red = a.status === "blocked", fin = a.status === "done", mine = a.tab === current?.id;
      return h_flex().id(`heap-${a.address}`).h(SIDE_HEAP_ROW).flex_none().px(10 * U).gap(7 * U).items_center().cursor_pointer()
        .hover(st => st.bg(red ? "#3a1520" : t.hover)).when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa"))
        .when(true, el => hint(el, `heap-${a.address}`, tipOf(a)))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.open(a); })
        .child(led(a, 7, this.motion()))
        .child(div().w(24 * U).flex_none().text_size(11.5 * U).text_color(mine ? BP_ON : t.dim).child(REF(a.tab_index, mine)))
        .child(div().flex_none().max_w(140 * U).truncate().text_size(12.5 * U).font_semibold()
          .text_color(red ? "#ffd0d4" : t.foreground).child(`${a.program?.name || "agent"}${a.child ? " \u21b3" : ""}`))
        .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(red ? "#e9b3bb" : t.muted).child(besides(a)))
        .child(div().flex_none().text_size(11 * U).when(fin, el => el.font_semibold()).text_color(red ? RED : fin ? CYAN : t[a.status] ?? t.dim)
          .child(STATUS[a.status] ?? a.status ?? ""));
    };
    // Each row is the keyboard's too (^b h), and asks its half to bring it
    // into view as the keyboard moves onto it or acts on it.
    const stackItems = s ? data.spaces.map(sp => ({ key: `stack-${sp.id}`, h: SIDE_STACK_ROW, draw: () => stackRow(sp),
      kb: { id: `stack-${sp.id}`, act: { open: () => this.go(sp.id), rename: () => run("space.rename", { id: sp.id }), hint: "show",
        scroll: () => this.stackHalf.want(`stack-${sp.id}`) } } }))
      : [{ key: "none", h: SIDE_STACK_ROW, draw: () => div().id("ram-no-space").h(SIDE_STACK_ROW).flex_none().px(10 * U).flex().items_center()
        .text_size(13 * U).text_color(t.muted).child("No space yet") }];
    const heapItems = heap.map(a => ({ key: `heap-${a.address}`, h: SIDE_HEAP_ROW, draw: () => heapRow(a),
      kb: { id: `heap-${a.address}`, act: { open: () => this.open(a), hint: a.proc ? "peek" : "show",
        scroll: () => this.heapHalf.want(`heap-${a.address}`) } } }));
    // What each half brings into view as you move there: the space you're in
    // (navigate mode's while it's on one), and the agent of the tab you're
    // on (one that needs you first); another space's heap starts at its top.
    const mine = heap.filter(a => a.tab === current?.id);
    const heapAt = mine.find(a => a.status === "blocked") ?? mine[0] ?? null;
    const stackAt = s ? `stack-${nav && data.spaces.some(x => x.id === nav) ? nav : s.id}` : null;
    // The halves share what the parts under them leave, equally.
    const detailsH = machinesH + gitH(gitFiles) + langH();
    const detailsRoom = Math.max(0, this.size.height - 2 - SWITCH_H - MEMORY_MIN - KEYS_H);
    const memoryH = Math.max(MEMORY_MIN, this.size.height - 2 - SWITCH_H - Math.min(detailsH, detailsRoom) - KEYS_H);
    const room = Math.max(0, memoryH - 2 * SIDE_LABEL_H - DIVIDER_H) / 2, zoom = settings()?.zoom;
    const memory = v_flex().id("ram-side-memory").flex_1().min_h(MEMORY_MIN).overflow_hidden()
      .child(stackLabel)
      .child(half(this.stackHalf, { id: "ram-stack", room, zoom, scale: this.screen?.scale, view: this, items: stackItems, target: stackAt }))
      .child(divider("ram-divider", t, 14 * U, this.screen, zoom))
      .child(half(this.heapHalf, { id: "ram-heap", room, zoom, scale: this.screen?.scale, view: this, bottom: true, items: heapItems,
        target: heapAt ? `heap-${heapAt.address}` : null, scope: s?.id ?? null }))
      .child(label(`HEAP \u2191${count(heap.length)}`));
    const details = v_flex().id("ram-side-details").flex_none()
      .when(detailsH > detailsRoom, el => el.h(detailsRoom).overflow_y_scrollbar())
      .child(this.machinesRegion(compact))
      .when(Boolean(s), el => el.child(this.gitRegion(s, gitFiles)))
      .when(Boolean(s) && langOn, el => el.child(this.langRegion(s, g, langList)));
    return this.sized(shell)
      .child(this.sideSwitch())
      .child(memory)
      .child(details)
      .child(this.kbBottom(compact));
  }

  // .rodata (the assembler's read-only data section): the other machines (ssh)
  // Herdr knows, each drawn as a read-only memory chip (purple, dashed, high
  // addresses 0xF1...) so they don't look like the spaces (RAM). A connected
  // one: click goes into its first space (or makes one), + makes a new space
  // there. One that isn't: click opens Settings' Machines to fix it. + at the
  // top adds a machine (the machine-add dialog).
  machinesRegion(compact) {
    const t = theme(), list = this.machines ?? [];
    const add = () => run("mod.open", { name: "machine-add" });
    // One line: .rodata, then (no machine yet) the way to add one, then +.
    const header = h_flex().h(18 * U).flex_none().items_center().gap(6 * U)
      .child(div().flex_none().text_size(10.5 * U).text_color(ROM).child(".rodata"))
      .child(list.length ? div().flex_1()
        : this.reach(h_flex().id("ram-machine-none").flex_1().min_w(0).h_full().px(4 * U).items_center().rounded(2)
          .cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)).text_size(11.5 * U).text_color(t.dim)
          .when(true, el => hint(el, "ram-machine-none", "Add a machine \u00b7 Click: connect one over ssh"))
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); add(); })
          .child(div().min_w(0).truncate().child("Add a machine")), "ram-machine-none", { open: add, hint: "add a machine" }))
      .when(list.length > 0, el => el.child(this.reach(this.mini("ram-machine-add", "+", "Add a machine \u00b7 Click: connect one over ssh", add),
        "ram-machine-add", { open: add, hint: "add a machine" })))
      .when(!list.length, el => el.child(this.mini("ram-machine-add", "+", "Add a machine \u00b7 Click: connect one over ssh", add)));
    const box = v_flex().id("ram-machines").flex_none().px(10 * U).py(6 * U).gap(4 * U).border_t(1).border_color(t.border)
      .child(header);
    if (!list.length) return box;
    // (Its pins: as many as fit in the column, inside its border and the box's padding: halves.js pinsFit().)
    const pinCount = pinsFit(this.size.width, settings()?.zoom, this.screen?.scale, [{ border: 1 }, 10 * U]);
    list.forEach((m, k) => {
      const on = m.state === "connected";
      const first = spaces().find(x => x.machine === m.name);
      const into = () => {
        if (!on) run("app.settings", { section: "machines" });
        else if (first) this.go(first.id);
        else run("space.new", { machine: m.name });
      };
      const addr = "0x" + (0xF1 + k).toString(16).toUpperCase();
      const chip = this.reach(h_flex().id(`ram-machine-${m.name}`).h(26 * U).flex_none().px(6 * U).gap(6 * U).items_center().rounded(2)
        .bg(ROM_BG).border(1).border_dashed().border_color(on ? ROM : ROM_LINE)
        .cursor_pointer().hover(st => st.bg(ROM_HOVER))
        .when(true, el => hint(el, `ram-machine-${m.name}`, `${addr} ${m.name}: ${on ? "connected" : m.why || String(m.state ?? "asleep").replace(/_/g, " ")} \u00b7 Click: `
          + (on ? (first ? `go into ${first.name}, its first space` : "a new space there") : "Settings, Machines (to fix it)")))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); into(); }), `ram-machine-${m.name}`, { open: into, hint: on ? "go" : "settings" })
        .child(div().flex_none().text_size(10.5 * U).text_color(ROM).child(addr))
        .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(on ? t.foreground : t.muted).child(m.name))
        .when(!compact, el => el.child(div().flex_none().px(3 * U).rounded(2).border(1).border_color(ROM_LINE)
          .text_size(9.5 * U).text_color(ROM).child("RO")))
        .child(div().size(7 * U).rounded_full().flex_none().bg(on ? GREEN : t.dim))
        .when(!on && !compact, el => el.child(div().flex_none().text_size(10.5 * U).text_color(t.dim)
          .child(String(m.state ?? "asleep").replace(/_/g, " "))))
        .when(on, el => el.child(this.reach(this.mini(`ram-machine-new-${m.name}`, "+", `New space on ${m.name} \u00b7 Click: push one there`,
          () => run("space.new", { machine: m.name }), null, "", 1), `ram-machine-new-${m.name}`, { open: () => run("space.new", { machine: m.name }), hint: "new space" })));
      const pins = h_flex().h(3 * U).flex_none().px(PIN_PAD).gap(PIN_GAP)
        .children(Array.from({ length: pinCount }, () => div().w(PIN_W).h(3 * U).flex_none().bg(ROM_LINE)));
      box.child(v_flex().flex_none().child(chip).child(pins));
    });
    return box;
  }

  // GIT: the space's repo said the way its meta git line says it (branch, ↑↓,
  // uncommitted, unpushed, no remote) right after GIT, its key (^b g) at the
  // end, then up to MAXFILES changed files. A click or ^b g opens lazygit
  // there; without a repo the line says "not a repo", and so does a toast.
  // Its lines have fixed heights, the ones gitHeight() counts.
  gitRegion(s, maxFiles) {
    const t = theme(), ps = panes(), g = this.gitInfo?.info(s, ps);
    const sum = this.gitInfo?.summary(s, ps);
    const shown = s.tabs.find(x => x.active), here = Boolean(shown && isLazygitTab(shown.id));
    const key = keyText(shortcut("lazygit"));
    const tip = `GIT: ${sum?.tip ?? "checking\u2026"} \u00b7 ${here ? "lazygit is open" : "Click: lazygit"}`;
    const box = v_flex().id("ram-git").flex_none().px(10 * U).py(GIT_PAD).gap(GIT_GAP).border_t(1).border_color(here ? AMBER : t.border)
      .when(here, el => el.bg(AMBER + "10"))
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, "ram-git", tip, here ? "" : key))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.openLazygit(s, cx); });
    const top = h_flex().id("ram-git-line").h(GIT_TOP).flex_none().gap(6 * U).items_center().overflow_hidden().text_size(11.5 * U)
      .child(div().flex_none().text_size(10.5 * U).text_color(here ? AMBER : CYAN).child("GIT"));
    // What the line says, so its key only shows when it fits (the hint has it too).
    const said = !g ? [g === undefined ? "checking\u2026" : sum?.old ? "git too old" : "not a repo"]
      : [sum.head?.text, ...sum.marks.map(m => m.short)].filter(Boolean);
    const need = textW("GIT", 10.5 * U) + said.reduce((n, x) => n + textW(x, 11.5 * U) + 6 * U, 0) + 6 * U + textW(key, 10.5 * U);
    const keyFits = Boolean(key) && need <= this.size.width - 2 - 20 * U;
    if (!g) top.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(said[0]));
    else top
      .when(Boolean(sum.head?.text), el => el.child(headGroup(sum.head, t.foreground)))
      .children(marks(sum, 11.5 * U))
      .child(div().flex_1());
    box.child(top.when(keyFits, el => el.child(div().flex_none().text_size(10.5 * U).text_color(t.dim).child(key))));
    this.reach(box, "ram-git", { open: cx => this.openLazygit(s, cx), hint: "lazygit" });
    if (!g) return box;
    const line = () => h_flex().h(GIT_LINE).flex_none().gap(6 * U).items_center().text_size(11 * U);
    const files = (g.files ?? []).slice(0, shownFiles(g, maxFiles));
    for (const f of files) box.child(line()
      .child(div().w(10 * U).flex_none().text_color(f.xy === "?" ? "#d38cff" : f.xy === "D" ? RED : f.xy === "A" ? GREEN : AMBER).child(f.xy))
      .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(f.path)));
    if (moreFiles(g, files.length))
      box.child(line().text_size(10.5 * U).text_color(t.dim).child(`+${Math.max(g.dirty, g.files?.length ?? 0) - files.length} more`));
    return box;
  }

  // LANG: the space's repo by language (langs.js), as GitHub shows it: one
  // line (how many languages, and how many files have no extension), the ext
  // button, and a bar of each one's share of the bytes (the files with no
  // extension a gray piece of it). A click on the line opens the window with
  // every one (a language there: its files, a click opens one in $EDITOR);
  // ext picks what else counts (YAML, Markdown...). Its lines have the
  // heights langHeight() counts.
  langRegion(s, g, list) {
    const t = theme(), files = this.langs?.files(s.machine, g.top);
    const open = (mode, lang = null) => openOverlay({ mod: "ram", kind: "dialog", width: LANG_W, height: 420,
      props: { role: "lang", space: s.id, top: g.top, machine: s.machine ?? null, repo: g.name, mode, lang } });
    const noExt = list.find(l => l.noExt), langs = list.filter(l => !l.noExt);
    // Short enough for the BP view's column (340 px) beside the ext button,
    // whose word "ext" is; the files themselves are on the hint bar.
    const said = files === undefined ? "counting\u2026"
      : [langs.length ? `${langs.length} ${langs.length === 1 ? "language" : "languages"}` : "no code counted",
        noExt ? `${noExt.count} no ext` : ""].filter(Boolean).join(" \u00b7 ");
    const named = noExt ? `${noExt.files.slice(0, 3).map(f => f.path).join(", ")}${noExt.count > 3 ? ", \u2026" : ""}` : "";
    const noExtSaid = noExt ? ` \u00b7 ${noExt.count === 1 ? "1 file has" : `${noExt.count} files have`} no extension: ${named}` : "";
    const head = this.reach(h_flex().id("ram-lang-head").h(LANG_TOP).flex_none().gap(6 * U).items_center().rounded(2).cursor_pointer()
      .hover(st => st.bg(t.hover))
      .when(true, el => hint(el, "ram-lang-head", `LANG: ${g.name}'s languages, by size${noExtSaid} \u00b7 Click: every one`))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); open("list"); })
      .child(div().flex_none().text_size(10.5 * U).text_color(CYAN).child("LANG"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.dim).child(said)), "ram-lang-head", { open: () => open("list"), hint: "languages" });
    head.child(this.reach(h_flex().id("ram-lang-ext").h(15 * U).px(4 * U).flex_none().items_center().rounded(2).border(1).border_color(t.input)
      .text_size(10 * U).text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER))
      .when(true, el => hint(el, "ram-lang-ext", "ext: what else counts (YAML, Markdown and others) \u00b7 Click: pick them", "", 1))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); open("ext"); })
      .child("ext"), "ram-lang-ext", { open: () => open("ext"), hint: "more types" }));
    const box = v_flex().id("ram-lang").flex_none().px(10 * U).py(LANG_PAD).gap(LANG_GAP).border_t(1).border_color(t.border)
      .child(head);
    if (!list.length) return box;
    return box.child(langBar("ram-lang-bar", list, Math.max(20, this.size.width - 2 - 20 * U), LANG_BAR));
  }

  // The bottom row: Settings, Keys (every key), Commands (the palette) and Find
  // (findInTerminal), each with its key; when the column is too narrow for the
  // widest of them in each one's equal share, only their icons (the hints
  // still say the keys). Settings is both: a click opens Herdr's (^b s), a
  // ⇧-click RAM's (^b o, settings.js): ⌘-click marks things elsewhere in RAM
  // and OmniWM takes ⌥, and a click carries the modifiers held as the button
  // goes up, on the Mac and on Linux alike (GPUI's ClickEvent). So is Keys:
  // a click lists every key (^b ?), a ⇧-click opens the ^b bar's line that
  // finds one (^b r: openFinder()), the one key with no mouse way before.
  keysRow(compact) {
    const t = theme();
    const items = [
      { id: "settings", icon: "mods/workspace-chrome/settings.svg", label: "Settings",
        tip: "Settings: Herdr's and RAM's \u00b7 Click: Herdr's settings \u00b7 \u21e7-click: RAM's settings (each view's side column and sticks, follow, notifications)",
        key: settingsKey(), act: e => { if (e?.modifiers?.shift) openSettings(); else run("app.settings"); } },
      { id: "keys", icon: "frame/settings/keyboard.svg", label: "Keys", tip: "Keys: every key \u00b7 Click: all keys \u00b7 \u21e7-click: find a key",
        key: keysKey(), act: e => { if (e?.modifiers?.shift) openFinder(); else openKeys(); } },
      { id: "commands", icon: "mods/workspace-chrome/search.svg", label: "Commands", tip: "Commands: every command \u00b7 Click: the palette",
        key: keyText(shortcut("app.palette")), act: () => run("app.palette") },
      { id: "find", icon: "mods/ram/find.svg", label: "Find", tip: "Find: search this terminal (its screen and scrollback) \u00b7 Click: the find bar",
        key: terminalKey("terminal.search"), act: () => this.findInTerminal() },
    ];
    const widest = Math.max(...items.map(x => 14 * U + 5 * U + textW(x.key || x.label, 11 * U)));
    const icons = compact || items.length * widest + 2 * 4 * U + (items.length - 1) * 2 * U > this.size.width - 2;
    const item = x => h_flex().id(`ram-${x.id}`).flex_1().h(KEY_H).gap(5 * U).items_center().justify_center().rounded(2)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `ram-${x.id}`, x.tip, x.key))
      .on_mouse_down("left", stop)
      .on_click((e, cx) => { cx.stop_propagation(); x.act(e); })
      .child(svg(x.icon).size(14 * U).flex_none().text_color(t.muted))
      .when(!icons, el => el.child(div().text_size(11 * U).text_color(t.dim).child(x.key || x.label)));
    return h_flex().flex_none().px(4 * U).py(KEY_PAD).gap(2 * U).border_t(1).border_color(t.border).children(items.map(item));
  }

  // Find: Herdr's find bar in the terminal you're in (terminal.search: its
  // screen and scrollback), wherever the keyboard is. When the shown tab's
  // focused pane isn't a terminal (a panel), its first terminal goes first;
  // with none, Herdr says there's nothing to search.
  findInTerminal() {
    const f = focused();
    if (!f?.terminal) {
      const tab = f?.tab ?? shownTab()?.id, p = panes().find(x => x.tab === tab && x.terminal);
      if (p) run("pane.focus", { pane: p.pane });
    }
    run("terminal.search");
  }

  // ---------------------------------------------------------------- the hint bar

  // The thin bar along the bottom (role "hint"): what the part of RAM under the
  // pointer says (ui.js hint()) in a quiet gray, its key on the right; with the
  // pointer on none, the main keys of the view you're in. While the side
  // column's Files has the keyboard, its own keys instead, after a FILES badge
  // (the user's ask: one bar, not a second one in the column); what doesn't
  // fit gives way to "…", with ^b ? (every key) kept at the end.
  hintBar() {
    const t = theme(), h = hintNow(null), m = shared(MENU_HINT);
    const row = this.sized(h_flex().id("ram-hint").size_full().px(12 * U).gap(12 * U).items_center().overflow_hidden()
      .border_t(1).border_color(t.border));
    // A menu open over the window: the item it has lit, all its words.
    if (m?.text) return row.child(div().flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(m.text))
      .when(Boolean(m.key), el => el.child(div().flex_none().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(m.key)));
    // The panel that has the keyboard puts its own keys here (Files, Rift).
    const panel = shared(FILES_BAR) ?? shared(RIFT_BAR);
    if (panel && !h) return this.filesBar(row, panel, t);
    if (h) return row.child(div().flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(h.text))
      .when(Boolean(h.key), el => el.child(div().flex_none().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(h.key)));
    const room = this.size.width - 2 * 12 * U;
    let used = 0;
    const fit = mainKeys(level()).filter(([k, what]) => {
      const w = textW(k, HINT_TEXT) + 5 * U + textW(what, HINT_TEXT) + (used ? 12 * U : 0);
      if (used + w > room) return false;
      used += w;
      return true;
    });
    return row.children(fit.map(([k, what]) => keyPart(k, what)));
  }

  // Files' keys on the bar: FILES (or VISUAL, or the first key of a two-key
  // command), then its keys, then "…" and ^b ? where they don't all fit.
  filesBar(row, files, t) {
    const badge = div().id("ram-hint-mode").flex_none().px(4 * U).rounded(2).bg(AMBER).text_size(10 * U).font_semibold()
      .text_color(t.accent_foreground ?? "#0a100d").child(files.badge);
    const all = shortcut("app.help"), allKey = keyText(all);
    const tail = (allKey ? textW(allKey, HINT_TEXT) + 5 * U + textW("all keys", HINT_TEXT) + 12 * U : 0)
      + textW("\u2026", HINT_TEXT) + 12 * U;
    let used = textW(files.badge, 10 * U) + 8 * U + 12 * U;
    const room = this.size.width - 2 * 12 * U - tail;
    const fit = (files.keys ?? []).filter(([k, what]) => {
      const w = textW(k, HINT_TEXT) + 5 * U + textW(what, HINT_TEXT) + 12 * U;
      if (used + w > room) return false;
      used += w;
      return true;
    });
    return row.child(badge)
      .children(fit.map(([k, what]) => keyPart(k, what)))
      .when(fit.length < (files.keys ?? []).length, el => el.child(div().flex_none().text_size(HINT_TEXT).text_color(t.dim).child("\u2026")))
      .child(div().flex_1())
      .when(Boolean(allKey), el => el.child(keyPart(allKey, "all keys")));
  }

  // ---------------------------------------------------------------- render

  // A dialog or menu of RAM's the side column took the keyboard from takes
  // it back. The column takes the keys when Herdr hands them over ("focus"),
  // and that can come just after a dialog opened: Herdr hands them over as
  // ^b's bar (or a menu) closes, before the dialog its key opens is there to
  // keep them. Nothing in Herdr's API says an overlay is open (none lists
  // them, and "focus" carries nothing), so the column says when it took the
  // keys (KB_TOOK, tookKeys()), and a dialog open since before that takes
  // them back, once each time, as it took them when it opened.
  keepKeys(d, cx) {
    const took = shared(KB_TOOK), at = Number(took?.at) || 0, id = `${at}:${took?.n}`;
    if (at < this.openedAt || id === this.keysBack) return;
    this.keysBack = id;
    cx.timer.after(0, () => { if (d.takeKeys) d.takeKeys(); else d.handle?.focus(); });
  }

  // Each copy's tree; the hint list follows the parts it drew (ui.js endHints()).
  // Herdr is asked for each thing once in it (ui.js beginFrame(): CX tells
  // the frame when a call that isn't this render reads). DRAWS:
  // how many times it drew (Herdr draws a copy again when what it read
  // changed: its timers read Herdr again only after one, or when what
  // they wait for comes).
  render(cx) {
    this.draws = (this.draws ?? 0) + 1;
    beginHints();
    beginFrame(cx);
    try {
      // A copy with git sees what Herdr changed as it draws it (git.js
      // saw(): first, so a draw cut off later has still seen it), and its
      // timer runs soon after (tick(): made before that, so a draw cut off
      // even in saw() has its tick, which then reads the spaces itself).
      if (this.ticks) this.wakeTick(cx);
      if (this.gitInfo && !(this.role === "rams" && !sticksShown())) { this.gitInfo.saw(spaces(), panes()); this.sawDraws = this.draws; }
      const tree = this.draw(cx);
      endHints(cx);
      return tree;
    } finally { endFrame(); }
  }

  draw(cx) {
    const role = props()?.role;
    const dialog = DIALOGS[role] ? this[DIALOGS[role]] : null;
    if (dialog) this.keepKeys(dialog, cx);
    if (role === "lang") return this.langView.render();
    if (role === "git-init") return this.gitView.render();
    if (role === "search") return this.searchView.render(cx);
    if (role === "credits") return this.creditsView.render();
    if (role === "settings") return this.settingsView.render(cx);
    if (role === "file-menu") return this.fileMenu.render();
    if (role === "file-ask") return this.askView.render();
    if (role === "file-preview") return this.previewView.render();
    if (role === "file-jump") return this.jumpView.render();
    if (role === "keys") return this.keysView.render(cx);
    if (role === "rift-error") return this.riftError.render();
    if (role === "rift-menu") return this.riftMenu.render();
    if (role === "rift-ask") return this.riftAsk.render();
    if (role === "hint") return this.hintBar();
    if (role === "side") return this.side(cx);
    if (role === "rams") return this.rams(cx);
    const lvl = level(), data = readScene(this);
    this.applyLevel(lvl, cx);
    this.applySticks(cx);
    // A drag of the side column's edge (Herdr publishes the layout as it
    // ends) or its show or hide: seen as the strip draws again.
    if (window()?.active) this.watchSide(lvl);
    this.watchHidden(lvl);
    this.track(lvl, cx);
    this.follow(data, cx);
    this.shareRet(cx);
    this.takeToolRequest(cx);
    cx.spawn(async () => this.trackProcs());
    // agent.next / prev: needs-you first, then the rest in space order.
    const rank = a => RANK[a.status] ?? 4;
    setAgentOrder([...data.list].filter(a => !a.child).sort((a, b) => rank(a) - rank(b)).map(a => a.address));
    return this.strip(data);
  }

  async close() {
    const role = props()?.role;
    // What its git had on its way, the other copies do (git.js COMMON).
    this.gitInfo?.close();
    this.ticks?.stop();
    if (role === "rams") this.save();
    if (role === "search") await this.searchView?.close();
    if (role === "file-preview") this.previewView?.close();
    if (role === "file-jump") this.jumpView?.close();
    if (role === "file-ask") this.askView?.close();
    if (role === "rift-ask") this.riftAsk?.close();
    if ((role === "rift-menu" || role === "file-menu") && shared(MENU_HINT)) setShared(MENU_HINT, null);
    if (role === "keys") this.keysView?.close();
    if (role === "side") { this.files?.hide(); this.rift?.hide(); }
  }
}

// What runs there: the agent's own title when it says something, else the app's
// name. Titles that are only a path, user@host or the terminal's address say nothing.
function doing(a) {
  const prog = a.program?.name ?? "";
  const live = String(a.title ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const telling = live && live !== prog && live.toLowerCase() !== a.program?.key &&
    live !== a.address && !live.endsWith(`/${a.address}`) && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@");
  return telling ? live : prog || a.address;
}
// What an agent is doing, when that says more than its name (shown next to it);
// a command: its last output line.
function besides(a) {
  if (a.proc) return a.title || "";
  const what = doing(a);
  return what && what !== (a.program?.name || "agent") && what !== a.address ? what : "";
}
