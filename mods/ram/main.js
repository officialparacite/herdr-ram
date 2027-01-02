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
// Roles "lang", "git-init", "search", "credits", "settings", "usage" (the
// busiest programs: the strip's CPU and memory gauge, usage.js), "usage-ask"
// and "file-preview" are dialogs ("search" is also ram-search's tab); "file-menu"
// is Files' right-click menu (files.js). A click on CATALYST (the strip's
// top left) or ctrl-b R opens the credits (credits.js). The side
// column's Settings button (bottom left) opens Herdr's settings (ctrl-b s),
// and a ⇧-click RAM's (ctrl-b o, settings.js). The side column's top switches
// it between its stack and Files, a file manager (files.js; ctrl-b F), in
// each view.
// The model, exit history and git info are night-city's (model.js, git.js).
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { run, setAgentOrder, exec, hc, openOverlay, notify, nextCommand, home, layout, layouts, readTextFile, machines, checking } from "herdr";
import { scene, remember, confirm, towers, ghosts, heapOf, faultsIn, doneIn, byText } from "./model.js";
import { Git, COMMON, place, PLAIN_MS } from "./git.js";
import { AllStick } from "./all.js";
import { LangData, LangView, INCLUDE, LANG_W, summarize, langBar } from "./langs.js";
import { AMBER, CYAN, GREEN, RED, ROM, ROM_LINE, ROM_BG, ROM_HOVER, U, CELL, LED, STATUS, RANK, ADDR, REF, stop, textW,
  keyText, tipOf, shortcut, terminalKey, led, fault, finished, finishedW, DONE_BG, BP_ON, RET_DIM, marks, headGroup, navigating,
  sameDir, hint, hintNow, keyPart, HINT, HINT_TEXT, MENU_HINT, menuAt, beginHints, endHints, EDITOR_SH, editorOn, editorEarly, editorTrouble, EDITOR_ASKING, editorAsking, KB_TOOK, agents, spaces,
  panes, terminals, props, theme, window, settings, shared, setShared, focused, once, beginFrame, endFrame, ownProps, Ticker, BAR, errorWords,
  NEW_TAB_WAIT, NEW_TAB_MS, NEW_MENU_MS, newTabsLast, newTabWait, isMac } from "./ui.js";
import { SP, BP, FRAME, CAME, GOTO, RET, live, spPlace, bpTab, frameSpace, bpPlace, show, goTo } from "./pointers.js";
import { PROCS, Tail, track, sameProcs, procRows, atPrompt, execCounts, execLine, isCometShell } from "./procs.js";
import { GitInit, TOOL_OPEN } from "./gitinit.js";
import { SearchView, openSearch } from "./search.js";
import { Credits, openCredits, STRIP_NAME as CATALYST } from "./credits.js";
import { Settings, openSettings, COMET_ALWAYS_AT, METER } from "./settings.js";
import { Files, FileMenu, FileAsk, FilePreview, FileJump, filesOn, setFilesOn, FILES_BAR, FILES_DRAG } from "./files.js";
import { Rift, RiftError, RiftMenu, RiftAsk, riftOn, setRiftOn, RIFT_BAR, CLIP_DRAG, outDir, writeOut, hash, MAX_OUT } from "./rift.js";
import { KeysView, openKeys, KEYS_TOP } from "./keys.js";
import { Half, half, divider, DIVIDER_H, Screen, goldPins, pinsFit, PIN_W, PIN_GAP, PIN_PAD } from "./halves.js";
import { GAUGE, USAGE_SH, USAGE_MS, BASE_MS, STOP_SH, STOP_WAIT, NOTE_MS, USAGE_STOP, USAGE_NOTE, USAGE_TOP, GAUGE_W, UsageView, UsageAsk,
  openUsage, usageOpen, parseReading, busiest, gaugeWords, freshNote, noteColor, memPct, gauge, SAMPLE_SH, SAMPLES, SAMPLER_STALE,
  parseSamples } from "./usage.js";
import { MONITOR, COMET_OPEN, COMET_MARK, COMET_BACK, COMET_PANES, COMET_INIT, COMET_INIT_NAME, COMET_DO, COMET_ICON, COMET_POLL_MS,
  COMET_DOCK_STEP, COMET_DOCK_TRIES, COMET_DOCK_PANE_TRIES, COMET_PENDING, COMET_LETGO, COMET_CLOSING, COMET_CLOSING_MS, COMET_PANE_CAP, openSpaces, openKey, markOf, moveMark,
  dockedPanes, paneShows, cameBack, unpointed, dockToken, cometCore, cometTrouble, coreWords, openCometMenu, cometItems, cometMenuHeight, CometMenu, cometFresh, calmPlaces, leftUntrack, leftCleared, initForget,
  CometCompass, COMPASS_D, compassSide, moveTail,
  COMET_TRACK, TRACK_DRAG, trackOf, trackDragOf, trackLabel,
  EXECS_MS, EXECS_GAP, EXECS_AGAIN_MS, EXECS_HOLD_MS, EXECS_PIPE_MS, EXECS_START_MS, execsArgs } from "./comet.js";

const COMET_TERM_BAR = "comet.term.bar";
const COMET_TERM_ACTIVE = "comet.term.active";
const MATRIX_OPEN = "matrix.open";
const MATRIX_BAR = "matrix.bar";
const SIDE_KB = "ram.side.kb";
const keysFirst = () => shared(FILES_BAR) ? "files" : shared(RIFT_BAR) ? "rift" : (shared(COMET_TERM_BAR) || shared(COMET_TERM_ACTIVE) ? "comet-term" : null);

// Shared COMET_ALWAYS_AT as a number (ms; 0 while nobody wrote one).
const alwaysStamp = () => Number(shared(COMET_ALWAYS_AT)) || 0;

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
// The least room the strip's tabs keep as the CPU and memory gauge left of
// the clipboard's button takes its own (gaugeForm()).
const TABS_LEAST = 48 * U;
// A name's width as the strip can draw it: 0.6 em a character in RAM's
// monospaced font, and 1.25 em for one it hasn't (an emoji, a CJK letter:
// another font draws it, a Mac's emoji 1 em wide, Linux's Noto 1.25), so
// what's counted is never less than what's drawn.
const WIDE = /[\p{Extended_Pictographic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff01-\uff60]/u;
export const shownW = (text, size) => { let w = 0; for (const ch of String(text ?? "")) w += (WIDE.test(ch) ? 1.25 : 0.6) * size; return w; };
// The window's own buttons, where Herdr asks a layout to draw them (Linux).
// Follow's light on SP\u25b8: a blue no other part of RAM uses (amber is the
// current thing, cyan finished and the keyboard, red needs you, purple .rodata).
export const FOLLOW_BLUE = "#5b9dff";
// Fewer borders (the polish the owner asked for, Dec 15 2026): a box only where
// it says something. The strip's plain icons (comet's, the clipboard's, as the
// meter) have none; SP\u25b8, BP\u25b8 and the tabs keep theirs. A border that
// isn't drawn keeps its pixel, so nothing moves when a button lights.
export const NO_BOX = "#00000000";
// The sticks line up with the terminal above them (the polish round): the
// first stick starts at the terminal's left edge and the + for a new space
// sits at its right edge, with nothing in from either side (they were
// centered, 16 * U in).
export const STICKS_IN = 0;
const WINDOW_BUTTONS = [["min", "_", "window.minimize"], ["max", "[]", "window.maximize"], ["close", "x", "window.close"]];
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
// The space comet shows (shared comet.mark's space, or null), read once a
// render: STACK's rows, the main stick's and the sticks ask.
const markedSpace = () => once("comet.mark", () => markOf(shared(COMET_MARK))?.space ?? null);
// The terminal comet tracks (shared comet.track), or null: its HEAP rows show comet's icon (BP view, main stick, sticks).
const trackedTerminal = () => once("comet.track", () => trackOf(shared(COMET_TRACK))?.terminal ?? null);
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
// ((Comet's part CAP-2Cd, REV-CAP-2Cb's Low 2) The tab ids Herdr lists now
// (its spaces' tabs and every pane's): a new tab's comet dock claims its
// pane only in a tab not among them (cometDockNowhere(), comet's nav.js
// tabsNow()).
const cometTabs = () => [...new Set([...spaces().flatMap(s => (s?.tabs ?? []).map(t => t?.id)), ...panes().map(p => p?.tab)].filter(t => typeof t === "string" && t))];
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
// The copies of RAM's dialogs and menus open now (each added as it first
// draws, gone as it closes), every copy's (module scope): the newest is the one
// on top, the one Herdr hands the keyboard's frame to (keepKeys()).
const openDialogs = new Set();
// Each dialog's or menu's role, and where its copy keeps it (keepKeys()).
const DIALOGS = { lang: "langView", "git-init": "gitView", search: "searchView", credits: "creditsView",
  settings: "settingsView", "file-menu": "fileMenu", "file-ask": "askView", "file-preview": "previewView", "file-jump": "jumpView",
  "comet-menu": "cometMenu", "comet-compass": "compassView", keys: "keysView", "rift-error": "riftError", "rift-menu": "riftMenu", "rift-ask": "riftAsk",
  usage: "usageView", "usage-ask": "usageAsk" };

// Where the hint bar is in the window: its root's box ({ x, y, width, height },
// window px) as the last left release anywhere in the window saw it (its copy
// observes them: sized()); null before one. Its top keeps the comet icon's
// list and menu off it (cometOpen()). Module scope is every copy's.
let hintBox = null;
function noteHintBox(e) {
  const b = e?.bounds;
  if (b && [b.x, b.y, b.width, b.height].every(Number.isFinite)) hintBox = { x: b.x, y: b.y, width: b.width, height: b.height };
}
// Where a release is (E, as the strip's root observes it: positions against
// the strip's box, which spans the window's top): "strip" on it; "off" off
// the window as far as RAM can tell (above its top, past its sides, below the
// hint bar's bottom when that's known), or with no box to tell by; else
// "below": the terminals, the side column, the sticks, the hint bar.
const releasedAt = e => {
  const l = e?.local_position, b = e?.bounds;
  if (!l || !b || ![l.x, l.y, b.y, b.width, b.height].every(Number.isFinite)) return "off";
  if (l.x < 0 || l.y < 0 || l.x >= b.width) return "off";
  if (l.y < b.height) return "strip";
  return hintBox && b.y + l.y >= hintBox.y + hintBox.height ? "off" : "below";
};
// The side column's and the sticks' sizes (design px) as their copies were
// last laid out (sized()), for the terminals block's place (terminalsBox()).
const blockSizes = { side: null, rams: null };
// layouts/ram.json's room round the terminals block (design px): ram-work's
// padding (8 above and below, 12 at the sides) and its gap after the side
// column, ram-main's gap above the sticks.
const WORK_PAD_Y = 8, WORK_PAD_X = 12, WORK_GAP = 10, MAIN_GAP = 8;
// Where the terminals block is (window px, { x, y, width, height }) when a
// release saw the strip's box STRIP (it spans the window's top): below the
// strip, above the hint bar (hintBox) or the sticks the layout shows, right
// of the side column the layout shows, as wide as the window less the
// padding (Herdr gives mods no pane's place; a lone pane fills the block).
// Null when a box or size it needs isn't known.
function terminalsBox(strip) {
  const z = settings()?.zoom || 1, lay = layout();
  if (!lay || !hintBox || !strip || ![strip.x, strip.y, strip.width, strip.height].every(Number.isFinite)) return null;
  const shown = id => { const n = findNode(lay, id); return Boolean(n) && n.hidden !== true; };
  const side = shown("sidebar") ? blockSizes.side?.width : 0, rams = shown("ram-rams") ? blockSizes.rams?.height : 0;
  if (!Number.isFinite(side) || !Number.isFinite(rams)) return null;
  const x = strip.x + (WORK_PAD_X + (side ? side + WORK_GAP : 0)) * z, y = strip.y + strip.height + WORK_PAD_Y * z;
  const right = strip.x + strip.width - WORK_PAD_X * z, bottom = hintBox.y - (WORK_PAD_Y + (rams ? rams + MAIN_GAP : 0)) * z;
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}
// A drag of the icon starts once the pointer is this far (window px) from the press.
const COMET_DRAG_PX = 4;
// The icon's box (its width; the gap before the clipboard's button).
const COMET_W = 26 * U, COMET_GAP = 6 * U;
// Herdr's list of layouts (whether comet's is there: cometInstalled()) is
// read again at most this often (it reads every layout's file).
const COMET_LOOK_MS = 10000;
// Keys that only hold a modifier (they come as keys too).
const MODIFIER_KEYS = ["shift", "control", "alt", "platform", "function"];

export default class Ram extends View {
  init(_props, cx) {
    // ((Comet's part TRACK-2C) The first RAM copy of this window's VM (a new
    // Herdr start) forgets comet's mark and track from before it (comet.js
    // cometFresh()): STACK's and HEAP's comet icons never show what was
    // watched before a quit.)
    cometFresh();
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
    if (role === "usage") { this.usageView = new UsageView(cx); return; }
    if (role === "usage-ask") { this.usageAsk = new UsageAsk(cx); return; }
    if (role === "comet-menu") { this.cometMenu = new CometMenu(cx); return; }
    if (role === "comet-compass") { this.compassView = new CometCompass(); return; }
    // The hint bar along the bottom (hintBar()): it only draws. Hints left
    // from before (the list is kept with the shared state) go, and so do
    // Files' key row (files.js shareBar()) and what the gauge's Stop said.
    if (role === "hint") {
      if ((shared(HINT) ?? []).length) setShared(HINT, []);
      if (shared(FILES_BAR)) setShared(FILES_BAR, null);
      if (shared(RIFT_BAR)) setShared(RIFT_BAR, null);
      if (shared(SIDE_KB)) setShared(SIDE_KB, false);
      if (shared(MATRIX_BAR)) setShared(MATRIX_BAR, null);
      if (shared(COMET_TERM_BAR)) setShared(COMET_TERM_BAR, null);
      if (shared(COMET_TERM_ACTIVE)) setShared(COMET_TERM_ACTIVE, false);
      if (shared(MENU_HINT)) setShared(MENU_HINT, null);
      if (shared(USAGE_NOTE)) setShared(USAGE_NOTE, null);
      if (shared(EDITOR_ASKING)) setShared(EDITOR_ASKING, null);
      // (Its role, for where it is in the window: sized().)
      this.role = "hint";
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
    // clipboard, the gauge's readings) run on one timer that runs only when
    // one of them can find something (tick()): woken as the copy draws
    // (render()) and as a batch of a repo it watches comes (git.js), it runs
    // again when its soonest job falls due by the clock, and not at all
    // while none does.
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
          if (typeof c !== "string") break;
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
          this.syncSideKb(true);
          this.ticks?.wake(cx, Date.now() + 250);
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
      // The keyboard, only while one of their HEAP rows is dragged (heapMove()),
      // so Esc stops the drag; ctrl-b j, k hand it straight back.
      this.stickKeys = cx.focus_handle();
      this.bounce("up", cx);
      return;
    }
    if (role) return;
    // $EDITOR asked of this computer now, behind (ui.js editorEarly()), so
    // the first open needn't wait for its shell; not while herdr-app check
    // runs init.
    if (!checking()) editorEarly();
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
    // A drag of the clipboard or Files left over from before.
    if (shared(CLIP_DRAG)) setShared(CLIP_DRAG, null);
    if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
    // Comet's icon (cometButton()): a press on it (and its drag: cometDrag),
    // the keyboard it holds while dragged (so Esc stops the drag instead of
    // reaching the terminal), where its list opens (under it: a click carries
    // no pointer), and its asks of comet-core (cometJob()): the spaces
    // watched all the time (a Set; null before comet-core first said),
    // whether comet-core is there at all (as its `always` answer said: false
    // when there's no such program; null before it said), and
    // the mark's moves asked for, done one at a time (cometMark()).
    this.cometDrag = null;
    this.cometKeys = cx.focus_handle();
    this.cometAnchor = null;
    this.cometError = null;
    this.cometBusy = false;
    this.cometDocking = null;
    this.cometAlways = null;
    this.cometAlwaysBusy = false;
    this.cometEngine = null;
    this.cometMoves = [];
    this.cometMoving = false;
    // HEAP's commands as comet saw them start (execsJob()): one execs call
    // at a time, the last answer's { seq, run } (null: ask afresh), whether
    // it said comet's watcher runs, when the last call ended, comet.mark and
    // comet.always.at as they were at the last ask, and the commands held
    // until Herdr names them (procs.js track()'s HELD).
    this.execsBusy = false;
    this.execsCursor = null;
    this.execsOn = false;
    this.execsDone = 0;
    this.execsStamp = null;
    this.execsHeld = new Map();
    // Active non-TUI commands running inside `comet-core shell` tabs (for HEAP).
    this.shellCmds = null;
    this.shellCmdsBusy = false;
    this.shellCmdsDone = 0;
    this.shellCmdsErr = false;
    // Commands for keys or the CLI (every copy hears them; this one acts):
    // ram.meta (meta at SP; again: the space level), ram.space (the space level
    // at the bright BP), ram.git (lazygit, in the space on screen), ram.rg
    // (search, search.js), ram.follow, ram.bp (BP moves to SP), ram.peek (P:
    // meta's sticks, on or off; nothing in the space level), ram.changes (Rift
    // in the SP view's side column), ram.credits (credits.js), ram.settings
    // (settings.js), ram.files and ram.stack (the side column's Files or its
    // stack, in the view you're in: sideShow(); files.js), ram.keys (RAM's key
    // list, keys.js; ^b ? asks for it in RAM), ram.clip (the clipboard in
    // $EDITOR, ^b y), ram.usage (the busiest programs' window, usage.js;
    // again: it closes; ^b u), ram.zoom, ram.back (from a tool's tab, back
    // where you came from). "focus": the keyboard, handed straight back.
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        if (typeof c !== "string") break;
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
        else if (c === "keys") openKeys(keysFirst());
        else if (c === "keys-close") setShared(KEYS_TOP, Date.now());
        else if (c === "clip") this.editClip(cx);
        else if (c === "usage") this.toggleUsage(cx);
        else if (c === "term") this.toggleCometTerm(cx);
        cx.notify();
      }
    });
  }

  // The keyboard came here (ctrl-b j, k): give it straight back, toward DIR.
  bounce(dir, cx) {
    cx.spawn(async () => {
      for (;;) {
        const c = await nextCommand();
        if (typeof c !== "string") break;
        if (c === "focus") run("pane.go", { direction: dir });
      }
    });
  }

  // ^b t: toggle the focused terminal between the unified modern view and classic normal terminal.
  // Any newly opened terminal/tab starts in the unified modern view by default.
  toggleCometTerm(_cx) {
    const f = focused();
    const sp = spaces().find(s => s.active);
    const allPanes = panes();
    const activeTab = sp?.tabs?.find(t => t.active);
    const tabPanes = activeTab ? allPanes.filter(x => x.tab === activeTab.id) : [];
    const isSplit = tabPanes.length > 1;
    const tabPane = (f?.terminal ? tabPanes.find(x => x.terminal === f.terminal) : null)
      ?? tabPanes.find(x => x.terminal)
      ?? null;
    const tid = tabPane?.terminal ?? null;
    // If Matrix is open on the active tab, close/hide Matrix first so ram-matrix and ram-terminals never stack
    const mOpen = shared(MATRIX_OPEN);
    if (mOpen && typeof mOpen === "object" && (!mOpen.tab || !activeTab?.id || mOpen.tab === activeTab.id)) {
      try { setShared(MATRIX_OPEN, null); } catch (_) {}
      try { setShared(MATRIX_BAR, null); } catch (_) {}
      try {
        const prevSync = Number(shared("matrix.vis.sync") || 0);
        setShared("matrix.vis.sync", Math.max(Date.now(), prevSync + 1));
      } catch (_) {}
      try { run("layout.hide", { id: "ram-matrix" }); } catch (_) {}
    }
    if (!tid) return;
    if (isSplit) {
      // Split tabs stay in Herdr's native ram-terminals container so all panes stay visible
      try {
        run("layout.hide", { id: "ram-comet-blocks" });
        run("layout.show", { id: "ram-terminals" });
        run("layout.resize", { id: "ram-terminals", weight: 2 });
      } catch (_) {}
      for (const tp of tabPanes) {
        if (tp.terminal) {
          exec(`${home()}/.local/bin/comet-core`, ["prompt-mode", "--terminal", tp.terminal, "normal"], { timeout: 2000 }).catch(() => {});
        }
      }
      return;
    }

    // Refuse to flip non-Comet, remote SSH, agent, editor, or alt-screen tabs into comet-term
    const p = tabPane;
    const isAgent = Boolean(p?.program?.agent || p?.status);
    const isAlt = Boolean(p && p.terminal && p.scroll === null);
    const tInfo = terminals().find(x => x.address === tid) ?? null;
    const rootArgv = Array.isArray(tInfo?.argv) && tInfo.argv.length ? tInfo.argv : [];
    const fgArgv = Array.isArray(tInfo?.foreground?.argv) && tInfo.foreground.argv.length ? tInfo.foreground.argv : [];
    const rootBase = String(rootArgv[0] ?? "").split("/").pop().replace(/^-+/, "").toLowerCase();
    const fgBase = String(fgArgv[0] ?? "").split("/").pop().replace(/^-+/, "").toLowerCase();
    const isCometRoot = rootBase === "comet-core" && (!rootArgv[1] || rootArgv[1] === "shell");
    const isNonShellComet =
      (rootBase === "comet-core" && rootArgv[1] && rootArgv[1] !== "shell")
      || (fgBase === "comet-core" && (fgArgv[1] === "block-edit" || fgArgv[1] === "prompt-edit"));
    const isScriptWrapper = (rootBase === "sh" || rootBase === "bash") && rootArgv[1] === "-c";
    const progName = String(p?.program?.name ?? "").toLowerCase();
    const canToggleComet = Boolean(
      p && p.terminal && !sp?.machine && !isAgent && !isAlt && !isNonShellComet && !isScriptWrapper && (
        isCometRoot
        || (rootArgv.length === 0 && (progName === "comet-core" || p.program?.shell === true))
      )
    );
    if (!canToggleComet) return;

    const liveTerms = new Set(allPanes.map(x => x.terminal).filter(Boolean));
    const prev = shared("comet.term.classic");
    const map = {};
    if (prev && typeof prev === "object") {
      for (const [k, v] of Object.entries(prev)) {
        if (v === true && liveTerms.has(k)) map[k] = true;
      }
    }
    const nowClassic = map[tid] !== true;
    if (nowClassic) map[tid] = true;
    else delete map[tid];
    setShared("comet.term.classic", map);

    try {
      if (!nowClassic) {
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", weight: 1 });
        run("layout.hide", { id: "ram-terminals" });
      } else {
        run("layout.hide", { id: "ram-comet-blocks" });
        run("layout.show", { id: "ram-terminals" });
        run("layout.resize", { id: "ram-terminals", weight: 2 });
        if (p?.pane) run("pane.focus", { pane: p.pane });
      }
    } catch (_) { /* layout transitioning */ }
    exec(`${home()}/.local/bin/comet-core`, ["prompt-mode", "--terminal", tid, !nowClassic ? "quiet" : "normal"], { timeout: 2000 }).catch(() => {});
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
    if (hidden) { this.files?.dropBar(); this.rift?.hide(); this.syncSideKb(false); }
    if (role === "side") jobs.push(["LANG", () => this.langJob(cx)], ["Files", () => hidden ? Infinity : this.files?.tick(cx) ?? Infinity],
      ["Rift", () => this.rift?.tick(cx) ?? Infinity], ["sideKb", () => this.sideKbJob()], ["machines", () => this.machinesJob(cx)], ["tails", () => this.tailsJob(cx)],
      ["plain", () => this.plainJob(cx)]);
    else if (role === "rams") jobs.push(["exits", () => this.exitsJob(cx)], ["tails", () => this.tailsJob(cx)], ["halves", () => this.halvesJob()]);
    else if (!role) jobs.push(["layout", () => this.layoutJob(cx)], ["clip", () => this.clipJob(cx)], ["tails", () => this.tailsJob(cx)],
      ["usage", () => this.usageJob(cx)], ["comet", () => this.cometJob(cx)], ["execs", () => this.execsJob(cx)],
      ["shellCmds", () => this.shellCmdsJob(cx)]);
    let next = Infinity, failed = null;
    for (const [name, job] of jobs) {
      try {
        const at = job();
        if (typeof at !== "number" || Number.isNaN(at)) throw new Error(`CATALYST's ${name} job (${role || "strip"}) said no time to run next: ${at}`);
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

  // The gauge (usage.js): a reading every USAGE_MS while the window is in
  // front, none while it's behind (Herdr draws the strip again as the
  // window becomes active, and that tick reads at once; going behind, a
  // Mac's sampler is stopped); one at once when someone starts looking
  // (usageLook(): the pointer on the gauge, the window opened) and the last
  // one doesn't have the programs. One on its way: its landing wakes the
  // timer. A program Stop asked to end is looked at again STOP_WAIT on
  // (stopCheck()), and what Stop did leaves the hint bar NOTE_MS on
  // (noteJob()), in the back too. When next.
  usageJob(cx) {
    const next = Math.min(this.stopCheck(cx), this.noteJob()), w = window();
    if (!w?.active) { this.stopSampler(cx); return next; }
    // The meter hidden in Settings (METER) and nobody looking (the busiest
    // programs' window shut): nothing to read for.
    if (shared(METER) === false && !this.usageLooking()) { this.stopSampler(cx); return next; }
    if (this.usageBusy) return next;
    const now = Date.now();
    if ((this.usageSoon && this.usageLooking()) || now - (this.usageAt ?? 0) >= USAGE_MS) this.readUsage(cx, w.platform);
    return Math.min(next, this.usageAt + USAGE_MS);
  }

  // Comet (comet.js), while the window is in front: which spaces comet-core
  // watches all the time, once as the strip starts and then again only when
  // shared COMET_ALWAYS_AT changes (whoever changes them writes it; the
  // strip's draw sees it change: cometAlwaysMoved()), and, while a space is
  // marked or one is watched all the time (cometShows()), which spaces are
  // open every COMET_POLL_MS (comet.open: the names, what Close every comet
  // and the idle icon count, whether comet-core is there; (comet's part
  // ALERT-2C) no longer their alerts not yet seen: the icon has no red dot),
  // each one ask at a time; nothing while the
  // window is behind (Herdr draws the strip again as the window comes to the
  // front, and that tick asks at once). An `always` ask that failed is asked
  // again each time the window comes back to the front (cometAlwaysRetry),
  // else only when COMET_ALWAYS_AT changes. An ask on its way: its landing
  // wakes the timer. When next.
  cometJob(cx) {
    if (!window()?.active) { if (this.cometAlwaysFailed) this.cometAlwaysRetry = true; return Infinity; }
    const now = Date.now();
    let next = Infinity;
    if (!this.cometAlwaysBusy && (this.cometAlwaysAt === undefined || alwaysStamp() !== this.cometAlwaysSeen || this.cometAlwaysRetry)) this.askAlways(cx);
    if (this.cometShows() && !this.cometBusy) {
      if (now - (this.cometAt ?? 0) >= COMET_POLL_MS) this.askComet(cx);
      next = Math.min(next, this.cometAt + COMET_POLL_MS);
    }
    return next;
  }
  // `comet-core always`: the spaces watched all the time (kept as they were
  // when it can't say: the hint says why), as of COMET_ALWAYS_AT's stamp now.
  askAlways(cx) {
    this.cometAlwaysAt = Date.now();
    this.cometAlwaysSeen = alwaysStamp();
    this.cometAlwaysBusy = true;
    this.cometAlwaysRetry = false;
    cx.spawn(async cx => {
      let got = null;
      try { got = await cometCore(["always"]); }
      catch (e) { got = { error: errorWords(e), code: null, ran: false }; }
      finally { this.cometAlwaysBusy = false; }
      if (this.cometClosed) return;
      // (One that failed is asked again as the window next comes to the front.)
      this.cometAlwaysFailed = !got?.always;
      try {
        // (Whether comet-core is there: the icon shows while comet is installed, cometInstalled().)
        if (this.cometEngine !== !got?.missing) { this.cometEngine = !got?.missing; cx.notify(); }
        if (got?.always) {
          const was = this.cometAlways;
          this.cometAlways = got.always;
          if (!was || [...was].sort().join("\n") !== [...got.always].sort().join("\n")) cx.notify();
        }
      } finally { if (alwaysStamp() !== this.cometAlwaysSeen) this.ticks?.wake(cx, Date.now()); }
    });
  }
  // A draw of the strip: COMET_ALWAYS_AT changed since the last ask (someone
  // changed which spaces are watched all the time), or the window back in
  // front after an ask that failed (a draw with it behind says it went), the
  // window in front: the job runs now (it asks again).
  cometAlwaysMoved(cx) {
    const front = window()?.active === true;
    if (!front && this.cometAlwaysFailed) this.cometAlwaysRetry = true;
    if (this.cometAlwaysAt === undefined || this.cometAlwaysBusy || !front) return;
    if (alwaysStamp() === this.cometAlwaysSeen && !this.cometAlwaysRetry) return;
    this.ticks?.wake(cx, Date.now());
  }
  // `comet-core open`: which spaces are open, written back into comet.open
  // (cometLearned()); what went wrong is kept for the icon's hint.
  askComet(cx) {
    const asked = this.cometAt = Date.now();
    this.cometBusy = true;
    cx.spawn(async cx => {
      let got = null;
      try { got = await cometCore(["open"]); }
      catch (e) { got = { error: errorWords(e), code: null, ran: false }; }
      finally { this.cometBusy = false; }
      // (A copy that closed meanwhile: what it learnt goes nowhere.)
      if (this.cometClosed) return;
      try { this.cometLearned(got, asked, cx); }
      finally { this.ticks?.wake(cx, this.cometAt + COMET_POLL_MS); }
    });
  }
  // What comet-core answered (GOT, cometCore()) to an ask made at ASKED: the
  // spaces open, into comet.open only when the list or a count changed
  // (every copy draws again then; the same list again writes nothing, its at
  // kept), unless it was written since the ask began (the mark moved
  // meanwhile: that's newer, and the next ask says what's open then). What
  // went wrong (its words, cometTrouble()) is kept for the hint, and
  // comet.open left as it is. Whether comet-core is there follows this
  // answer too (part L-RAM4): `always` is asked again only when
  // comet.always.at changes, so comet-core installed or removed while the
  // window stays in front left Close every comet's words (cometEvery()) as
  // they were; no such program: not there; the spaces open: there; anything
  // else: as it was.
  cometLearned(got, asked, cx) {
    const engine = got?.missing ? false : got?.spaces ? true : this.cometEngine;
    if (engine !== this.cometEngine) { this.cometEngine = engine; cx.notify(); }
    const trouble = cometTrouble(got);
    if (trouble !== this.cometError) { this.cometError = trouble; cx.notify(); }
    if (!got?.spaces) return;
    const now = shared(COMET_OPEN);
    if ((Number(now?.at) || 0) > asked) return;
    if (openKey(got.spaces) !== openKey(openSpaces(now))) setShared(COMET_OPEN, { at: Date.now(), spaces: got.spaces });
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
        // (At the end: made unseen, then shown by the strip: newTabsLast().)
        const end = newTabWait(s.id, NEW_TAB_MS, true);
        const r = await exec("herdr-app", ["do", "tab.new", "--space", s.id, "--name", name, "--folder", folder,
          "--argv", JSON.stringify(tool.argv), ...(end ? ["--focus", "false"] : [])]);
        let made = {};
        try { made = JSON.parse(r.stdout || "{}"); } catch (_) { made = {}; }
        if (r.code !== 0 || made.error || !made.terminal) fail(made.error || r.stderr.trim() || "herdr-app do tab.new failed");
        else {
          // Its label reaches RAM only after the tab shows: track() knows the tab now.
          if (made.tab) setShared(TOOL_MADE, { tab: made.tab, at: Date.now() });
          if (!tool.own) await hc(["label", made.terminal, `${tool.label}=${folder}`]);
        }
      } catch (e) { fail(errorWords(e)); }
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

  // New tabs at the end (ui.js NEW_TAB_WAIT): a space waiting for one of
  // CATALYST's tabs has it moved to its end once Herdr has made it, the new
  // tab that space shows (one made with focus: false, not shown, stays where
  // Herdr put it: last already). A space's wait ends with its first new
  // tab, when the space has gone, once it's older than it lasts (the New
  // menu's: while the menu can be open, as you may pick nothing there), and
  // every one once the setting says "after this tab". A wait with select
  // (RAM's own makers: ui.js newTabWait()) is for a tab made with focus:
  // false, last and not shown: it's shown instead (tab.select, the newest
  // one made, unless one made shows already), whatever the setting says by
  // then (it was made unseen).
  newTabsLast(cx) {
    const wait = shared(NEW_TAB_WAIT);
    if (!wait || typeof wait !== "object") return;
    const list = spaces(), now = Date.now(), last = newTabsLast(), keep = {}, moves = [], shows = [];
    for (const [id, w] of Object.entries(wait)) {
      const s = list.find(x => x.id === id), had = Array.isArray(w?.tabs) ? new Set(w.tabs) : null;
      if (!s || !had || (!last && !w.select) || now - (Number(w.at) || 0) >= (Number(w.ms) || NEW_TAB_MS)) continue;
      const made = s.tabs.filter(t => !had.has(t.id));
      if (!made.length) { keep[id] = w; continue; }
      if (w.select) { if (!made.some(t => t.active)) shows.push(made[made.length - 1].id); continue; }
      const tab = made.find(t => t.active);
      if (tab && s.tabs[s.tabs.length - 1].id !== tab.id) moves.push({ id: tab.id, index: s.tabs.length });
    }
    if (Object.keys(keep).length === Object.keys(wait).length) return;
    cx.spawn(async () => {
      for (const m of moves) run("tab.move", m);
      for (const id of shows) run("tab.select", { id });
      setShared(NEW_TAB_WAIT, Object.keys(keep).length ? keep : null);
    });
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
    const next = blocked.sort((a, b) => (a.status_ms ?? 0) - (b.status_ms ?? 0) || byText(a.address, b.address))[0];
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
  // (R4h) The commands comet saw start are held until Herdr names them
  // (execsHeld: the strip's, takeExecs(); pruneHeld() drops those done waiting).
  trackProcs() {
    const prev = shared(PROCS) ?? {};
    const tab = window()?.active ? shownTab() : null;
    const terms = terminals(), now = Date.now();
    this.pruneHeld(terms, now);
    const next = track(prev, terms, panes(), new Set(tab ? [tab.id] : []), this.tail.lines, now, this.execsHeld ?? null, this.shellCmds ?? null);
    if (!sameProcs(prev, next)) setShared(PROCS, next);
  }

  // Poll `comet-core running-cmds` while the window is active and at least one
  // `comet-core shell` tab exists so HEAP shows real running commands (and
  // hides idle shell tabs + interactive TUIs).
  shellCmdsJob(cx) {
    if (this.cometClosed || window()?.active !== true) return Infinity;
    const hasShell = terminals().some(isCometShell);
    if (!hasShell) {
      if (this.shellCmds) { this.shellCmds = null; this.trackProcs(); }
      return Infinity;
    }
    if (this.shellCmdsBusy) return Infinity;
    const activeCount = this.shellCmds ? Object.keys(this.shellCmds).length : 0;
    const now = Date.now(), gap = this.shellCmdsErr ? 5000 : (activeCount > 0 ? 400 : 3000);
    const due = this.shellCmdsDone + gap;
    if (now < due) return due;
    this.shellCmdsBusy = true;
    cx.spawn(async cx => {
      let cmds = null, ok = false;
      try {
        const r = await exec(`${home()}/.local/bin/comet-core`, ["running-cmds"], { timeout: 1500 });
        if (r?.code === 0 && r.stdout?.trim()) {
          const parsed = JSON.parse(r.stdout.trim());
          if (parsed?.kind === "running_cmds" && parsed.cmds && typeof parsed.cmds === "object") {
            cmds = parsed.cmds;
            ok = true;
          }
        }
      } catch (_) { /* comet-core down: degrade cleanly to hiding idle comet-core */ }
      finally {
        this.shellCmdsBusy = false;
        this.shellCmdsDone = Date.now();
        this.shellCmdsErr = !ok;
      }
      if (this.cometClosed) return;
      const next = ok ? cmds : null;
      if (JSON.stringify(next) !== JSON.stringify(this.shellCmds)) {
        this.shellCmds = next;
        this.trackProcs();
      }
      const nextGap = !ok ? 5000 : (next && Object.keys(next).length > 0 ? 400 : 3000);
      this.ticks?.wake(cx, this.shellCmdsDone + nextGap);
    });
    return Infinity;
  }

  // ---- HEAP's commands as comet saw them start (R4h; comet.js EXECS_*, procs.js atPrompt())

  // On this Mac, the window in front, comet-core there (as far as the strip
  // knows) and something of comet's open (a mark, a space watched all the
  // time, a comet pane: else its watcher can't be running), one `comet-core
  // execs` call at a time (askExecs()): while its watcher runs (the last
  // answer said so), the next one EXECS_GAP after the last landed; else
  // again only when comet.mark or comet.always.at change (Herdr draws the
  // strip then, and its draw runs this soon after) or EXECS_AGAIN_MS on.
  // Nothing is asked otherwise (Linux, behind, nothing of comet's open):
  // Herdr's way alone. The commands held go when their time is up. When next.
  execsJob(cx) {
    const now = Date.now();
    if (this.heldDue() <= now) this.trackProcs();
    const held = this.heldDue();
    if (this.execsBusy) return held;
    if (!this.execsWanted()) { this.execsOn = false; this.execsStamp = null; return held; }
    const due = this.execsOn ? this.execsDone + EXECS_GAP : this.execsStampNow() !== this.execsStamp ? 0 : this.execsDone + EXECS_AGAIN_MS;
    if (now < due) return Math.min(due, held);
    this.askExecs(cx);
    return held;
  }
  // Whether comet's watcher can be running for HEAP now (execsJob()).
  execsWanted() {
    if (this.cometClosed || this.cometEngine === false || !isMac() || window()?.active !== true) return false;
    return Boolean(markOf(shared(COMET_MARK))) || (this.cometAlways?.size ?? 0) > 0 || this.cometOpenPanes() > 0;
  }
  // comet.mark and comet.always.at as they are now, as one string.
  execsStampNow() { return `${JSON.stringify(shared(COMET_MARK) ?? null)}\u0000${alwaysStamp()}`; }
  // When the soonest held command is done waiting for Herdr (Infinity: none held).
  heldDue() {
    let due = Infinity;
    for (const h of this.execsHeld?.values() ?? []) due = Math.min(due, Math.max(h.at, h.alive) + EXECS_HOLD_MS);
    return due;
  }
  // The held commands done waiting (TERMS: terminals()): Herdr names what
  // runs there (a command, an agent), the terminal's gone, or Herdr, given
  // EXECS_HOLD_MS past its last sign of life, still has the shell at its prompt.
  pruneHeld(terms, now = Date.now()) {
    const held = this.execsHeld;
    if (!held?.size) return;
    const byAddress = new Map(terms.map(t => [t.address, t]));
    for (const [address, h] of held) if (!atPrompt(byAddress.get(address)) || now >= Math.max(h.at, h.alive) + EXECS_HOLD_MS) held.delete(address);
  }
  // One `comet-core execs` call (comet.js execsArgs(): --after and --run as
  // the last answer said, else afresh), its landing waking the timer.
  askExecs(cx) {
    const sent = this.execsCursor, args = execsArgs(sent);
    this.execsBusy = true;
    this.execsStamp = this.execsStampNow();
    cx.spawn(async cx => {
      let got = null;
      try { got = await cometCore(args, { timeout: EXECS_MS }); }
      catch (e) { got = { error: errorWords(e), code: null, ran: false }; }
      finally { this.execsBusy = false; this.execsDone = Date.now(); }
      // (A copy that closed meanwhile: what it learnt goes nowhere.)
      if (this.cometClosed) return;
      try { this.execsLearned(got, sent); }
      finally { this.ticks?.wake(cx, this.execsDone + (this.execsOn ? EXECS_GAP : EXECS_AGAIN_MS)); }
    });
  }
  // What comet-core answered (GOT, cometCore()) to an ask from SENT (the
  // cursor it went with): the next cursor, the answer's seq and run (none
  // after no_engine, a refusal of --after or --run, or an answer of another
  // run than the one asked about: then afresh, without --after), whether the
  // watcher runs, and the commands listed (takeExecs()).
  execsLearned(got, sent) {
    const x = got?.execs;
    if (!x) {
      this.execsOn = false;
      if (got?.code === "no_engine" || (got?.code === "bad_args" && sent)) this.execsCursor = null;
      return;
    }
    const moved = Boolean(sent) && x.run !== (sent.run ?? null);
    this.execsCursor = moved ? null : { seq: x.seq, run: x.run };
    this.execsOn = x.watching;
    if (x.watching && x.list.length) this.takeExecs(x.list);
  }
  // The commands an execs answer lists (LIST, in their numbers' order), held
  // for the terminals Herdr has at their shell's prompt (procs.js atPrompt()):
  // a child of that shell (its ppid Herdr's foreground there) is that
  // terminal's command now, unless it's the next in a pipe (EXECS_PIPE_MS of
  // the one held), not a command (execCounts()) or done waiting already; a
  // newer program in the held one's process takes its place, and goes at
  // once if it's listed ended or isn't a command; a program the held one
  // started says it still runs. Then PROCS, when that changed what's held.
  takeExecs(list) {
    const now = Date.now(), held = this.execsHeld;
    const byAddress = new Map(terminals().map(t => [t.address, t]));
    const tabbed = new Set(panes().filter(p => p.terminal).map(p => p.terminal));
    let changed = false;
    for (const e of list) {
      const h = held.get(e.terminal), t = byAddress.get(e.terminal), same = Boolean(h) && e.pid === h.pid;
      if (h && !same && e.ppid === h.pid) { h.alive = Math.max(h.alive, e.at); continue; }
      if (!tabbed.has(e.terminal) || !atPrompt(t) || (!same && e.ppid !== t.foreground.pid)) continue;
      // (A shell starting runs its setup's programs itself: Herdr's way then.)
      if (!same && e.at < (Number(t.created_ms) || 0) + EXECS_START_MS) continue;
      if (e.ended !== null || !execCounts(e)) { if (same) { held.delete(e.terminal); changed = true; } continue; }
      if (now >= e.at + EXECS_HOLD_MS || (h && !same && Math.abs(e.at - h.at) <= EXECS_PIPE_MS)) continue;
      held.set(e.terminal, { pid: e.pid, name: e.name, cmd: execLine(e.argv), at: e.at, alive: e.at });
      changed = true;
    }
    if (changed) this.trackProcs();
  }

  // Read the running commands' last lines (Tail): those in the space ONLY()
  // names (null: every space; the strip's copy keeps a command's last line
  // for when it ends). Nothing running (the usual case): only the shared
  // list is read.
  readTails(cx, only = null) {
    const state = shared(PROCS) ?? {};
    const keep = new Set(Object.keys(state));
    if (!Object.values(state).some(e => !e.done && !e.shell)) { this.tail.tick([], keep, cx); return; }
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
    const want = Object.entries(state).filter(([address, e]) => !e.done && !e.shell && (spaceId === null || spaceOf(address) === spaceId)).map(([a]) => a);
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

  // Top right: the CPU and memory gauge (usage.js; FORM: as much of it as the
  // strip has room for, gaugeForm(), or none), the clipboard's button, then
  // the two views by their pointers, SP▸ (the SP view: every space as a
  // stick) and BP▸ (the BP view: the space you work in, at its BP), the one
  // you're in lit. While SP is on an agent that needs you, SP▸ turns red and
  // pulses. Their hints say where a click goes. (RAM's settings are the side
  // column's Settings button's ⇧-click.) While follow is on (^b f), SP▸ has a
  // small blue light in its top right corner (FOLLOW_BLUE: the one color no
  // other part of RAM uses; the owner, Dec 15 2026: "just some identifier"),
  // in either view, and its hint says so.
  levelButtons(data, form = null, comet = null) {
    const t = theme(), lvl = level(), s = frameSpace(), follow = shared("ram.follow") === true;
    const sp = spPlace(), asking = sp ? askingIn(data, sp.tab).length : 0;
    const button = (id, mark, here, markColor, action, tip, key, alarm = false, light = false) => {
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
      if (light) el.child(div().id("ram-follow-light").absolute().top(2 * U).right(2 * U).size(8 * U).rounded_full().bg(FOLLOW_BLUE + "33")
        .flex().items_center().justify_center().child(div().size(4 * U).rounded_full().bg(FOLLOW_BLUE)));
      return el;
    };
    const spSays = asking ? `SP is on ${asking === 1 ? "an agent that needs" : `${asking} agents that need`} you`
      : "every space at once, at SP (the pointer that jumps)";
    const bpSays = s ? `${s.name}, at its BP (your work tab)` : "no space yet";
    const inIt = here => here ? " (you're in it)" : "";
    return h_flex().id("ram-levels").flex_none().gap(6 * U).items_center()
      .when(Boolean(form), el => el.child(this.usageGauge(form)))
      .when(Boolean(comet), el => el.child(this.cometButton(t, comet)))
      .child(this.clipButton(t))
      .child(button("ram-level-meta", "SP\u25b8", lvl === "meta", AMBER, () => this.goMeta(),
        `SP view${inIt(lvl === "meta")}: ${spSays} \u00b7 Click: ${lvl === "meta" ? "the BP view" : "go there"}${follow ? " \u00b7 Follow is on" : ""}`,
        shortcut("ram.meta"), asking > 0, follow))
      .child(button("ram-level-space", "BP\u25b8", lvl === "space", BP_ON, () => this.enter(),
        `BP view${inIt(lvl === "space")}: ${bpSays}${lvl === "space" ? "" : " \u00b7 Click: go there"}`, shortcut("ram.space")));
  }

  // ---------------------------------------------------------------- the clipboard

  // The clipboard's button, in one of three looks: plain; lit (amber) while
  // its editor is open (clipEditing()); green while the clipboard holds
  // something new (clipFresh(); green, not red, since the owner's "after copy
  // clipboard should be green. red is associated with something usually gone
  // bad", Dec 15 2026): other text than it held when the button was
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
    const color = fresh ? GREEN : editing ? AMBER : null;
    // The looks in words, for the hint bar (new: also while the pointer that
    // saw it new stays on the button, which is plain again by then).
    const notes = [has && (fresh || this.clipNewHover) && "new since you last looked", editing && "its editor is open"].filter(Boolean);
    const said = notes.length ? ` (${notes.join("; ")})` : "";
    const el = hint(div().id("ram-clip").size(26 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(color ?? NO_BOX).when(fresh, b => b.bg(GREEN + "1f")).when(!fresh && editing, b => b.bg(AMBER + "1f"))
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
  // What the clipboard holds now counts as seen: the button isn't green.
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
      notify({ title: "The clipboard is too big to edit", body: `CATALYST edits and drags up to ${CLIP_MAX} characters.`, level: "info", timeout: 4000 });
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
    const dir = path.replace(/\/[^/]*$/, "") || "/";
    setShared("ram.opening", { space: s.id, at: Date.now() });
    cx.spawn(async cx => {
      const fail = body => notify({ title: "Couldn't open the clipboard", body, level: "error" });
      // The space's machine asked first whether it has an editor (ui.js
      // editorOn()): none, no tab, and the notice says "no $EDITOR found".
      const trouble = editorTrouble(await editorOn(s.machine ?? null, cx));
      if (trouble) { fail(trouble); setShared("ram.opening", null); cx.notify(); return; }
      // What it was, so quitting without a change puts nothing back (what you
      // copied meanwhile stays on the clipboard).
      setShared(CLIP_EDITS, { ...(shared(CLIP_EDITS) ?? {}), [path]: { at: Date.now(), nl: text.endsWith("\n"), seen: false, hash: h } });
      try {
        const end = newTabWait(s.id, NEW_TAB_MS, true);
        const r = await exec("herdr-app", ["do", "tab.new", "--space", s.id, "--name", "clipboard", "--folder", dir,
          "--argv", JSON.stringify(["exec", "sh", "-c", EDITOR_SH, "sh", path]), ...(end ? ["--focus", "false"] : [])]);
        let made = {};
        try { made = JSON.parse(r.stdout || "{}"); } catch (_) { made = {}; }
        if (r.code !== 0 || made.error || !made.terminal) fail(made.error || r.stderr.trim() || "herdr-app do tab.new failed");
        else {
          // Its label reaches RAM only after the tab shows: track() knows the tab now.
          if (made.tab) setShared(TOOL_MADE, { tab: made.tab, at: Date.now() });
          await hc(["label", made.terminal, `${CLIP_LABEL}=${path}`]);
        }
      } catch (e) { fail(errorWords(e)); }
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

  // ---------------------------------------------------------------- comet: the mark and the icon (comet.js)

  // Whether comet-core is asked which spaces are open (cometJob()): a space
  // is marked, or one is watched all the time.
  cometShows() { return Boolean(markOf(shared(COMET_MARK))) || (this.cometAlways?.size ?? 0) > 0; }
  // Whether comet is installed, as RAM decides it elsewhere: its layout
  // (Herdr lists a layout only while its mods are there: cometThere()) or
  // its engine (comet-core answered `always` with anything but "no such
  // program": the settings window's Monitor section; its `open` poll as
  // cometLearned() reads it). Herdr's
  // list is read again at most every COMET_LOOK_MS.
  cometInstalled() {
    const now = Date.now();
    if (!(now - this.cometLookAt < COMET_LOOK_MS)) { this.cometLookAt = now; this.cometLayout = (layouts() ?? []).includes(MONITOR); }
    return this.cometLayout === true || this.cometEngine === true;
  }
  // The comet panes Herdr has that show a space (comet's part DOCK-2C: a
  // record with the point picked in its @ list; one without, or with no
  // record, shows nothing and records nothing). (Comet's part DOCK-2C2, the
  // review's finding 5) A point Herdr no longer has shows nothing either,
  // but Init, comet-core's own space, which Herdr never lists. (DOCK-2C3,
  // the review of DOCK-2C2's issue 2: not because comet.open still lists
  // it: comet-core forgets a space Herdr closed by itself, and nothing
  // writes comet.open again while nothing is marked.)
  cometOpenPanes() {
    const { kept } = this.cometPanes(), known = new Set([...spaces().map(s => s.id), COMET_INIT]);
    return Object.values(kept).filter(e => known.has(paneShows(e))).length;
  }
  // The comet panes Close every comet closes (cometCloseAll()): every one
  // Herdr has, showing a space or not, but one alone in its space's only tab
  // (closing it would close the space: it stays, showing nothing).
  // ((Comet's part CAP-2Cc) As cometCloseAll() goes: those it closes count
  // as gone when it asks whether the next is alone.) ((Comet's part CAP-2Cg)
  // Those either mod is closing already (cometClosingNow()) aren't counted,
  // and count as gone too.)
  cometShutPanes() {
    const live = new Map(panes().map(p => [p.pane, p])), going = this.cometClosingNow(live), already = going.size;
    for (const p of live.values()) if (p.mod === MONITOR && !going.has(p.pane) && !this.cometAlone(p, live, going)) going.add(p.pane);
    return going.size - already;
  }
  // What the icon shows (null: nothing to show, comet not installed and no
  // space marked): { mark: the marked space {
  // id, name (Herdr's while it has the space, else comet's, else its id;
  // Init's own name for Init), gone (Herdr no longer has it) } or null, always: the spaces
  // watched all the time that Herdr has, idle: nothing of comet's is
  // open (no mark, no comet pane, none watched all the time): drawn dim }.
  // ((Comet's part ALERT-2C, the owner, Dec 14: "it's ok if there is no
  // sign") Nothing of alerts not yet seen: no red dot, no "N new alerts", no
  // menu rows for the spaces with them.)
  // (While comet is installed it always shows, so its click and its menu,
  // Close every comet with it, can always be reached: R4f's find, the
  // lead's call, Dec 10 2026. A HEAP row dragged, TRACK_DRAG, is let go on it.)
  cometState() {
    const mark = markOf(shared(COMET_MARK)), always = this.cometAlways ?? new Set();
    if (!mark && !this.cometInstalled()) return null;
    const byId = new Map(spaces().map(s => [s.id, s])), open = new Map(openSpaces(shared(COMET_OPEN)).map(s => [s.id, s]));
    // ((Comet's part DOCK-2C4, the review of DOCK-2C3's issue 1) A space Herdr closed: comet.open's name while it lists it,
    // else "a closed space", never its raw id.)
    // ((Comet's part FIX-2Ca, item 1) Init (comet's Whole Mac, never one of Herdr's spaces) by its own name, as comet's tab and
    // the Dock item name it: it took comet.open's name, the engine's "Whole Mac", or unlisted "a closed space", both said "no
    // longer in Herdr".)
    const named = id => ({ id, name: this.cometNamed(id, byId, open), gone: id !== COMET_INIT && !byId.has(id) });
    const m = mark ? named(mark.space) : null;
    // ((Comet's part FIX-2Ce, item 4) Init too when it's watched all the time (comet's own pin, "…" › Watched all the time on
    // Init), named Init: the list kept Herdr's spaces alone, so the icon never named it.)
    const watched = [...always].filter(id => byId.has(id) || id === COMET_INIT).map(named);
    const idle = !mark && !always.size && !this.cometOpenPanes();
    // ((Comet's part DOCK-2C2, the review's finding 6) Idle, the docked panes
    // there all show nothing: counted for the words, as Close every comet
    // counts the ones it closes.) ((DOCK-2C3, the review of DOCK-2C2's
    // issue 3) And the spaces comet-core still records, as Close every
    // comet counts them (cometRecorded()), named.)
    const blank = idle ? panes().filter(p => p.mod === MONITOR).length : 0;
    const recorded = idle ? this.cometRecorded().map(id => id === COMET_INIT ? COMET_INIT_NAME : byId.get(id)?.name || id) : [];
    return { mark: m, always: watched, idle, blank, recorded };
  }
  // ((Comet's part DOCK-2C4, the review of DOCK-2C3's issue 1; FIX-2Ca, item 1; FIX-2Ce, item 4) Space ID's name wherever RAM
  // names a space comet shows (the icon, its menu, the notifications): Init's own; Herdr's while it has the space; else
  // comet.open's while it lists it; else "a closed space", never its raw id (an id Herdr has with no name: the id). BY_ID
  // and OPEN: Herdr's spaces and comet.open's by id, when the caller has them.)
  cometNamed(id, byId = new Map(spaces().map(s => [s.id, s])), open = new Map(openSpaces(shared(COMET_OPEN)).map(s => [s.id, s]))) {
    if (id === COMET_INIT) return COMET_INIT_NAME;
    return byId.get(id)?.name || open.get(id)?.name || (byId.has(id) ? id : "a closed space");
  }
  // The icon's hint: the space marked, the spaces watched all the time, what
  // went wrong asking comet-core, then what a click, a right-click and a drag
  // do. With nothing open (ST.IDLE): that.
  cometWords(st) {
    // ((Comet's part CAP-2Cc, REV-CAP-2C's issue 3) With a comet pane elsewhere the drag moves comet, as Dock does: worked
    // out only while comet.panes records one (the strip draws these words every time, and 400 spaces may read a pane at
    // most 25 times a draw).)
    const tail = Object.keys(dockedPanes(shared(COMET_PANES))).length ? moveTail(this.cometDockWords()) : "";
    const drag = tail ? ` \u00b7 Drag onto the terminals: pick a side of the terminal you're on to move comet there${tail}`
      : " \u00b7 Drag onto the terminals: pick a side of the terminal you're on to dock it there";
    // ((Comet's part DOCK-2C2) Nothing recording; the docked panes, if any, showing no space.) ((DOCK-2C3, the review of
    // DOCK-2C2's issue 3) Nothing marked, but spaces comet-core still records (ST.RECORDED, as Close every comet counts them):
    // those, named.)
    const rec = st.recorded ?? [], kept = rec.length ? `nothing marked \u00b7 comet-core still records ${rec.length === 1 ? "1 space" : `${rec.length} spaces`} (${rec.join(", ")})` : "nothing recording";
    if (st.idle) return `comet: ${kept}${st.blank ? ` \u00b7 ${st.blank === 1 ? "1 docked pane shows" : `${st.blank} docked panes show`} no space` : ""} \u00b7 Click: comet's layout \u00b7 Right-click: its menu${drag}`;
    const one = s => `${s.name}${s.gone ? " (no longer in Herdr)" : ""}`;
    const head = st.mark ? `Comet shows ${one(st.mark)}, the space marked` : "Comet: no space marked (it shows the plain grid)";
    const all = st.always.length ? ` \u00b7 Watched all the time: ${st.always.map(one).join(", ")}` : "";
    // (No key marks a space: a STACK row's right-click does, its Watch in comet.)
    const right = ` \u00b7 Right-click: show, dock${st.mark ? ", clear the mark" : ""}`
      + (st.mark ? "" : " \u00b7 A STACK row's right-click marks one");
    return `${head}${all}${this.cometError ? ` \u00b7 ${this.cometError}` : ""} \u00b7 Click: comet's layout${right}${drag}`;
  }
  // The icon (ST: cometState()), left of the clipboard's button: comet's
  // circle and its trail ((comet's part ALERT-2C) no red dot for alerts not
  // yet seen), dim while comet-core couldn't say which
  // are open (the hint says why) or while nothing of comet's is open
  // (ST.IDLE), dimmed while it's dragged. A click: comet's
  // layout; a right-click: its menu; a drag let go outside the strip docks it
  // beside the terminal you're in. It holds the keyboard only while it's
  // dragged (cometMove()): a press on it never takes it (its press stops
  // there, as on the strip it would also start a window drag).
  // A HEAP row dragged (TRACK_DRAG): the icon follows every move in the
  // window, lit (amber) while the pointer is over it, and a release over it
  // tracks that row's terminal (trackMove(), trackUp()).
  cometButton(t, st) {
    const dragging = Boolean(this.cometDrag?.moved), heap = trackDragOf(shared(TRACK_DRAG));
    if (!heap) { this.trackOver = false; if (this.trackSaid) this.trackSay("end"); }
    const lit = Boolean(heap) && this.trackOver === true;
    const el = hint(div().id("ram-comet").size(COMET_W).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(NO_BOX).cursor_pointer().hover(h => h.bg(t.hover)).when(dragging, b => b.opacity(0.5))
      .when(lit, b => b.border_color(AMBER).bg(AMBER + "33")), "ram-comet",
      this.cometWords(st))
      .when(Boolean(heap), el => el.on_window_mouse_move((e, cx) => this.trackMove(e, cx)).on_window_mouse_up("left", (e, cx) => this.trackUp(e, cx)))
      .track_focus(this.cometKeys).on_key_down((e, cx) => this.cometKey(e, cx))
      .on_mouse_down("left", (e, cx) => this.cometPress(e, cx))
      .on_mouse_down("right", (e, cx) => { cx.stop_propagation(); this.cometRight(e); })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        // (A drag let go back on it, or one a key stopped, is no click.)
        if (this.cometDrag?.moved || this.cometNoClick) { this.cometNoClick = false; return; }
        this.cometEnd(cx);
        this.cometShow();
      })
      .child(svg(COMET_ICON).size(14 * U).flex_none().text_color(lit ? AMBER : this.cometError || st.idle ? t.dim : t.muted));
    return el;
  }
  // A press on the icon: a click, or a drag once the pointer has left the
  // icon with the button held (cometMove()). Where the icon is in the
  // window: its menu opens under it without a pointer, and a pointer still on
  // it is still a click's.
  cometPress(e, cx) {
    cx.stop_propagation();
    const b = e?.bounds, box = b && [b.x, b.y, b.width, b.height].every(Number.isFinite) ? { x: b.x, y: b.y, width: b.width, height: b.height } : null;
    this.cometAnchor = box ? { x: box.x, y: box.y + box.height } : null;
    this.cometDrag = { from: e?.position ?? null, box, moved: false, at: null, keys: false, back: null, said: null };
    this.cometNoClick = false;
    // (Drawn again: the strip then follows every move in the window.)
    cx.notify();
  }
  // Whether P (window px) is far enough from the press of D for a drag: off
  // the icon (its box as the press saw it), and past COMET_DRAG_PX from where
  // it was pressed (a press at the icon's edge that wobbles is a click). A
  // hand that moves a little while clicking stays a click.
  cometFar(d, p) {
    const a = d?.from, b = d?.box;
    if (!(a && p && Number.isFinite(p.x) && Number.isFinite(p.y)) || Math.hypot(p.x - a.x, p.y - a.y) <= COMET_DRAG_PX) return false;
    return !b || p.x < b.x || p.y < b.y || p.x >= b.x + b.width || p.y >= b.y + b.height;
  }
  // A move in the window after the press: without the left button held, the
  // press is over (a release nothing heard: nothing done); off the icon with
  // it (cometFar()), the drag starts: the icon dims, the hint bar says what
  // letting go does, and the icon takes the keyboard, so Esc stops the drag
  // instead of reaching the terminal's program (an agent's Esc stops what
  // it's doing).
  cometMove(e, cx) {
    const d = this.cometDrag;
    if (!d) return;
    if (e?.pressed_button !== "left") { this.cometEnd(cx); return; }
    if (d.moved || !this.cometFar(d, e?.position)) return;
    d.moved = true;
    d.said = { text: "Dragging comet: let go over the terminals, then pick the side to dock it on"
      + " \u00b7 Let go on the strip, or press Esc: nothing happens", key: "" };
    setShared(MENU_HINT, d.said);
    d.back = focused();
    try { this.cometKeys.focus(); d.keys = true; } catch (_) { d.keys = false; }
    cx.notify();
  }
  // The press or the drag over (let go, Esc, a move without the button, the
  // copy closing): its words leave the hint bar, and the keyboard goes back
  // to the terminal it came from (the tab's focused pane), if the icon still
  // holds it. What it was, or null.
  cometEnd(cx) {
    const d = this.cometDrag;
    this.cometDrag = null;
    if (!d) return null;
    if (d.said && shared(MENU_HINT)?.text === d.said.text) setShared(MENU_HINT, null);
    if (d.keys && this.cometKeys?.is_focused?.()) this.cometKeysBack(d.back);
    cx?.notify?.();
    return d;
  }
  // The keyboard back to the tab's focused pane (as Esc gives it back from
  // the side column: kbLeave()), else to WAS (where it was as the drag began).
  cometKeysBack(was) {
    const f = focused() ?? was;
    if (f?.pane) run("pane.focus", { pane: f.pane });
    else if (f?.terminal) run("pane.focus", { terminal: f.terminal });
  }
  // The drag let go (a moment after the release: a release back on the icon
  // is its click's first, which then knows it was no click): anywhere in the
  // window outside the strip (releasedAt()), the docking compass at the
  // pointer (cometCompass()); on the strip or off the window, nothing. A
  // press that never became a drag: nothing (its click goes).
  cometDrop(cx) {
    const d = this.cometDrag;
    if (!d) return;
    this.cometEnd(cx);
    if (d.moved && d.at === "below") this.cometCompass(d.pos, d.strip, cx);
  }
  // The docking compass (comet.js CometCompass; R7, the owner's example 12),
  // a round popup centred on POS (window px, where the drag was let go; none:
  // where Herdr puts a popup, the pointer), for the terminal you're on (the
  // shown tab's focused pane): its click on a side docks comet there
  // (cometDock()). Its props say whether that tab has one pane (Herdr gives
  // mods no pane's place: with several, only the arrow lights). With one,
  // let go over the terminals block (terminalsBox(), STRIP the strip's box as
  // the release saw it), the popup covers the block (see-through: its props'
  // area, the round at mid), so the arrow's half of it can light. (Comet's
  // part DOCK-2C) With no pane focused (no space at all, or a layout's own
  // terminal block has the keyboard) there's no side to pick: it docks at
  // once where cometDock() puts it then.
  cometCompass(pos, strip = null, cx = null) {
    if (!this.cometThere()) return;
    const f = focused();
    if (!f?.pane) {
      if (cx) this.cometDock(cx);
      return;
    }
    const tab = panes().find(p => p.pane === f.pane)?.tab ?? f.tab ?? null;
    const one = Boolean(tab) && panes().filter(p => p.tab === tab).length === 1;
    const z = settings()?.zoom || 1, r = COMPASS_D / 2 * z, there = pos && Number.isFinite(pos.x) && Number.isFinite(pos.y);
    // ((Comet's part CAP-2Cc, REV-CAP-2C's issue 3) A comet pane elsewhere: its words say the move (comet.js compassWords()).)
    const d = this.cometDockWords(), dock = moveTail(d) ? { dock: d } : {};
    const box = one && there ? terminalsBox(strip) : null;
    if (box && pos.x >= box.x && pos.y >= box.y && pos.x < box.x + box.width && pos.y < box.y + box.height
      && box.width >= 2 * r && box.height >= 2 * r) {
      const area = { width: box.width / z, height: box.height / z };
      openOverlay({ mod: "ram", kind: "popup", frame: "none", ...area, at: { x: box.x, y: box.y },
        props: { role: "comet-compass", one, area, mid: { x: (pos.x - box.x) / z, y: (pos.y - box.y) / z }, ...dock } });
      return;
    }
    const at = there ? { x: Math.max(0, pos.x - r), y: Math.max(0, pos.y - r) } : null;
    openOverlay({ mod: "ram", kind: "popup", frame: "none", width: COMPASS_D, height: COMPASS_D, ...(at ? { at } : {}),
      props: { role: "comet-compass", one, ...dock } });
  }
  // A key while the icon holds the keyboard (its drag): Esc, or any key,
  // stops the drag; nothing happens where it's let go, the icon itself too
  // (its click, if it's let go there, is none). (Held without a drag, which
  // nothing should leave: the keyboard back to the terminal.)
  cometKey(e, cx) {
    if (MODIFIER_KEYS.includes(e?.key)) return;
    cx.stop_propagation();
    if (!this.cometDrag) { if (this.cometKeys?.is_focused?.()) this.cometKeysBack(null); return; }
    this.cometEnd(cx);
    this.cometNoClick = true;
  }
  // Whether a window event E (the icon's own: positions against its box) is over the icon.
  trackOn(e) {
    const l = e?.local_position, b = e?.bounds;
    return Boolean(l && b && [l.x, l.y, b.width, b.height].every(Number.isFinite) && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
  }
  // A move while a HEAP row is dragged: the icon lit while the pointer is
  // over it, and the hint bar saying what letting go there does
  // (trackSay()); without the button held, the drag is over (a release
  // nothing heard, outside the window: nothing done).
  trackMove(e, cx) {
    if (e?.pressed_button !== "left") {
      if (trackDragOf(shared(TRACK_DRAG))) setShared(TRACK_DRAG, null);
      this.trackSay("end");
      if (this.trackOver) { this.trackOver = false; cx.notify(); }
      return;
    }
    const over = this.trackOn(e);
    if (over !== (this.trackOver === true)) { this.trackOver = over; this.trackSay(over); cx.notify(); }
  }
  // The hint bar while a HEAP drag is over the icon (ON true): what letting
  // go does ("Let go: track &4 cargo test in comet", "mark web and" first
  // when its space isn't the one marked); off it, the drag's own words
  // again (the side column's, as they were); the drag over ("end"): none.
  trackSay(on) {
    const said = this.trackSaid;
    this.trackSaid = null;
    if (said && shared(MENU_HINT)?.text === said.text) setShared(MENU_HINT, on === "end" ? null : said.was);
    const d = on === true ? trackDragOf(shared(TRACK_DRAG)) : null;
    if (!d) return;
    const name = d.space !== markedSpace() ? spaces().find(s => s.id === d.space)?.name ?? d.space : null;
    const text = `Let go: ${name ? `mark ${name} and ` : ""}track ${d.label} in comet`;
    this.trackSaid = { text, was: shared(MENU_HINT) ?? null };
    setShared(MENU_HINT, { text, key: "" });
  }
  // The drag let go: over the icon, comet tracks the row's terminal (its
  // space marked first: cometMark()); anywhere else, nothing.
  trackUp(e, cx) {
    const d = trackDragOf(shared(TRACK_DRAG)), over = this.trackOn(e);
    this.trackOver = false;
    this.trackSay("end");
    cx.notify();
    if (!d || !over) return;
    setShared(TRACK_DRAG, null);
    this.cometMark("track", d.space, cx, { terminal: d.terminal, label: d.label });
  }
  // A right-click: the menu, at the pointer.
  cometRight(e) {
    const st = this.cometState();
    if (st) this.cometOpen(st, e?.position ?? this.cometAnchor);
  }
  // The menu (comet.js) for ST at AT (window px), moved up and made to
  // scroll so it never covers the hint bar (its top, as the hint bar's copy
  // last saw it: hintBox; not known yet: as tall as it is, inside the
  // window as Herdr keeps a popup).
  cometOpen(st, at) {
    const every = this.cometEvery(st), dock = this.cometDockWords(), items = cometItems({ mark: st.mark, every, dock });
    const m = menuAt(cometMenuHeight(items), at, hintBox?.y);
    openCometMenu(st.mark, { ...m, at: m.at ?? at ?? null }, every, dock);
  }
  // What Close every comet would close now (ST: cometState()), as the menu's
  // last item counts it (comet.js cometItems()): { panes: the comet panes it
  // closes (cometShutPanes()), spaces:
  // those comet-core records (cometAllSpaces()) that it would stop recording,
  // always: the spaces watched all the time, which stay, mark, track }. With
  // no comet-core (its answer: no such program, which moveMark() and
  // cometCloseAll() take as nothing recording) no spaces and none watched all
  // the time: its words say only what happens.
  cometEvery(st) {
    const core = this.cometEngine !== false;
    // ((Comet's part TRACK-2Cf) INIT: comet's Init watched all the time (its terminals stay recorded: the tips say so).)
    return { panes: this.cometShutPanes(), spaces: core ? this.cometRecorded().length : 0,
      always: core ? (st?.always?.length ?? 0) : 0, mark: Boolean(st?.mark), track: Boolean(trackOf(shared(COMET_TRACK))), ...(core && this.initAlways() ? { init: true } : {}) };
  }
  // The spaces Close every comet has comet-core stop recording: those it
  // records (comet.open, as it last said, and the one marked), but those
  // watched all the time.
  cometAllSpaces() {
    const always = this.cometAlways ?? new Set(), mark = markOf(shared(COMET_MARK))?.space;
    return [...new Set([...openSpaces(shared(COMET_OPEN)).map(s => s.id), ...(mark ? [mark] : [])])].filter(id => !always.has(id));
  }
  // (Comet's part DOCK-2C3, the review of DOCK-2C2's issue 3) Of those, the
  // ones comet-core still records: Herdr's spaces and Init (comet-core
  // forgets a space Herdr closed by itself, which comet.open, written only
  // from its answers, can still list). What Close every comet's words and
  // the idle icon's count; its closes go to them all (a no_space answer
  // takes one out of comet.open).
  cometRecorded() {
    const herdr = new Set(spaces().map(s => s.id));
    return this.cometAllSpaces().filter(id => id === COMET_INIT || herdr.has(id));
  }
  // What a menu picked (the icon's, a space row's, a HEAP row's: shared COMET_DO, taken once, fresh
  // ones only: under 10 s old and made since this copy started, as one left
  // from before was an earlier copy's): done after a timer, as a draw can't
  // run it. Cleared once taken (by its at and count: Herdr makes a new object
  // at every read), so a strip drawn later, back from comet's layout, does
  // nothing. (toggle and toggle-track: no key sends them since the owner's
  // "remove all the keybinds for comet", Dec 10 2026; kept for the keys to come.)
  takeComet(cx) {
    const req = shared(COMET_DO), id = req ? `${req.at}:${req.n}` : null;
    if (!req || id === this.cometReq || Date.now() - (Number(req.at) || 0) > 10000 || Number(req.at) < this.openedAt) return;
    this.cometReq = id;
    cx.timer.after(0, cx => {
      const now = shared(COMET_DO);
      if (now && `${now.at}:${now.n}` === id) setShared(COMET_DO, null);
      if (req.action === "show") this.cometShow();
      else if (req.action === "dock") this.cometDock(cx, compassSide(req.side) ?? "right");
      else if (req.action === "closeall") this.cometMark("closeall", null, cx);
      else if (["mark", "unmark", "toggle"].includes(req.action) && typeof req.space === "string" && req.space) this.cometMark(req.action, req.space, cx);
      else if (["track", "untrack", "toggle-track"].includes(req.action) && typeof req.space === "string" && req.space
        && typeof req.terminal === "string" && req.terminal)
        this.cometMark(req.action, req.space, cx, { terminal: req.terminal, label: typeof req.label === "string" ? req.label : "" });
    });
  }
  // Whether comet is there (its layout, with its mod); else a note says so.
  cometThere() {
    if ((layouts() ?? []).includes(MONITOR)) return true;
    notify({ title: "No space monitor", body: "Comet isn't installed: Herdr has no comet layout.", level: "info", timeout: 4000 });
    return false;
  }
  // Comet's layout: it shows the space marked (or the plain grid);
  // comet.back RAM, the layout ← RAM comes back to.
  cometShow() {
    if (!this.cometThere()) return;
    setShared(COMET_BACK, "ram");
    run("layout.switch", { name: MONITOR });
  }
  // The comet panes shared comet.panes records that Herdr still has (the
  // others dropped from it here: whoever sees one gone drops it).
  cometPanes() {
    const live = new Map(panes().map(p => [p.pane, p]));
    const all = dockedPanes(shared(COMET_PANES)), kept = {};
    for (const [token, e] of Object.entries(all)) if (live.get(e.pane)?.mod === MONITOR) kept[token] = e;
    return { kept, live, dropped: Object.keys(kept).length !== Object.keys(shared(COMET_PANES) ?? {}).length };
  }
  // Comet docked beside the terminal you're in (the shown tab's focused pane,
  // BESIDE): a pane of comet's, its props { dock: TOKEN }, a new token each
  // time. It shows no space until one is picked in its own @ list (comet's
  // part DOCK-2C: nothing picks it by itself; the owner, Dec 13 2026: "I don't
  // want it to show any space"). One comet pane a tab: where the tab has one
  // already, that one gets the keyboard instead. Herdr's run() only queues the
  // split, and its split gives the new pane the keyboard: a pane.focus on
  // BESIDE queued right after it gives the keyboard back at once (Herdr runs
  // queued commands in order, so no key reaches the new pane), as the
  // monitor's own dock does. Then the new pane (the comet pane in that tab
  // panes() didn't list before; Herdr gives a mod pane no id of its own) is
  // looked for as Herdr makes it (cometDocked()). One dock at a time. A split
  // Herdr refuses is said at once, nothing else done. Herdr's pane dots then
  // move it within the tab.
  //   SIDE (the compass's pick; the menu's Dock: right): right and down are
  // Herdr's own splits; left and up split right or down, then swap the new
  // pane with BESIDE (pane.swap {target}, queued right after the split: the
  // split makes the new pane the tab's focused one, which a swap with no
  // pane moves, so it never shows on the wrong side). (Not pane.swap
  // {direction}: Herdr finds that neighbor by where panes were last drawn,
  // and a pane made in the same queue has no place yet: window.rs
  // neighbor().) A swap moves panes, not the keyboard: the pane.focus after
  // gives it back to BESIDE in its new place.
  //   No pane focused (Herdr v0.1.21 reports none while it has no space at
  // all, or while a layout's own terminal block has the keyboard): a new tab
  // of comet in the space shown (tab.new with its mod, as comet's Dock
  // where?'s New tab), else, with no space at all, a new space (space.new, as
  // Herdr starts one for a new tab asked with no space open) and comet beside
  // its terminal once that's there (cometDocked()).
  cometDock(cx, side = "right") {
    if (!this.cometThere() || this.cometDocking) return;
    const f = focused(), beside = f?.pane;
    if (!beside) { this.cometDockNowhere(f, cx); return; }
    const { kept, live } = this.cometPanes(), tab = live.get(beside)?.tab ?? f.tab ?? null;
    const there = Object.values(kept).find(e => live.get(e.pane)?.tab === tab);
    if (there) { run("pane.focus", { pane: there.pane }); return; }
    this.cometSplit(beside, tab, side, new Set(live.keys()), cx);
  }
  // The split beside BESIDE (in TAB; BEFORE the panes Herdr had) on SIDE, the
  // keyboard back to BESIDE, then the look for the new pane (cometDock()).
  cometSplit(beside, tab, side, before, cx) {
    const token = dockToken(), along = side === "up" || side === "down" ? "down" : "right";
    try { run("pane.split", { direction: along, pane: beside, mod: MONITOR, props: { dock: token } }); }
    catch (e) {
      notify({ title: "Couldn't dock comet", body: errorWords(e), level: "error", timeout: 6000 });
      return;
    }
    this.cometPend(token, { tab, beside, before });
    if (side === "left" || side === "up") {
      try { run("pane.swap", { target: beside }); }
      catch (e) { notify({ title: `Couldn't dock comet ${side === "left" ? "on the left" : "above"}`, body: errorWords(e), level: "error", timeout: 6000 }); }
    }
    // (Herdr refuses a pane.focus only for arguments it doesn't take, never
    // for a pane's id; if it ever did, the look goes on all the same: the
    // split is queued, its pane comes, and it's said.)
    try { run("pane.focus", { pane: beside }); }
    catch (e) { notify({ title: "Couldn't give the keyboard back to your terminal", body: errorWords(e), level: "error", timeout: 6000 }); }
    this.cometDocking = { token, beside, tab, before, tries: 0 };
    cx.timer.after(COMET_DOCK_STEP, cx => this.cometDocked(cx));
  }
  // Docking with no pane focused (F: focused(), null or a layout block's):
  // a new tab of comet in the space shown (F's, else the active one, else
  // the first), else a new space first (cometDock()).
  cometDockNowhere(f, cx) {
    const before = new Set(panes().map(p => p.pane)), P = this.cometDockPlace(f), sp = P.space ?? null;
    // ((Comet's part DOCK-2C2, the review of DOCK-2C's finding 7) The space
    // shown has a comet pane already: it gets the keyboard, as a tab's does
    // (cometDock()); no second comet tab at each press.)
    if (P.kind === "there") {
      try { run("pane.focus", { pane: P.there.pane }); }
      catch (e) { notify({ title: "Couldn't give the keyboard to the docked comet", body: errorWords(e), level: "error", timeout: 6000 }); }
      return;
    }
    try {
      if (sp) {
        // ((Comet's part CAP-2Cd, REV-CAP-2Cb's Low 2) With the tab ids
        // Herdr lists now (cometTabs()): the new tab's pane is in a tab not
        // among them. With another dock in flight, any comet pane not listed
        // before was taken for this one's.)
        const token = dockToken(), tabs = cometTabs();
        run("tab.new", { space: sp.id, mod: MONITOR, props: { dock: token } });
        this.cometPend(token, { before, tabs });
        this.cometDocking = { token, beside: null, tab: null, tabs: new Set(tabs), before, tries: 0 };
      } else {
        run("space.new", {});
        this.cometDocking = { fresh: true, before, tries: 0 };
      }
    } catch (e) {
      notify({ title: "Couldn't dock comet", body: errorWords(e), level: "error", timeout: 6000 });
      return;
    }
    cx.timer.after(COMET_DOCK_STEP, cx => this.cometDocked(cx));
  }
  // (Comet's part DOCK-2C2) Where Dock goes now (F: focused()), as
  // cometDock() and cometDockNowhere() choose it: { kind: "beside" } beside
  // the focused pane; { kind: "there", there } the comet pane already in its
  // tab or, with no pane focused, in the space shown (SPACE), which gets the
  // keyboard; { kind: "tab", space } a new tab in that space; { kind:
  // "space" } a new space.
  //   (DOCK-2C3, the review of DOCK-2C2's issue 7) With no pane focused,
  // the comet in the tab on screen first (F's tab, else the space's
  // selected one), then any other of the space's: pane.focus shows the
  // pane's tab.
  cometDockPlace(f = focused()) {
    const { kept, live } = this.cometPanes(), docked = Object.values(kept);
    if (f?.pane) {
      const tab = live.get(f.pane)?.tab ?? f.tab ?? null, there = docked.find(e => live.get(e.pane)?.tab === tab);
      return there ? { kind: "there", there } : { kind: "beside" };
    }
    const list = spaces() ?? [], sp = list.find(s => s.id === f?.space) ?? list.find(s => s.active) ?? list[0] ?? null;
    if (!sp) return { kind: "space" };
    const tabs = new Set((sp.tabs ?? []).map(t => t.id)), onScreen = f?.tab && tabs.has(f.tab) ? f.tab : (sp.tabs ?? []).find(t => t.active)?.id ?? null;
    const there = docked.find(e => onScreen && live.get(e.pane)?.tab === onScreen) ?? docked.find(e => tabs.has(live.get(e.pane)?.tab));
    return there ? { kind: "there", there, space: sp } : { kind: "tab", space: sp };
  }
  // The Dock item's words (comet.js dockWords()): where it docks now, the
  // space's name and what the comet there shows ((DOCK-2C3, the review of
  // DOCK-2C2's issue 8) Init by its name; a space Herdr closed by comet-core's
  // last name for it, said closed, else "a closed space": never its raw id).
  cometDockWords() {
    const P = this.cometDockPlace(), named = id => {
      if (id === COMET_INIT) return COMET_INIT_NAME;
      const h = spaces().find(s => s.id === id), gone = h ? null : openSpaces(shared(COMET_OPEN)).find(s => s.id === id && s.name !== s.id)?.name;
      return h ? h.name || h.id : gone ? `${gone} (closed)` : "a closed space";
    };
    const shows = P.there ? paneShows(P.there) : null;
    // ((Comet's part CAP-2C) A dock that isn't to the comet there moves it:
    // where the comet panes it would close are.) ((CAP-2Cb) As cometCap()
    // leaves them: one alone in its space's only tab stays, showing nothing
    // (EMPTIES); one of those that shows nothing already isn't named.)
    // ((CAP-2Cc, REV-CAP-2C's issues 5 and 6) As cometCap() will do it
    // (cometCapPlan()): of two alone together in a space's only tab one
    // closes and one is emptied; with a cap over 1, the panes it keeps
    // aren't named.)
    const { shut, empty: empties } = P.kind === "there" ? { shut: [], empty: [] } : this.cometCapPlan(null);
    return { kind: P.kind, name: P.space ? P.space.name || P.space.id : null, shows: shows ? named(shows) : null,
      ...(shut.length ? { moves: shut.map(p => this.cometPlace(p)).join(", ") } : {}),
      ...(empties.length ? { empties: empties.map(p => this.cometPlace(p)).join(", ") } : {}) };
  }
  // (Comet's part CAP-2C) Where pane P (one of panes()) is, by Herdr's
  // names: "space › tab".
  cometPlace(p) {
    const s = spaces().find(x => (x.tabs ?? []).some(t => t.id === p?.tab)), t = s?.tabs?.find(x => x.id === p?.tab);
    return s && t ? `${s.name || s.id} \u203a ${t.name ?? t.index ?? t.id}` : "another tab";
  }
  // (Comet's part CAP-2C) Pane KEEP just recorded (cometDocked()): the
  // comet panes Herdr has over COMET_PANE_CAP close (KEEP kept), each by its
  // id (pane.close { pane }: a comet pane, never anything else), its record
  // dropped; one alone in its space's only tab can't close (Herdr would
  // close the space with it): it stays, showing nothing (its point
  // dropped; (CAP-2Cb) one of those that shows nothing already is left as
  // it is). One note on the hint bar says what changed. ((CAP-2Cb, the
  // lead's call 2) comet-core is never asked here: the closed or emptied
  // pane's own copy lets its space go, comet's one place for it, as after
  // comet's own dock.)
  // ((Comet's part CAP-2Cc, REV-CAP-2C's issues 5 and 6) What cometCap()
  // does to the comet panes Herdr has (LIVE: panes() by id, ALL: the
  // records), worked out without doing it, for cometCap() and Dock's words
  // alike: KEEP kept (none: a dock not made yet), the first COMET_PANE_CAP
  // - 1 others kept; each of the rest SHUT closes, or, alone in its
  // space's only tab once the ones before it are gone, is EMPTYed when it
  // shows a space (one showing nothing is left as it is).) ((Comet's part
  // CAP-2Cg) A pane either mod is closing already (cometClosingNow()) is
  // gone: never closed again, never named, and not counted beside a pane
  // when it asks whether that one is alone, as comet's capPlan has it.)
  // ((Comet's part CAP-2Ci, the lead's call 1) A pane that came back (its
  // record's `back`, comet.js cameBack()) is left alone, as comet's capPlan
  // leaves it: never closed, emptied or named, until he acts on it.)
  cometCapPlan(keep = null, live = new Map(panes().map(p => [p.pane, p])), all = dockedPanes(shared(COMET_PANES))) {
    const shows = pane => Object.values(all).some(e => e.pane === pane && paneShows(e)), going = this.cometClosingNow(live), shut = [], empty = [];
    const back = new Set(Object.values(all).filter(cameBack).map(e => e.pane));
    for (const p of [...live.values()].filter(p => p.mod === MONITOR && p.pane !== keep && !going.has(p.pane) && !back.has(p.pane)).slice(Math.max(0, COMET_PANE_CAP - 1))) {
      if (!this.cometAlone(p, live, going)) { going.add(p.pane); shut.push(p); }
      else if (shows(p.pane)) empty.push(p);
    }
    return { shut, empty };
  }
  cometCap(keep, cx) {
    const live = new Map(panes().map(p => [p.pane, p])), all = dockedPanes(shared(COMET_PANES)), next = { ...all }, plan = this.cometCapPlan(keep, live, all);
    if (!plan.shut.length && !plan.empty.length) return;
    // (Every record naming the pane: an older one may name it too.)
    const tokensOf = pane => Object.keys(next).filter(t => next[t]?.pane === pane), gone = [], stayed = [];
    for (const p of plan.empty) { for (const t of tokensOf(p.pane)) { const { point: _, ...rest } = next[t]; next[t] = rest; } stayed.push(p); }
    for (const p of plan.shut) {
      try { run("pane.close", { pane: p.pane }); gone.push(p); for (const t of tokensOf(p.pane)) delete next[t]; }
      catch (e) { notify({ title: "Couldn't close the other comet pane", body: errorWords(e), level: "error", timeout: 6000 }); }
    }
    // ((Comet's part CAP-2Cf) The closed ones in comet.closing, for comet's
    // watch (comet.js COMET_CLOSING).)
    this.cometClosing(gone.map(p => p.pane));
    // ((Comet's part CAP-2Cc, REV-CAP-2C's issue 4) The spaces the closed
    // and emptied ones showed, in comet.letgo (comet.js COMET_LETGO).)
    const left = [...gone, ...stayed].map(p => [p.pane, Object.values(all).filter(e => e.pane === p.pane).map(e => paneShows(e)).find(Boolean)]).filter(([, space]) => space);
    if (left.length) {
      const v = shared(COMET_LETGO), was = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      setShared(COMET_LETGO, { ...was, ...Object.fromEntries(left.map(([pane, space]) => [pane, { space, at: Date.now() }])) });
    }
    if (!gone.length && !stayed.length) return;
    setShared(COMET_PANES, next);
    const one = "comet keeps one pane for now", at = list => list.map(p => this.cometPlace(p)).join(", ");
    this.usageNote(gone.length && !stayed.length ? `The comet pane in ${at(gone)} closed: ${one}`
      : !gone.length ? `The comet pane in ${at(stayed)} stays, showing nothing: it's alone in its space, and closing it would close the space (${one})`
      : `The comet pane in ${at(gone)} closed; the one in ${at(stayed)} stays, showing nothing (alone in its space): ${one}`, "info", cx);
  }
  // ((Comet's part CAP-2Cf) Panes IDS, whose close RAM just asked, in shared
  // comet.closing { PANE: at } (comet.js COMET_CLOSING), so comet's watch
  // counts them as closing while Herdr still lists them; the entries past
  // COMET_CLOSING_MS or whose pane Herdr no longer lists dropped.)
  cometClosing(ids) {
    if (!ids.length) return;
    const now = Date.now(), v = shared(COMET_CLOSING), was = v && typeof v === "object" && !Array.isArray(v) ? v : {}, listed = new Set(panes().map(p => p.pane));
    const kept = Object.entries(was).filter(([pane, at]) => listed.has(pane) && Math.abs(now - Number(at)) < COMET_CLOSING_MS);
    setShared(COMET_CLOSING, { ...Object.fromEntries(kept), ...Object.fromEntries(ids.map(id => [id, now])) });
  }
  // ((Comet's part CAP-2Cg; REV-CAP-2Ce, the lead's call: RAM reads
  // comet.closing too) The comet panes either mod asked Herdr to close
  // (comet.closing's entries under COMET_CLOSING_MS old, either way) that
  // Herdr still lists (LIVE: panes() by id): gone already for RAM's cap
  // (cometCapPlan()), Dock's words and Close every comet. Herdr lists a
  // closing pane until it publishes its model again, and a second
  // pane.close of a pane it has removed shows its red toast "pane.close
  // failed: no pane …" (v0.1.21 window.rs run() → command_error, its
  // "pane.close"), so RAM never asks one twice. Read only (the writers drop
  // the stale entries: cometClosing(), comet's).
  cometClosingNow(live) {
    const v = shared(COMET_CLOSING), now = Date.now();
    if (!v || typeof v !== "object" || Array.isArray(v)) return new Set();
    return new Set(Object.entries(v).filter(([pane, at]) => live.has(pane) && Math.abs(now - Number(at)) < COMET_CLOSING_MS).map(([pane]) => pane));
  }
  // A look for the pane a dock asked Herdr for (cometDock()), every
  // COMET_DOCK_STEP ms up to ((comet's part CAP-2Cc) COMET_DOCK_PANE_TRIES
  // times, 10 s: a late one is the dock's): once it's there, it's
  // kept in comet.panes { TOKEN: { pane, beside } } (the entries whose pane
  // Herdr no longer has dropped): no space and no point, so it shows
  // nothing until a space is picked in it; not there in 10 s, nothing is
  // kept or closed, and a note says the dock didn't happen. (The keyboard
  // went back with the split.) A new space (cometDockNowhere()): its
  // terminal looked for COMET_DOCK_TRIES times (2 s), then comet split
  // right of it.
  cometDocked(cx) {
    const d = this.cometDocking;
    if (!d || this.cometClosed) return;
    if (d.fresh) {
      const term = panes().find(p => p.terminal && !d.before.has(p.pane));
      if (!term && ++d.tries < COMET_DOCK_TRIES) { cx.timer.after(COMET_DOCK_STEP, cx => this.cometDocked(cx)); return; }
      this.cometDocking = null;
      if (!term) {
        notify({ title: "Couldn't dock comet", body: "The new space didn't come in 2 s (Herdr says why when it can't make one).", level: "error", timeout: 6000 });
        return;
      }
      this.cometSplit(term.pane, term.tab, "right", new Set(panes().map(p => p.pane)), cx);
      return;
    }
    // ((Comet's part CAP-2Cc, REV-CAP-2C's issue 2) Recorded by a comet
    // copy meanwhile (its adoptPending, the cap and the note with it):
    // nothing more here.)
    if (dockedPanes(shared(COMET_PANES))[d.token]) { this.cometDocking = null; return; }
    // ((Comet's part CAP-2Cd, REV-CAP-2Cb's Low 2) A new tab's pane: in a
    // tab Herdr didn't list at the ask (D.tabs), as comet's claim of it.)
    const made = panes().find(p => p.mod === MONITOR && !d.before.has(p.pane) && (d.tab ? p.tab === d.tab : !d.tabs?.has(p.tab)));
    if (!made && ++d.tries < COMET_DOCK_PANE_TRIES) { cx.timer.after(COMET_DOCK_STEP, cx => this.cometDocked(cx)); return; }
    this.cometDocking = null;
    if (!made) {
      this.cometUnpend(d.token);
      notify({ title: "Couldn't dock comet", body: `The dock didn't happen: its pane didn't come in ${COMET_DOCK_PANE_TRIES * COMET_DOCK_STEP / 1000} s (Herdr says why when it can't make a pane).`,
        level: "error", timeout: 6000 });
      return;
    }
    setShared(COMET_PANES, { ...this.cometPanes().kept, [d.token]: { pane: made.pane, beside: d.beside, at: Date.now() } });
    this.cometUnpend(d.token);
    // ((Comet's part CAP-2C) Recorded, and only then the comet panes over
    // COMET_PANE_CAP close.) ((CAP-2Cb, rule 4) Stamped with the dock's time
    // (`at`): comet's watch keeps the newest comet pane, closing older ones
    // that came another way.)
    this.cometCap(made.pane, cx);
  }
  // ((Comet's part CAP-2Cc, REV-CAP-2C's issue 2) The pending dock TOKEN
  // (comet.js COMET_PENDING) written as its split or tab.new is asked
  // (E: tab, beside, BEFORE the pane ids Herdr listed; (CAP-2Cd) a new
  // tab's TABS, the tab ids Herdr listed), the others older than 10 s
  // dropped; and dropped.)
  cometPend(token, e) {
    const now = Date.now(), v = shared(COMET_PENDING), all = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    const live = Object.fromEntries(Object.entries(all).filter(([, x]) => x && now - (Number(x.at) || 0) < COMET_DOCK_PANE_TRIES * COMET_DOCK_STEP));
    setShared(COMET_PENDING, { ...live, [token]: { tab: e.tab ?? null, beside: e.beside ?? null, before: [...(e.before ?? [])], at: now, ...(Array.isArray(e.tabs) ? { tabs: [...e.tabs] } : {}) } });
  }
  cometUnpend(token) {
    const v = shared(COMET_PENDING);
    if (!v || typeof v !== "object" || Array.isArray(v) || !Object.prototype.hasOwnProperty.call(v, token)) return;
    const next = { ...v };
    delete next[token];
    setShared(COMET_PENDING, next);
  }
  // Whether pane P (one of panes(), LIVE: them all by id) is alone in its
  // space's only tab: closing it would close the space. ((Comet's part
  // CAP-2Cb, the review's finding 4) GOING: panes cometCap just asked Herdr
  // to close, which panes() still lists: gone already.) ((Comet's part
  // CAP-2Cm, REV-CAP-2Ck's probe 49) A tab whose every pane Herdr lists is
  // going is gone too: Herdr closes a tab with its only pane (v0.1.21
  // window.rs pane.close → tab.close), so of two comet panes each alone in a
  // tab of a two-tab space Close every comet closed both, and once Herdr took
  // the first, the second's close was Herdr's "Close space?", as comet's
  // nav.js lone() has it. A tab Herdr lists no pane in counts as there.)
  cometAlone(p, live, going = null) {
    const stays = x => x !== p && !going?.has(x.pane);
    if (!p?.tab || [...live.values()].some(x => x.tab === p.tab && stays(x))) return false;
    const s = spaces().find(x => (x.tabs ?? []).some(t => t.id === p.tab)), listed = t => [...live.values()].filter(x => x.tab === t.id);
    return Boolean(s) && (s.tabs ?? []).filter(t => t.id === p.tab || !listed(t).length || listed(t).some(stays)).length === 1;
  }
  // The mark moved (ACTION mark: onto space ID; unmark: cleared, while ID
  // is the one marked; toggle: cleared when ID is marked, else onto it), one
  // move at a time, in the order asked: each is worked out against the mark
  // as it is when its turn comes. comet-core is asked as comet's monitor asks
  // it (comet.js moveMark(): the old space closed unless the mark moves on
  // and it's watched all the time or a docked pane still shows it,
  // cometKeep(); the new one opened), comet.open written from its answers,
  // then comet.mark. A clear leaves the panes showing the space showing
  // nothing (cometEmptyPanes()) and forgets what narrowed its views
  // (comet.js calmPlaces(): comet's part TRACK-2Cb), as comet's Q does. What went wrong is said (a clear
  // comet-core refuses changes nothing; a move is made all the same).
  //   With TRACK ({ terminal, label }: a HEAP row's terminal in space ID):
  // track (the row let go on the icon) marks ID first unless it's marked,
  // then writes comet.track; untrack (and toggle-track on the terminal
  // tracked) clears comet.track, the mark kept, as the monitor's chip's ✕
  // does; toggle-track on another terminal tracks it. The mark cleared, or
  // moved to another space, clears comet.track too.
  cometMark(action, id, cx, track = null) {
    this.cometMoves.push({ action, id, track });
    if (this.cometMoving) return;
    this.cometMoving = true;
    cx.spawn(async cx => {
      try {
        while (this.cometMoves.length && !this.cometClosed) {
          const { action, id, track } = this.cometMoves.shift(), from = markOf(shared(COMET_MARK))?.space ?? null;
          if (action === "closeall") { await this.cometCloseAll(); cx.notify(); continue; }
          const was = trackOf(shared(COMET_TRACK));
          if (track && (action === "untrack" || (action === "toggle-track" && was?.terminal === track.terminal && was.space === id))) {
            // ((Comet's part FIX-2Cx2) And the track comet's layout kept for that space, as comet's chip's ✕ ends it: comet.js
            // leftUntrack.) ((Comet's part FIX-2Cx3, item 1) Whatever terminal that kept track names.)
            if (was?.terminal === track.terminal) { setShared(COMET_TRACK, null); leftUntrack(was.space); }
            cx.notify();
            continue;
          }
          const to = action === "mark" || track ? id : action === "toggle" && from !== id ? id : null;
          if ((action === "unmark" || action === "toggle") && to === null && from !== id) continue;
          let got = null;
          const keep = this.cometKeep();
          try { got = await moveMark(from, to, keep); }
          catch (e) { got = { mark: undefined, spaces: null, gone: null, closeError: errorWords(e), openError: null }; }
          if (this.cometClosed) return;
          // ((Comet's part FIX-2Ca, item 1) Init by its name, as everywhere RAM shows it (its raw id "mac" before).)
          // ((Comet's part FIX-2Ce, item 4) And a space Herdr no longer has as the icon names it (cometNamed: comet.open's
          // name, else "a closed space"), never its raw id.)
          const name = sid => this.cometNamed(sid);
          if (got.spaces) {
            if (openKey(got.spaces) !== openKey(openSpaces(shared(COMET_OPEN)))) setShared(COMET_OPEN, { at: Date.now(), spaces: got.spaces });
          } else if (got.gone) {
            const list = openSpaces(shared(COMET_OPEN));
            if (list.some(s => s.id === got.gone)) setShared(COMET_OPEN, { at: Date.now(), spaces: list.filter(s => s.id !== got.gone) });
          }
          if (got.mark !== undefined) setShared(COMET_MARK, got.mark);
          // ((Comet's part FIX-2Cx, item 3; REV-FIX-2Cr's issue 2; the lead's call) The tracked terminal's row let go again on its
          // space: comet.track kept, stamp and all (`at`), with `again` the drop's time, as comet keeps its own re-drop on a pane
          // (comet's heapUp, part FIX-2Cr's item 4). A new `at` no longer matched the track comet's layout kept through ← RAM, so
          // a pane's end forgot it and the layout back had no tracking chip.)
          if (track) setShared(COMET_TRACK, was?.terminal === track.terminal && was.space === id ? { ...was, label: track.label || track.terminal, again: Date.now() } : { space: id, terminal: track.terminal, label: track.label || track.terminal, at: Date.now() });
          else if (was && got.mark !== undefined && got.mark?.space !== was.space) setShared(COMET_TRACK, null);
          // ((Comet's part FIX-2Cx5, item 2) The cleared space's place made, stamped, when comet wrote none (comet.js calmPlaces'
          // MAKE): comet's living layout tells the Clear by the stamp when it never drew it.)
          if (got.mark === null && from) { this.cometEmptyPanes(from); calmPlaces([from], true); }
          // ((Comet's part FIX-2Cx3, item 4) And every track comet's layout kept for the spaces it followed the mark away from
          // (comet.js leftCleared), as comet's own close of its layout drops them: a Clear comet's living layout never drew went
          // unseen, and the kept track came back with RAM's next mark.)
          if (got.mark === null && from) leftCleared();
          // ((Comet's part TRACK-2Cc) The mark off Init and Init closed in
          // comet-core (cleared, or moved on while no docked pane shows Init
          // and it isn't watched all the time): the terminals Init records
          // stop too (comet.js initForget), so it opens again recording none.)
          // ((Comet's part TRACK-2Cf; the lead's call on TRACK-2Cc's choice 1)
          // Never for an Init watched all the time, the Clear too: his setting
          // wins, comet-core goes on recording it (initAlways()).)
          if (from === COMET_INIT && got.mark !== undefined && got.mark?.space !== COMET_INIT && !got.closeError && (!to || !keep.has(COMET_INIT)) && !this.initAlways()) {
            await initForget();
            if (this.cometClosed) return;
          }
          if (got.closeError) notify({ title: to ? `Comet couldn't close ${name(from)}` : `Couldn't clear comet's mark on ${name(from)}`,
            body: got.closeError, level: "error" });
          if (got.openError) notify({ title: `Comet couldn't open ${name(to)} (marked: comet shows why)`, body: got.openError, level: "error" });
          cx.notify();
        }
      } finally { this.cometMoving = false; }
    });
  }
  // The spaces a move of the mark leaves open (moveMark()'s ALWAYS): those
  // watched all the time, and those a docked pane comet.panes records still
  // shows (comet.js paneShows(): the space picked in it; closed under it, its
  // pane would open it again 1.5 s later), as comet's own @ keeps them
  // (nav.js markSpace()).
  // ((Comet's part TRACK-2Cf) Whether comet's Init is watched all the time
  // (comet's pin, "…" › Watched all the time on Init; Settings › Monitor has
  // no Init row: as comet-core last said, cometAlways): RAM's closes
  // then leave the terminals it records recording, as comet's own do (nav.js
  // macAlways), and their tips say so (comet.js cometItems()).)
  initAlways() { return Boolean(this.cometAlways?.has?.(COMET_INIT)); }
  cometKeep() {
    const { kept } = this.cometPanes(), keep = new Set(this.cometAlways ?? []);
    for (const e of Object.values(kept)) { const s = paneShows(e); if (s) keep.add(s); }
    return keep;
  }
  // The panes showing space ID left showing nothing (the mark cleared from
  // it): each comet pane comet.panes records that Herdr still has and that
  // shows ID (paneShows(): the space picked in it) keeps its entry, its point
  // dropped; none is closed (comet's part DOCK-2C: a docked pane closes only
  // by its own x; the owner: "Closing tabs should not just remove the docked
  // comet from a herdr tab"), as comet's layout's Q leaves them (nav.js
  // emptyPanes()); the panes showing other spaces as they are.
  cometEmptyPanes(id) {
    const { kept, dropped } = this.cometPanes(), left = {};
    let changed = dropped;
    for (const [token, e] of Object.entries(kept)) {
      if (paneShows(e) === id) { left[token] = unpointed(e); changed = true; }
      else left[token] = e;
    }
    if (changed) setShared(COMET_PANES, left);
  }
  // Close every comet (the icon menu's last item; the owner: "Will come in
  // handy when CPU or mem goes too high"), one of the mark's moves
  // (cometMark()): every comet pane Herdr has closed by its id, showing a
  // space or not, as comet's own x closes one (one alone in its space's only
  // tab stays, its record kept with its point dropped, so it shows nothing; a
  // pane no record names shows nothing already and stays only then), the mark and
  // comet.track cleared, ((comet's part TRACK-2Cb) what narrows every space's
  // comet view forgotten (calmPlaces()),) then comet-core close for each space it records
  // ((comet's part TRACK-2Cc) and Init's terminals stopped after: initForget())
  // but those watched all the time (cometAllSpaces()), as RAM's Clear closes
  // one (moveMark(): no_space, no_engine, bad_args and no comet-core at all are closes),
  // comet.open written from the answers. What went wrong is said as the
  // Clear says it (a note, comet-core's words), once for them all.
  // ((Comet's part CAP-2Cc, as cometCap() since CAP-2Cb) The panes it just
  // closed count as gone when it asks whether one is alone (GOING): of two
  // comet panes alone together in a space's only tab, one closes and the
  // other stays, showing nothing; closing both closed the space, Herdr
  // asking "Close space?".) ((Comet's part CAP-2Cg) A pane either mod is
  // closing already (cometClosingNow(): an earlier Close every comet, RAM's
  // cap, comet's own close or move) isn't closed again (a second close of a
  // pane Herdr removed shows its red toast); its record goes, and it counts
  // as gone when it asks whether one is alone.) ((Comet's part CAP-2Ch,
  // REV-CAP-2Cg's Low 1) Nor one this loop just closed: two records can name
  // one pane (comet's dock and RAM's Dock landing in one tab at once), and
  // a close for each record was a second close of it, Herdr's red toast.)
  async cometCloseAll() {
    const { kept, live } = this.cometPanes(), ids = this.cometAllSpaces(), left = {}, named = new Set(), going = this.cometClosingNow(live), already = new Set(going);
    for (const [token, e] of Object.entries(kept)) {
      named.add(e.pane);
      if (going.has(e.pane)) continue;
      if (this.cometAlone(live.get(e.pane), live, going)) left[token] = unpointed(e);
      // (One Herdr refuses doesn't keep the others open.)
      else try { run("pane.close", { pane: e.pane }); going.add(e.pane); } catch (_) { /* it stays, its entry gone */ }
    }
    for (const p of live.values()) if (p.mod === MONITOR && !named.has(p.pane) && !going.has(p.pane) && !this.cometAlone(p, live, going)) {
      try { run("pane.close", { pane: p.pane }); going.add(p.pane); } catch (_) { /* it stays */ }
    }
    // ((Comet's part CAP-2Cf) Each closed one in comet.closing, for comet's
    // watch.)
    this.cometClosing([...going].filter(p => !already.has(p)));
    if (JSON.stringify(left) !== JSON.stringify(shared(COMET_PANES) ?? {})) setShared(COMET_PANES, left);
    if (shared(COMET_MARK) != null) setShared(COMET_MARK, null);
    if (shared(COMET_TRACK) != null) setShared(COMET_TRACK, null);
    // ((Comet's part TRACK-2Cb) And what narrows each space's comet view
    // (comet.js calmPlaces(): the pick, the search, the kind chips), every
    // space Herdr lists, comet's Init and those comet-core records.)
    calmPlaces([...(spaces() ?? []).map(s => s?.id), COMET_INIT, ...ids]);
    // ((Comet's part FIX-2Cx3, item 4) And every track comet's layout kept (comet.js leftCleared), as the Clear drops them.)
    leftCleared();
    const failed = [];
    let missing = false;
    for (const id of ids) {
      let got = null;
      try { got = await cometCore(["close", "--space", id]); } catch (e) { got = { error: errorWords(e) }; }
      if (this.cometClosed) return;
      if (got?.spaces) { if (openKey(got.spaces) !== openKey(openSpaces(shared(COMET_OPEN)))) setShared(COMET_OPEN, { at: Date.now(), spaces: got.spaces }); }
      else if (got?.code === "no_space") {
        const list = openSpaces(shared(COMET_OPEN));
        if (list.some(s => s.id === id)) setShared(COMET_OPEN, { at: Date.now(), spaces: list.filter(s => s.id !== id) });
      } else if (got?.missing) { missing = true; break; }
      else if (got?.code !== "no_engine" && got?.code !== "bad_args") failed.push([id, coreWords(got) ?? "comet-core said no more"]);
    }
    // ((Comet's part TRACK-2Cc) And the terminals comet's Init records
    // (comet.js initForget): every comet view closed, Init's too, so Init
    // opens again recording none. Not asked with no comet-core at all.)
    // ((Comet's part TRACK-2Cf) Nor when Init is watched all the time: it
    // stays, as the spaces watched all the time do (initAlways()).)
    if (!missing && !this.initAlways()) { await initForget(); if (this.cometClosed) return; }
    if (!failed.length) return;
    // ((Comet's part FIX-2Ca, item 1) Init by its name.) ((Comet's part FIX-2Ce, item 4) A space Herdr no longer has as the
    // icon names it (cometNamed), never its raw id.)
    const name = sid => this.cometNamed(sid);
    notify({ title: `Comet couldn't stop recording ${failed.map(([id]) => name(id)).join(", ")}`,
      body: [...new Set(failed.map(([, why]) => why))].join(" \u00b7 "), level: "error" });
  }

  // ---------------------------------------------------------------- the CPU and memory gauge

  // Whether someone looks at the programs: the pointer on the gauge, the
  // window open (or opened a moment ago: its copy says so once it starts).
  usageLooking() { return this.usageHover === true || usageOpen() || Date.now() - (this.usageOpenAt ?? 0) < 1000; }
  // Someone starts looking: the programs read now, unless a reading of them
  // is on its way or one just landed; a reading of the bars on its way:
  // the programs right after it lands (usageJob(), landUsage()).
  usageLook(cx) {
    if (!window()?.active) return;
    const r = GAUGE.reading;
    if (this.usageMode && this.usageMode !== "bars" && (this.usageBusy || (r?.programs && Date.now() - r.programs < USAGE_MS))) return;
    this.usageSoon = true;
    this.ticks?.wake(cx, Date.now());
  }
  // The pointer comes onto the gauge (ON) or leaves it.
  hoverUsage(on, cx) {
    this.usageHover = on;
    if (on) this.usageLook(cx);
  }
  // A click on the gauge, ^b u: the window; ^b u again: it closes (it isn't the newest any more).
  toggleUsage(cx) {
    if (usageOpen()) { setShared(USAGE_TOP, null); return; }
    openUsage(this.size.width);
    this.usageOpenAt = Date.now();
    this.usageLook(cx);
  }
  // One reading: the bars, or the programs too while someone looks (against
  // the last programs reading while it's at most BASE_MS old, else with a
  // first sample of its own). A Mac's bars come from its sampler (usage.js
  // SAMPLE_SH: its files read; started first when none runs, or the one
  // there ended), its programs from USAGE_SH without the bars; Linux's (and
  // a Mac's whose sampler can't run) all from USAGE_SH. On a Mac by dash
  // (macOS has it since 10.15: it starts in under 2 ms of CPU, its /bin/sh
  // in over 4), sh when dash can't start. (A window gone behind meanwhile:
  // the tick its landing wakes stops a Mac's sampler.) PLATFORM: the window's.
  readUsage(cx, platform = window()?.platform) {
    const at = Date.now(), base = this.usageBase, shell = this.usageShell(platform), sampled = this.usageSampled(platform);
    const mode = !this.usageLooking() ? "bars" : base && at - base.ms <= BASE_MS ? "programs" : "programs2";
    this.usageAt = at;
    this.usageBusy = true;
    this.usageSoon = false;
    this.usageMode = mode;
    cx.spawn(async cx => {
      let out = null, error = null, samples = null;
      try {
        if (sampled) samples = await this.readSampler(shell);
        // (Nothing more once the copy closes.)
        if ((!samples?.ok || mode !== "bars") && !this.usageClosed) {
          const r = await exec(shell, ["-c", USAGE_SH, "sh", mode, this.usageFixed ? "1" : "0", samples?.ok ? "none" : "all"], { timeout: 15000 });
          out = String(r?.stdout ?? "");
          if (!out.includes("@self")) { error = String(r?.stderr ?? "").trim().split("\n").pop() || `sh ended with ${r?.code}`; out = null; }
        }
      } catch (e) {
        error = errorWords(e);
        this.dashGone(shell, error);
      }
      this.usageBusy = false;
      // (A copy that closed meanwhile: what it read goes nowhere, the copies after it read their own.)
      if (this.usageClosed) return;
      try { this.landUsage({ out, error, mode, at, samples }, cx); }
      finally { this.ticks?.wake(cx, this.usageSoon && this.usageLooking() ? Date.now() : this.usageAt + USAGE_MS); }
    });
  }
  // The shell the gauge's scripts run in: dash on a Mac (sh once it couldn't start), else sh.
  usageShell(platform = window()?.platform) { return platform === "macos" && !this.noDash ? "/bin/dash" : "sh"; }
  // An exec of SHELL that failed (ERROR: Herdr's words, errorWords()): dash couldn't
  // be started (Herdr's "cannot run /bin/dash: …"), so sh from now on; a
  // timeout or anything else (a loaded machine) keeps dash.
  dashGone(shell, error) {
    if (shell !== "sh" && String(error ?? "").startsWith(`cannot run ${shell}`)) this.noDash = true;
  }
  // Whether the bars come from a sampler: a Mac's, unless one couldn't run.
  usageSampled(platform = window()?.platform) { return platform === "macos" && !this.noSampler; }
  // A Mac's sampler: its newest samples, read first; a new one started when
  // none runs, or the one there ended (all its samples in: at once, this
  // reading still its last; or no new line for SAMPLER_STALE: a Mac asleep,
  // a killed one). { ok (false: it can't run, so a reading reads the bars
  // itself), cpu, mem, rows, cores }. One whose CPU file says something else
  // than iostat's lines (no iostat) isn't started again: this copy reads the
  // bars itself from then on. (Decided by what it wrote, never by the time:
  // a look that comes late, the Mac asleep since its start, finds the lines
  // it wrote meanwhile.)
  async readSampler(shell) {
    const look = async s => {
      const [cpuText, memText] = await Promise.all([`${s.dir}/cpu`, `${s.dir}/mem`].map(p => readTextFile(p).catch(() => null)));
      const got = parseSamples(cpuText, memText, s.memTotal);
      if (got.rows > s.rows) { s.rows = got.rows; s.grew = Date.now(); }
      return got;
    };
    const s = this.sampler;
    let got = null;
    if (s) {
      got = await look(s);
      if (got.said) { this.noSampler = true; this.stopSampler(null, s); return { ok: false }; }
      if (s.rows < SAMPLES && Date.now() - s.grew <= SAMPLER_STALE) return { ok: true, ...got, cores: s.cores, grew: s.grew };
    }
    // (All its samples in: a new one at once, this reading its last sample.)
    const ended = Boolean(s) && s.rows >= SAMPLES;
    await this.startSampler(shell, s);
    const t = this.sampler;
    if (ended) return { ok: true, ...got, cores: s.cores, grew: s.grew };
    if (!t) return { ok: false };
    got = await look(t);
    if (got.said) { this.noSampler = true; this.stopSampler(null, t); return { ok: false }; }
    return { ok: true, ...got, cores: t.cores, grew: t.grew };
  }
  // A new sampler (the one before OLD stopped first; the first one of this
  // copy sweeps away the folders earlier copies left). While it starts the
  // copy can close: close() waits for it (samplerStart) and stops it; none
  // starts once the copy closes (a reading that was reading its files then).
  async startSampler(shell, old) {
    this.sampler = null;
    if (this.usageClosed) return;
    const start = this.runSampler(shell, old);
    this.samplerStart = start;
    try { await start; } finally { if (this.samplerStart === start) this.samplerStart = null; }
  }
  async runSampler(shell, old) {
    let r = null;
    try {
      r = await exec(shell, ["-c", SAMPLE_SH, "sh", old ? String(old.pid) : "", old?.dir ?? "", "", this.samplerSwept ? "" : "sweep"], { timeout: 15000 });
    } catch (e) {
      // (dash couldn't start: sh, the next time; a timeout: again the next time.)
      this.dashGone(shell, errorWords(e));
      return;
    }
    this.samplerSwept = true;
    const [pid, dir, memTotal, cores] = String(r?.stdout ?? "").split("\n").map(x => x.trim());
    if (!/^\d+$/.test(pid ?? "") || !/\/ram-gauge\.[A-Za-z0-9]{6}$/.test(dir ?? "")) { this.noSampler = true; return; }
    this.sampler = { pid: Number(pid), dir, memTotal: Number(memTotal) || null, cores: Number(cores) || null, rows: 0, grew: Date.now() };
    if (this.sampler.memTotal && this.sampler.cores) this.usageFixed ??= { memTotal: this.sampler.memTotal, cores: this.sampler.cores };
  }
  // The sampler (S, else this copy's) stopped: the window went behind, or the
  // copy closes. The stop's exec (null: none to stop).
  stopSampler(cx, s = this.sampler) {
    if (!s) return null;
    if (s === this.sampler) this.sampler = null;
    const run = () => exec(this.usageShell(), ["-c", SAMPLE_SH, "sh", String(s.pid), s.dir, "stop"], { timeout: 15000 }).catch(() => null);
    if (cx) { cx.spawn(async () => { await run(); }); return null; }
    return run();
  }
  // The strip's copy closing (a reload, another layout): its sampler stops,
  // the one starting too once it's there (Herdr waits for close() a moment).
  async closeSampler() {
    this.usageClosed = true;
    if (this.samplerStart) await this.samplerStart.catch(() => null);
    await this.stopSampler(null);
  }
  // A reading landed (OUT: USAGE_SH's output, or ERROR: why there's none;
  // SAMPLES: a Mac's sampler's, ok when it runs; MODE as it was asked, AT
  // when it started): its numbers in GAUGE for every copy (the sampler's
  // bars while it has them: one just started has no second yet, and the
  // last numbers stay meanwhile), the busiest when it read the programs,
  // and the strip drawn again when what it shows (the gauge, its hint under
  // the pointer) changed.
  landUsage({ out, error, mode, at, samples }, cx) {
    const now = Date.now(), r = out === null ? null : parseReading(out, this.usageFixed), s = samples?.ok ? samples : null;
    if (r?.fixed) this.usageFixed = r.fixed;
    const was = GAUGE.reading;
    // (A sampler's CPU is as old as its newest line; a sampler just started keeps the last numbers, and their time.)
    const reading = s
      ? { at: s.cpu !== null ? Math.min(now, s.grew ?? now) : was?.at ?? now, system: "mac", cpu: s.cpu ?? (s.rows < 2 ? was?.cpu ?? null : null), cores: s.cores ?? r?.cores ?? null,
        mem: s.mem ?? (s.rows < 2 ? was?.mem ?? null : null), error: null,
        missing: [...(s.rows >= 2 && !s.mem ? ["vm_stat's memory"] : []), ...(s.mem && s.pressureLost ? ["sysctl's memory pressure"] : []), ...(r?.missing ?? [])],
        programs: was?.programs ?? 0 }
      : { at: now, system: r?.system ?? null, cpu: r?.cpu ?? null, cores: r?.cores ?? null, mem: r?.mem ?? null,
        error: r?.system ? null : error || "the script said nothing", missing: r?.missing ?? [], programs: was?.programs ?? 0 };
    if (mode !== "bars" && !r?.system) {
      GAUGE.rows = [];
      GAUGE.groups = new Map();
      reading.programs = 0;
      if (s) reading.missing = [...reading.missing, "ps's programs"];
      this.usageBase = null;
    } else if (mode !== "bars") {
      // (A Mac's samples are timed from the script's start; Linux's by its uptime.)
      const sec = x => r.system === "mac" ? at / 1000 + x.t : x.t;
      const base = r.a ? { t: sec(r.a), procs: r.a.procs } : this.usageBase;
      if (r.b && base && sec(r.b) > base.t) {
        const got = busiest(base, r.b, sec(r.b) - base.t, this.usageShells(), r.self);
        GAUGE.rows = got.rows;
        GAUGE.groups = got.groups;
        reading.programs = now;
      } else {
        GAUGE.rows = [];
        GAUGE.groups = new Map();
        reading.programs = 0;
        if (!r.b) reading.missing = [...reading.missing, r.system === "mac" ? "ps's programs" : "/proc's programs"];
      }
      this.usageBase = r.b ? { ms: at, t: sec(r.b), procs: r.b.procs } : null;
    }
    GAUGE.reading = reading;
    GAUGE.seq++;
    if (this.usageShown && this.usageKey() !== this.usageDrawn) cx.notify();
  }
  // What the strip shows of the gauge, as one string: whether to draw it again.
  usageKey() {
    const r = GAUGE.reading, round = p => p === null || p === undefined ? -1 : Math.round(p);
    return JSON.stringify([r ? round(r.cpu) : null, r ? round(memPct(r.mem)) : null, r?.mem?.pressure ?? null, r?.error ?? null,
      this.usageHover ? gaugeWords(r, GAUGE.rows, window()?.platform, Date.now(), true) : ""]);
  }
  // This machine's Herdr terminals by their shells' pids, each with where it
  // is in words ("rift › tab 2", a named tab "rift › tab 2 (build)"). Other
  // machines' terminals (their addresses machine/…) run elsewhere: never.
  usageShells() {
    const byId = new Map(spaces().map(s => [s.id, s])), out = new Map();
    for (const t of terminals()) {
      const pid = Number(t?.pid);
      if (!Number.isInteger(pid) || pid <= 1 || t.state === "finished" || String(t.address ?? "").includes("/")) continue;
      const s = byId.get(t.labels?.["herdr.space"]);
      if (s?.machine) continue;
      const at = s ? s.tabs.findIndex(x => x.id === t.labels?.["herdr.tab"]) : -1, tab = at >= 0 ? s.tabs[at] : null;
      const where = !s ? "a terminal with no tab" : `${s.name}${tab ? ` \u203a tab ${at + 1}${tab.named && tab.name ? ` (${tab.name})` : ""}` : ""}`;
      out.set(pid, { address: t.address, where });
    }
    return out;
  }
  // The question's yes (shared USAGE_STOP, taken once, fresh ones only):
  // stopped after a timer, as a draw can't run it.
  takeStop(cx) {
    const req = shared(USAGE_STOP);
    if (!req || req.at === this.stopReq || Date.now() - (Number(req.at) || 0) > 10000) return;
    this.stopReq = req.at;
    cx.timer.after(0, cx => {
      if (shared(USAGE_STOP)?.at === req.at) setShared(USAGE_STOP, null);
      this.stopProcess(req, cx);
    });
  }
  // Stop (usage.js STOP_SH): the program looked at once more (the same
  // start and name, still under one of this machine's Herdr terminals),
  // then asked to end; what happened goes on the hint bar.
  stopProcess(req, cx) {
    const shells = [...this.usageShells().keys()].map(String), who = `${req.name} (pid ${req.pid})`;
    cx.spawn(async cx => {
      let said = "";
      try {
        const r = await exec(this.usageShell(), ["-c", STOP_SH, "sh", "stop", String(req.pid), String(req.start ?? ""), String(req.comm ?? ""), ...shells],
          { timeout: 15000 });
        said = String(r?.stdout ?? "").trim() || `failed ${String(r?.stderr ?? "").trim() || "no answer"}`;
      } catch (e) { said = `failed ${errorWords(e)}`; }
      if (said === "sent") {
        this.stopping = { ...req, at: Date.now(), checking: false };
        this.usageNote(`Asked ${who} to end`, "info", cx);
        this.ticks?.wake(cx, this.stopping.at + STOP_WAIT);
      } else if (said === "gone") this.usageNote(`${who} had already ended: nothing was stopped`, "info", cx);
      else if (said === "other") this.usageNote(`${who} had ended, and another program has its pid now: nothing was stopped`, "warn", cx);
      else if (said === "loose") this.usageNote(`${who} isn't under one of your terminals any more: nothing was stopped`, "warn", cx);
      else this.usageNote(`Couldn't stop ${who}: ${said.replace(/^failed\s*/, "")}`, "error", cx);
    });
  }
  // A program asked to end, looked at again STOP_WAIT on: it ended, or it's
  // still there (said in amber). When next.
  stopCheck(cx) {
    const s = this.stopping;
    if (!s || s.checking) return Infinity;
    if (Date.now() < s.at + STOP_WAIT) return s.at + STOP_WAIT;
    s.checking = true;
    const who = `${s.name} (pid ${s.pid})`;
    cx.spawn(async cx => {
      let said = "";
      try {
        const r = await exec(this.usageShell(), ["-c", STOP_SH, "sh", "check", String(s.pid), String(s.start ?? ""), String(s.comm ?? "")], { timeout: 15000 });
        said = String(r?.stdout ?? "").trim();
      } catch (_) { said = ""; }
      if (this.stopping !== s) return;
      this.stopping = null;
      if (said === "there") this.usageNote(`${who} is still running ${STOP_WAIT / 1000} s after it was asked to end (SIGTERM): it may still be saving, or it ignores the ask`, "warn", cx);
      else if (said === "gone" || said === "other") this.usageNote(`${who} ended`, "info", cx);
      else this.usageNote(`Couldn't tell whether ${who} ended`, "warn", cx);
    });
    return Infinity;
  }
  // What Stop did, on the hint bar and in the window (shared: the hint bar
  // is a copy of its own) for NOTE_MS.
  usageNote(text, level, cx) {
    setShared(USAGE_NOTE, { at: Date.now(), text, level });
    this.noteUntil = Date.now() + NOTE_MS;
    this.ticks?.wake(cx, this.noteUntil);
  }
  // This copy's note let go once it's old (the hint bar has no timer). When next.
  noteJob() {
    if (!this.noteUntil) return Infinity;
    if (Date.now() < this.noteUntil) return this.noteUntil;
    this.noteUntil = 0;
    setShared(USAGE_NOTE, null);
    return Infinity;
  }
  // Whether the strip has room for the meter (usage.js GAUGE_W: its one
  // form, "full", or none), so the tabs keep at least
  // TABS_LEAST and nothing runs past the window's right edge (CATALYST, the
  // clipboard's button, SP▸, BP▸ and the window's buttons keep their sizes;
  // CATALYST counted as wide as it draws: shownW()). S: the space shown (I:
  // its place), else none (no CATALYST then); PL: the row's room on the left;
  // MORE: what else the row draws there (comet's icon, cometFits()).
  gaugeForm(s, i, width, pl, more = 0) {
    const left = this.stripLeft(s, width, pl) - more;
    return left - GAUGE_W.full - 6 * U >= (s ? TABS_LEAST : 0) ? "full" : null;
  }
  // The room the row has for the gauge and comet's icon: the window's width
  // less everything else the row keeps (gaugeForm()).
  stripLeft(s, width, pl) {
    const name = s ? Math.min(150 * U, shownW(CATALYST, 12.5 * U)) : 0;
    const buttons = window()?.buttons ? WINDOW_BUTTONS.reduce((w, [, label]) => w + 10 * U + 18 * U + textW(label, 12 * U) + 2, 0) : 0;
    return width - pl - 12 * U - name - (s ? 2 : 1) * 10 * U - 26 * U - 2 * (6 * U + LEVEL_W) - buttons;
  }
  // Whether comet's icon fits too: it gives way after the gauge (the
  // gauge's room is what's left once it's drawn), the tabs keeping their least.
  cometFits(s, width, pl) { return this.stripLeft(s, width, pl) - COMET_W - COMET_GAP >= (s ? TABS_LEAST : 0); }
  // The gauge (FORM, as gaugeForm() said), left of the clipboard's button.
  usageGauge(form) {
    const r = GAUGE.reading;
    this.usageDrawn = this.usageKey();
    return gauge(r, form, gaugeWords(r, GAUGE.rows, window()?.platform, Date.now(), this.usageHover === true), shortcut("ram.usage"),
      (on, cx) => this.hoverUsage(on, cx), cx => this.toggleUsage(cx));
  }

  // ---------------------------------------------------------------- the keyboard in the side column

  // ctrl-b h moves the keyboard into the side column (it's "focusable", and
  // pane.go sends it "focus"). Its clickable parts are listed as they're drawn
  // (reach()), one outlined: ↑↓ (or j k) move, Enter does what a click does,
  // r renames, ← → fold the main stick's spaces, and Esc gives the keyboard
  // back to the terminal. While it has the keyboard, the
  // keys row shows the keys for the outlined part instead.
  kbStart() { this.kbList = []; }

  // Publish whether the side column currently holds keyboard focus (used by
  // prefix and comet-term so Stack focus isn't stolen back to the terminal).
  syncSideKb(on) {
    const val = Boolean(on);
    if (Boolean(shared(SIDE_KB)) !== val) setShared(SIDE_KB, val);
  }
  sideKbJob() {
    const on = Boolean(!sidebarHidden() && this.kbOn());
    this.syncSideKb(on);
    return on ? Date.now() + 250 : Infinity;
  }

  // Whether this column has the keyboard (a moment's grace while it arrives).
  kbOn() {
    if (!this.kb) return false;
    if (this.handle?.is_focused?.() || Date.now() - this.kb.since < 500) return true;
    this.kb = null;
    this.syncSideKb(false);
    return false;
  }
  // The keyboard comes here (a rename that ended: Herdr already has it here).
  kbTake() {
    if (!this.handle) return;
    this.kb = { at: this.kb?.at ?? 0, since: Date.now() };
    this.handle.focus();
    this.syncSideKb(true);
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
    const mOpen = shared(MATRIX_OPEN);
    const matrixOnCur = Boolean(mOpen && typeof mOpen === "object" && (!mOpen.tab || !tab?.id || mOpen.tab === tab.id));
    if (shared(COMET_TERM_ACTIVE) === true || matrixOnCur) this.kbTake();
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
    el = this.heapWatch(el);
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
    // A HEAP row dragged: a key stops the drag (heapKey()).
    if (this.heapKey(e, cx)) return;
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
    this.syncSideKb(false);
    const mOpen = shared(MATRIX_OPEN);
    const curTab = focused()?.tab ?? spaces().find(s => s.active)?.tabs?.find(x => x.active)?.id ?? "";
    if (mOpen && typeof mOpen === "object" && (!mOpen.tab || !curTab || mOpen.tab === curTab)) {
      run("pane.go", { direction: "right" });
      try { run("matrix.focus", {}); } catch (_) {}
      return;
    }
    if (shared(COMET_TERM_ACTIVE) === true) {
      run("pane.go", { direction: "right" });
      try { run("comet-term.focus", {}); } catch (_) {}
      return;
    }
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
    return WINDOW_BUTTONS.map(([id, text, command]) => this.control(`ram-${id}`, text, () => run(command)));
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
  // A space's right-click menu: RAM's (ram-menu's space tab: Herdr's own
  // items, and "Watch in comet" or "Stop watching in comet"), as Herdr's
  // menu mod can't take an item of RAM's. As tall as its rows (31 px each,
  // a parting line 9, padding 5 a side: ram-menu spaceItems()).
  spaceMenu(id, cx) {
    cx.stop_propagation();
    openOverlay({ mod: "ram-menu", kind: "popup", width: 270, height: 10 + 6 * 31 + 2 * 9, props: { tab: "space", target: { id } } });
  }
  // A HEAP row's right-click menu (ram-menu's heap tab): "Track in comet",
  // or "Stop tracking in comet" on the terminal tracked. One row (31 px),
  // padding 5 a side.
  heapMenu(a, cx) {
    cx.stop_propagation();
    openOverlay({ mod: "ram-menu", kind: "popup", width: 240, height: 10 + 31,
      props: { tab: "heap", target: { space: a.space, terminal: a.address, label: trackLabel(a) } } });
  }

  // ---------------------------------------------------------------- a HEAP row dragged onto comet's icon (comet.js TRACK_DRAG)

  // A press on a HEAP row (A, in either view's side column): a click (its
  // own), or a drag once the pointer has moved COMET_DRAG_PX with the button
  // held (heapMove()). Drawn again: the column then follows every move in
  // the window (kbRoot()).
  heapPress(a, e, cx) {
    cx.stop_propagation();
    this.heapDrag = { a, from: e?.position ?? null, moved: false, said: null };
    cx.notify();
  }
  // A move after the press: without the left button held, the press is over
  // (a release nothing heard); far enough, the drag starts: shared
  // TRACK_DRAG says what's dragged (the strip's copy lights comet's icon
  // while the pointer is over it, and shows it, marked or not), and the hint
  // bar what letting go does.
  heapMove(e, cx) {
    const d = this.heapDrag;
    if (!d) return;
    if (e?.pressed_button !== "left") { this.heapEnd(cx); return; }
    const p = e?.position, f = d.from;
    if (d.moved || !(f && p && Number.isFinite(p.x) && Number.isFinite(p.y)) || Math.hypot(p.x - f.x, p.y - f.y) <= COMET_DRAG_PX) return;
    d.moved = true;
    const label = trackLabel(d.a);
    setShared(TRACK_DRAG, { at: Date.now(), space: d.a.space, terminal: d.a.address, label });
    d.said = { text: `Dragging ${label}: let go on comet's icon in the strip, or on a comet pane, to track it in comet \u00b7 Let go anywhere else: nothing happens`, key: "" };
    setShared(MENU_HINT, d.said);
    // The copy takes the keyboard (as comet's icon does in its own drag), so
    // Esc stops the drag instead of reaching the terminal's program; a
    // column that has it already keeps it (heapKey()).
    const keys = this.heapKeys();
    if (keys && !keys.is_focused?.()) { d.back = focused(); try { keys.focus(); d.keys = true; } catch (_) { d.keys = false; } }
    cx.notify();
  }
  // This copy's keyboard for a HEAP drag: the side column's, or the sticks' own.
  heapKeys() { return this.role === "rams" ? this.stickKeys ?? null : this.handle ?? null; }
  // A HEAP row pressed: every move in the window, and its release, while it
  // lasts (heapMove(), heapUp()), on the root EL of the copy drawn (the side
  // column's, the sticks').
  heapWatch(el) {
    return this.heapDrag ? el.on_window_mouse_move((e, cx) => this.heapMove(e, cx)).on_window_mouse_up("left", (_e, cx) => this.heapUp(cx)) : el;
  }
  // A key while a HEAP row is dragged (heapMove()): any key but a modifier
  // stops the drag: nothing tracked (TRACK_DRAG gone at once, so the strip's
  // copy no longer lights comet's icon), its words off the hint bar, the
  // keyboard back where it was, and the release, which still ends the press
  // (heapUp()), no click on the row. Whether it took the key.
  heapKey(e, cx) {
    const d = this.heapDrag;
    if (!d?.moved || d.stopped || MODIFIER_KEYS.includes(e?.key)) return false;
    cx.stop_propagation();
    d.stopped = true;
    if (trackDragOf(shared(TRACK_DRAG))?.terminal === d.a.address) setShared(TRACK_DRAG, null);
    if (d.said && shared(MENU_HINT)?.text === d.said.text) setShared(MENU_HINT, null);
    d.said = null;
    if (d.keys) { d.keys = false; if (this.heapKeys()?.is_focused?.()) this.cometKeysBack(d.back); }
    cx.notify();
    return true;
  }
  // A key in the sticks: a HEAP drag's (heapKey()); held otherwise, which
  // nothing should leave, the keyboard back to the terminal.
  stickKey(e, cx) {
    if (this.heapKey(e, cx) || MODIFIER_KEYS.includes(e?.key)) return;
    if (this.stickKeys?.is_focused?.()) { cx.stop_propagation(); this.cometKeysBack(null); }
  }
  // The release, anywhere in the window: the press over just after, so a
  // release back on the row is its click's first, which then knows it was no
  // click (and the strip's copy has read TRACK_DRAG by then).
  heapUp(cx) { if (this.heapDrag) cx.timer.after(0, cx => this.heapEnd(cx)); }
  // The press or the drag over: its words leave the hint bar, and
  // TRACK_DRAG goes a moment on (the strip's copy takes a release over the
  // icon first), unless another drag's took its place.
  heapEnd(cx) {
    const d = this.heapDrag;
    this.heapDrag = null;
    if (!d) return;
    if (d.said && shared(MENU_HINT)?.text === d.said.text) setShared(MENU_HINT, null);
    if (d.keys && this.heapKeys()?.is_focused?.()) this.cometKeysBack(d.back);
    if (d.moved) cx.timer.after(60, () => { if (trackDragOf(shared(TRACK_DRAG))?.terminal === d.a.address) setShared(TRACK_DRAG, null); });
    cx.notify();
  }

  // + for a space's tabs: push a frame (the new-tab menu in that space).
  // A square of SIDE px.
  pushTab(s, side) {
    const k = shortcut("newmenu");
    return this.mini(`tab-new-${s.id}`, "+", `Push a frame: a new tab in ${s.name} \u00b7 Click: the menu of what to start (a terminal or an agent)`, () => {
      run("space.select", { id: s.id });
      newTabWait(s.id, NEW_MENU_MS);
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
    // Comet's icon on the space comet shows (shared comet.mark), when there's
    // room for it after the rest (the hint says it either way).
    const marked = Boolean(live) && markedSpace() === s.id;
    const markFits = marked && inner - headUsed(tight, showDone) - (machineW >= textW("@ab", 10.5 * U) ? machineW + GAP : 0) >= GAP + 12 * U;
    const header = h_flex().id(`head-${s.id}`).h(HEADER_H).flex_none().px(6 * U).gap(GAP).items_center().border_b(1).border_color(t.border)
      .cursor_pointer()
      .when(true, el => hint(el, `head-${s.id}`, `${ADDR(i)} ${s.name}${s.machine ? " @" + s.machine : ""}${marked ? " \u00b7 Comet shows it (marked)" : ""} \u00b7 Click: show it, at its BP \u00b7 Drag: move it`))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); if (live) this.grab("space", s.id, s.machine ?? ""); })
      .on_click(() => { if (live) this.go(s.id); })
      .child(div().flex_none().text_size(11 * U).text_color(CYAN).child(ADDR(i)))
      .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(s.active ? AMBER : t.foreground).child(s.name))
      .when(markFits, el => el.child(svg(COMET_ICON).id(`head-comet-${s.id}`).size(12 * U).flex_none().text_color(t.muted)))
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
    // (The &n column: as wide as the widest &n among its frames, NUM_W at
    // least, so a tab of 100 and up fits on its line and the arrows line
    // up, as HEAP's in the side column: side().)
    let numW = NUM_W;
    for (const f of s.floors) numW = Math.max(numW, textW(REF(f.index, false), 11 * U) + 2 * U);
    const frameRoom = inner - SP_W - numW - 2 * BLOCK_GAP;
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
        .child(div().w(numW).flex_none().text_size(11 * U).text_color(isSP ? AMBER : isBP ? (bright ? BP_ON : t.muted) : isRET ? RET_DIM : t.dim)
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
      const fixed = n => 6 * U + textW(ref, 10.5 * U) + n * GAP, few = Math.min(nameW, textW("abc", 11.5 * U));
      // Comet's icon on the terminal comet tracks (shared comet.track), when
      // there's room for it beside a few letters of the name (the hint says it
      // either way; a stick's least width, 160 px, has it). It outranks the
      // state's word (R4d): only the icon says comet tracks the row, so the
      // word gives way to it first.
      const tracked = trackedTerminal() === a.address, iconW = GAP + 12 * U;
      const trackFits = tracked && inner - fixed(3) - few >= iconW;
      const showStatus = Boolean(status) && inner - fixed(4) - statusW - (trackFits ? iconW : 0) >= few;
      const used = showStatus ? fixed(4) + statusW : fixed(3);
      const nameMax = Math.max(0, Math.min(110 * U, inner - used - (trackFits ? iconW : 0)));
      // A press: a click (its own), or a drag onto comet's icon (heapPress()).
      // A right-click: its menu, as in the BP view and the main stick
      // (heapMenu(); the stick's own, the space's, stays off).
      return h_flex().id(`alloc-${a.address}`).h(HEAP_H).flex_none().px(6 * U).gap(GAP).items_center().cursor_pointer()
        .when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa")).hover(st => st.bg(red ? "#3a1520" : t.hover))
        .when(true, el => hint(el, `alloc-${a.address}`, `${tipOf(a)}${tracked ? " \u00b7 Comet tracks it" : ""} \u00b7 Drag onto comet's icon: track it in comet \u00b7 Right-click: its menu`))
        .on_mouse_down("left", (e, cx) => this.heapPress(a, e, cx))
        .on_mouse_down("right", (_e, cx) => this.heapMenu(a, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); if (!this.heapDrag?.moved) this.open(a); })
        .child(led(a, 6, this.motion()))
        .child(div().flex_none().text_size(10.5 * U).text_color(a.tab === spTab ? AMBER : a.tab === bpId && bright ? BP_ON : t.dim).child(ref))
        .child(div().flex_none().max_w(nameMax).truncate().text_size(11.5 * U).text_color(red ? "#ffd0d4" : t.foreground).child(name))
        .when(trackFits, el => el.child(svg(COMET_ICON).id(`alloc-comet-${a.address}`).size(12 * U).flex_none().text_color(t.muted)))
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
      .when(Boolean(live), el => el.on_mouse_down("right", (_e, cx) => this.spaceMenu(s.id, cx)))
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
  // Every left release in the window: the hint bar's copy notes where it is
  // (noteHintBox()); the strip's hears it as UP (comet's icon, the clipboard's
  // drag). The other copies don't observe them. The side column's and the
  // sticks' copies keep their sizes where the strip's reads them (blockSizes).
  sized(el, up = null) {
    const off = cx => { if (this.drag) { this.drag = null; cx.notify(); } };
    const bar = this.role === "hint";
    return el.on_size_change((size, cx) => {
      const z = settings()?.zoom || 1, w = size.width / z, h = size.height / z;
      if (this.role === "side" || this.role === "rams") blockSizes[this.role] = { width: w, height: h };
      if (w !== this.size.width || h !== this.size.height) { this.size = { width: w, height: h }; cx.notify(); }
    })
      .on_mouse_up("left", (_e, cx) => off(cx))
      .when(bar || Boolean(up), r => r.on_window_mouse_up("left", (e, cx) => { if (bar) noteHintBox(e); up?.(e, cx); }))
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
      const avail = width - (2 * STICKS_IN + NEW_W + REGION_GAP * n);
      const each = Math.max(REGION_MIN_W * 0.8, Math.min(REGION_W, Math.floor(avail / Math.max(1, n))));
      let w = 0;
      for (let k = 0; k < n; k++) w = w + each + REGION_GAP;
      return { each, contentW: w + NEW_W + 2 * STICKS_IN };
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
    const regions = h_flex().id("ram-regions").w(Math.max(width, contentW)).h(regionH + 24 * U).justify_start().items_start()
      .gap(REGION_GAP).px(STICKS_IN).py(12 * U)
      .children(items.map((x, k) => {
        if (k >= shown.lo && k < shown.hi) return this.region(x.s, x.i, data, x.w, this.gitInfo ? this.gitInfo.summary(x.s, ps) : null, regionH);
        this.drawingHalves.add(x.s.id);
        return div().w(x.w).h(regionH).flex_none();
      }))
      .when(!blocks.length, el => el.child(div().text_size(13 * U).text_color(t.muted).child("No regions yet: open a space to allocate one.")))
      // + (a new space): a square as wide as NEW_W, at the row's right end (the
      // terminal's right edge) while the sticks leave room. (follow and e are in
      // the settings window.)
      .child(v_flex().id("ram-stick-buttons").flex_none().ml_auto().gap(6 * U).child(this.newSpace()));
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
    const root = this.sized(v_flex().id("ram-rams").relative().size_full().overflow_hidden())
      .when(Boolean(this.stickKeys), el => el.track_focus(this.stickKeys).on_key_down((e, cx) => this.stickKey(e, cx)));
    return this.heapWatch(root).child(scroller.child(regions));
  }
  // Which of N sticks (EACH wide, REGION_GAP apart, STICKS_IN in) this drawing
  // draws: { lo, hi } (from lo up to, not with, hi), all of them in a row
  // of up to STICKS_WHOLE or one that fits; past that, the ones within a
  // width of the copy's (WIDTH) of what shows each way, as its scroll
  // position has it now, and what that is (drawn: rams() keeps it once the
  // drawing is whole, for sticksMoved()).
  shownSticks(n, each, width, contentW) {
    const h = this.sticksScroll;
    const all = { lo: 0, hi: n, windowed: false, drawn: null };
    if (n <= STICKS_WHOLE || contentW <= width || !h) return all;
    const x = Math.max(0, Math.min(contentW - width, scrollX(h))), step = each + REGION_GAP, first = STICKS_IN;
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
      if (!this.handle?.is_focused?.()) { this.kb = null; this.syncSideKb(false); }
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

  // The strip, on top in every level: CATALYST (the owner's name for RAM, in
  // bold; its hint the space you're in, a click opens the credits,
  // credits.js) and the space's number beside it, then the current space's
  // tabs as one strip of chips (each closes with its own x) and + to push a
  // new tab; the gauge and the level buttons right.
  strip(data) {
    const t = theme(), width = this.size.width;
    const pl = inset(), s = data.spaces.find(x => x.active);
    // Comet's icon while comet is installed or a space is marked (cometState()), when it fits (the gauge gives way first).
    const cs = this.cometState(), comet = cs && this.cometFits(s, width, pl) ? cs : null;
    // (Hidden in Settings: no meter, and its room goes to the tabs.)
    const form = shared(METER) === false ? null : this.gaugeForm(s, s ? data.spaces.indexOf(s) + 1 : 0, width, pl, comet ? COMET_W + COMET_GAP : 0);
    this.usageShown = Boolean(form);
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
      // The space's number (0x05), as round 17 showed it before the space's
      // name (smaller, cyan), beside CATALYST while the tabs keep their least
      // with it: in a narrow window it goes first (the gauge and comet's icon
      // keep what they have; the owner, Dec 10 2026: "the catalyst logo should
      // be a bit bold. Beside it, it can still show the space number").
      const number = this.stripLeft(s, width, pl) - (comet ? COMET_W + COMET_GAP : 0) - (form ? GAUGE_W[form] + 6 * U : 0)
        - textW(ADDR(i), 10.5 * U) - 6 * U >= TABS_LEAST;
      row.child(h_flex().id("ram-strip-space").flex_none().max_w(150 * U).gap(6 * U).items_center()
          .cursor_pointer().hover(st => st.opacity(0.8))
          .when(true, el => hint(el, "ram-strip-space",
            `${CATALYST} \u00b7 you're in ${s.name} (${ADDR(i)})${s.machine ? " @" + s.machine : ""} \u00b7 Click: credits`, credits))
          // The press stays here: on the strip it would start a window drag.
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); openCredits(); })
          .child(div().min_w(0).truncate().text_size(12.5 * U).font_bold().text_color(AMBER).child(CATALYST))
          .when(number, el => el.child(div().id("ram-strip-number").flex_none().text_size(10.5 * U).text_color(CYAN).child(ADDR(i)))))
        // Its tabs.
        .child(h_flex().id("ram-strip-scroll").flex_1().min_w(0).h_full().gap(8 * U).items_center().overflow_x_scrollbar()
          .children((tower?.floors ?? []).map(f => this.tabChip(s, f, data, mine)))
          .child(this.pushTab(s, CHIP_H)));
    } else row.child(div().flex_1());
    // A drag of the clipboard ends with any release in the window: just
    // after, so a Rift line it was let go on takes it first. So does a press
    // on comet's icon: its drag let go outside the strip docks the monitor,
    // just after, so a release on the icon itself (back where it began) is
    // its click's to say first that it was no click (cometDrop()).
    const released = (e, cx) => {
      if (shared(CLIP_DRAG)) cx.timer.after(60, () => { if (shared(CLIP_DRAG)) setShared(CLIP_DRAG, null); });
      const d = this.cometDrag;
      if (d) {
        d.at = releasedAt(e);
        d.pos = e?.position ?? null;
        d.strip = e?.bounds ?? null;
        // (Let go far from the press before any move was seen: a drag all the same.)
        if (!d.moved && this.cometFar(d, e?.position)) d.moved = true;
        cx.timer.after(0, cx => this.cometDrop(cx));
      }
    };
    return this.sized(v_flex().id("ram-strip").relative().size_full().overflow_hidden().border_b(1).border_color(t.border), released)
      // A press on comet's icon: every move in the window after it, while it lasts (cometMove()).
      .when(Boolean(this.cometDrag), el => el.on_window_mouse_move((e, cx) => this.cometMove(e, cx)))
      .child(ruler)
      .child(row.child(this.levelButtons(data, form, comet)).children(this.windowButtons()));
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
    // The top row: STACK, search's button (as meta's main stick has d diff)
    // and + for a new space. No key beside it (the owner, Dec 15 2026: "I
    // don't like how on the ui, it shows the keybinds everywhere. There is an
    // hint bar now"): ^b w is on the hint bar and in the key list.
    const stackText = `STACK \u2193${count(data.spaces.length)}`;
    const stackLabel = label(stackText, [
      ...(s ? [this.reach(this.searchButton(s), "ram-rg", { open: cx => this.search(cx, s), hint: "search" })] : []),
      this.reach(this.mini("ram-space-new", "+", "New space \u00b7 Click: push a new space onto the stack", () => run("space.new"), null,
        shortcut("space.new")), "ram-space-new", { open: () => run("space.new"), hint: "new space" })]);
    const current = s?.tabs.find(x => x.active) ?? null;
    // HEAP: the space's agents and their sub-agents, and the commands running in
    // its tabs (procs.js), oldest at the bottom.
    const born = bornOf(data);
    const heap = s ? heapOf(data, s.id).sort((a, b) => born(b) - born(a)) : [];
    // (Its rows' tab column: as wide as the widest &n among them, 24 px at
    // least, so a tab of 100 and up fits on its line and the names line up.)
    let refW = 24 * U;
    for (const a of heap) refW = Math.max(refW, textW(REF(a.tab_index, false), 11.5 * U) + 2 * U);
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
    // The space comet shows (shared comet.mark): its row shows comet's icon;
    // so does the HEAP row of the terminal it tracks (comet.track).
    const markedId = markedSpace(), trackedId = trackedTerminal();
    const stackRow = sp => {
      const i = data.spaces.indexOf(sp) + 1, here = sp.active, group = sp.machine ?? "", marked = markedId === sp.id;
      const blocked = faultsIn(data, sp.id);
      const done = doneIn(data, sp.id);
      // Every row has the same columns, BP last (only the space you work in
      // says it), so the names line up. Drag a row onto another to move that space.
      const row = h_flex().id(`stack-${sp.id}`).relative().h(SIDE_STACK_ROW).flex_none().px(10 * U).gap(6 * U).items_center().cursor_pointer()
        .when(here, el => el.bg(AMBER + "14")).hover(st => st.bg(t.hover))
        .when(nav === sp.id, el => el.border(1).border_color(CYAN))
        .when(true, el => hint(el, `stack-${sp.id}`, `${ADDR(i)} ${sp.name}${sp.machine ? " @" + sp.machine : ""}`
          + `${here ? " (you're in it)" : ""}${marked ? " \u00b7 Comet shows it (marked)" : ""} \u00b7 Click: show it, at its BP \u00b7 Double-click: rename \u00b7 Drag: move it \u00b7 Right-click: its menu`))
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          this.grab("space", sp.id, group);
          if (e.click_count === 2) run("space.rename", { id: sp.id });
        })
        .on_click(() => this.go(sp.id))
        .on_mouse_down("right", (_e, cx) => this.spaceMenu(sp.id, cx))
        .child(div().w(34 * U).flex_none().text_size(11 * U).text_color(here ? AMBER : CYAN).child(ADDR(i)))
        .child(div().flex_1().min_w(0).truncate().text_size(12 * U).text_color(here ? AMBER : t.foreground)
          .when(here, el => el.font_semibold()).child(sp.name))
        .when(marked, el => el.child(svg(COMET_ICON).id(`stack-comet-${sp.id}`).size(12 * U).flex_none().text_color(t.muted)))
        .when(Boolean(sp.machine) && !compact, el => el.child(div().flex_none().max_w(70 * U).truncate().text_size(10.5 * U)
          .text_color(t.dim).child(`@${sp.machine}`)))
        .when(blocked > 0, el => el.child(fault(blocked, false, `stackfault-${sp.id}`)))
        .when(done > 0, el => el.child(finished(done, `stackdone-${sp.id}`)))
        .child(div().w(30 * U).flex_none().text_size(10.5 * U).font_semibold().text_color(BP_ON).child(here ? "\u25c2BP" : ""));
      return this.dragMarks(this.droppable(row, "space", sp.id, group, from => this.moveSpace(from, sp.id)), "space", sp.id, spaceOrder, "y");
    };
    const heapRow = a => {
      const red = a.status === "blocked", fin = a.status === "done", mine = a.tab === current?.id;
      // (The terminal comet tracks: comet's icon after its name.)
      const tracked = trackedId === a.address;
      // Its name gives way in a narrow column (R4d: at the column's least,
      // 240 px, a long name or comet's icon put the state's word past the
      // edge): what's left once the padding, its light, &n, the icon, the
      // state's word and the gaps have theirs (what it's doing gives way first).
      const status = STATUS[a.status] ?? a.status ?? "";
      const nameMax = Math.max(0, Math.min(140 * U, this.size.width - 2 - 20 * U - 7 * U - refW - textW(status, 11 * U)
        - (tracked ? 12 * U + 5 * 7 * U : 4 * 7 * U)));
      return h_flex().id(`heap-${a.address}`).h(SIDE_HEAP_ROW).flex_none().px(10 * U).gap(7 * U).items_center().cursor_pointer()
        .hover(st => st.bg(red ? "#3a1520" : t.hover)).when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa"))
        .when(true, el => hint(el, `heap-${a.address}`, `${tipOf(a)}${tracked ? " \u00b7 Comet tracks it" : ""} \u00b7 Drag onto comet's icon: track it in comet \u00b7 Right-click: its menu`))
        .on_mouse_down("left", (e, cx) => this.heapPress(a, e, cx))
        .on_mouse_down("right", (_e, cx) => this.heapMenu(a, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); if (!this.heapDrag?.moved) this.open(a); })
        .child(led(a, 7, this.motion()))
        .child(div().w(refW).flex_none().text_size(11.5 * U).text_color(mine ? BP_ON : t.dim).child(REF(a.tab_index, mine)))
        .child(div().flex_none().max_w(nameMax).truncate().text_size(12.5 * U).font_semibold()
          .text_color(red ? "#ffd0d4" : t.foreground).child(`${a.program?.name || "agent"}${a.child ? " \u21b3" : ""}`))
        .when(tracked, el => el.child(svg(COMET_ICON).id(`heap-comet-${a.address}`).size(12 * U).flex_none().text_color(t.muted)))
        .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(red ? "#e9b3bb" : t.muted).child(besides(a)))
        .child(div().flex_none().text_size(11 * U).when(fin, el => el.font_semibold()).text_color(red ? RED : fin ? CYAN : t[a.status] ?? t.dim)
          .child(status));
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
    // What the line says. Its key (^b g) is on the hint bar only, not drawn here.
    const said = !g ? [g === undefined ? "checking\u2026" : sum?.old ? "git too old" : "not a repo"]
      : [sum.head?.text, ...sum.marks.map(m => m.short)].filter(Boolean);
    if (!g) top.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(said[0]));
    else top
      .when(Boolean(sum.head?.text), el => el.child(headGroup(sum.head, t.foreground)))
      .children(marks(sum, 11.5 * U))
      .child(div().flex_1());
    box.child(top);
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
  // (findInTerminal), as icons only: no key or word beside them (the owner,
  // Dec 15 2026: "just icons are enough no need to add the shortcut next to
  // it"); the hint bar says each one's words and key. Settings is both: a click opens Herdr's (^b s), a
  // ⇧-click RAM's (^b o, settings.js): ⌘-click marks things elsewhere in RAM
  // and OmniWM takes ⌥, and a click carries the modifiers held as the button
  // goes up, on the Mac and on Linux alike (GPUI's ClickEvent). So is Keys:
  // a click lists every key (^b ?), a ⇧-click opens the ^b bar's line that
  // finds one (^b r: openFinder()), the one key with no mouse way before.
  keysRow(compact) {
    const t = theme();
    const items = [
      { id: "settings", icon: "mods/workspace-chrome/settings.svg", label: "Settings",
        tip: "Settings: Herdr's and CATALYST's \u00b7 Click: Herdr's settings \u00b7 \u21e7-click: CATALYST's settings (each view's side column and sticks, follow, notifications)",
        key: settingsKey(), act: e => { if (e?.modifiers?.shift) openSettings(); else run("app.settings"); } },
      { id: "keys", icon: "frame/settings/keyboard.svg", label: "Keys", tip: "Keys: every key \u00b7 Click: all keys \u00b7 \u21e7-click: find a key",
        key: keysKey(), act: e => { if (e?.modifiers?.shift) openFinder(); else openKeys(keysFirst()); } },
      { id: "commands", icon: "mods/workspace-chrome/search.svg", label: "Commands", tip: "Commands: every command \u00b7 Click: the palette",
        key: keyText(shortcut("app.palette")), act: () => run("app.palette") },
      { id: "find", icon: "mods/ram/find.svg", label: "Find", tip: "Find: search this terminal (its screen and scrollback) \u00b7 Click: the find bar",
        key: terminalKey("terminal.search"), act: () => this.findInTerminal() },
    ];
    const item = x => h_flex().id(`ram-${x.id}`).flex_1().h(KEY_H).gap(5 * U).items_center().justify_center().rounded(2)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `ram-${x.id}`, x.tip, x.key))
      .on_mouse_down("left", stop)
      .on_click((e, cx) => { cx.stop_propagation(); x.act(e); })
      .child(svg(x.icon).size(14 * U).flex_none().text_color(t.muted));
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
  // pointer says (ui.js hint()) in a quiet gray, its key first, on the left
  // (the owner, Dec 15 2026: "shortcut keys are shown on right during hover
  // but they should be shown on left"); with the
  // pointer on none, the main keys of the view you're in. While the side
  // column's Files has the keyboard, its own keys instead, after a FILES badge
  // (the user's ask: one bar, not a second one in the column); what doesn't
  // fit gives way to "…", with ^b ? (every key) kept at the end.
  hintBar() {
    const t = theme(), h = hintNow(null), m = shared(MENU_HINT);
    const row = this.sized(h_flex().id("ram-hint").size_full().px(12 * U).gap(12 * U).items_center().overflow_hidden()
      .border_t(1).border_color(t.border));
    // A menu open over the window: the item it has lit, all its words.
    if (m?.text) return row
      .when(Boolean(m.key), el => el.child(div().flex_none().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(m.key)))
      .child(div().flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(m.text));
    // An ask for $EDITOR that's slow (ui.js editorOn()): what a click is waiting for, over the pointer's words.
    const asking = editorAsking(shared(EDITOR_ASKING));
    if (asking) return row.child(div().id("ram-hint-asking").flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(asking));
    // What the gauge's Stop did (usage.js), for a few seconds, with nothing under the pointer.
    const note = h ? null : freshNote(shared(USAGE_NOTE));
    if (note) return row.child(div().id("ram-hint-note").flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(noteColor(note, t))
      .child(note.text));
    // The panel that has the keyboard puts its own keys here (Files, Rift, comet-term).
    const panel = shared(FILES_BAR) ?? shared(RIFT_BAR) ?? shared(MATRIX_BAR) ?? shared(COMET_TERM_BAR);
    if (panel && !h) return this.filesBar(row, panel, t);
    if (h) return row
      .when(Boolean(h.key), el => el.child(div().flex_none().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(h.key)))
      .child(div().flex_1().min_w(0).truncate().text_size(HINT_TEXT).text_color(t.muted).child(h.text));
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
    const keysShown = (files.keys ?? []).map(([k, what]) => [keyText(k), what]);
    const fit = keysShown.filter(([k, what]) => {
      const w = textW(k, HINT_TEXT) + 5 * U + textW(what, HINT_TEXT) + 12 * U;
      if (used + w > room) return false;
      used += w;
      return true;
    });
    return row.child(badge)
      .children(fit.map(([k, what]) => keyPart(k, what)))
      .when(fit.length < keysShown.length, el => el.child(div().flex_none().text_size(HINT_TEXT).text_color(t.dim).child("\u2026")))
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
  // them back, once each time, as it took them when it opened. ^b's bar says
  // so too as it closes with no key run (Esc, a click outside: prefix's
  // RAM_KB), or after a key that opens nothing (^b n, ^b +: prefix's QUIET):
  // Herdr gives the top dialog's frame the keyboard then, not the
  // dialog's own part. After a key ran it says nothing: what the key opened
  // (Herdr's palette, a rename prompt, a dialog of RAM's over this one) has
  // the keyboard already. Only the newest of RAM's dialogs open takes them
  // (openDialogs, each added as it draws): one under it taking them would
  // leave the top one deaf (the usage window's question over it; two of
  // RAM's dialogs open, then ^b and Esc).
  keepKeys(d, cx) {
    openDialogs.add(this);
    const took = shared(KB_TOOK), at = Number(took?.at) || 0, id = `${at}:${took?.n}`;
    if (at < this.openedAt || id === this.keysBack) return;
    this.keysBack = id;
    if ([...openDialogs].some(o => o !== this && o.openedAt > this.openedAt)) return;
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
    if (role === "usage") return this.usageView.render(cx);
    if (role === "usage-ask") return this.usageAsk.render();
    if (role === "comet-menu") return this.cometMenu.render();
    if (role === "comet-compass") return this.compassView.render();
    if (role === "hint") return this.hintBar();
    if (role === "side") {
      const req = shared("ram.rift.openFile");
      const reqAt = Number(req?.at || 0);
      if (req && reqAt > (this.lastRiftOpenReq || 0)) {
        this.lastRiftOpenReq = reqAt;
        const fresh = Date.now() - reqAt < 30000;
        cx.timer.after(0, cx => {
          if (shared("ram.rift.openFile")?.at === req.at) {
            try { setShared("ram.rift.openFile", null); } catch (_) {}
          }
          if (fresh) {
            this.sideShow("rift");
            this.openInRift(req, cx);
          }
        });
      }
      return this.side(cx);
    }
    if (role === "rams") return this.rams(cx);
    const lvl = level(), data = readScene(this);
    this.applyLevel(lvl, cx);
    this.applySticks(cx);
    if (!this.cometTermBooted) {
      this.cometTermBooted = true;
      const mOpen = shared(MATRIX_OPEN);
      const staleMatrix = Boolean(
        mOpen && typeof mOpen === "object" && mOpen.tab
        && spaces().length > 0
        && !spaces().some(s => (s.tabs ?? []).some(t => t.id === mOpen.tab))
      );
      // Herdr persists `layout.hide("ram-comet-blocks")` across restarts (e.g.
      // restarting on an Agent tab) and will not mount a hidden block's mod;
      // show it once on startup so `comet-term` mounts and reconciles layout.
      cx.timer.after(0, () => {
        if (staleMatrix) {
          try { setShared(MATRIX_OPEN, null); } catch (_) {}
          try { setShared(MATRIX_BAR, null); } catch (_) {}
        }
        try { run("layout.show", { id: "ram-comet-blocks" }); } catch (_) {}
      });
    }
    // A drag of the side column's edge (Herdr publishes the layout as it
    // ends) or its show or hide: seen as the strip draws again.
    if (window()?.active) this.watchSide(lvl);
    this.watchHidden(lvl);
    this.track(lvl, cx);
    this.follow(data, cx);
    this.shareRet(cx);
    this.takeToolRequest(cx);
    this.newTabsLast(cx);
    this.takeStop(cx);
    this.takeComet(cx);
    this.cometAlwaysMoved(cx);
    if (!this._procsQueued) {
      this._procsQueued = true;
      cx.spawn(async () => {
        this._procsQueued = false;
        if (!this.cometClosed) this.trackProcs();
      });
    }
    // agent.next / prev: needs-you first, then the rest in space order.
    const rank = a => RANK[a.status] ?? 4;
    setAgentOrder([...data.list].filter(a => !a.child).sort((a, b) => rank(a) - rank(b)).map(a => a.address));
    return this.strip(data);
  }

  async close() {
    const role = props()?.role;
    openDialogs.delete(this);
    // What its git had on its way, the other copies do (git.js COMMON).
    this.gitInfo?.close();
    this.ticks?.stop();
    try { this.pulseTask?.cancel?.(); } catch (_) { /* gone */ }
    this.pulseTask = null;
    if (role === "rams") this.save();
    if (role === "lang") this.langView?.close?.();
    if (role === "git-init") this.gitView?.close?.();
    if (role === "credits") this.creditsView?.dispose?.();
    if (role === "settings") this.settingsView?.close?.();
    if (role === "search") await this.searchView?.close();
    if (role === "file-menu") this.fileMenu?.close?.();
    if (role === "file-preview") this.previewView?.close();
    if (role === "file-jump") this.jumpView?.close();
    if (role === "file-ask") this.askView?.close();
    if (role === "rift-ask") this.riftAsk?.close();
    if (role === "rift-error") this.riftError?.close?.();
    if (role === "rift-menu") this.riftMenu?.close?.();
    if (role === "usage") this.usageView?.close();
    if (role === "usage-ask") this.usageAsk?.close();
    if ((role === "rift-menu" || role === "file-menu") && shared(MENU_HINT)) setShared(MENU_HINT, null);
    if (role === "comet-menu") this.cometMenu?.close();
    if (role === "comet-compass") this.compassView?.close();
    if (role === "keys") this.keysView?.close();
    if (role === "side") { this.files?.hide(); this.rift?.hide(); this.all?.close?.(); this.syncSideKb(false); }
    for (const h of [this.handle, this.stickKeys, this.cometKeys, this.sticksScroll, this.stackHalf?.handle, this.heapHalf?.handle]) {
      try { h?.release?.(); } catch (_) { /* gone */ }
    }
    if (this.halves) {
      for (const hv of this.halves.values()) {
        try { hv.stack?.handle?.release?.(); } catch (_) { /* gone */ }
        try { hv.heap?.handle?.release?.(); } catch (_) { /* gone */ }
      }
      this.halves.clear();
    }
    // (The strip's: a Mac's sampler stops with it, one starting too; exec started in close() runs.
    // A press or drag of comet's icon ends; what an ask of comet-core learns after goes nowhere.)
    if (!role) { this.cometClosed = true; this.cometEnd(null); }
    if (!role) await this.closeSampler();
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
