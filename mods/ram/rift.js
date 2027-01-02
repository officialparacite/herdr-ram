// RAM's Rift: what changed in your code, in the SP view's side column (the
// Stack | Rift switch at its top, and ctrl-b d, show it). It shows the
// space the SP view shows, and the spaces you link to it (@), so the project
// in the terminal and the one in Rift are the same.
//
// It draws nothing itself from git: the `rift` program reads the
// repositories and answers in JSON (one scan for the spaces shown, one diff
// for each file you open), says what each piece of a line is (a keyword, a
// string, a comment) and marks the words that changed. Reviewed is staged: m
// stages the hunk under the cursor (or the marked lines, or the file), m
// again unstages it, and lazygit or git add -p count the same, so Rift keeps
// no record of its own. The colors here are the layout's own, and the hard
// parts are tested without a window.
//   Keys (once the column has the keyboard: a click in Rift, ctrl-b d or
//   ctrl-b h): j k move, ^j ^k go file by file, h l close and open a file's
//   diff (several can be open), Space marks a line, v marks as you move, m
//   reviews, d throws away what isn't reviewed, u and U undo and redo, b goes
//   round diff, todo, staged and show, w wraps long lines, | side by side,
//   Esc takes one thing off at a time and then gives the keyboard back, q
//   always does, ~ lists Rift's keys.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { exec, home, openOverlay, closeOverlay, readTextFile, writeTextFile } from "herdr";
import { AMBER, CYAN, GREEN, RED, ROM, U, ADDR, textW, hint, hintLine, stop, marks, ago, commas, menuAt, menuWidth, shareMenuHint,
  theme, settings, shared, setShared, panes, spaces, window, props, agents, keyText, isMac, errorWords } from "./ui.js";
import { riftSpell, riftEntry, riftChordKeys, riftBarKeys, RIFT_CHORDS } from "./riftkeys.js";
import { openKeys } from "./keys.js";
import { splitMatches } from "./fileops.js";
import { spPlace } from "./pointers.js";
import { fitRun, guess, screenPx, PROBE_N } from "./widths.js";
import { PLAIN_MS } from "./git.js";

// Shared: whether each view shows Rift, what the hint bar says while Rift
// has the keyboard, how it draws (wrapped, side by side), what a menu or
// window picked, the files open (the main stick lights them), what's
// compared, which spaces each space shows beside it, and a drag of the
// clipboard (the strip's button) on its way.
export const RIFT_ON = "ram.rift.on", RIFT_BAR = "ram.rift.bar", RIFT_WRAP = "ram.rift.wrap",
  RIFT_SPLIT = "ram.rift.split", RIFT_DO = "ram.rift.do", RIFT_OPEN = "ram.rift.open", RIFT_SOURCE = "ram.rift.source",
  RIFT_LINKS = "ram.rift.links", CLIP_DRAG = "ram.clip.drag";
// What Rift compares, in order (b goes round them): everything not committed
// yet (diff: git diff HEAD), what's left to review (todo: git diff, since
// reviewed is staged), what's reviewed (staged: git diff --cached, the last
// commit against the index), or a commit's own change (show: git show
// HEAD~n, H and L step through the commits).
export const SOURCES = ["diff", "todo", "staged", "show"];
const SAYS = { diff: "everything not committed yet", todo: "what's left to review: what isn't staged",
  staged: "what's reviewed: what's staged, against the last commit", show: "a commit's own change" };
// A space with no file in each view, in words (its row's hint).
const NOTHING = { diff: "nothing changed", todo: "nothing left to review", staged: "nothing reviewed yet", show: "nothing in this commit" };
// The view after SRC (b goes round them), and its short words.
const nextOf = kind => SOURCES[(SOURCES.indexOf(kind) + 1) % SOURCES.length];
const NEXT_TIP = { todo: "todo: only what isn't reviewed (staged) yet", staged: "staged: only what's reviewed (staged)",
  show: "show: the last commit's own change (H older, L newer)", diff: "diff: everything not committed yet" };
// A view, as one name: diff, todo, staged, or show:N (the commit N before the last).
const viewKey = src => src.kind === "show" ? `show:${src.back}` : src.kind;
// An agent counts as the one who made a change that shows up this long
// after it was last seen working in that space; a change Rift made itself
// claims the one update that follows it, if it comes this soon.
const WHO_MS = 15000, MINE_MS = 5000;
export const riftOn = lvl => shared(RIFT_ON)?.[lvl] === true;
export function setRiftOn(lvl, on) { setShared(RIFT_ON, { ...(shared(RIFT_ON) ?? {}), [lvl]: on }); }

// Sizes, in design px (U times), as the rest of RAM measures them.
export const TOP_H = 24 * U, FOOT_H = 20 * U;
const SPACE_ROW = 20 * U, FILE_ROW = 17 * U, DIFF_ROW = 15 * U, NOTE_ROW = 15 * U, WHICH_ROW = 16 * U;
const WHICH_MAX = 3;
// The diff goes side by side from this column width, when it's turned on.
const SPLIT_FROM = 520;
// The number column, and the room a line's text gets.
const NUM_W = 26 * U, DIFF_SIZE = 10.5 * U;
// The ✓ at the right end of a reviewed line: a column this wide (and a gap)
// at the line's right end, the same place on every reviewed line; that
// line's text has that much less room (rowsOf()), so the ✓ pushes nothing
// past the edge.
const OK_W = 9 * U;
// A character of the diff's font, until its advance is measured
// (measureAdvance()): a safe guess, a little over a monospaced font's usual
// 0.6 em, so the first frame's rows count no more characters than fit. The
// probe is PROBE_N of them (widths.js: their width as GPUI lays it out pins
// the font's own advance down).
const ADV_GUESS = 0.62, PROBE = "x".repeat(PROBE_N);
// The tree's indents: a space's address starts TREE_X in, its files a step
// further, so they read as that space's rows and not as more spaces.
const TREE_X = 8 * U, TREE_STEP = 12 * U;
// The mark bar down a marked row's left edge, as Files has it.
const MARK_W = 3 * U;
// How long a scan may take (a huge change on a slow machine), and how often
// another machine's folders are read again.
const SCAN_MS = 60000, REMOTE_MS = 5000;
// A search the program couldn't do (/: rift grep) is asked again this long
// after, at the next draw or key (askGrep()): never on a timer of its own.
const GREP_AGAIN = 5000;
// How to put in a rift as new as RAM, for one too old for what RAM asks.
const NEW_RIFT = "cargo install --force --git https://github.com/officialparacite/rift (Rust's cargo), then link ~/.cargo/bin/rift into ~/.local/bin";
// How long a file clicked in another space waits for SP to get there.
const MOVE_MS = 5000;
// How many views (diff, todo, staged, a commit in show) keep their open
// diffs and cursor for when you come back (setSource).
const VIEWS = 12;
// The most that goes out in one file (a few hundred lines of code, or a
// file's diff), and how many of Rift's own changes u can put back (and U do
// again); the newest SNAPS of those keep how their files looked before, so
// what u (or U) puts back shows at once.
export const MAX_OUT = 512 * 1024, UNDOS = 20, SNAPS = 5;
// How much of a text Rift hands over at once as it writes a file (put()):
// Herdr's writeTextFile takes up to 1 MiB of UTF-8 (mod_files.rs), for this
// computer's files; another machine's file is sent as pieces of the text of
// at most PIECE bytes, each one argument of a command (Linux refuses an
// argument over 128 KiB, a Mac all of them with the environment over 1 MiB,
// and Herdr's exec on another machine passes them through a command here
// too). A pick whose files couldn't be written is tried again after
// OUT_AGAIN_MS, at a draw (outFiles()).
const WRITE_MAX = 1024 * 1024, PIECE = 100000, OUT_AGAIN_MS = 5000;
// A pick that holds more than OUT_SOON (its lines' text, its files' diffs:
// weight()) has its message built and hashed in a task after the draw, not
// in the draw (outFiles()): Herdr cuts a draw off at 50 ms and a task at
// 500 ms, and the JSON of a few thousand lines takes a draw's time and more
// to build and hash in its engine (round 18, the PC's run: 3000 lines, a
// JSON of 465 KB, its files never written).
const OUT_SOON = 16 * 1024;
// The picks whose file for a drag of lines is kept (outFiles()), and how far
// a press moves before GPUI makes it a drag (div.rs DRAG_THRESHOLD, window px).
const DRAGS_KEPT = 200, DRAG_FROM = 2;
// Lines shown above and below a place's own, so it is read in its context.
const SHOW_AROUND = 6;
// What each copy says it copied (several files' paths, folders or names: how many).
const COPIED = { code: "the code", json: "the JSON", msgpath: "the JSON's path",
  codepath: "the code's path", path: "the path", dir: "the folder", name: "the name" };
const MANY = { path: "paths", dir: "folders", name: "names" };

// GitHub's dark high-contrast red and green, on this theme's near-black: the
// line's own wash, and a brighter one for the words that changed. A line
// you've reviewed (staged) gets the same colors, darker, and its text dims,
// so what's left to review stands out.
const ADD_BG = "#0d2e18", ADD_WORD = "#1d6f36", ADD_FG = "#d6ffe0";
const DEL_BG = "#3a1016", DEL_WORD = "#8b1e2b", DEL_FG = "#ffd7dc";
const ADD_BG_OK = "#0a1c11", ADD_WORD_OK = "#15442a", DEL_BG_OK = "#210c10", DEL_WORD_OK = "#531720";
const DONE_TEXT = 0.62;
// What Rift is throwing away (d), until the program's answer: dimmer, struck.
const GOING_TEXT = 0.45;
// Side by side, the half with no line (a change that only adds, or only
// removes): a quiet gray-green, between the panel's background and the
// theme's raised one.
const EMPTY_HALF = "#121e17";
// What each piece of a line is, in the theme's colors (the file preview's).
const MENU_ICONS = "mods/ram-menu/";
const BOT = "mods/ram/icons/bot.svg", LINK = "mods/ram/icons/link.svg", SEARCH = "mods/ram/icons/search.svg";
const UNDO_ICON = "mods/ram/icons/undo.svg", REDO_ICON = "mods/ram/icons/redo.svg";
const CLASS = t => ({ keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4,
  type: t.ansi3, number: t.ansi1, constant: t.ansi6 });
// A file's letter, as GIT and the main stick color them.
const LETTER = { A: GREEN, D: RED, U: RED, R: CYAN, M: AMBER };

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// GPUI draws every length in whole screen pixels: a length in design px is
// scaled by the zoom, then rounded to the screen's pixels, half toward zero,
// in f32 (gpui's round_to_device_pixel); a line of text is as tall as its
// line height rounded so. How many screen pixels H design px take at zoom Z
// on a screen of scale S (screen pixels a window px):
const f32 = Math.fround;
const devicePx = (h, z, s) => Math.ceil(f32(f32(f32(f32(h) * f32(z)) * f32(s)) - 0.5));
// A text's width as GPUI lays it out, in screen pixels: its words (0.6 em a
// character at size SIZE design px, zoom Z) rounded up to whole window px
// (elements/text.rs), then up to whole screen pixels (taffy.rs); and a
// border's: rounded, but at least one pixel.
const textPx = (text, size, z, s) => Math.ceil(f32(Math.ceil(f32(textW(text, size) * z)) * s));
const strokePx = (h, z, s) => Math.max(1, devicePx(h, z, s));
// A text GPUI reports as W window px wide on a screen of scale S, as wide as
// it laid the text out: GPUI rounds the text's width up to a whole window px
// (elements/text.rs), rounds that up to whole screen pixels (taffy.rs) and
// reports those in window px. On a screen of scale 1 or more exactly one
// whole number of window px rounds up to those screen pixels: that one. With
// the scale not known yet, W itself.
const ownWidth = (w, s) => s >= 1 ? Math.floor(Math.round(w * s) / s + 1e-6) : w;
const minus = n => `\u2212${n}`;
const count = (n, one, many = `${one}s`) => `${commas(n)} ${n === 1 ? one : many}`;
const lastLine = s => String(s ?? "").trim().split("\n").pop() ?? "";
const baseName = p => String(p ?? "").replace(/\/+$/, "").split("/").pop() ?? "";
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const changed = l => Boolean(l) && (l.kind === "+" || l.kind === "-");
// A file nothing committed holds yet, which rift discard deletes whole: one
// git doesn't track, or one only meant to be added (git add -N: the scan says
// A, not staged; F2) rather than added for real (staged).
const isNew = f => Boolean(f) && (f.untracked === true || (f.status === "A" && f.staged !== true));
// Whether an undo record (u's or U's) can be done: Rift kept what each of its
// parts needs (a snapshot, a patch).
const canUndo = u => u.parts.length > 0 && u.parts.every(x => x.undo);
// What file FK shows as change A left it: A's own result, or, for an undo
// or a redo that put back a snapshot at once, the change that snapshot was
// of, or the token that stands for it (act.leftAs; Rift.undo()).
const leftBy = (a, fk) => a?.leftAs?.get(fk) ?? a;
// The click that adds one more to the marks: \u2318 on a Mac; ctrl elsewhere,
// where Super-click is the window manager's (clickLine() takes either).
const addClick = () => window()?.platform === "macos" ? "\u2318-click" : "Ctrl-click";

// ---------------------------------------------------------------- Rift's folder in /tmp

// The scripts Rift writes its files with, here or on another machine. Its
// folder is in $TMPDIR (macOS gives each user one), else in /tmp under a name
// with the user's id, readable by nobody else; a link, or someone else's
// folder, is refused.
const DIR_SH = [
  'if [ -n "${TMPDIR:-}" ]; then d="${TMPDIR%/}/rift-out"; else d="/tmp/rift-out-$(id -u)"; fi',
  '[ -L "$d" ] && { echo "$d is a link: Rift won\'t write there" >&2; exit 1; }',
  'mkdir -p "$d" || exit 1',
  '[ -d "$d" ] && [ -O "$d" ] || { echo "$d isn\'t a folder of yours: Rift won\'t write there" >&2; exit 1; }',
  'chmod 700 "$d" || exit 1',
  'printf %s "$d"'].join("\n");
// Every file Rift writes reaches its place whole: its text goes into a temp
// beside it first (T, a name of its own in Rift's folder: tempIn()), and
// the temp takes the file's name in one step, so whatever reads the file
// meanwhile finds it whole or not at all. For this computer's files the
// text never goes on a command line (on Linux anyone can read those): Herdr
// writes T (writeTextFile; a text over 1 MiB in parts, joined by the
// script), and the scripts only see paths. Another machine's can only get
// it as arguments (of Herdr's hc here, and of sh there): T is filled there
// with pieces of the text, one command at a time (MORE_SH, then the file's
// own script with the last piece). Each script starts with FILL:
//   $1 T; $2 how the rest fills it: "new" pieces of the text, into T made
//   new (never over a file that's there), "more" pieces added to it,
//   "parts" the files holding the rest of the text (each removed once it's
//   in), "" nothing (T holds it all); $3 $4 the script's own.
// T's folder must still be Rift's own (not a link, the user's, nobody
// else's to read: as DIR_SH left it), else the temp goes. A temp that can't
// be filled is removed, as are those parts.
const FILL = [
  't=$1 how=$2 a=$3 b=$4',
  'shift 4',
  'f=${t%/*}',
  'if [ -L "$f" ] || [ ! -d "$f" ] || [ ! -O "$f" ]; then rm -f -- "$t"; [ "$how" = parts ] && rm -f -- "$@"; exit 1; fi',
  'chmod 700 "$f" || exit 1',
  'if [ "$how" = new ]; then ( set -C; : > "$t" ) 2>/dev/null || exit 1; fi',
  'if [ ! -f "$t" ] || [ -L "$t" ]; then exit 1; fi',
  'for x do',
  '  if [ "$how" = parts ]; then cat -- "$x" >> "$t" && rm -f -- "$x"; else printf %s "$x" >> "$t"; fi || { rm -f -- "$t"; [ "$how" = parts ] && rm -f -- "$@"; exit 1; }',
  'done'];
export const MORE_SH = FILL.join("\n");
// A file named after what's in it ($3 the folder, $4 the name), so a file of
// that name already there is the same text, unless something changed it
// since (an agent answering in the file itself): then it is kept, and this
// text gets the name with -2 (-3...) on it. A file of Rift's is never
// written over: the temp takes a name only while it's free (a link, ln,
// refuses one that appeared meanwhile).
export const PUT_SH = [...FILL,
  'd=$a',
  'name=$b',
  'stem=${name%.*}',
  'ext=""',
  '[ "$stem" != "$name" ] && ext=".${name##*.}"',
  'p="$d/$name"',
  'n=1',
  'while :; do',
  '  if [ -e "$p" ] || [ -L "$p" ]; then',
  '    [ -f "$p" ] && [ ! -L "$p" ] && [ "$(cat -- "$p"; printf x)" = "$(cat -- "$t"; printf x)" ] && { rm -f -- "$t"; printf %s "$p"; exit 0; }',
  '    n=$((n + 1)); p="$d/$stem-$n$ext"',
  '  elif ln -- "$t" "$p" 2>/dev/null; then rm -f -- "$t"; printf %s "$p"; exit 0',
  '  elif [ ! -e "$p" ] && [ ! -L "$p" ]; then rm -f -- "$t"; echo "can\'t write $p" >&2; exit 1',
  '  fi',
  'done'].join("\n");
// The file a drag of lines carries is one of its own, made new for each
// drag and never one there already, even with the same text: the drag hands
// it to an agent, and Rift writes it again while the drag is held (⇧ says
// what's in it), so it can't be a file handed out before. The name is taken
// when it's free (never over a file that appeared meanwhile), else the next
// one: -2, -3...
export const NEW_SH = [...FILL,
  'd=$a',
  'name=$b',
  'stem=${name%.*}',
  'ext=""',
  '[ "$stem" != "$name" ] && ext=".${name##*.}"',
  'p="$d/$name"',
  'n=1',
  'while :; do',
  '  if [ ! -e "$p" ] && [ ! -L "$p" ]; then',
  '    ln -- "$t" "$p" 2>/dev/null && { rm -f -- "$t"; printf %s "$p"; exit 0; }',
  '    [ -e "$p" ] || [ -L "$p" ] || { rm -f -- "$t"; echo "can\'t write $p" >&2; exit 1; }',
  '  fi',
  '  n=$((n + 1)); p="$d/$stem-$n$ext"',
  'done'].join("\n");
// That file ($3) written again while its drag is held, when Herdr can't do
// it (another machine's, or over 1 MiB): the temp moved over it in one step
// (over a link, not through it).
export const SWAP_SH = [...FILL,
  'mv -f -- "$t" "$a" && printf %s "$a" || { rm -f -- "$t"; exit 1; }'].join("\n");

async function shRun(script, args, machine) {
  try { return await exec("sh", ["-c", script, "sh", ...args], { on: machine ?? null, timeout: 20000 }); }
  catch (e) { return { code: -1, stdout: "", stderr: errorWords(e) }; }
}
// Rift's folder on MACHINE: { dir }, or { error }.
export async function outDir(machine) {
  const r = await shRun(DIR_SH, [], machine);
  return r?.code === 0 ? { dir: r.stdout.trim() } : { error: r?.stderr?.trim() || "can't make a folder in /tmp" };
}
// TEXT into DIR/NAME on MACHINE: { path }, or { error } ({ big } when it's
// too much to send at once).
export async function writeOut(dir, name, text, machine) {
  if (text.length > MAX_OUT) return { error: "that's too much to send at once", big: true };
  const r = await put(PUT_SH, dir, dir, name, text, machine);
  return r?.code === 0 && r.stdout ? { path: r.stdout } : { error: r?.stderr?.trim() || `can't write ${dir}/${name}` };
}
// TEXT into a new file DIR/NAME (or NAME-2...) on MACHINE (NEW_SH): { path }, or { error }.
export async function writeNew(dir, name, text, machine) {
  if (text.length > MAX_OUT) return { error: "that's too much to send at once", big: true };
  const r = await put(NEW_SH, dir, dir, name, text, machine);
  return r?.code === 0 && r.stdout ? { path: r.stdout } : { error: r?.stderr?.trim() || `can't write ${dir}/${name}` };
}
// A temp's name in DIR (Rift's folder there) that no other write has.
let temps = 0;
const tempIn = dir => `${dir}/.rift-${Date.now().toString(36)}-${(++temps).toString(36)}-${Math.random().toString(36).slice(2, 10)}.part`;
// TEXT put in its place by SCRIPT (PUT_SH, NEW_SH, SWAP_SH; A and B its own
// arguments), through a temp in DIR: on this computer Herdr writes the temp
// (in parts of at most WRITE_MAX), on another (MACHINE) it's sent in pieces
// of at most PIECE, one command after another. The script's answer, or
// { code: 1, stderr } when the temp couldn't be written. (Another
// machine's first command starts as it's called.)
async function put(script, dir, a, b, text, machine) {
  const t = tempIn(dir);
  if (machine) {
    const pieces = piecesOf(text, PIECE);
    for (let i = 0; i < pieces.length - 1; i++) {
      const r = await shRun(MORE_SH, [t, i ? "more" : "new", "", "", pieces[i]], machine);
      if (r?.code !== 0) { await shRun('rm -f -- "$1"', [t], machine); return r; }
    }
    return shRun(script, [t, pieces.length > 1 ? "more" : "new", a, b, pieces.at(-1)], machine);
  }
  // (Herdr makes a folder that isn't there, as any folder: Rift's own gone
  // since DIR_SH made it is said instead, and made again before the next
  // write, private: Rift.write().)
  const there = await readTextFile(dir).then(() => false, e => /not a regular file/i.test(String(e?.message ?? e)));
  if (!there) return { code: 1, stdout: "", stderr: `${dir} isn't there any more` };
  const parts = piecesOf(text, WRITE_MAX), files = parts.map((_p, i) => i ? `${t}.${i}` : t);
  try {
    for (let i = 0; i < parts.length; i++) await writeTextFile(files[i], parts[i], null);
  } catch (e) {
    await shRun('rm -f -- "$@"', files, null);
    return { code: 1, stdout: "", stderr: errorWords(e) };
  }
  return shRun(script, [t, parts.length > 1 ? "parts" : "", a, b, ...files.slice(1)], null);
}
// TEXT cut into pieces of at most MAX bytes of UTF-8, between characters
// (never inside one, nor between a pair of surrogates): at least one piece
// ("" for nothing).
function piecesOf(text, max) {
  const s = String(text ?? "");
  if (s.length * 3 <= max) return [s];
  const out = [];
  if (!/[^\x00-\x7f]/.test(s)) {
    for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max));
    return out;
  }
  let from = 0, bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const pair = c >= 0xd800 && c < 0xdc00 && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00;
    const n = c < 0x80 ? 1 : c < 0x800 ? 2 : pair ? 4 : 3;
    if (bytes + n > max && i > from) { out.push(s.slice(from, i)); from = i; bytes = 0; }
    bytes += n;
    if (pair) i++;
  }
  out.push(s.slice(from));
  return out;
}
// Whether TEXT is over MAX bytes of UTF-8.
const overBytes = (text, max) => text.length > max || piecesOf(text, max).length > 1;

export class Rift {
  // VIEW: the side column's copy (its size, its gitInfo, its keyboard and
  // its drags). H: main.js's level().
  constructor(view, h) {
    this.view = view;
    this.level = h.level;
    this.roots = [];          // what `rift scan` said, per folder
    this.spaces = [];         // those folders grouped by space, for the tree
    this.opened = new Map();  // each open diff (a file's, or a place's lines), by its row's id
    this.serial = 0;          // each open diff's own number, in its rows' ids
    this.rows = [];           // every row drawn, in order
    this.listed = new Set();  // every changed file's row id the scan has (the filter may hide some)
    this.away = new Map();    // the diffs that closed when their space went from Rift, to open again when it's back: row id -> its lookFor (findLanded())
    this.top = 0;             // the first row shown
    this.fits = 10;
    this.at = 0;              // the row the keyboard is on
    this.marks = new Set();   // row ids: lines of open diffs, and files
    this.visual = null;       // { from, mode } while v or V is on
    this.fold = new Set();    // spaces folded shut
    this.chord = null;        // the first key of a two-key command
    this.wheel = 0;
    this.shown = false;
    this.loading = false;
    this.loadedAt = 0;
    this.seq = 0;
    this.error = null;        // what went wrong, for the line at the bottom
    this.note = null;         // a short notice, with a time it goes
    this.bins = {};           // where the rift program is, per machine
    this.missing = new Set(); // machines without it
    this.lastReq = Number(shared(RIFT_DO)?.at) || 0;
    this.pending = null;      // code waiting to go in (pasteCode)
    this.waiting = null;      // a file to open as soon as it's known (openPath)
    this.scanned = new Set(); // the spaces the scan the list shows covered
    this.views = new Map();   // each view's own open diffs and cursor (setSource), by viewKey()
    this.comeBack = null;     // the view being come back to, until its scan lands
    this.change = null;       // a whole change waiting: { files, patch, ticked }
    this.spots = null;        // places to look at: { what, items: [{ root, path, lines, at, state, note }] }
    this.undos = [];          // Rift's own changes, newest last, for u
    this.redos = [];          // what u put back, newest last, for U (a new change forgets them)
    this.undoMeta = new WeakMap(); // each of those -> the change it undoes (or does again), and how its files looked before it
    this.patches = {};        // each file's own diff, once read
    this.out = null;          // the files a pick goes out in: { path (the JSON's), codePath, dragPath (what a drag of lines carries) }
    this.tmp = {};            // Rift's folder under /tmp, per machine
    this.writing = null;
    this.reading = false;
    this.press = null;        // a press on a row a drag would leave with: { x, y, out, path } (pressRow())
    this.dragging = null;     // a drag out of Rift, while it's held: { path, lines, json, code, shift, ... } (watchDrag())
    this.drags = new Map();   // each pick's file for a drag of lines, by what's in it, until a drag lets it go
    this.want = null;         // a reload asked for while one was running
    this.room = 200;          // the list's height, for keeping the cursor on screen
    this.width = 390;
    this.srcSeen = null;      // the source the list was last read for
    this.who = new Map();     // "machine\0top\0path" (fkOf) -> every agent that changed it while it's changed: name -> when
    this.last = new Map();    // "machine\0top\0path" -> what the last read said about it, to see what's new
    this.working = new Map(); // space -> agent name -> when it was last seen working there
    this.mine = new Map();    // "machine\0top\0path" -> { from, at }: changes Rift itself just made
    this.asking = null;       // a question waiting for its answer (a change about to be thrown away)
    this.typed = null;        // what a line typed just kept (find, filter): the Esc right after takes it off
    this.typing = null;       // the line being typed in the footer: { kind: "find" | "filter", state, back, origin }
    this.find = null;         // what / or ? looks for in the changes: { text, back }
    this.filter = "";         // f (find a file): only the files whose path has these letters, in order
    this.grepped = null;      // what the program found of the find in the files not read: { text, view, roots, byFile, cuts, more, failed (machine -> why: grepFailure()), at, none (read on the way, none in them) }
    this.grepping = null;     // the search the program is doing (one at a time): { text, view, roots }
    this.findGo = null;       // n, N or Enter, waiting for the program's search ({ at, from, back, here, start }) or a file's read ({ into, back, start })
    this.hitsMemo = new WeakMap(); // an open diff as read -> how many of its lines have the find: { text, n }
    this.totals = null;       // the find's count over every file listed, kept while what it's made from is the same
    this.moving = null;       // the waiting code dragged to another line: { over, land }
    this.clip = null;         // the clipboard dragged in from the strip: { over, land }
    this.clipWhat = null;     // what's on the clipboard, read once a drag of it: { at, kind (clipKind()), name }
    this.pointer = null;      // where the pointer is in the window, and Rift's bottom edge (for menus)
    this.bottom = null;
    this.origin = null;       // Rift's top left corner in the window (the links menu opens under its button)
    this.topW = null;         // RIFT's and the compare box's widths as drawn (noteTop(): the links menu's place)
    this.loadFrom = 0;        // when the scan the list shows was started
    this.outId = null;        // the pick the drag files were last worked out for
    this.outFail = null;      // a pick whose files couldn't all be written: { id, at, wait } (tried again after wait)
    this.outShown = null;     // those files, when they are the pick's as it is now
    this.scale = null;        // the screen's scale (screen pixels a window px), once measured (measureScale())
    this.probeW = null;       // the advance probe's width as GPUI reports it (window px), once measured (measureAdvance())
    this.adv = null;          // a character's width in the diff's font, in window px, once measured (measureAdvance())
    this.textRun = null;      // how GPUI lays out a run of that font's characters (widths.js), once measured
    this.ui = this.look();    // the theme, zoom and font as of this render: read once a render (look()), not once a row
    this.laid = new WeakMap(); // each row's line in pieces and wrapped (laidOut()), kept with the row
    // Rift's own changes show at once and the program's answer confirms
    // them (or puts them back): every change of Rift's (when it's asked for
    // and when it's answered) and every read (when it starts) takes the next
    // number on one clock, so a read's answer is used for a file only when
    // no change of Rift's to that file is newer than the read.
    this.clock = 0;
    this.acts = [];           // Rift's own changes not read back yet (sent, or waiting their turn), in the order asked
    this.queue = [];          // those not sent yet: one goes to the program at a time
    this.running = null;      // the one the program is doing
    this.owner = new Map();   // "machine\0top\0path" -> the change of Rift's a file shows now (u's snapshot fits while it does)
    this.raw = new WeakMap(); // a diff, a root or a file entry as read -> its JSON: a read that says the same keeps the old one
    this.gitBy = new Map();   // each folder's git as last seen: { mark, logN }
    this.logSeen = new Map(); // each repo's watch log, as far as Rift has read again for it
    this.incoming = null;     // a change, a message or text pasted, on its way to the program: { what }
    // Nothing is open in a copy that just started (Herdr restarted, RAM
    // reloaded): what the main stick lights from before goes.
    if (shared(RIFT_OPEN)) setShared(RIFT_OPEN, null);
  }

  // The theme's colours, the zoom and the diff's font family, as Herdr has
  // them now: one read each per render (render() keeps them in this.ui),
  // since each one builds its object anew (R4: hundreds a draw before).
  look() {
    const s = settings(), t = theme();
    return { t, z: Number(s?.zoom) || 1, font: s?.font_family ?? "JetBrains Mono", kinds: Object.values(CLASS(t)).join("\u0000") };
  }

  // What Rift compares now: { kind, back } (back: how many commits before
  // HEAD, for a commit's own change).
  source() {
    const s = shared(RIFT_SOURCE);
    const kind = SOURCES.includes(s?.kind) ? s.kind : "diff";
    return { kind, back: kind === "show" ? Math.max(0, Number(s?.back) || 0) : 0 };
  }
  sourceArgs(src = this.source()) {
    return src.kind === "todo" || src.kind === "staged" ? ["--source", src.kind]
      : src.kind === "show" ? ["--source", "show", "--rev", src.back ? `HEAD~${src.back}` : "HEAD"] : [];
  }
  // The source a root was read with (every root is read with the same one).
  srcArgsOf(r) { return this.sourceArgs(r?.src ?? this.source()); }
  // b (and H, L in show): what Rift compares. Each view (diff, todo, staged,
  // and show for each commit) keeps the diffs it had open and the row the
  // cursor was on: coming back to it, the ones still there open again and
  // the cursor goes back. The marks go.
  setSource(next, cx) {
    if (this.held(cx)) return false;
    const was = viewKey(this.source());
    // (A view left before its scan landed keeps what it was keeping.)
    const keep = this.comeBack?.view === was ? this.comeBack : !this.spaces.length ? null
      : { view: was, open: [...this.opened.values()].filter(e => e.kind === "file"), at: this.atId, top: this.top, commits: this.commitsShown(),
        spaces: this.spaces, roots: this.roots };
    if (keep) this.keepView(keep);
    // Each repository's HEAD as the list knows it now (a commit's view comes
    // back at once only for the same commits).
    const heads = new Map(this.roots.map(r => [rootKeyOf(r), r.repo?.head ?? null]));
    this.restored = null;
    setShared(RIFT_SOURCE, next);
    this.closeAll(cx);
    // A scan under way (or asked for) is the view before's: dropped, so it
    // doesn't land as this view's list; this view reads its own.
    if (this.loading) { this.seq++; this.loading = false; }
    this.want = null;
    this.wantKeep = null;
    this.marks = new Set();
    const kept = this.views.get(viewKey(this.source())) ?? null;
    if (kept?.spaces?.length && this.keptFits(kept, heads)) {
      // The view comes back at once as it was left (its list, its open
      // diffs as they were, its cursor), then it's read again; a commit's
      // view whose scan then names other commits (one was made meanwhile)
      // closes what it brought back (load(): restored).
      this.comeBack = null;
      this.restored = { view: viewKey(this.source()), commits: kept.commits, keys: kept.open.map(e => e.key) };
      this.spaces = kept.spaces;
      this.roots = kept.roots;
      for (const e of kept.open) if (!this.opened.has(e.key)) this.opened.set(e.key, e);
      this.shareOpen();
      this.build();
      if (kept.at) this.atId = kept.at;
      if (typeof kept.top === "number") this.top = kept.top;
      this.settle(cx);
      this.keepTop();
      this.showRow(this.at);
      this.load(cx, "source");
      // (Each open diff shows as the view left it until its read since
      // lands: its line numbers may be old by then, so m and d on its lines
      // wait for that read: asLeft.)
      for (const e of kept.open) if (this.opened.get(e.key) === e) { e.asLeft = true; this.loadEntry(e, cx); }
    } else {
      // Nothing kept that fits: the list says it's reading (not the view
      // before's files under this view's name) until the scan lands.
      this.comeBack = kept;
      this.spaces = [];
      this.roots = [];
      this.load(cx, "source");
    }
    cx?.notify?.();
    return true;
  }
  // Whether view KEPT (keepView()) still fits what's shown: the same spaces
  // with the same folders; for a commit's view, every repository's HEAD as
  // the list knew it as the view changed (HEADS) still where it was then
  // (HEAD~2 names another commit once one is made).
  keptFits(kept, heads) {
    const now = this.places();
    if (now.length !== kept.spaces.length) return false;
    for (const x of kept.spaces) {
      const p = now.find(y => y.s.id === x.s.id);
      if (!p || (p.machine ?? null) !== (x.machine ?? null) || !sameList(p.folders, x.folders)) return false;
    }
    if (!kept.view.startsWith("show")) return true;
    return kept.roots.every(r => !r.repo || (heads.has(rootKeyOf(r)) && heads.get(rootKeyOf(r)) === r.repo.head));
  }
  // A view's own diffs and cursor, kept for when you come back to it (the
  // latest VIEWS views).
  keepView(kept) {
    this.views.delete(kept.view);
    this.views.set(kept.view, kept);
    while (this.views.size > VIEWS) this.views.delete(this.views.keys().next().value);
  }
  // The commits the list shows, as one string (each repository's), for a
  // show view's memory: a commit before the last is another one once a
  // commit is made, so what was kept comes back only for the same commits
  // (R6). The other views compare with the files as they are: nothing to match.
  commitsShown() {
    if (this.source().kind !== "show") return "";
    return this.roots.map(r => `${r.root}\u0000${r.commit?.id ?? ""}`).join("\n");
  }
  // Back in a view, its scan landed: the diffs it had open that are still in
  // the list open again (shown as they were until they're read again), and
  // the cursor goes back to its row, scrolled into view (R3). A show view's
  // memory is for its commits: other ones now, and it goes.
  bringBack(cx) {
    const kept = this.comeBack;
    this.comeBack = null;
    if (kept.commits !== this.commitsShown()) return;
    this.build();
    for (const e of kept.open) {
      if (this.opened.has(e.key) || !this.listed.has(e.key)) continue;
      this.opened.set(e.key, e);
      e.asLeft = true;
      this.loadEntry(e, cx);
    }
    this.shareOpen();
    if (kept.at) this.atId = kept.at;
    if (typeof kept.top === "number") this.top = kept.top;
  }
  // Whether the commit SRC shows is the first of every repository shown:
  // the scan read for it says none of their commits has a parent, a
  // repository with no commit that far back (no_commit, fewer commits than
  // the others; or none at all) counting as past its first (R2).
  atFirst(src) {
    const known = this.rootsFor(src).filter(r => r.commit || r.error?.code === "no_commit");
    return known.length > 0 && known.every(r => !r.commit || r.commit.parent === null);
  }
  // Whether any repository has a commit at all where SRC looks.
  anyCommit(src) { return this.rootsFor(src).some(r => r.commit); }
  // The roots the list has from the scan read for SRC (none while that scan
  // hasn't landed: the list still shows the view before).
  rootsFor(src) {
    const key = JSON.stringify(src);
    return this.spaces.flatMap(p => p.roots).filter(r => JSON.stringify(r.src) === key);
  }

  // ---------------------------------------------------------------- the program

  // Where `rift` is on MACHINE: on PATH, else (here) in ~/.local/bin, where
  // RAM's install links it, or ~/.cargo/bin, where cargo install puts it (a
  // Mac app's PATH has neither). Asked once per machine.
  async bin(machine, cx) {
    const key = machine ?? "";
    if (this.bins[key]) return this.bins[key];
    const tries = machine ? ["rift"] : ["rift", `${home()}/.local/bin/rift`, `${home()}/.cargo/bin/rift`];
    for (const cand of tries) {
      try {
        const r = await exec(cand, ["version"], { on: machine ?? null, timeout: 20000 });
        if (r.code === 0) { this.bins[key] = cand; this.missing.delete(key); return cand; }
      } catch (_) { /* the next place */ }
    }
    if (!this.missing.has(key)) {
      this.missing.add(key);
      this.error = { code: "no_rift", message: `rift isn't installed on ${machine ?? "this machine"}`,
        help: "cargo install --git https://github.com/officialparacite/rift (Rust's cargo), then link ~/.cargo/bin/rift into ~/.local/bin" };
      cx?.notify?.();
    }
    return null;
  }

  // One run of the program. Its answer is JSON, and so is its refusal.
  async ask(machine, args, cx) { return (await this.askRaw(machine, args, cx)).out; }
  // The same, with the answer as the program wrote it (RAW): a read that
  // says exactly what the last one said changes nothing on screen. What
  // went wrong goes on the line at the bottom, and comes back as WHY; OWN:
  // only as WHY, for the caller to say (the find says its search's own).
  async askRaw(machine, args, cx, own = false) {
    const bin = await this.bin(machine ?? null, cx);
    if (!bin) return { out: null, raw: null, why: { code: "no_rift", message: `rift isn't installed on ${machine ?? "this machine"}` } };
    const fail = why => { if (!own) this.error = why; return { out: null, raw: null, why }; };
    let r = null;
    try { r = await exec(bin, [...args, "--json"], { on: machine ?? null, timeout: SCAN_MS }); }
    catch (e) { return fail({ code: "exec", message: errorWords(e) }); }
    let out = null;
    try { out = JSON.parse(r.stdout || "null"); } catch (_) { out = null; }
    if (out?.kind === "error") return fail(this.said(out, machine));
    if (!out) return fail({ code: "exec", message: lastLine(r.stderr) || `rift exited ${r.code}` });
    // A machine whose git was too old answers again: what was said of it goes.
    if (this.error?.code === "old_git" && (this.error.machine ?? null) === (machine ?? null)) this.error = null;
    return { out, raw: r.stdout };
  }
  // A refusal of the program's, as Rift says it. A machine's git too old for
  // rift (code old_git: "rift needs git 2.17 or newer; this machine has git
  // 2.16.2") names that machine, as a machine without rift is named (no_rift),
  // and stays said until that machine's git answers (a newer one put in):
  // keys don't clear it, and nothing asks again but the usual reads.
  said(e, machine) {
    if (e.code !== "old_git") return e;
    const message = machine ? String(e.message ?? "").replace(/\bthis machine\b/, machine) : String(e.message ?? "");
    return { ...e, message: message.includes(machine ?? "this machine") ? message : `${machine}: ${message}`, machine: machine ?? null };
  }

  // ---------------------------------------------------------------- reading

  // The space whose tab the SP view shows (SP's), else the one on screen.
  here() { return spPlace()?.space ?? spaces().find(s => s.active)?.id ?? null; }
  // The spaces Rift shows: that one, then the ones linked to it (@), each once.
  shownSpaces() {
    const all = spaces(), here = this.here();
    if (!here) return [];
    const links = (shared(RIFT_LINKS) ?? {})[here] ?? [];
    // Code waiting on a file keeps that file's space here until Enter or
    // Esc, wherever the SP view went meanwhile (follow, a tool's tab).
    const key = this.pending?.key ?? "", waitOn = key.startsWith("rf:") ? key.slice(3, key.indexOf("\u0000")) : null;
    const ids = [here, ...links.filter(id => id !== here), ...(waitOn ? [waitOn] : [])];
    return [...new Set(ids)].map(id => all.find(s => s.id === id)).filter(Boolean);
  }
  // Every folder a space has a terminal in, grouped by space: the same
  // folders GIT and the main stick use (git.js folders()), so Rift covers a
  // space whose tabs are in different projects.
  placesOf(list) {
    const git = this.view.gitInfo, ps = panes(), all = spaces();
    return list.map(s => ({
      s,
      // Its address, as the main stick's: its place among the spaces (found
      // by id: each spaces() call answers new objects).
      i: all.findIndex(x => x.id === s.id) + 1,
      machine: s.machine ?? null,
      folders: (git ? git.folders(s, ps) : [s.folder].filter(Boolean)).filter(Boolean),
    })).filter(x => x.folders.length);
  }
  places() { return this.placesOf(this.shownSpaces()); }

  // One scan per machine (its folders in one run), then grouped by space.
  // KEEP: the files' own diffs read so far stay (a scan for what one change
  // touched: those files' go; else every one, as they may have changed).
  load(cx, why = "", keep = false) {
    if (this.loading) { this.want = why || "again"; this.wantKeep = (this.wantKeep ?? true) && keep; return; }
    const places = this.places();
    const seq = ++this.seq;
    // (This read's number: what it says of a repository is used only if no
    // change of Rift's to it is newer: guarded().)
    const at = ++this.clock;
    const src = this.source();
    const started = Date.now();
    this.srcSeen = JSON.stringify(src);
    this.spacesSeen = places.map(p => p.s.id).join(",");
    this.loading = true;
    // A repository read for the first time is read whole by this scan: its
    // watch's log counts from here (gitPlan()).
    const git = this.view.gitInfo;
    for (const p of places) for (const f of p.folders) {
      const key = JSON.stringify([p.machine, f]), g = git?.git?.[key];
      if (!this.gitBy.has(key)) this.gitBy.set(key, { mark: markOf(g), logN: g?.logN ?? 0 });
      if (g?.repo && !this.logSeen.has(g.repo)) this.logSeen.set(g.repo, git.logged?.(g.repo) ?? 0);
    }
    cx.spawn(async cx => {
      const byMachine = new Map();
      for (const p of places) {
        const key = p.machine ?? "";
        if (!byMachine.has(key)) byMachine.set(key, { machine: p.machine, folders: new Set() });
        for (const f of p.folders) byMachine.get(key).folders.add(f);
      }
      // Nothing to ask (no space with a folder): the task would run to its
      // end inside the render that asked for it, where Herdr refuses a
      // redraw, so it waits for a timer first.
      if (!byMachine.size) await new Promise(res => cx.timer.after(0, () => res()));
      if (seq !== this.seq) return;
      const found = new Map();   // "machine\0folder as Herdr spells it" -> what the scan said
      for (const { machine, folders } of byMachine.values()) {
        const list = [...folders];
        const args = ["scan", ...this.sourceArgs(src)];
        for (const f of list) args.push("--root", f);
        const out = await this.ask(machine, args, cx);
        if (seq !== this.seq) return;
        // Why a folder has no answer: this run's refusal, never an older one.
        const why = out ? null : this.error;
        // Each answer says which folder it is for as it was given (its root
        // is the real path, which can be spelled otherwise: /private/tmp, a
        // link, a name's case on the Mac's disk).
        for (const root of out?.roots ?? []) {
          found.set(`${machine ?? ""}\u0000${root.given ?? root.root}`, { root, machine: machine ?? null });
        }
        // A folder the program never answered for (it died early) still has a row.
        for (const f of list) {
          const key = `${machine ?? ""}\u0000${f}`;
          if (!found.has(key)) found.set(key, { root: { root: f, ok: false, repo: null, files: [],
            add: 0, del: 0, error: why ?? { code: "exec", message: "rift said nothing" } }, machine: machine ?? null });
        }
      }
      if (seq !== this.seq) return;
      // Root by root, what's shown: the one on screen when this one says the
      // same (and each file's entry, when it says the same), so nothing is
      // built again for it; and the one on screen, too, for a repository a
      // change of Rift's is on its way to (that change shows already, and
      // its own read comes after its answer). CHANGED: the files whose entry
      // is new, gone or says something else (staged content too: index).
      const old = new Map(this.roots.map(r => [rootKeyOf(r), r]));
      const srcKey = JSON.stringify(src), changed = new Set(), stale = new Set(), landed = [], chosen = new Map();
      for (const [key, { root, machine }] of found) {
        const was = old.get(key), rk = rkOf(machine, topOf(root));
        landed.push(`s:${rk}`);
        const same = was && JSON.stringify(was.src) === srcKey;
        chosen.set(key, same && this.guarded(rk, null, at) ? was : this.rootAs(same ? was : null, root, machine, src, changed, stale));
      }
      const roots = [...chosen.values()];
      if (!sameList(this.roots, roots)) this.roots = roots;
      if (!keep) this.patches = {};
      else for (const k of Object.keys(this.patches)) if (changed.has(k.slice(k.indexOf("\u0001") + 1))) delete this.patches[k];
      for (const fk of changed) this.readChanged("s", fk, at);
      const spaces = places.map(p => {
        const seen = new Set();
        const list = [];
        for (const f of p.folders) {
          const got = chosen.get(`${p.machine ?? ""}\u0000${f}`);
          // Two folders of one repository are one row.
          const id = got?.repo?.top ?? got?.root ?? f;
          if (!got || seen.has(id)) continue;
          seen.add(id);
          list.push(got);
        }
        const was = this.spaces.find(x => x.s.id === p.s.id);
        return was && was.i === p.i && was.machine === p.machine && sameList(was.folders, p.folders) && sameList(was.roots, list)
          ? was : { ...p, roots: list };
      }).filter(x => x.roots.length);
      if (!sameList(this.spaces, spaces)) this.spaces = spaces;
      this.scanned = new Set(places.map(p => p.s.id));
      this.loading = false;
      this.loadedAt = Date.now();
      this.loadFrom = started;
      if (this.error?.code === "exec" && this.roots.some(r => r.ok)) this.error = null;
      // Back in a view whose scan this is: its diffs and cursor come back.
      const back = this.comeBack?.view === viewKey(src);
      if (back) this.bringBack(cx);
      this.settle(cx);
      // (The cursor's row on screen, where the view left it: R3.)
      if (back) { this.keepTop(); this.showRow(this.at); }
      // A view brought back at once (setSource()) whose commits aren't the
      // ones it showed: what it brought back was another commit's.
      const was = this.restored;
      if (was && was.view === viewKey(src)) {
        this.restored = null;
        if (was.commits !== this.commitsShown()) { for (const k of was.keys) this.closeEntry(k, cx); this.settle(cx); }
      }
      // An open diff whose file's entry says something else now than the
      // last read of it said (another tool staged some of it: its index; a
      // count moved) is read again, unless it's being read since this scan
      // began.
      for (const e of this.opened.values()) if (stale.has(this.entryFk(e)) && (e.readAt ?? 0) < at && !e.loading) this.loadEntry(e, cx);
      this.landed(landed, at, cx);
      const again = this.want, keepAgain = this.wantKeep ?? false;
      this.want = null;
      this.wantKeep = null;
      if (again) this.load(cx, again, keepAgain);
      cx.notify();
    });
  }
  // ROOT, as one scan said it, as the object to show (MACHINE: where it was
  // read, SRC: what with): WAS (the one on screen) when ROOT says exactly
  // what WAS said, else a new one, whose files are WAS's where an entry says
  // the same; CHANGED gets each file that's new, gone or other, and STALE
  // each of those whose entry on screen came from a read (one a change of
  // Rift's made is that change's to read back).
  rootAs(was, root, machine, src, changed, stale) {
    const text = JSON.stringify(root);
    if (was && this.raw.get(was) === text) return was;
    const top = topOf(root), prev = new Map();
    for (const f of was?.files ?? []) { if (!prev.has(f.path)) prev.set(f.path, []); prev.get(f.path).push(f); }
    const files = (root.files ?? []).map(f => {
      const t = JSON.stringify(f), same = (prev.get(f.path) ?? []).findIndex(p => this.raw.get(p) === t);
      if (same >= 0) return prev.get(f.path).splice(same, 1)[0];
      this.raw.set(f, t);
      const fk = fkOf(machine, top, f.path);
      changed.add(fk);
      if ((prev.get(f.path) ?? []).some(p => this.raw.has(p))) stale.add(fk);
      return f;
    });
    for (const [path, left] of prev) if (left.length) changed.add(fkOf(machine, topOf(was), path));
    const shown = { ...root, machine, src, files };
    this.raw.set(shown, text);
    return shown;
  }

  // ---------------------------------------------------------------- open diffs

  // ROW's diff (a changed file's) or lines (a place's), open under it.
  // Several are open at once, each read on its own.
  openEntry(row, cx) {
    if (this.opened.has(row.id)) return this.opened.get(row.id);
    const e = row.kind === "spot"
      ? { key: row.id, n: ++this.serial, kind: "spot", spot: row.i, root: row.q.root, top: row.q.top ?? row.q.root, path: row.q.path,
        machine: row.q.machine ?? null, show: [...(row.q.at ?? row.q.lines)], marked: false, diff: null, seq: 0 }
      : { key: row.id, n: ++this.serial, kind: "file", space: row.p.s.id, root: row.r.root, top: topOf(row.r), path: row.f.path,
        machine: row.r.machine ?? null, src: this.srcArgsOf(row.r), view: viewKey(row.r.src ?? this.source()), diff: null, seq: 0 };
    this.opened.set(row.id, e);
    this.loadEntry(e, cx);
    this.shareOpen();
    cx?.notify?.();
    return e;
  }
  // One open diff closed. Code waiting on its lines can't wait off the
  // screen: it goes, and says so (a key that would close it is held back
  // instead; this is the file leaving the list, say, when it was committed).
  // (Code already on its way in is the program's now: it just stops showing.)
  closeEntry(key, cx) {
    const e = this.opened.get(key);
    if (!e) return;
    if (this.pending?.key === key) {
      if (!this.pending.going) this.say(`The code waiting for ${baseName(e.path)} went: its diff closed`, cx);
      this.pending = null;
      this.moving = null;
    }
    this.opened.delete(key);
    e.seq++;
    this.dropMarks(e);
    this.shareOpen();
    // (A change of Rift's waiting to read this diff back needs it no more.)
    this.landed([`e:${key}`], Infinity, cx);
    cx?.notify?.();
  }
  closeAll(cx) { this.away.clear(); for (const key of [...this.opened.keys()]) this.closeEntry(key, cx); }
  closeSpots(cx) { for (const [key, e] of [...this.opened]) if (e.kind === "spot") this.closeEntry(key, cx); }
  // The marks on lines of open diff E go (it closed, or its lines changed).
  dropMarks(e) {
    const mine = id => id.startsWith(`rl:${e.n}:`) || id.startsWith(`rp:${e.n}:`);
    if (![...this.marks].some(mine)) return;
    this.marks = new Set([...this.marks].filter(id => !mine(id)));
    this.visual = null;
  }
  // The files open, for the main stick (it lights them).
  shareOpen() {
    const next = [...this.opened.values()].filter(e => e.kind === "file").map(e => ({ root: e.top ?? e.root, path: e.path }));
    const now = shared(RIFT_OPEN);
    if (JSON.stringify(now ?? []) !== JSON.stringify(next)) setShared(RIFT_OPEN, next.length ? next : null);
  }
  // E's diff (or a place's lines), read again. A read that works takes
  // away only a read's own refusal: what a refused review, throw-away or
  // undo said stays until your next key (run()), however often an agent's
  // edits read the diffs again.
  loadEntry(e, cx) {
    const seq = ++e.seq;
    e.again = false;
    // (This read's number: guarded() decides whether what it says is used.)
    const at = e.readAt = ++this.clock;
    e.loading = true;
    cx.spawn(async cx => {
      // A place is the file as it is now, around its lines; a changed file
      // is its diff.
      const args = e.kind === "spot"
        ? ["show", "--root", e.root, "--path", e.path, "--lines", `${e.show[0]}-${e.show[1]}`, "--context", String(SHOW_AROUND)]
        : ["diff", "--root", e.root, "--path", e.path, ...(e.src ?? [])];
      const { out, raw } = await this.askRaw(e.machine, args, cx);
      if (seq !== e.seq || this.opened.get(e.key) !== e) return;
      e.loading = false;
      const fk = this.entryFk(e);
      this.landed([`e:${e.key}`], at, cx);
      // A change of Rift's to this file is on its way, or was answered after
      // this read began: the screen shows that change already, and its own
      // read comes after its answer, so this one says nothing new.
      if (this.guarded(null, fk, at)) { cx.notify(); return; }
      // (A read since its view came back (b) is in: m and d on its lines go
      // by what's read now, not by how the view left it.)
      e.asLeft = false;
      // A diff that can't be read says so, and is read again only when git
      // sees a change (not on every frame).
      e.failed = !out;
      // (A git too old stays said until that machine answers: askRaw().)
      if (!out && this.error && !this.error.read && this.error.code !== "old_git") this.error = { ...this.error, read: true };
      const prev = e.diff;
      // Exactly what the last read said: nothing to show anew.
      const same = Boolean(out && prev && this.raw.get(prev) === raw);
      if (!same) {
        e.diff = out ?? prev;
        if (out) { this.raw.set(out, raw); this.readChanged(`e:${e.key}`, fk, at); }
      }
      // Code that went in through Rift (Enter) stops waiting on its lines as
      // they show in the file.
      if (out && this.pending?.going && this.pending.key === e.key && this.pending.act?.done !== null && this.pending.act.done < at) {
        this.pending = null;
        this.moving = null;
      }
      // Read again with other lines in it (an agent's edit, an undo): the
      // marks were rows of the old diff, so they go rather than land on
      // other code; the code waiting to go in follows its lines.
      if (prev && out && prev.patch !== out.patch) this.dropMarks(e);
      if (out && !same) this.findPending();
      if (out && e.kind === "spot" && !e.marked) this.markSpot(e, out, cx);
      // Its own diff comes with it, so sending that file's change on needs
      // no second look.
      if (out?.patch && e.kind === "file") this.patches[`${e.view}\u0001${fk}`] = out.patch;
      if (out && this.error?.read) this.error = null;
      // Read with other lines in it, the rows under it move: the cursor
      // stays on its own row, not on whatever row is at its old place then
      // (an agent's edit to a file above it): the render that builds the
      // rows finds it by its id (render(): resync).
      if (!same) this.resync = true;
      // A file n or N (or Enter) opened to go into: the cursor goes on to its line.
      if (e.kind === "file") this.findLanded(e, cx);
      cx.notify();
    });
  }
  loadDiffs(cx) { for (const e of this.opened.values()) this.loadEntry(e, cx); }
  // The open diff a row belongs to (a line's, a hunk's), or the one a file
  // or place row shows.
  entryOf(r) { return r?.e ?? (r ? this.opened.get(r.id) ?? null : null); }
  // The file (or place) row a line belongs to.
  ownerOf(r) {
    const e = this.entryOf(r);
    return e ? this.rows.find(x => x.id === e.key) ?? null : null;
  }

  // From the side column's timer (main.js tick(), run as the column draws,
  // as a batch of a repo comes, and when this says): a reload when git saw
  // a change here (or SP went to another space), another machine's folders
  // every few seconds. Only what changed is read again (gitPlan()), and
  // Herdr is read only when something can have changed (moved()): the
  // column drew since (Herdr draws it again when what it read changed:
  // another space shown, a terminal in another folder, an agent's state),
  // RAM's git watch logged a batch, or git.js has another look at a place.
  // When it's due next by the clock: a notice's end, a file clicked in
  // another space giving up on SP, another machine's next read (while the
  // window is active).
  tick(cx) {
    const fresh = this.moved();
    // (Who made a change, put down or forgotten here, after the draw that
    // showed the change: drawn now, while Rift shows, not at the next draw
    // something else asks for.)
    if (fresh && this.watchWho() && this.shown) cx.notify();
    if (!this.shown) return Infinity;
    const now = Date.now();
    let next = Infinity;
    if (this.note) { if (now > this.note.until) { this.note = null; cx.notify(); } else next = this.note.until + 1; }
    // A file clicked in another space, while SP is on its way there: said
    // once SP doesn't get there in time. (Once SP is there, the space's scan
    // landing says what became of it, settle(): nothing to wake for.)
    if (this.waiting?.move) this.applyWaiting(cx);
    const due = (this.waiting?.asked ?? now) + MOVE_MS + 1;
    if (this.waiting?.move && due > now) next = Math.min(next, due);
    const plan = fresh ? this.gitPlan() : null;
    if (fresh) this.gitSeen = this.gitMark();
    // (Read whatever loadedAt says: gitPlan() moved the log on past what the
    // plan names, so a plan dropped is a change never read. Shown again, the
    // first scan may still be on its way: load() then asks for another after
    // it, and the open diffs the plan names are read at once.)
    if (plan) this.reread(plan, cx);
    else if (!this.loading && this.roots.some(r => r.machine) && window()?.active) {
      if (now - this.loadedAt > REMOTE_MS) this.load(cx, "remote");
      else next = Math.min(next, this.loadedAt + REMOTE_MS + 1);
    }
    // The folders shown that aren't repositories (gitPlan()): git init
    // there from anywhere but RAM's GIT dialog or a command ending in that
    // folder's own terminal (another terminal, an agent, another app) makes
    // a git folder nothing tells RAM about (git.js watches repositories
    // only), so each is looked at for one every PLAIN_MS while the window
    // is active (git.js lookForGit(): a file read, no git run). git.js
    // looks at a folder that has one (a look every copy takes), Rift reads
    // the repository it finds whole (gitPlan(): one first seen), and its
    // files from then on (git.js watches it).
    if (this.plain?.length && window()?.active) {
      if (now - (this.plainAt ?? 0) >= PLAIN_MS) { this.plainAt = now; this.view.gitInfo?.lookForGit(this.plain, cx); }
      next = Math.min(next, this.plainAt + PLAIN_MS + 1);
    }
    return next;
  }
  // Whether anything Rift's tick reads can have changed since it last read
  // it: the column drew, RAM's git watch logged a batch (git.logN), or a
  // place's look is another object than when watchWho() last read it.
  moved() {
    const git = this.view.gitInfo, draws = this.view.draws ?? 0, logN = git?.logN ?? 0;
    let moved = !this.looksSeen || draws !== this.drawsSeen || logN !== this.logNSeen;
    if (!moved) for (const [k, g] of this.looksSeen) if (git?.git?.[k] !== g) { moved = true; break; }
    if (moved) { this.drawsSeen = draws; this.logNSeen = logN; }
    return moved;
  }
  // What to read again for what RAM's git watch saw since the last tick:
  // null (nothing), "all" (everything: other spaces show, or other folders
  // of them), or each repository's own, by "machine\0top": { all }
  // (everything of it: HEAD or a branch moved, git's config, the folder
  // itself, a change the watch didn't see, a repository on another machine
  // or one whose work tree can't be watched, both looked at by polling), or
  // { paths } (its index changed, or a fetch: the scan, then the files whose
  // entry says something else; files of its work tree changed: the scan and
  // their open diffs).
  gitPlan() {
    const git = this.view.gitInfo, places = this.places();
    // The spaces shown and each one's folders (a terminal of one gone into
    // another repository, or out of one, is another folder for it), as one
    // string.
    const ids = places.map(p => [p.s.id, p.machine ?? "", ...p.folders].join("\u0000")).join(",");
    // Nothing RAM's git watch says moved since the last look (gitSeen: the
    // whole of what it said then): only the watch's log can say more.
    const seenAll = this.gitSeen !== undefined && this.gitMark() === this.gitSeen;
    let all = !seenAll && this.gitIds !== undefined && ids !== this.gitIds;
    this.gitIds = ids;
    const repos = new Map(), plain = [];
    const want = (rk, what) => {
      const x = repos.get(rk) ?? { all: false, paths: new Set() };
      x.all ||= Boolean(what.all);
      for (const p of what.paths ?? []) x.paths.add(p);
      repos.set(rk, x);
    };
    for (const p of places) {
      for (const f of p.folders) {
        const key = JSON.stringify([p.machine, f]), g = git?.git?.[key];
        const mark = markOf(g);
        const was = this.gitBy.get(key);
        this.gitBy.set(key, { mark, logN: g?.logN ?? 0 });
        const moved = !seenAll && Boolean(was) && was.mark !== mark;
        // (A folder of this computer's git.js found isn't a repository:
        // looked at for a git folder by tick(): git.js lookForGit().)
        if (!g?.top) { if (moved) all = true; if (g === null && !p.machine) plain.push([key, f]); continue; }
        const rk = rkOf(p.machine, g.top);
        // Another machine's repository, or one whose work tree can't be
        // watched (polled): what moved is all Rift knows, as before.
        if (p.machine || git.unwatchable?.has(g.top) || !git.since) {
          const seen = this.logSeen.get(g.repo) ?? 0, log = git.since?.(g.repo, seen);
          if (log && log.last > seen) this.logSeen.set(g.repo, log.last);
          if (moved || (log && log.last > seen)) want(rk, { all: true });
          continue;
        }
        if (!this.logSeen.has(g.repo)) {
          // Known since the last scan began (git.js saw it after: a git
          // init there, or its first look landing later): read whole once,
          // then from its log. (Whatever loadedAt says: a scan on its way
          // began before git.js knew, and it may have read no repository.)
          this.logSeen.set(g.repo, git.logged(g.repo));
          want(rk, { all: true });
          continue;
        }
        const seen = this.logSeen.get(g.repo), log = git.since(g.repo, seen);
        if (log.last > seen) {
          this.logSeen.set(g.repo, log.last);
          if (log.all || log.head) want(rk, { all: true });
          else want(rk, { paths: log.paths });
        }
        // A change git.js saw with no batch of the watch's since its look
        // before (the minute's fallback, a command that ended): the watch
        // missed it, so everything of the repository is read again. Not when
        // a batch logged after that look began says all of it may have
        // changed (a watch started again: a cd out of the repository and
        // back, this copy back after another copy's look began, which it
        // took; round 17 fix4c, the PC's run 4c: Rift read it all twice):
        // Rift read everything for that batch, in a read begun after the
        // look began, so it has whatever the look found.
        if (moved && (g.logN ?? 0) === (was.logN ?? 0) && !git.wholeAfter?.(g.repo, g.logN ?? 0)) want(rk, { all: true });
      }
    }
    this.plain = plain;
    if (all) return "all";
    return repos.size ? repos : null;
  }
  // PLAN (gitPlan()) read again: the scan (it covers every folder shown in
  // one run per machine), and the open diffs each repository's part names;
  // the files whose entry the scan finds changed are read after it (load()).
  // (The scan is asked first: a diff read for the same batch begins after it,
  // so one whose answer is in before the scan's isn't read twice: load().)
  reread(plan, cx) {
    // (Everything: the scan and every open diff; gitPlan() moved each
    // repository's watch log on already.)
    if (plan === "all") {
      this.load(cx, "git");
      this.loadDiffs(cx);
      return;
    }
    // (A repository read wholly: its files' own diffs, kept for sending
    // them on, are read again when next needed.)
    for (const [rk, x] of plan) {
      if (x.all) { for (const k of Object.keys(this.patches)) if (k.slice(k.indexOf("\u0001") + 1).startsWith(`${rk}\u0000`)) delete this.patches[k]; continue; }
      for (const k of Object.keys(this.patches)) {
        const fk = k.slice(k.indexOf("\u0001") + 1);
        if (fk.startsWith(`${rk}\u0000`) && covers(x.paths, fk.slice(rk.length + 1))) delete this.patches[k];
      }
    }
    this.load(cx, "git", true);
    for (const e of this.opened.values()) {
      const x = plan.get(rkOf(e.machine, e.top ?? e.root));
      if (!x || !(x.all || covers(x.paths, e.path))) continue;
      for (const k of Object.keys(this.patches)) if (k.endsWith(`\u0001${this.entryFk(e)}`)) delete this.patches[k];
      this.loadEntry(e, cx);
    }
  }

  // What RAM's own git watch knows about the spaces shown, as one string:
  // when it changes, the repositories changed (or other spaces show), so
  // Rift reads again. It costs nothing, and it is the same signal GIT and
  // the main stick follow. A file's state is both of git's columns (the
  // index's and the work tree's), so a stage or an unstage made elsewhere
  // (a shell, lazygit) changes it though the counts stay the same.
  gitMark() {
    const git = this.view.gitInfo;
    const places = this.places();
    const parts = [places.map(p => p.s.id).join(",")];
    if (!git) return parts[0];
    for (const p of places) {
      for (const f of p.folders) parts.push(markOf(git.git?.[JSON.stringify([p.machine, f])]));
    }
    return parts.join("|");
  }

  // The column shows something else: stop reading, drop the bar's row.
  hide() {
    if (!this.shown) return;
    this.shown = false;
    // A read under way (or asked for) is dropped: shown again, the list is
    // read again, since the change it was for won't be seen twice.
    if (this.loading || this.want) this.loadedAt = 0;
    this.want = null;
    this.seq++;
    // (An open diff being read again is read again when Rift shows again:
    // what it shows may be old by then, a change of Rift's at once say.)
    for (const e of this.opened.values()) { if (e.loading) e.again = true; e.seq++; e.loading = false; }
    this.loading = false;
    // Reads under way are dropped: a change of Rift's that was waiting for
    // them is read back when the list is read again (shown again, or git).
    for (const a of this.acts) if (a.need) a.need.clear();
    this.settleActs(null);
    if (this.typing?.state) {
      try { this.typing.state.release(); } catch (_) { /* gone */ }
      this.typing = null;
    }
    this.dropBar();
  }

  // ---------------------------------------------------------------- rows

  // Every row in order, so the keyboard, the mouse and the drawing all read
  // the same list: each space, its folders' files, and under each file whose
  // diff is open, that diff's own rows. A space with nothing changed is just
  // its row (its git marks say so, as the stack's do).
  // The rows are built again only when something they're made from changed
  // (buildKey()): a cursor move, a mark or a render for a hint keeps them,
  // and with them what was worked out for each (laidOut(): a line's pieces
  // and how it wraps).
  build() {
    const key = this.buildKey(), was = this.builtKey;
    if (was && was.length === key.length && was.every((x, i) => x === key[i])) return this.rows;
    const rows = [], listed = new Set();
    // Something pasted on its way to the program (a change, a message,
    // file:line text): said at the very top, at once, until it's read.
    if (this.incoming) rows.push({ kind: "incoming", id: "ri:head", h: FILE_ROW, what: this.incoming.what });
    // A change waiting to go in comes first: it is what you are deciding on.
    // Then the places a message or a reply pointed at.
    if (this.change) this.changeRows(rows);
    if (this.spots) this.spotRows(rows);
    const fm = this.filter ? fuzzy(this.filter) : null;
    // (The machines whose git too old for rift is said already, in this build.)
    const oldSaid = new Set();
    for (const p of this.spaces) {
      const list = p.roots.map(r => ({ r, files: (r.files ?? []).filter(x => !fm || fm(x.path)) }));
      const files = list.reduce((n, x) => n + (x.r.repo ? x.files.length : 0), 0);
      for (const r of p.roots) for (const f of r.files ?? []) listed.add(`rf:${p.s.id}\u0000${r.root}\u0000${f.path}`);
      rows.push({ kind: "space", id: `rs:${p.s.id}`, h: SPACE_ROW, p, files });
      if (this.fold.has(p.s.id)) continue;
      // A space's repositories; a folder that isn't one has nothing to list
      // (changes get into those through Rift itself).
      const many = p.roots.filter(r => r.repo).length > 1;
      for (const { r, files: shown } of list) {
        if (r.error) {
          // A commit that far back isn't in this repository (it has fewer
          // than the others), or it has no commit yet: said in gray, as a
          // fact, not as a failure (R7). A machine whose git is too old for
          // rift (old_git) is said once, on its first folder in the list;
          // its other folders say only that they weren't read.
          const far = r.error.code === "no_commit", old = r.error.code === "old_git", again = old && oldSaid.has(p.machine ?? "");
          if (old) oldSaid.add(p.machine ?? "");
          const said = far ? (r.src?.back ? "no commit that far back" : "no commit yet")
            : again ? `not read (${p.machine ?? "this machine"}'s git is too old for rift)` : r.error.message;
          rows.push({ kind: "note", id: `re:${p.s.id}:${r.root}`, h: NOTE_ROW, depth: 1, p,
            text: `${baseName(r.root)}: ${said}`, bad: !far,
            tip: `${r.root}: ${said}${r.error.help ? ` \u00b7 ${r.error.help}` : ""}` });
          continue;
        }
        if (!r.repo || (!shown.length && !r.commit)) continue;
        if (many) rows.push({ kind: "repo", id: `rr:${p.s.id}:${r.root}`, h: NOTE_ROW, depth: 1, r, p });
        const depth = many ? 2 : 1;
        // A commit says which one it is.
        if (r.commit) rows.push({ kind: "note", id: `rk:${p.s.id}:${r.root}`, h: NOTE_ROW, depth, p,
          text: `${r.commit.short} ${r.commit.subject} \u00b7 ${r.commit.author}`, commit: r.commit });
        for (const f of shown) {
          const id = `rf:${p.s.id}\u0000${r.root}\u0000${f.path}`, e = this.opened.get(id);
          rows.push({ kind: "file", id, h: FILE_ROW, depth, p, r, f, open: Boolean(e), lit: fm ? fm(f.path) : null });
          if (e) this.diffRows(rows, depth + 1, e);
        }
      }
    }
    // Each row's place by its id (the marked rows are found through it), and
    // how many files the list has (the top row says). All of it at once, the
    // key last: a render Herdr cuts off midway (at 50 ms: a long diff on a
    // busy machine) leaves the rows from before with their own key, so the
    // next build makes these again instead of taking the old rows for them.
    const index = new Map(rows.map((r, i) => [r.id, i]));
    const fileRows = rows.reduce((n, r) => n + (r.kind === "file" ? 1 : 0), 0);
    this.rows = rows;
    this.listed = listed;
    this.index = index;
    this.fileRows = fileRows;
    this.builtKey = key;
    return rows;
  }
  // What the rows are made from, as a list compared one by one with the
  // last build's (a part replaced is a new one; the folded spaces, changed
  // in place, as their names): the scan (each space's folders and their
  // files), each space's name as Herdr says it now (a rename: what / finds
  // in the rows changes), the filter, the folded spaces, side by side, the
  // column's width (a note's words wrap to it), a change waiting (its words,
  // its files and what's ticked), the places waiting (each one's state and
  // note), the code waiting (where it goes), and each open diff (its read,
  // and whether that failed).
  buildKey() {
    const c = this.change, s = this.spots, p = this.pending, all = spaces();
    const key = [this.spaces, this.filter, [...this.fold].join("\u0000"), this.split(), this.view.size.width,
      c, c?.note, c?.notes, c?.files, c?.ticked, c?.off, s, s?.items,
      p, p?.key, p?.lost, p?.mode, p?.at, p?.ranges, p?.lines, p?.lines?.length, this.incoming];
    for (const x of this.spaces) {
      key.push(x.roots, (all.find(y => y.id === x.s.id) ?? x.s).name);
      for (const r of x.roots ?? []) key.push(r, r.files, r.error, r.repo, r.commit);
    }
    for (const q of s?.items ?? []) key.push(q, q.state, q.at, q.note, q.path, q.root);
    for (const [k, e] of this.opened) key.push(k, e, e.diff, e.failed);
    return key;
  }

  // The rows of a change waiting to go in: what it is, what it is for, then
  // each file with its tick box, its own remarks and its diff.
  changeRows(rows) {
    const c = this.change;
    rows.push({ kind: "pendhead", id: "rx:head", h: FILE_ROW, c });
    // What the message said about itself. It is shown and then forgotten:
    // Rift keeps no notes of its own.
    this.saidRows(rows, "rx:note", c.note, 1);
    // A remark on a file the change doesn't touch still shows, at the top.
    const touched = new Set(c.files.map(f => f.path));
    for (const [ni, n] of (c.notes ?? []).entries()) {
      if (!touched.has(n.file)) this.saidRows(rows, `rxo:${ni}`, `${n.file} ${spanWords(n.lines)}: ${n.note}`, 1);
    }
    for (const f of c.files) {
      rows.push({ kind: "pendfile", id: `rx:${f.path}`, h: FILE_ROW, depth: 1, path: f.path, f, c });
      for (const [ni, n] of (c.notes ?? []).entries()) {
        if (n.file === f.path) this.saidRows(rows, `rxn:${f.path}:${ni}`, `${spanWords(n.lines)}: ${n.note}`, 2);
      }
      if (!c.ticked.has(f.path)) continue;
      for (const [hi, h] of (f.hunks ?? []).entries()) {
        rows.push({ kind: "hunk", id: `rxh:${f.path}:${hi}`, h: DIFF_ROW, depth: 2, hunk: h, path: f.path, hi, c });
        if (!this.hunkOn(f.path, hi)) continue;
        for (const [li, line] of h.lines.entries()) {
          rows.push({ kind: "pline", id: `rxl:${f.path}:${hi}:${li}`, h: DIFF_ROW, depth: 2, line });
        }
      }
    }
  }
  // Words a message or a reply said, as rows that wrap to the column's
  // width (a row has one line, so a long note takes several).
  saidRows(rows, id, text, depth, bad = false, e = null) {
    if (!text) return;
    const chars = Math.max(16, Math.floor((this.view.size.width - TREE_X - TREE_STEP * depth - 18 * U) / (6.1 * U)));
    for (const [k, line] of wrapWords(String(text), chars).entries()) {
      rows.push({ kind: "note", id: `${id}:${k}`, h: NOTE_ROW, depth, text: line, said: !bad, bad, first: k === 0, e });
    }
  }

  // Places to look at: what a review's notes point at, or the file:line
  // places a reply names. A row each; an open one's lines
  // come right under it, the place's own lines marked, with its note under
  // them.
  spotRows(rows) {
    const s = this.spots;
    rows.push({ kind: "spothead", id: "rq:head", h: FILE_ROW, s });
    for (const [i, q] of s.items.entries()) {
      const id = `rq:${i}`, e = this.opened.get(id);
      rows.push({ kind: "spot", id, h: FILE_ROW, depth: 1, q, i, open: Boolean(e),
        r: { root: q.root, top: q.top ?? q.root, machine: q.machine ?? null, repo: null }, f: { path: q.path } });
      if (!e) continue;
      if (q.state === "changed") this.saidRows(rows, `rqw:${i}`, "The code here changed since the message was made: these are the lines it named", 2, true, e);
      if (q.state === "twice") this.saidRows(rows, `rqw:${i}`, "That code is in the file twice now: these are the lines the message named", 2, true, e);
      // A place that wasn't found shows its note before the lines.
      if (!q.at) this.saidRows(rows, `rqn:${i}`, q.note, 2, false, e);
      this.diffRows(rows, 2, e);
    }
  }

  // Code waiting to go in, where it would land: the head (what it is, ✓ and
  // ✕) with its first copy, then each copy's lines (over several marked
  // runs, one copy goes over each).
  pendRows(rows, depth, e, ri = 0) {
    const p = this.pending;
    if (ri === 0) rows.push({ kind: "pendhead", id: "rk:head", h: FILE_ROW, depth, p, e });
    p.lines.forEach((text, i) => rows.push({ kind: "pline", id: `rk:${ri}:${i}`, h: DIFF_ROW, depth, e,
      line: { kind: "+", old: null, new: null, text, parts: [{ text, class: null, word: false }] } }));
  }
  // Where the waiting code goes beside LINE of its file: { where, ri } (ri:
  // which run of lines it goes over), or null.
  pendAt(p, line) {
    if (!p || p.lost || !line || line.kind === "-" || typeof line.new !== "number") return null;
    if (p.mode === "replace") {
      const ri = p.ranges.findIndex(x => x.last === line.new);
      return ri >= 0 ? { where: "below", ri } : null;
    }
    return line.new === p.at ? { where: p.mode === "above" ? "above" : "below", ri: 0 } : null;
  }

  // Open diff E's rows: its hunks, each hunk's header and lines, and a line
  // when it was cut short or has nothing to show.
  diffRows(rows, depth, e) {
    const d = e.diff, n = e.n;
    if (!d) {
      rows.push({ kind: "note", id: `rd:${n}:loading`, h: NOTE_ROW, depth, e, bad: Boolean(e.failed),
        text: e.failed ? "Rift couldn't read it: the line at the bottom says why" : "Reading the diff\u2026" });
      return;
    }
    // The code waiting to go in, on this diff's lines. When those lines
    // aren't in it any more it shows at the top, to be seen and dropped.
    const p = this.pending?.key === e.key ? this.pending : null;
    if (p?.lost) this.pendRows(rows, depth, e);
    if (d.file?.binary || (d.binary && !d.hunks.length)) {
      rows.push({ kind: "note", id: `rd:${n}:binary`, h: NOTE_ROW, depth, e, text: "A binary file: nothing to show" });
      return;
    }
    if (!d.hunks.length) {
      rows.push({ kind: "note", id: `rd:${n}:empty`, h: NOTE_ROW, depth, e,
        text: e.kind === "spot" ? "An empty file" : d.file?.status === "R" ? "Moved, with no change inside" : "No change inside" });
      return;
    }
    // A diff too long to send whole says so at the top, where it's seen,
    // not under four thousand rows.
    if (d.truncated) rows.push({ kind: "note", id: `rd:${n}:cut`, h: NOTE_ROW, depth, e,
      text: "Only the first part of this diff: it's very long" });
    const show = e.kind === "spot";
    const split = this.split() && !show;
    const q = show ? this.spots?.items[e.spot] : null;
    for (const [hi, h] of d.hunks.entries()) {
      rows.push({ kind: "hunk", id: `rh:${n}:${hi}`, h: DIFF_ROW, depth, e, hunk: h, show, total: d.lines ?? null, hi });
      // The waiting code goes over, under (or above) its line.
      const beside = (line, push) => {
        const at = this.pendAt(p, line);
        if (at?.where === "above") this.pendRows(rows, depth, e, at.ri);
        push();
        if (at?.where === "below") this.pendRows(rows, depth, e, at.ri);
      };
      if (split) {
        // Side by side, it goes under (or over) the pair whose new side is
        // its line, the width of both.
        for (const [li, pair] of sideBySide(h.lines).entries()) {
          beside(pair[1], () => rows.push({ kind: "pair", id: `rp:${n}:${hi}:${li}`, h: DIFF_ROW, depth, e, hi, pair }));
        }
      } else {
        for (const [li, line] of h.lines.entries()) {
          beside(line, () => rows.push({ kind: "line", id: `rl:${n}:${hi}:${li}`, h: DIFF_ROW, depth, e, hi, li, line }));
          // A place's note goes under its last line, as a review's would.
          if (q?.at && q.note && line.new === q.at[1]) this.saidRows(rows, `rqn:${e.spot}`, q.note, depth, false, e);
        }
      }
    }
  }

  // ---------------------------------------------------------------- what's picked

  // Whether Rift has the keyboard (the column does, and this is what it shows).
  keyboard() { return Boolean(this.view.kbOn?.()); }
  // The row the keyboard is on.
  row() { return this.rows[clamp(this.at, 0, Math.max(0, this.rows.length - 1))] ?? null; }
  // Marked lines of open diffs, in order, as the list drew them.
  markedLines() { return this.markedOf(r => r.kind === "line" || r.kind === "pair"); }
  markedFiles() { return this.markedOf(r => r.kind === "file"); }
  // The marked rows of a kind, in the list's order: found by their ids
  // (build()'s index), not by a look at every row.
  markedOf(kind) {
    const at = [];
    for (const id of this.marks) {
      const i = this.index?.get(id);
      if (i !== undefined && kind(this.rows[i])) at.push(i);
    }
    return at.sort((a, b) => a - b).map(i => this.rows[i]);
  }
  // File rows, each file once: two spaces in one folder list the same
  // files, and a file marked in both is still one file.
  uniqueFiles(rows) {
    const seen = new Set();
    return rows.filter(r => {
      const k = `${r.r.machine ?? ""}\u0000${r.r.root}\u0000${r.f.path}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  wrap() { return shared(RIFT_WRAP) === true; }
  split() { return shared(RIFT_SPLIT) === true && this.view.size.width >= SPLIT_FROM; }

  // ---------------------------------------------------------------- doing things

  // A click or l on a file: its diff opens under it, or closes. Each file's
  // is its own, so opening one leaves the others open.
  openFile(row, cx) {
    if (this.opened.has(row.id)) {
      if (this.pending?.key === row.id && this.held(cx)) return;
      this.closeEntry(row.id, cx);
    } else this.openEntry(row, cx);
    cx?.notify?.();
  }
  // Places to look at, from a message's places or a reply's file:line ones.
  // The first that can be shown opens.
  showSpots(what, items, cx) {
    this.pending = null;
    this.change = null;
    this.closeSpots(cx);
    this.spots = { what, items };
    this.marks = new Set();
    this.at = 0;
    this.top = 0;
    this.atId = "rq:head";
    this.build();
    const first = items.findIndex(q => q.state !== "missing");
    if (first >= 0) this.openSpot(first, cx);
    else cx.notify();
  }
  // Place I's lines, under its row (again: closes them).
  openSpot(i, cx) {
    const q = this.spots?.items[i];
    if (!q) return;
    const id = `rq:${i}`;
    if (this.opened.has(id)) {
      if (this.pending?.key === id && this.held(cx)) return;
      this.closeEntry(id, cx);
      cx.notify();
      return;
    }
    if (q.state === "missing") { this.say(`${q.path} isn't in ${baseName(q.root)}`, cx); return; }
    const row = this.rows.find(r => r.id === id) ?? { kind: "spot", id, i, q };
    this.openEntry(row, cx);
    this.build();
    const k = this.rows.findIndex(r => r.id === id);
    if (k >= 0) { this.at = k; this.atId = id; this.showRow(k); }
    cx.notify();
  }
  // Once a place's lines are read: its own lines marked, and the keyboard
  // on the first of them, so y, c j and a drag take them straight away.
  markSpot(e, out, cx) {
    e.marked = true;
    const [a, b] = e.show;
    const ids = [];
    for (const [hi, h] of (out.hunks ?? []).entries()) {
      for (const [li, l] of h.lines.entries()) if (l.new >= a && l.new <= b) ids.push(`rl:${e.n}:${hi}:${li}`);
    }
    this.marks = new Set(ids);
    this.build();
    const k = this.rows.findIndex(r => r.id === ids[0]);
    // Its lines on screen (from its row to the line after its last), else
    // as many as fit under the first; a list that shows them already stays.
    if (k >= 0) { this.at = k; this.atId = ids[0]; this.showRow(Math.min(this.rows.length - 1, k + (b - a) + 1)); this.showRow(k); }
    cx.notify();
  }

  // Open the diff of ROOT/PATH as soon as Rift knows about it: a click on a
  // changed file in the main stick arrives before the first scan has landed.
  // It only opens: a file already open stays open, with the cursor on it. A
  // file that isn't in what Rift compares (todo, say) is said once a scan
  // begun after the click has landed, and dropped. MOVE: SP is on its way to
  // the file's space (main.js openInRift), so only that space's file counts,
  // and the scans before SP gets there say nothing; a space that's gone, or
  // that SP doesn't reach within MOVE_MS, is said.
  openPath(at, cx) {
    this.waiting = { ...at, asked: Date.now() };
    if (!this.applyWaiting(cx)) this.load(cx, "open");
  }
  applyWaiting(cx) {
    const a = this.waiting;
    if (!a) return false;
    const same = x => x && (x.root === a.root || x.repo?.top === a.root || x.given === a.root);
    const p = this.spaces.find(x => x.s.id === a.space && x.roots.some(same)) ?? (a.move ? null : this.spaces.find(x => x.roots.some(same)));
    const r = p?.roots.find(same);
    const f = r?.files?.find(x => x.path === a.path);
    if (!p || !r || !f) {
      if (a.move && !this.scanned.has(a.space)) {
        const gone = !spaces().some(s => s.id === a.space);
        const there = this.shownSpaces().some(s => s.id === a.space);
        if (gone || (!there && Date.now() - (a.asked ?? 0) > MOVE_MS)) {
          this.waiting = null;
          this.say(`Couldn't open ${baseName(a.path)}: ${gone ? "its space is gone" : "its space didn't show"}`, cx);
        }
        return false;
      }
      if (this.loadedAt && this.loadFrom >= (a.asked ?? 0)) {
        this.waiting = null;
        const src = this.source().kind;
        const none = src === "diff" ? "has nothing that isn't committed" : src === "todo" ? "has nothing left to review"
          : src === "staged" ? "has nothing reviewed yet" : "isn't in this commit";
        this.say(p || this.spaces.some(x => x.s.id === a.space)
          ? `${baseName(a.path)} ${none}${src === "diff" ? "" : " (b shows another view)"}`
          : `${baseName(a.path)} is in a space Rift doesn't show: @ links it to this one`, cx);
      }
      return false;
    }
    this.waiting = null;
    if (this.fold.has(p.s.id)) this.fold.delete(p.s.id);
    if (this.filter && !fuzzy(this.filter)(f.path)) { this.filter = ""; }
    const id = `rf:${p.s.id}\u0000${r.root}\u0000${f.path}`;
    this.build();
    const row = this.rows.find(x => x.id === id);
    if (row && !this.opened.has(id)) this.openEntry(row, cx);
    // (One the find opened to look in is yours now: it stays open, whatever
    // it holds: findLanded().)
    else if (row) this.opened.get(id).lookFor = null;
    this.build();
    const i = this.rows.findIndex(x => x.id === id);
    if (i >= 0) { this.at = i; this.atId = id; this.showRow(i); }
    cx.notify();
    return true;
  }

  toggleFold(id) {
    if (this.fold.has(id)) this.fold.delete(id); else this.fold.add(id);
  }
  say(text, cx) {
    this.note = { text, until: Date.now() + 3000 };
    cx?.notify?.();
  }

  // Keeps the keyboard on the row it was on when the list is built again.
  settle(cx) {
    const was = this.atId;
    this.build();
    if (was) {
      const i = this.rows.findIndex(r => r.id === was);
      if (i >= 0) this.at = i;
    }
    this.at = clamp(this.at, 0, Math.max(0, this.rows.length - 1));
    this.atId = this.row()?.id ?? null;
    // Marks of lines that aren't there any more go.
    const ids = new Set(this.rows.map(r => r.id));
    for (const id of [...this.marks]) if (!ids.has(id)) this.marks.delete(id);
    // A file that left the list closed itself (committed, put back, or its
    // space went from Rift); one the filter hides stays open for when it's
    // back. A place stays open for as long as its list does.
    let closed = false;
    for (const [key, e] of [...this.opened]) {
      if (e.kind === "file" ? this.listed.has(key) : this.spots?.items[e.spot]) continue;
      // Its space went from Rift (the SP view moved): it opens again when
      // the space is back (one the find opened to look in and hadn't read
      // yet is still the find's then: findLanded()). A file gone from its
      // space's scan stays closed.
      if (e.kind === "file" && !this.spaces.some(p => key.startsWith(`rf:${p.s.id}\u0000`))) this.away.set(key, e.lookFor ?? null);
      this.closeEntry(key, cx);
      closed = true;
    }
    for (const [key, lookFor] of [...this.away]) {
      if (!this.spaces.some(p => key.startsWith(`rf:${p.s.id}\u0000`))) continue;
      this.away.delete(key);
      const row = this.listed.has(key) ? this.rows.find(r => r.id === key) : null;
      if (row && !this.opened.has(key)) { this.openEntry(row, cx).lookFor = lookFor; closed = true; }
    }
    if (closed) {
      this.build();
      const i = this.rows.findIndex(r => r.id === this.atId);
      this.at = clamp(i >= 0 ? i : this.at, 0, Math.max(0, this.rows.length - 1));
      this.atId = this.row()?.id ?? null;
    }
    this.applyWaiting(cx);
  }

  moveTo(i, cx) {
    const rows = this.rows;
    if (!rows.length) return;
    const next = clamp(i, 0, rows.length - 1);
    if (this.visual) this.markRange(this.visual.from, next);
    this.at = next;
    this.atId = rows[next]?.id ?? null;
    this.showRow(next);
    cx?.notify?.();
  }
  // Row I on screen: the list scrolls only when the row is off it (above the
  // first row shown, or below the last), else it stays as it is.
  showRow(i) {
    if (i < this.top) { this.top = i; return; }
    let used = 0;
    for (let k = this.top; k <= i; k++) used += this.rows[k] ? this.rowHeight(this.rows[k]) : DIFF_ROW;
    if (used > this.room) this.scrollTo(i);
  }
  // Row I as the last row shown (the first, when it's above the first row
  // shown), counting the heights of the rows above it. Only for a row off
  // screen (showRow()): one on screen would make the list jump.
  scrollTo(i) {
    if (i < this.top) { this.top = i; return; }
    let used = 0;
    for (let k = i; k >= 0; k--) {
      used += this.rows[k] ? this.rowHeight(this.rows[k]) : DIFF_ROW;
      if (used > this.room) { this.top = Math.min(i, k + 1); return; }
    }
    this.top = 0;
  }
  // ONLY: a shift-click's range takes only rows like the one clicked (files,
  // or lines), so a diff open between two files adds none of its lines.
  markRange(from, to, only = null) {
    const [lo, hi] = from <= to ? [from, to] : [to, from];
    for (let i = lo; i <= hi; i++) {
      const r = this.rows[i];
      if (!r || !canMark(r) || (only && only !== (r.kind === "file" ? "file" : "line"))) continue;
      if (this.visual?.mode === "unset") this.marks.delete(r.id); else this.marks.add(r.id);
    }
    this.marks = new Set(this.marks);
  }
  mark(id) {
    if (this.marks.has(id)) this.marks.delete(id); else this.marks.add(id);
    this.marks = new Set(this.marks);
  }

  // ---------------------------------------------------------------- what's picked

  // What a copy, a drag or a paste acts on: the marked lines of open diffs,
  // else the marked files, else the row the keyboard is on.
  picks() {
    const lines = this.markedLines();
    if (lines.length) return { kind: "lines", lines };
    const files = this.uniqueFiles(this.markedFiles());
    if (files.length) return { kind: "files", files };
    const r = this.row();
    if (r?.kind === "line" || r?.kind === "pair") return { kind: "lines", lines: [r] };
    if (r?.kind === "file") return { kind: "files", files: [r] };
    return { kind: "none" };
  }
  // Picked lines by the file they're in, in the list's order: [{ e, owner,
  // rows }] (owner: the file's or the place's row).
  groups(lines) {
    const out = [];
    for (const r of lines) {
      const e = this.entryOf(r);
      if (!e) continue;
      let g = out.find(x => x.e === e);
      if (!g) { g = { e, owner: this.ownerOf(r), rows: [] }; out.push(g); }
      g.rows.push(r);
    }
    return out;
  }
  // A row's line, whichever side it is (side by side keeps a pair).
  lineOf(r) { return r.kind === "pair" ? (r.pair[1] ?? r.pair[0]) : r.line; }
  // The changed lines a row has (a pair: either side).
  changedOf(r) {
    if (r.kind === "pair") return [r.pair[0], r.pair[1] === r.pair[0] ? null : r.pair[1]].filter(changed);
    return changed(r.line) ? [r.line] : [];
  }
  // A changed file's own diff, once it has been read (patchOf fills it), in
  // the view it was read for.
  patchKey(r) { return `${viewKey(r.r.src ?? this.source())}\u0001${fkOf(r.r.machine, topOf(r.r), r.f.path)}`; }
  patchOf(r) { return this.patches[this.patchKey(r)] ?? null; }

  // The picked rows' lines as the file has them now: a removed line isn't in
  // it any more, so it is left out when any picked line is (an answer could
  // never replace it); a pick of removed lines alone keeps them.
  pickedLines(rows) {
    const lines = rows.map(r => this.lineOf(r)).filter(l => l && l.kind !== "\\");
    const now = lines.filter(l => l.kind !== "-");
    return now.length ? now : lines;
  }
  // Those lines in runs of numbers that follow on (the new file's where
  // there are any, else the old file's): each run is one place.
  runsOf(rows) {
    const lines = this.pickedLines(rows), runs = [];
    for (const l of lines) {
      const n = l.kind === "-" ? l.old : l.new;
      if (typeof n !== "number") continue;
      const run = runs.at(-1);
      if (run && n === run.last + 1) { run.last = n; run.lines.push(l); }
      else runs.push({ first: n, last: n, lines: [l] });
    }
    return runs;
  }
  // One file's picked lines (G, of groups()) as a message's places: its
  // kept lines (added or unchanged: the file has them) in runs of numbers
  // that follow on, each with its detail, every line of it one by one as the
  // diff shows it (rift diff's own kind, numbers, text and review: nothing
  // here reads a diff again). A changed line brings its partner, as side by
  // side pairs them (withPartners(): the k-th removed line beside the k-th
  // added one), so a replaced line is one place whichever half is picked,
  // or the pair: the added line's number, its code, and its detail the
  // removed line 10 beside the added one. A removed line picked goes with
  // the run it's next to in the diff (the one after it first); one with no
  // kept line picked beside it is left out, as no answer could replace it.
  // A pick of removed lines alone (a deletion) is those lines by the numbers
  // they had, as they were, with no detail: rift reads a detail as the
  // file's lines, and those aren't in it.
  placeRuns(g) {
    const picked = [...new Set(g.rows.flatMap(r => r.kind === "pair" ? r.pair : [r.line]).filter(l => l && l.kind !== "\\"))];
    const mine = new Set(this.withPartners(g.e, picked, true));
    const reviewed = lines => { const done = lines.filter(changed); return done.length > 0 && done.every(l => l.reviewed === true); };
    if (![...mine].some(l => l.kind !== "-")) {
      return this.runsOf(g.rows).map(run => ({ lines: [run.first, run.last], code: run.lines.map(l => l.text ?? "").join("\n"),
        reviewed: reviewed(run.lines), replace_with: null, note: null }));
    }
    const runs = [];
    let run = null, removed = [];
    for (const l of (g.e.diff?.hunks ?? []).flatMap(h => h.lines)) {
      if (l.kind === "\\") continue;
      if (!mine.has(l)) {
        // A kept line that isn't picked ends the run: the removed lines
        // picked since it are its last.
        if (l.kind !== "-") { if (run) append(run.lines, removed); removed = []; run = null; }
        continue;
      }
      if (l.kind === "-") { removed.push(l); continue; }
      if (run && l.new === run.last + 1) { append(run.lines, removed); run.lines.push(l); run.last = l.new; }
      else runs.push(run = { first: l.new, last: l.new, lines: [...removed, l] });
      removed = [];
    }
    if (run) append(run.lines, removed);
    const kinds = { "+": "added", "-": "removed", " ": "same" };
    return runs.map(x => ({ lines: [x.first, x.last], code: x.lines.filter(l => l.kind !== "-").map(l => l.text ?? "").join("\n"),
      reviewed: reviewed(x.lines), replace_with: null, note: null,
      detail: x.lines.map(l => ({ kind: kinds[l.kind] ?? "same", old: l.old ?? null, new: l.new ?? null, text: l.text ?? "",
        reviewed: l.reviewed ?? null })) }));
  }

  // The code of what's picked, as it reads in the file: the lines' own text,
  // in the order the diff shows them.
  codeOf(p = this.picks()) {
    if (p.kind !== "lines") return "";
    return this.groups(p.lines).map(g => this.pickedLines(g.rows).map(l => l.text ?? "").join("\n")).join("\n");
  }

  // What goes out, as a rift message: picked lines are its places (one for
  // each run of lines in each file), each with every one of its lines as the
  // diff shows them (its detail: placeRuns()), room for an answer and
  // whether you've reviewed them; picked files are one diff carrying their
  // changes. Null when nothing is picked, or when a file's diff isn't read yet.
  messageOf(p = this.picks()) {
    if (p.kind === "lines") {
      const places = [];
      for (const g of this.groups(p.lines)) {
        if (!g.owner) return null;
        for (const run of this.placeRuns(g)) places.push({ file: g.owner.f.path, ...run });
      }
      return places.length ? { rift: 1, places } : null;
    }
    if (p.kind === "files") {
      const parts = p.files.map(r => this.patchOf(r));
      if (parts.some(x => !x)) return null;
      const first = p.files[0];
      return { rift: 1, from: "you", root: first.r.root, base: first.r.repo?.head ?? null, diff: parts.join("") };
    }
    return null;
  }

  // Each picked file's own diff, read once and kept (the panel only has the
  // open ones'). A file whose open diff is being read gets it with that read.
  readPatches(files, cx) {
    const want = files.filter(r => !this.patchOf(r) && !this.opened.get(r.id)?.loading);
    if (!want.length || this.reading) return;
    this.reading = true;
    cx.spawn(async cx => {
      for (const r of want) {
        const out = await this.ask(r.r.machine, ["diff", "--root", r.r.root, "--path", r.f.path, "--no-syntax", "--no-words",
          ...this.srcArgsOf(r.r)], cx);
        if (out?.patch) this.patches[this.patchKey(r)] = out.patch;
      }
      this.reading = false;
      cx.notify();
    });
  }

  // The files a pick goes out in, written as the picks change: one with the
  // message, one with just the code, and for lines the one a drag carries.
  // They go in a folder of Rift's own under /tmp, the first two named after
  // what's in them, so the same pick is the same file and a restart is
  // allowed to forget them. A drag of lines carries a file of its own
  // (rift-lines-<the JSON's hash>.txt, made new: writeNew()), holding the
  // JSON until ⇧ says otherwise while the drag is held (shiftTo()); it's
  // kept for that pick (this.drags) until a drag lets it go, and then it's
  // the agent's: the next drag of the pick gets another. Worked out once per
  // pick (the cursor passing a huge file costs one look, not one per frame);
  // a pick too big to send is said when it is sent (a copy, a drag), not as
  // the cursor passes it. (A big pick is worked out after the draw: OUT_SOON.)
  outFiles(cx) {
    const p = this.picks();
    if (p.kind === "files" && p.files.some(r => !this.patchOf(r))) { this.readPatches(p.files, cx); return; }
    const id = this.pickId(p);
    if (!id) { this.out = null; this.outId = null; return; }
    if (id === this.outId) return;
    // (A pick whose files couldn't all be written is tried again a moment
    // later, at a draw: not at every draw while its machine can't be reached,
    // and less often each time it fails again.)
    if (this.outFail?.id === id && Date.now() < this.outFail.at + this.outFail.wait) return;
    this.outId = id;
    if (this.weight(p) <= OUT_SOON) { this.outWork(p, id, cx); return; }
    cx.spawn(async cx => {
      // (After this draw, on a timer: a task's body runs inside the draw
      // that starts it until its first wait.)
      await new Promise(res => cx.timer.after(0, () => res()));
      if (this.outId !== id) return;
      const was = this.out;
      this.outWork(p, id, cx);
      if (this.out !== was) cx.notify();
    });
  }
  // About how much pick P holds before its message is built: its lines'
  // text (and a little for each line), its files' diffs.
  weight(p) {
    let n = 0;
    if (p.kind === "lines") for (const r of p.lines) n += (this.lineOf(r)?.text?.length ?? 0) + 64;
    if (p.kind === "files") for (const r of p.files) n += this.patchOf(r)?.length ?? 0;
    return n;
  }
  // Pick P's files (outFiles()), its id ID, in the draw or in a task after
  // it: its message built, hashed once, then written (a task of its own).
  outWork(p, id, cx) {
    const code = this.codeOf(p), msg = this.messageOf(p);
    if (!msg) { this.out = null; return; }
    const text = JSON.stringify(msg, null, 2) + "\n";
    const machine = (p.kind === "lines" ? this.groups(p.lines)[0]?.e?.machine : p.files[0].r.machine) ?? null;
    if (text.length > MAX_OUT || code.length > MAX_OUT) { this.out = { id, big: true, machine }; return; }
    const textHash = hash(text), codeHash = hash(code);
    const key = `${textHash}:${codeHash}`, lines = p.kind === "lines";
    const codeText = code ? (code.endsWith("\n") ? code : `${code}\n`) : null;
    const dragKey = `${machine ?? ""}\u0000${key}`, dragPath = lines ? this.drags.get(dragKey) ?? null : null;
    const had = this.out?.key === key && this.out.machine === machine && this.out.path ? this.out : null;
    if (had && (!codeText || had.codePath) && (!lines || (dragPath && had.dragPath === dragPath))) { this.out = { ...had, id }; this.outFail = null; return; }
    this.writing = key;
    // (This try's number, on the clock: once it has written all its files,
    // what refused an earlier try's on this machine goes.)
    const run = ++this.clock;
    cx.spawn(async cx => {
      const dir = await this.tmpDir(machine, cx, run);
      const [path, codePath, drag] = dir ? await Promise.all([
        had?.path ?? this.write(dir, `rift-${textHash}.json`, text, machine, cx, false, run),
        had?.codePath ?? (codeText ? this.write(dir, `rift-${codeHash}${this.extOf(p)}`, codeText, machine, cx, false, run) : null),
        lines ? dragPath ?? this.write(dir, `rift-lines-${textHash}.txt`, text, machine, cx, true, run) : null]) : [null, null, null];
      if (this.writing === key) this.writing = null;
      if (drag && !this.drags.has(dragKey)) {
        this.drags.set(dragKey, drag);
        if (this.drags.size > DRAGS_KEPT) this.drags.delete(this.drags.keys().next().value);
      }
      // Written for a pick that is still the one picked, or a later one has
      // its own on the way. Files that didn't all get written (the folder,
      // the disk, the machine) are tried again later (OUT_AGAIN_MS, twice as
      // long each time up to a minute), or as soon as they're asked for (c m,
      // c y, a press to drag them).
      if (this.outId === id) {
        const all = Boolean(path) && (!codeText || Boolean(codePath)) && (!lines || Boolean(drag));
        const was = this.outFail?.id === id ? this.outFail.wait : 0;
        this.outFail = all ? null : { id, at: Date.now(), wait: was ? Math.min(60000, was * 2) : OUT_AGAIN_MS };
        if (!all) this.outId = null;
        // All written: what refused a pick's files on this machine in an
        // earlier try (Rift's folder gone, a full disk) isn't so now, and it
        // goes from the line at the bottom. (What anything else refused stays
        // there until your next key: run().)
        if (all && this.error?.code === "io" && this.error.outOn === (machine ?? "") && this.error.outAt < run) this.error = null;
        if (path) this.out = { id, key, machine, path, codePath, lines, dragPath: drag ?? null, dragKey, json: text, code: codeText };
        cx.notify();
      }
    });
  }
  // What a pick is, as one string: the same pick (the same rows of the same
  // reads of the diffs, the same files with the same diffs) is the same files.
  pickId(p) {
    if (p.kind === "lines") return `l:${this.groups(p.lines).map(g => `${g.e.key}@${g.e.seq}`).join("|")}:${p.lines.map(r => r.id).join(",")}`;
    if (p.kind === "files") return `f:${p.files.map(r => `${r.id}:${this.patchOf(r)?.length ?? "-"}`).join(",")}`;
    return null;
  }
  // The files written for the pick as it is now, or null (not yet, or too
  // big to send).
  outNow() {
    const o = this.out;
    return o && !o.big && o.path && o.id === this.pickId(this.picks()) ? o : null;
  }
  // What a code file is called, so an agent reading it knows the language:
  // the picked file's own extension.
  extOf(p) {
    const path = p.kind === "lines" ? this.groups(p.lines)[0]?.e?.path : p.files?.[0]?.f?.path;
    return extOf(path);
  }
  // Rift's own folder under /tmp on that machine (made once). RUN: the try
  // of outFiles() that asks (0: anything else), marked on what refuses it
  // with the machine, so it goes once a later try writes a pick's files there.
  async tmpDir(machine, cx, run = 0) {
    const key = machine ?? "";
    if (this.tmp[key]) return this.tmp[key];
    const r = await outDir(machine);
    if (r.error) { this.error = { code: "io", message: r.error, ...(run ? { outOn: key, outAt: run } : {}) }; cx.notify(); return null; }
    this.tmp[key] = r.dir;
    return r.dir;
  }
  // TEXT into DIR/NAME, here or on another machine (NEW: a file of its own,
  // never one there already: writeNew()). The path comes back. RUN: as
  // tmpDir()'s.
  async write(dir, name, text, machine, cx, fresh = false, run = 0) {
    const r = await (fresh ? writeNew : writeOut)(dir, name, text, machine);
    if (r.big) {
      this.error = { code: "too_big", message: "that's too much to send at once",
        help: "a few hundred lines at a time; a whole file's change goes out as its diff" };
      cx.notify();
      return null;
    }
    if (r.error) {
      // (Rift's folder there is looked at again before the next write: DIR_SH
      // makes it again, private, if it went.)
      delete this.tmp[machine ?? ""];
      this.error = { code: "io", message: r.error, ...(run ? { outOn: machine ?? "", outAt: run } : {}) }; cx.notify(); return null;
    }
    return r.path;
  }
  async sh(script, args, machine) { return shRun(script, args, machine); }

  // y, ⌘C and the c keys. WHAT: "code", "json", "msgpath", "codepath", "path", "dir", "name".
  // A path, a folder or a name of picks in several files is each file's, a
  // line each, in the list's order, each once.
  copy(what, cx) {
    const p = this.picks();
    // A place's row has a file too, for its path.
    const spot = this.row()?.kind === "spot" ? this.row() : null;
    if (p.kind === "none" && !(spot && (what === "path" || what === "dir" || what === "name"))) {
      this.say("Mark a line or put the cursor on a file first", cx);
      return;
    }
    const files = p.kind === "lines" ? this.groups(p.lines).map(g => g.owner).filter(Boolean) : p.kind === "files" ? p.files : [spot];
    // A file's path is from its repository's top (or the plain folder).
    const fulls = files.map(file => `${topOf(file.r)}/${file.f.path}`);
    const each = fn => [...new Set(fulls.map(fn))].join("\n");
    const msg = what === "json" ? this.messageOf(p) : null;
    const out = this.outNow();
    if ((what === "msgpath" || what === "codepath") && this.out?.big && this.out.id === this.pickId(p)) {
      this.error = { code: "too_big", message: "that's too much to send at once",
        help: "a few hundred lines at a time; a whole file's change goes out as its diff" };
      cx.notify();
      return;
    }
    const text = what === "code" ? this.codeOf(p)
      : what === "json" ? (msg ? JSON.stringify(msg, null, 2) : "")
      : what === "msgpath" ? out?.path ?? ""
      : what === "codepath" ? out?.codePath ?? ""
      : what === "path" ? each(full => full)
      : what === "dir" ? each(full => full.replace(/\/[^/]*$/, ""))
      : what === "name" ? each(full => full.split("/").pop())
      : "";
    if (!text) {
      // (Files that couldn't be written are tried again now: the draw after this key.)
      if ((what === "msgpath" || what === "codepath") && this.outFail) this.outFail = { ...this.outFail, at: -Infinity };
      this.say(what === "code" ? "y copies lines: open a file's diff and mark some"
        : what === "msgpath" || what === "codepath" || what === "json" ? "Not written yet: try again in a moment"
        : "Nothing to copy", cx);
      return;
    }
    cx.write_to_clipboard(text);
    const n = text.split("\n").length;
    this.say(n > 1 && MANY[what] ? `Copied ${n} ${MANY[what]}` : `Copied ${COPIED[what] ?? "it"}`, cx);
  }

  // ---------------------------------------------------------------- bringing changes in

  // ⌘V, p and P. What's on the clipboard decides what happens, and where you
  // paste decides where it goes: on a file's lines it is code, on the list of
  // files it is a whole change (a diff, or a message).
  paste(where, cx, exact = false) {
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    if (!String(text).trim()) { this.say("Nothing on the clipboard", cx); return; }
    this.takeText(String(text), where, cx, null, exact);
  }
  // The same for text that came another way (a drop, a menu item). What it
  // is decides (clipKind()), then where it was pasted:
  //   more than Rift takes (MAX_OUT): nothing, said at once;
  //   a rift message (or the path of a file holding one), anywhere;
  //   a diff (or the path of one), anywhere: a whole change;
  //   the path of a code file Rift wrote, on a line: the code in it; the
  //   path of the file a drag of lines carried: what it holds (the JSON, or
  //   the code, on a line);
  //   anything else on a file's lines: code, to go in there;
  //   anything else on the list of files: the file:line places it names.
  // EXACT: the line itself, not the marked lines (the menu's below, above).
  takeText(text, where, cx, from = null, exact = false) {
    if (this.held(cx)) return;
    // (More than Rift takes, whatever it is, is said at once, known by its
    // length alone: clipKind().)
    const kind = clipKind(text);
    if (kind === "big") { this.say("The clipboard holds too much to paste: copy less of it", cx); return; }
    const trimmed = text.trim();
    const r = this.row();
    // Marked lines are lines to paste over, wherever the cursor went since.
    const onLine = r?.kind === "line" || r?.kind === "pair" || (!exact && this.markedLines().length > 0);
    if (kind === "message") { this.takeMessage(trimmed, cx); return; }
    if (kind === "file") { this.takeFile(trimmed, cx); return; }
    if (kind === "dragfile") { this.takeDragFile(trimmed, where, onLine, cx, exact); return; }
    if (kind === "codefile") { this.takeCodeFile(trimmed, where, onLine, cx, exact); return; }
    if (kind === "diff") { this.takePatch(text, cx, from); return; }
    if (onLine) { this.pasteCode(text, where, cx, from, exact); return; }
    this.takePlaces(text, cx);
  }
  // A code file Rift wrote (c y copies its path), maybe changed by an agent
  // since: what's in it goes in as code, on the lines it's for.
  takeCodeFile(path, where, onLine, cx, exact = false) {
    if (!onLine) { this.say("Paste a code file on the lines it's for", cx); return; }
    const machine = this.entryOf(this.row())?.machine ?? null;
    cx.spawn(async cx => {
      const r = await this.sh('cat -- "$1"', [path], machine);
      if (r?.code !== 0) { this.error = { code: "no_such_file", message: `can't read ${path}`, help: lastLine(r?.stderr) }; cx.notify(); return; }
      this.pasteCode(r.stdout, where, cx, null, exact);
    });
  }
  // The file a drag of lines carried (outFiles()), maybe answered in by an
  // agent since: the JSON it holds is a message, read by the program from
  // the file itself; the code goes on the lines it's for.
  takeDragFile(path, where, onLine, cx, exact = false) {
    const root = this.rootNow();
    const machine = this.entryOf(this.row())?.machine ?? root?.machine ?? null;
    cx.spawn(async cx => {
      const r = await this.sh('cat -- "$1"', [path], machine);
      if (r?.code !== 0) { this.error = { code: "no_such_file", message: `can't read ${path}`, help: lastLine(r?.stderr) }; cx.notify(); return; }
      // (Over MAX_OUT it can't go in as code, but a message can: the program
      // reads that from the file itself, so one that starts as JSON goes to
      // it, which says what's wrong if it isn't one; the rest is said at
      // once, never read through.)
      const kind = clipKind(r.stdout);
      if (kind === "message" || (kind === "big" && r.stdout.trimStart().startsWith("{"))) {
        if (!root) { this.say("Open a space first", cx); return; }
        this.askPatch(root, ["--message", path], path, cx, null, this.arriving("change", cx));
        return;
      }
      if (kind === "big") { this.say(`${baseName(path)} holds too much to paste`, cx); return; }
      if (!onLine) { this.say("Paste a code file on the lines it's for", cx); return; }
      this.pasteCode(r.stdout, where, cx, null, exact);
    });
  }
  // Text pasted on the list of files: the file:line places it names (an
  // agent's reply, a compiler's errors), in the folders of the space here.
  takePlaces(text, cx) {
    const r = this.row();
    const p = r?.p ?? this.spaces[0];
    const roots = (p?.roots ?? []).filter(x => !x.error);
    if (!roots.length) { this.say("That isn't a change: paste code on a file's lines, or a diff anywhere", cx); return; }
    const machine = roots[0].machine ?? null;
    const on = this.arriving("places", cx);
    cx.spawn(async cx => {
      const dir = await this.tmpDir(machine, cx);
      const path = dir ? await this.write(dir, `rift-text-${hash(text)}.txt`, text, machine, cx) : null;
      if (!path) { this.arrived(on, cx); return; }
      const args = ["places"];
      for (const x of roots) args.push("--root", x.root);
      args.push("--text", path);
      const out = await this.ask(machine, args, cx);
      this.arrived(on, cx);
      if (!out) { cx.notify(); return; }
      if (!(out.places ?? []).length) {
        this.say("That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere", cx);
        return;
      }
      this.showSpots("in that text", out.places.map(q => ({ root: q.root, top: q.top, machine, path: q.file,
        lines: q.lines, at: q.lines, state: "here", note: q.note ?? null })), cx);
    });
  }
  // A message's own text: written to /tmp, then read and checked by the program.
  takeMessage(text, cx) {
    const root = this.rootNow();
    if (!root) { this.say("Open a space first", cx); return; }
    const on = this.arriving("change", cx);
    cx.spawn(async cx => {
      const dir = await this.tmpDir(root.machine, cx);
      const path = dir ? await this.write(dir, `rift-in-${hash(text)}.json`, text.endsWith("\n") ? text : `${text}\n`, root.machine, cx) : null;
      if (path) this.askPatch(root, ["--message", path], path, cx, null, on); else this.arrived(on, cx);
    });
  }
  // A file holding a message or a diff (its name says which).
  takeFile(path, cx) {
    const root = this.rootNow();
    if (!root) { this.say("Open a space first", cx); return; }
    // (A name's case says nothing: X.JSON is a message too, as a drop reads it.)
    this.askPatch(root, [/\.json$/i.test(path) ? "--message" : "--patch", path], path, cx, null, this.arriving("change", cx));
  }
  // A diff pasted as text.
  takePatch(text, cx, from = null) {
    const root = this.rootNow();
    if (!root) { this.say("Open a space first", cx); return; }
    const on = this.arriving("change", cx);
    cx.spawn(async cx => {
      const dir = await this.tmpDir(root.machine, cx);
      const path = dir ? await this.write(dir, `rift-in-${hash(text)}.diff`, text.endsWith("\n") ? text : `${text}\n`, root.machine, cx) : null;
      if (path) this.askPatch(root, ["--patch", path], path, cx, from, on); else this.arrived(on, cx);
    });
  }
  // The folder a change coming in is against: the cursor's file's (a line
  // is its file's), else its space's (a repository first, since that is
  // where changes usually are; a folder that isn't one takes a change too).
  rootNow() {
    const cur = this.row();
    const owner = cur?.e ? this.ownerOf(cur) : null;
    const mine = cur?.r?.root ? cur.r : owner?.r?.root ? owner.r : null;
    const roots = p => (p?.roots ?? []).filter(x => !x.error);
    const space = cur?.p ?? owner?.p ?? this.spaces[0];
    const here = roots(space).find(x => x.repo) ?? roots(space)[0];
    const any = this.spaces.flatMap(roots).find(x => x.repo) ?? this.spaces.flatMap(roots)[0];
    const from = mine ?? here ?? any;
    return from ? { root: from.root, machine: from.machine ?? null, repo: from.repo ?? null } : null;
  }
  // Something pasted is on its way to the program (WHAT: "change" for a
  // diff or a message, "places" for file:line text): the list says so at
  // once, at its top, until the answer (or a refusal) comes: arrived(). The
  // cursor stays on its own row as that row comes and goes (settle()
  // follows it by its id; the keys and the drawing go by its place).
  arriving(what, cx) {
    const on = this.incoming = { what, n: ++this.clock };
    this.settle(cx);
    cx?.notify?.();
    return on;
  }
  arrived(on, cx) {
    if (on && this.incoming === on) { this.incoming = null; this.settle(cx); cx?.notify?.(); }
  }
  // What the change would do, asked of the program: nothing is changed yet,
  // and what comes back is drawn like any other diff.
  askPatch(root, args, path, cx, from = null, on = null) {
    cx.spawn(async cx => {
      const out = await this.ask(root.machine, ["patch", "--root", root.root, ...args], cx);
      this.arrived(on, cx);
      if (!out) { cx.notify(); return; }
      // A message that only points (a review: notes, no code) opens its
      // places, each where its code is now.
      if (!(out.files ?? []).length && (out.places ?? []).length) {
        this.showSpots("in the message", out.places.map(q => ({ root: root.root, top: out.top ?? root.root,
          machine: root.machine, path: q.file, lines: q.lines, at: q.at ?? null, state: q.state, note: q.note ?? null })), cx);
        return;
      }
      if (!(out.files ?? []).length) { this.say("That change touches no file here", cx); return; }
      this.spots = null;
      this.closeSpots(cx);
      this.pending = null;
      this.note = null;
      this.change = { root: root.root, machine: root.machine, path, files: out.files, patch: out.patch ?? "",
        lands: out.lands === true, why: out.why ?? null, ticked: new Set(out.files.map(f => f.path)), off: new Set(),
        // A message says who it's from; a plain diff is yours.
        from: out.from ?? from ?? "you", note: out.note ?? null, base: out.base ?? null, notes: out.notes ?? [],
        // How the program read PATH (--message or --patch), which is how
        // Enter has it make the change: a drag's own file holding a message
        // is named .txt.
        as: args[0] };
      if (out.lands !== true && out.why) this.error = out.why;
      // The cursor on the change's head, and kept there when the rows are
      // built again (a scan): settle() goes by atId.
      this.at = 0;
      this.atId = "rx:head";
      this.top = 0;
      cx.notify();
    });
  }

  // Code pasted on a file's lines: it waits there in its own colour until you
  // say yes (Enter) or no (Esc), and J K move it a line at a time. Over
  // marked lines, each run of them gets its own copy, as one change.
  pasteCode(text, where, cx, from = null, exact = false) {
    if (this.held(cx)) return;
    const r = this.row(), e = this.entryOf(r);
    // The keys paste over the marked lines when there are some (wherever
    // the cursor went since); the menu's "below" and "above" mean the line
    // that was right-clicked.
    const marked = exact ? [] : this.markedLines();
    const onLine = Boolean(e && r && (r.kind === "line" || r.kind === "pair"));
    if (!marked.length && !onLine) { this.say("Open a file's diff first", cx); return; }
    if (marked.some(x => this.entryOf(x) !== this.entryOf(marked[0]))) {
      this.say("Those marks are in several files: mark lines in one file to paste over them", cx);
      return;
    }
    const over = where === "over" || marked.length > 0;
    const on = marked.length ? this.entryOf(marked[0]) : e;
    const lines = dedent(String(text).replace(/\n$/, "").split("\n"));
    if (over) {
      // Each run of lines the file still has: what it says now, so Enter
      // puts the code exactly there, and it can follow those lines if the
      // diff is read again with others above them.
      const runs = this.runsOf(marked.length ? marked : [r]).filter(x => x.lines.every(l => l.kind !== "-"));
      const ranges = runs.map(x => ({ first: x.first, last: x.last, code: this.textAt(on, x.first, x.last) })).filter(x => x.code !== null);
      if (!ranges.length) { this.say("Those lines aren't in the file any more: paste onto a line that is", cx); return; }
      this.change = null;
      this.note = null;
      this.pending = { key: on.key, path: on.path, root: on.root, machine: on.machine ?? null, mode: "replace", from,
        ranges, lines, lost: false };
      // Its rows go in among the others: the cursor stays on its own row
      // (a menu's or the clipboard's paste has no key to settle it after).
      this.settle(cx);
      cx.notify();
      return;
    }
    const at = this.lineOf(r)?.new;
    const anchor = typeof at === "number" ? this.textAt(e, at, at) : null;
    if (anchor === null) { this.say("That line isn't in the file any more: paste onto a line that is", cx); return; }
    this.change = null;
    // What it is says itself in the footer now, not what went before.
    this.note = null;
    this.pending = { key: e.key, path: e.path, root: e.root, machine: e.machine ?? null, mode: where === "above" ? "above" : "below",
      from, at, anchor, lines, lost: false };
    this.settle(cx);
    cx.notify();
  }
  // The new file's line numbers open diff E shows, in order.
  shownLines(e) {
    const nums = [];
    for (const h of e?.diff?.hunks ?? []) for (const l of h.lines) if (l.kind !== "-" && typeof l.new === "number") nums.push(l.new);
    return nums;
  }
  // J and K: the waiting code onto the next line down or up that the diff
  // shows (off the marked lines first, when it was going over them).
  movePending(by, cx) {
    const p = this.pending;
    if (p?.going) return;
    if (!p) { if (this.change) this.say("J and K move code waiting on a line: a whole change goes where its diff says", cx); return; }
    if (p.lost) { this.say("Its lines aren't in the diff any more: Esc drops it", cx); return; }
    if (p.mode === "replace") {
      if (p.ranges.length > 1) { this.say("It waits over several runs of lines: Enter keeps them all, Esc drops them", cx); return; }
      this.putPending(by > 0 ? p.ranges[0].last : p.ranges[0].first, by > 0 ? "below" : "above", cx);
      return;
    }
    const nums = this.shownLines(this.opened.get(p.key)), i = nums.indexOf(p.at);
    const next = i < 0 ? null : nums[i + by];
    if (typeof next !== "number") { this.say("That's as far as the diff shows", cx); return; }
    this.putPending(next, p.mode, cx);
  }
  // The waiting code to go above or below line AT of its diff (J and K, or a
  // drag of its header there).
  putPending(at, where, cx) {
    const p = this.pending, e = p ? this.opened.get(p.key) : null;
    const anchor = e ? this.textAt(e, at, at) : null;
    if (!p || p.going || anchor === null) return false;
    p.mode = where === "above" ? "above" : "below";
    p.at = at;
    p.anchor = anchor;
    p.ranges = null;
    p.lost = false;
    cx?.notify?.();
    return true;
  }
  // The diff was read again (a change on disk, an undo): the waiting code
  // follows the lines it goes beside, found by their text nearest to where
  // they were, as the program finds a place; when they're gone it can't go
  // in, and says so.
  findPending() {
    const p = this.pending, e = p ? this.opened.get(p.key) : null;
    // (Code already going in stays where it went: Enter sent it there.)
    if (!p || p.going || !e?.diff) return;
    const lines = (e.diff.hunks ?? []).flatMap(h => h.lines).filter(l => l.kind !== "-" && typeof l.new === "number");
    const near = (want, from) => {
      let best = null;
      for (let i = 0; i + want.length <= lines.length; i++) {
        if (!want.every((text, k) => lines[i + k].text === text && lines[i + k].new === lines[i].new + k)) continue;
        if (best === null || Math.abs(lines[i].new - from) < Math.abs(best - from)) best = lines[i].new;
      }
      return best;
    };
    if (p.mode === "replace") {
      const moved = p.ranges.map(x => ({ x, at: near(x.code.split("\n"), x.first) }));
      if (moved.some(m => m.at === null)) { p.lost = true; return; }
      p.ranges = moved.map(({ x, at }) => ({ ...x, first: at, last: at + (x.last - x.first) }));
      p.lost = false;
      return;
    }
    const best = near(p.anchor.split("\n"), p.at);
    if (best === null) { p.lost = true; return; }
    p.at = best;
    p.lost = false;
  }

  // While code or a change waits to go in, whatever would take it off the
  // screen (its file closing, what's compared, a review, a filter, a
  // throw-away, another paste) waits too: Enter or Esc first, so nothing is
  // kept or lost without you seeing it. (Once Enter sent it, it's on its
  // way in: nothing waits for it.)
  held(cx) {
    if (!this.waits()) return false;
    this.note = { text: this.change && !this.change.going ? "A change is waiting: Enter keeps it, Esc drops it" : "Code is waiting: Enter keeps it, Esc drops it",
      until: Date.now() + 3000, held: true };
    cx?.notify?.();
    return true;
  }
  // Code or a change waiting for Enter or Esc (not one already going in).
  waits() { return Boolean((this.pending && !this.pending.going) || (this.change && !this.change.going)); }

  // Enter: the waiting change is made, through the program (git apply, so all
  // of it or none); the patch it keeps is the undo. It shows going in at
  // once, and leaves the screen as its file is read back with it in.
  keep(cx) {
    if (this.pending && !this.pending.going) this.keepPaste(cx);
    else if (this.change && !this.change.going && !this.pending) this.keepChange(cx);
  }
  keepPaste(cx) {
    const p = this.pending, e = this.opened.get(p.key);
    if (p.lost || !e) {
      this.say("The lines it goes beside aren't in the diff any more: Esc drops it, then paste it again", cx);
      return;
    }
    // The code takes the indent of the line it lands beside, so pasted code
    // sits where it belongs instead of at the left edge.
    const indented = beside => {
      const indent = (String(beside).match(/^[ \t]*/) ?? [""])[0];
      return indent ? p.lines.map(l => (l.trim() ? indent + l : l)) : p.lines;
    };
    // Each line goes with its newline, so a last empty line is a line too.
    const code = lines => lines.map(l => `${l}\n`).join("");
    const places = p.mode === "replace"
      ? p.ranges.map(x => ({ file: p.path, lines: [x.first, x.last], code: x.code, replace_with: code(indented(x.code.split("\n")[0])), note: null }))
      : [{ file: p.path, lines: [p.at, p.at], code: p.anchor,
        replace_with: code(p.mode === "above" ? [...indented(p.anchor), p.anchor] : [p.anchor, ...indented(p.anchor)]), note: null }];
    const text = JSON.stringify({ rift: 1, places }, null, 2) + "\n";
    const many = places.length > 1 ? `in ${places.length} places` : "in";
    const fk = this.entryFk(e);
    const put = `${p.lines.length === 1 ? "a line" : `${p.lines.length} lines`}${places.length > 1 ? ` in ${places.length} places` : ""} in ${p.path}`;
    this.startAct({ kind: "apply", undoable: true, did: `putting ${put}`,
      jobs: [{ fks: new Set([fk]), rk: rkOf(e.machine ?? null, e.top ?? e.root),
        effect: act => { this.pending = { ...p, going: true, act }; this.moving = null; this.owner.set(fk, act); } }],
      run: async (act, cx) => {
        const dir = await this.tmpDir(p.machine, cx);
        const path = dir ? await this.write(dir, `rift-put-${hash(text)}.json`, text, p.machine, cx) : null;
        const out = path ? await this.ask(p.machine, ["apply", "--root", p.root, "--message", path], cx) : null;
        if (!out) return 0;
        act.out = out;
        return null;
      },
      finish: (act, failed, cx) => {
        // Refused: it waits again, as it was, and the line at the bottom says why.
        if (failed !== null) { if (this.pending?.act === act) this.pending = p; return; }
        this.noteMine(act.out.root ?? p.root, act.out.files, p.from, p.machine);
        this.remember(put, p, act.out.undo, "apply", null, act);
        this.say(`Put ${p.lines.length === 1 ? "that line" : `those ${p.lines.length} lines`} ${many}`, cx);
      },
      // (Read back, or its diff closed: it's in the file, whatever the read said.)
      settled: act => { if (this.pending?.act === act) { this.pending = null; this.moving = null; } },
      dropped: act => { if (this.pending?.act === act) this.pending = p; } }, cx);
  }
  keepChange(cx) {
    const c = this.change, only = this.onlyArgs(c);
    if (!only.length) { this.say("Nothing ticked: Space ticks a file", cx); return; }
    const files = [...c.ticked].filter(p => (c.files.find(f => f.path === p)?.hunks ?? []).some((_, hi) => !c.off.has(`${p}\u0000${hi}`)));
    const what = files.length === 1 ? files[0] : `${files.length} files`;
    // The files it changes, as the list knows them (its root's repository).
    const at = this.roots.find(r => r.root === c.root && (r.machine ?? null) === (c.machine ?? null));
    const top = at ? topOf(at) : c.root;
    const fks = new Set(files.map(path => fkOf(c.machine ?? null, top, path)));
    this.startAct({ kind: "apply", undoable: true, did: `the change to ${what}`,
      jobs: [{ fks, rk: rkOf(c.machine ?? null, top),
        effect: act => { this.change = { ...c, going: true, act }; for (const fk of fks) this.owner.set(fk, act); } }],
      run: async (act, cx) => {
        const args = ["apply", "--root", c.root, c.as ?? (/\.json$/i.test(c.path) ? "--message" : "--patch"), c.path];
        for (const pick of only) args.push("--only", pick);
        const out = await this.ask(c.machine, args, cx);
        if (!out) return 0;
        act.out = out;
        return null;
      },
      finish: (act, failed, cx) => {
        if (failed !== null) { if (this.change?.act === act) this.change = c; return; }
        this.noteMine(act.out.root ?? c.root, act.out.files, c.from === "you" ? "you" : c.from, c.machine);
        this.remember(what, c, act.out.undo, "apply", null, act);
        this.say(`Changed ${what}`, cx);
      },
      settled: act => { if (this.change?.act === act) this.change = null; },
      dropped: act => { if (this.change?.act === act) this.change = c; } }, cx);
  }
  // KIND "apply": UNDO is the patch that went in (applied backwards, it puts
  // everything back); "review": what a stage, an unstage or a throw-away
  // kept (rift undo puts it back). One thing done in several repositories
  // is one undo with a part for each (PARTS: [{ root, machine, undo }]).
  // ACT: the change of Rift's it undoes, whose jobs (one a part, in order)
  // kept how its files looked before (u shows that at once): the newest
  // SNAPS undos keep it, older ones only which files they touched. INTO:
  // "undos" (u), or "redos": what an undo put back, for U (the same shape:
  // a review's part is the snapshot the program's undo answered with, a
  // change's its patch, applied forwards again). Each record says WHAT (for
  // "Put back …"); what was done, in words (ACT's did, else WHAT), is kept
  // beside it (didOf()), for the undo and redo buttons' hints.
  remember(what, where, undo, kind = "apply", parts = null, act = null, jobs = null, into = "undos") {
    const u = { kind, what, parts: parts ?? [{ root: where.root, machine: where.machine ?? null, undo: undo ?? null }] };
    // (A redo goes where ACT's way back belongs: redosFor().)
    const list = into === "redos" && act ? this.redosFor(act) : this[into];
    list.push(u);
    if (list.length > UNDOS) list.shift();
    if (act) {
      // (A u asked while the change was still on its way undoes this record
      // already: another u goes to the one before it.)
      this.undoMeta.set(u, { act, jobs: jobs ?? act.jobs, undoneBy: (into === "redos" ? act.redoneBy : act.undoneBy) ?? null, did: act.did ?? what });
      act.record = u;
      for (const old of list.slice(0, -SNAPS)) for (const j of this.undoMeta.get(old)?.jobs ?? []) j.prev = null;
    }
    return u;
  }
  // What record U did, in words (its hint's): "reviewing 3 lines of app.ts".
  didOf(u) { return this.undoMeta.get(u)?.did ?? u.what; }
  // Esc: the waiting change goes, and nothing was touched.
  drop(cx) {
    if (!this.waits()) return false;
    this.pending = null;
    this.change = null;
    this.moving = null;
    if (this.error?.code !== "old_git") this.error = null;
    cx?.notify?.();
    return true;
  }
  // u: the last thing Rift did, put back: a change's patch applied
  // backwards, or what a review or a throw-away replaced. The newest one u
  // wasn't already asked for: one still on its way (u goes right after it),
  // else the newest kept. What comes back shows at once, from how its files
  // looked before (kept with the undo) while they still show what that
  // change left; else they're marked as being put back. The program's
  // answer reads them back; its refusal (something moved on since) puts the
  // screen back and says why.
  //   REDO (U): the same the other way round: what the last u put back is
  // done again (the program's undo answers a redo, the same snapshot the
  // other way round; a change's patch goes in forwards again), from the redo
  // records u keeps beside the undo ones; an undo still on its way is done
  // again right after its answer. What a redo did can be undone again, and a
  // new change of Rift's forgets what could be redone, as editors do.
  undo(cx, redo = false) {
    const into = redo ? "undos" : "redos";
    const { on, rec } = this.undoTarget(redo);
    if (!on && !rec) { this.say(redo ? "Nothing to redo (u undoes first)" : "Nothing of Rift's to undo", cx); return; }
    if (rec && !canUndo(rec)) { this.say(redo ? "That one can't be done again" : "That one can't be undone", cx); return; }
    const meta = rec ? this.undoMeta.get(rec) ?? null : null;
    const from = on ?? meta?.act ?? null, done = on ? on.jobs : meta?.jobs ?? null;
    // One job a part, the last first (as they go back); a part whose files
    // Rift doesn't know (an undo it has no record of) reads everything back.
    const jobs = done && done.length === (rec ? rec.parts.length : done.length)
      ? [...done].reverse().map(j => ({ fks: j.fks, rk: j.rk, src: j }))
      : (rec ? rec.parts : [null]).map(() => ({ fks: new Set(), rk: null, src: null }));
    for (const j of jobs) {
      j.effect = act => {
        const s = j.src, fks = j.fks;
        if (!fks.size) return;
        const fits = Boolean(s?.prev) && s.prev.view === viewKey(this.source()) && [...fks].every(fk => this.owner.get(fk) === leftBy(from, fk));
        if (fits) {
          this.restore(s.prev);
          // They show what that snapshot held now: made by the change it
          // names (a u after this one finds them so), else by none, and then
          // a token of this put-back's own stands for it (any read since that
          // says otherwise takes it away, readChanged()). Either way that is
          // how this left them, which a U (or a u after U) looks for (leftBy()).
          for (const fk of fks) {
            const o = this.owner.get(fk) ?? (act.token ??= { done: 0, back: { has: () => true, add() {} } });
            this.owner.set(fk, o);
            (act.leftAs ??= new Map()).set(fk, o);
          }
          return;
        }
        // How it looked before isn't known (or not any more): the files say
        // they're being put back (or done again), until they're read.
        this.editFiles(fks, f => ({ ...f, back: redo ? "redo" : true }), act);
      };
    }
    const act = { kind: "undo", jobs, after: on, redo, undoable: redo, redoable: !redo,
      did: rec ? this.didOf(rec) : on?.did ?? null,
      run: async (act, cx) => {
        const last = rec ?? on?.record ?? null;
        if (!last) return 0;
        if (!canUndo(last)) { this.say(redo ? "That one can't be done again" : "That one can't be undone", cx); return 0; }
        act.last = last;
        // The way back, for the record this one leaves (a redo of an undo,
        // an undo of a redo): each part's answer, in the order run.
        act.next = [];
        // The last part first; one that's refused stays, with the ones
        // before it, for another u once whatever stood in the way is sorted.
        let k = 0;
        while (last.parts.length) {
          const part = last.parts.at(-1);
          const args = last.kind === "review" ? ["undo", "--root", part.root, "--undo", part.undo]
            : ["apply", "--root", part.root, "--patch", part.undo, ...(redo ? [] : ["--reverse"])];
          const out = await this.ask(part.machine, args, cx);
          if (!out) return k;
          if (out.files) this.noteMine(out.root ?? part.root, out.files, "you", part.machine);
          // (rift undo answers the redo: a snapshot of what it replaced; rift
          // apply keeps the patch as it was given, whichever way it went in.)
          act.next.push({ root: part.root, machine: part.machine ?? null, undo: last.kind === "review" ? out.redo ?? null : out.undo ?? null });
          last.parts.pop();
          k++;
        }
        return null;
      },
      // (A refusal, the file moved on since, stays on the line at the bottom:
      // reading the diffs again leaves it, loadEntry().)
      finish: (act, failed, cx) => {
        const last = act.last;
        // (The record it was for, whether it got to run or not: one asked
        // while its change was on its way has it once that change was
        // answered, remember().)
        const meant = last ?? rec ?? on?.record ?? null, m = meant ? this.undoMeta.get(meant) : null;
        if (m) m.undoneBy = null;
        // What of it is done so far, the other way round, gathers on the
        // record (a part refused stays for another u or U) until all is.
        if (m && act.next?.length) {
          m.next = [...(m.next ?? []), ...act.next];
          m.nextJobs = [...(m.nextJobs ?? []), ...act.jobs.slice(0, act.next.length)];
        }
        if (last && !last.parts.length) {
          // (A redo done goes from the redo list it's in: redosFor().)
          if (redo) { const list = this.redosFor(act), k = list.indexOf(last); if (k >= 0) list.splice(k, 1); }
          else this.undos = this.undos.filter(u => u !== last);
          // (The way back from here, kept the other way round: u after U, U after u.)
          const parts = m?.next ?? act.next, ran = m ? m.nextJobs : act.jobs;
          this.remember(last.what, null, null, last.kind, parts, act, ran?.length === parts.length ? ran : null, into);
          this.say(redo ? `Did it again: ${this.didOf(last)}` : `Put back ${last.what}`, cx);
        } else if (m && last) m.jobs = m.jobs.slice(0, last.parts.length);
        if (on) { if (redo) on.redoneBy = null; else on.undoneBy = null; }
      },
      dropped: () => {
        if (meta) meta.undoneBy = null;
        if (!on) return;
        if (redo) on.redoneBy = null; else on.undoneBy = null;
        const m = on.record ? this.undoMeta.get(on.record) : null;
        if (m?.undoneBy === act) m.undoneBy = null;
      } };
    if (meta) meta.undoneBy = act;
    if (on) { if (redo) on.redoneBy = act; else on.undoneBy = act; }
    this.startAct(act, cx);
  }
  // U: what the last u put back, done again (undo(), the other way round).
  redo(cx) { this.undo(cx, true); }
  // What u (REDO: U) goes to now: ON, the newest change of Rift's still on
  // its way that it can undo (it goes right after its answer; for U, an
  // undo on its way, unless a new change was asked after it: that change
  // forgets what the undo will put back, redosFor()), else REC, the newest
  // record not asked for yet.
  undoTarget(redo) {
    const list = redo ? this.redos : this.undos;
    const on = [...this.acts].reverse().find(a => (redo ? a.redoable : a.undoable) && a.done === null && !(redo ? a.redoneBy : a.undoneBy)
      && !(redo && this.acts.some(b => b.kind !== "undo" && b.n > a.n))) ?? null;
    const rec = on ? null : [...list].reverse().find(u => !this.undoMeta.get(u)?.undoneBy) ?? null;
    return { on, rec };
  }
  // The redo list what undo (or redo) ACT puts back (or does again) belongs
  // to: a new change of Rift's asked after it forgets what could be redone
  // (startAct(): it keeps that list as its redosWere, for when it's refused
  // whole), so the first one asked after ACT and not answered yet has it;
  // with none, the list U reads now. In whatever order the answers come.
  redosFor(act) {
    return this.acts.find(a => a !== act && a.kind !== "undo" && a.done === null && a.n > act.n)?.redosWere ?? this.redos;
  }
  // Change ACT refused whole (or never made): what it forgot of the redo
  // list (redosWere) is there again, before what came after: kept by the
  // next new change on its way (it forgets them if it goes), else U's.
  passRedos(act) {
    const were = act.redosWere;
    act.redosWere = null;
    if (!were?.length) return;
    const next = this.acts.find(a => a !== act && a.kind !== "undo" && a.done === null && a.n > act.n);
    if (next) next.redosWere = [...were, ...(next.redosWere ?? [])];
    else this.redos = [...were, ...this.redos];
  }
  // What u (or U, REDO) would do now, for its button: { did (in words),
  // can (false: Rift kept nothing to do it with) }, or null: nothing.
  undoWhat(redo = false) {
    const { on, rec } = this.undoTarget(redo);
    if (on) return { did: on.did ?? "the change on its way", can: true };
    return rec ? { did: this.didOf(rec), can: canUndo(rec) } : null;
  }
  // The text of lines FIRST..LAST of open diff E, as the file has them (the
  // removed lines aren't in it any more), or null when none of them is in
  // the diff. One empty line is "": a line all the same.
  textAt(e, first, last) {
    const out = [];
    for (const h of e?.diff?.hunks ?? []) {
      for (const l of h.lines) {
        const n = l.new ?? null;
        if (n !== null && n >= first && n <= last && l.kind !== "-" && l.kind !== "\\") out.push(l.text);
      }
    }
    return out.length ? out.join("\n") : null;
  }

  // ---------------------------------------------------------------- Rift's own changes, at once

  // A file as one string (fkOf): an open diff's, a file row's.
  entryFk(e) { return fkOf(e.machine ?? null, e.top ?? e.root, e.path); }
  rowFk(r) { return fkOf(r.r.machine ?? null, topOf(r.r), r.f.path); }
  // The open diffs of files FKS (of KIND, or of every kind).
  entriesOf(fks, kind = "file") { return [...this.opened.values()].filter(e => (!kind || e.kind === kind) && fks.has(this.entryFk(e))); }

  // Whether a read begun at AT may change what shows of repository RK (or of
  // file FK): not while a change of Rift's to it waits its turn or is with
  // the program, nor when one was answered after the read began. That
  // change shows already, and its own read comes after its answer.
  guarded(rk, fk, at) {
    return this.acts.some(a => (a.done === null || a.done > at) && (fk ? a.fks.has(fk) : a.rks.has(rk)));
  }
  // Reads begun at AT landed (KEYS: "s:" a scan, which covers every
  // repository shown; "e:<key>" an open diff): the changes of Rift's answered
  // before AT were waiting for them, and one that waits for nothing more
  // goes from the list (settleActs()).
  landed(keys, at, cx) {
    let any = false;
    const scan = keys.some(k => k.startsWith("s:"));
    for (const a of this.acts) {
      if (a.done === null || a.done >= at || !a.need) continue;
      for (const k of [...a.need]) if (keys.includes(k) || (scan && k.startsWith("s:"))) a.need.delete(k);
      if (!a.need.size) any = true;
    }
    if (any) this.settleActs(cx);
  }
  settleActs(cx) {
    const left = [];
    for (const a of this.acts) {
      if (a.done !== null && a.need && !a.need.size) { a.settled?.(a, cx); continue; }
      left.push(a);
    }
    this.acts = left;
    cx?.notify?.();
  }
  // Whether lines of files FKS, numbered as the screen shows them, may not
  // be where the program would look now: a change of Rift's to one of them
  // that moves its lines isn't read back yet (a throw-away, an undo, code or
  // a change put in; and in todo and staged, whose lines are numbered from
  // the index, a review too). A whole file has no numbers: it never waits.
  shifting(fks, src) {
    return this.acts.some(a => (a.kind !== "stage" || src === "todo" || src === "staged") && [...fks].some(fk => a.fks.has(fk)));
  }

  // What files FKS look like now, to put back exactly (restore()): each one's
  // entry in every root that lists it (and which view that root is of), each
  // open diff of it, and the change of Rift's each shows (owner).
  snapshot(fks) {
    const files = [], roots = new Map(), diffs = [];
    for (const r of this.roots) {
      roots.set(rootKeyOf(r), JSON.stringify(r.src ?? null));
      const top = topOf(r);
      for (const f of r.files ?? []) if (fks.has(fkOf(r.machine ?? null, top, f.path))) files.push([rootKeyOf(r), f]);
    }
    for (const e of this.opened.values()) if (fks.has(this.entryFk(e))) diffs.push([e, e.diff, e.failed]);
    return { fks, files, roots, diffs, view: viewKey(this.source()), owner: new Map([...fks].map(fk => [fk, this.owner.get(fk) ?? null])) };
  }
  // SNAP put back, for its files ONLY: their entries in the roots it saw (of
  // the same view), the open diffs it had (the same ones, still open), and
  // the change each showed. INTO: a view kept for coming back to (b: the
  // view the change was asked in, or the one shown still reading), as it
  // was kept: its list and its open diffs (the change each showed is one
  // for every view, put back with the view shown).
  restore(snap, only = snap?.fks, into = null) {
    if (!snap) return;
    this.editRoots(r => {
      const key = rootKeyOf(r);
      if (snap.roots.get(key) !== JSON.stringify(r.src ?? null)) return null;
      const top = topOf(r), mine = f => only.has(fkOf(r.machine ?? null, top, f.path));
      const was = r.files ?? [];
      const files = [...was.filter(f => !mine(f)), ...snap.files.filter(([k, f]) => k === key && mine(f)).map(([, f]) => f)]
        .sort((a, b) => byPath(a.path, b.path));
      if (sameList(files, was)) return null;
      // (The root's counts move with its files'.)
      const sum = (list, k) => list.reduce((n, f) => n + (f[k] ?? 0), 0);
      return { files, add: (r.add ?? 0) + sum(files, "add") - sum(was, "add"), del: (r.del ?? 0) + sum(files, "del") - sum(was, "del") };
    }, into ?? this);
    const open = into ? new Set(into.open ?? []) : null;
    for (const [e, diff, failed] of snap.diffs) {
      if (!only.has(this.entryFk(e)) || e.diff === diff || (into ? !open.has(e) : this.opened.get(e.key) !== e)) continue;
      if (!into && e.diff && diff && e.diff.patch !== diff.patch) this.dropMarks(e);
      e.diff = diff;
      e.failed = failed;
    }
    if (into) return;
    for (const fk of only) { const o = snap.owner.get(fk); if (o) this.owner.set(fk, o); else this.owner.delete(fk); }
  }
  // New file lists (and counts) for the roots EDIT changes (EDIT(root): what
  // changes, or null), in IN's list (the view shown, or one kept: their
  // roots and spaces). Each root changed is a new object, and so is each
  // list that holds it (its roots, its spaces, a space's roots), so build()
  // sees it; the rest stay the same objects.
  editRoots(edit, into = this) {
    const swap = new Map();
    for (const r of into.roots ?? []) { const patch = edit(r); if (patch) swap.set(r, { ...r, ...patch }); }
    if (!swap.size) return;
    into.roots = into.roots.map(r => swap.get(r) ?? r);
    into.spaces = (into.spaces ?? []).map(p => p.roots.some(r => swap.has(r)) ? { ...p, roots: p.roots.map(r => swap.get(r) ?? r) } : p);
  }
  // Every entry of files FKS as FN(entry) makes it (a new object; null: as
  // it is), in each root that lists it, whose counts move with its own; ACT
  // is the change they show now.
  editFiles(fks, fn, act) {
    this.editRoots(r => {
      const top = topOf(r);
      let add = 0, del = 0, hit = false;
      const files = (r.files ?? []).map(f => {
        if (!fks.has(fkOf(r.machine ?? null, top, f.path))) return f;
        const g = fn(f);
        if (!g) return f;
        hit = true;
        add += (g.add ?? 0) - (f.add ?? 0);
        del += (g.del ?? 0) - (f.del ?? 0);
        return g;
      });
      return hit ? { files, ...(add || del ? { add: (r.add ?? 0) + add, del: (r.del ?? 0) + del } : {}) } : null;
    });
    if (act) for (const fk of fks) this.owner.set(fk, act);
  }
  // The open diffs of files FKS, with each line PICK chooses as FN(line)
  // makes it: new objects for those lines, their hunks and the diff, the
  // rest the same; ACT is the change they show now.
  editLines(fks, pick, fn, act) {
    for (const e of this.entriesOf(fks)) {
      const d = e.diff;
      if (!d?.hunks) continue;
      let any = false;
      const hunks = d.hunks.map(h => {
        let hit = false;
        const lines = h.lines.map(l => { if (!pick(l)) return l; hit = true; return fn(l); });
        if (!hit) return h;
        any = true;
        return { ...h, lines };
      });
      if (any) e.diff = { ...d, hunks };
    }
    if (act) for (const fk of fks) this.owner.set(fk, act);
  }
  // FK shows what a read begun at AT said, other than what it showed (KIND:
  // the scan's entry, an open diff's): still the change of Rift's that made
  // it when that's the change's own read after its answer; else nobody's.
  readChanged(kind, fk, at) {
    const a = this.owner.get(fk);
    if (!a) return;
    const k = `${kind}\u0000${fk}`;
    if (a.done !== null && a.done < at && !a.back.has(k)) { a.back.add(k); return; }
    this.owner.delete(fk);
  }

  // One of Rift's own changes, shown at once. ACT: { kind (stage, discard,
  // undo, apply), jobs (each { fks, rk, effect }: one run of the program),
  // run(act, cx) (the program's part: null when all went, else the first job
  // that didn't), finish(act, failed, cx), settled(act, cx), dropped(act, cx),
  // after (the change it builds on) }. Each job's files are kept as they
  // show (to put back exactly when the program refuses it), then its effect
  // shows what it does (new objects). It goes to the program when the ones
  // asked before it are answered: one at a time, in order. CLEAR: the marks
  // and the visual mode go with it (back if it's refused).
  startAct(act, cx, clear = false) {
    act.n = ++this.clock;
    act.done = null;
    act.need = null;
    act.back = new Set();
    act.fks = new Set(act.jobs.flatMap(j => [...j.fks]));
    act.rks = new Set(act.jobs.map(j => j.rk).filter(Boolean));
    act.marks = this.marks;
    act.visual = this.visual;
    act.cleared = clear;
    act.view = viewKey(this.source());
    if (clear) { this.marks = new Set(); this.visual = null; }
    // A new change of Rift's (not an undo or a redo) forgets what could be
    // redone, as editors do: the way back from here is u. (Kept with it: a
    // change refused whole changed nothing, and then it comes back,
    // putBack(); and so is what an undo asked before it puts back after
    // it was asked, redosFor().)
    if (act.kind !== "undo") { act.redosWere = this.redos; this.redos = []; }
    for (const j of act.jobs) { j.prev = this.snapshot(j.fks); j.effect?.(act); }
    this.acts.push(act);
    this.queue.push(act);
    this.settle(cx);
    this.pump(cx);
    cx?.notify?.();
    return act;
  }
  // A change waits its turn, or the program is doing one ("Changing…").
  get busy() { return Boolean(this.running) || this.queue.length > 0; }
  // The next change in line goes to the program; its answer either keeps
  // what shows (and its files are read back) or puts it back. Whatever
  // goes wrong in Rift itself on the way (a mistake of its own, not the
  // program's refusal) is said, and the next change still goes: the files
  // are read back as they are, and nothing waits for this one any more.
  pump(cx) {
    if (this.running || !this.queue.length || !cx) return;
    const act = this.queue.shift();
    this.running = act;
    cx.spawn(async cx => {
      let failed = null, readBack = false;
      try { failed = await act.run(act, cx); }
      catch (e) { this.error = { code: "exec", message: String(e?.message ?? e) }; failed = 0; }
      act.done = ++this.clock;
      const refused = typeof failed === "number" ? failed : null;
      try {
        try {
          if (refused !== null) this.putBack(act, refused, cx);
          act.finish?.(act, refused, cx);
        } finally {
          this.readBackAct(act, cx);
          readBack = true;
        }
      } catch (e) {
        this.error ??= { code: "internal", message: `Something went wrong in Rift after the change: ${String(e?.message ?? e)}` };
      } finally {
        if (!readBack) this.acts = this.acts.filter(a => a !== act);
        this.running = null;
        this.pump(cx);
        this.settle(cx);
        cx.notify();
      }
    });
  }
  // ACT's jobs from FROM on were refused (or never done): what they showed
  // goes, and the screen is as it was before them; so does the view the
  // change was asked in, when it isn't the one shown (kept for b: as it
  // comes back at once). A change asked after it that was shown on top of
  // those files (or that undoes ACT) can't go now: it goes too, the newest
  // first (ACT.dropped says how many). The marks each took (m, d) on what
  // didn't go come back, in the view shown.
  putBack(act, from, cx) {
    const failed = act.jobs.slice(from), mine = new Set(failed.flatMap(j => [...j.fks])), fks = new Set(mine);
    const drop = [];
    for (const q of this.queue) {
      if (q.after === act || [...q.fks].some(fk => fks.has(fk))) { drop.push(q); for (const fk of q.fks) fks.add(fk); }
    }
    const shown = viewKey(this.source());
    const back = j => {
      this.restore(j.prev);
      // The view it was asked in, kept: put back there too (or the view
      // shown, still reading: what it keeps to bring back).
      const v = j.prev?.view, kept = v === shown ? (this.comeBack?.view === v ? this.comeBack : null) : v ? this.views.get(v) : null;
      if (kept) this.restore(j.prev, j.prev.fks, kept);
    };
    for (const q of [...drop].reverse()) {
      for (const j of [...q.jobs].reverse()) back(j);
      q.dropped?.(q, cx);
    }
    this.queue = this.queue.filter(q => !drop.includes(q));
    this.acts = this.acts.filter(q => !drop.includes(q));
    for (const j of [...failed].reverse()) back(j);
    // Refused whole (none of it went): what could be redone before it can
    // be again (U lit again), unless a change of Rift's asked since forgets
    // it (passRedos()); and so for each change dropped with it (never made),
    // the newest first, so the oldest end up first.
    for (const q of [...drop].reverse()) this.passRedos(q);
    if (from === 0) this.passRedos(act);
    // The marks they took on what didn't go, back (unless others were made since).
    this.build();
    const fkOfRow = r => !r ? null : r.kind === "file" ? this.rowFk(r) : r.e ? this.entryFk(r.e) : null;
    const took = [[act, mine], ...drop.map(q => [q, q.fks])].filter(([a]) => a.cleared && a.view === shown);
    const marks = [...new Set(took.flatMap(([a, on]) => [...(a.marks ?? [])].filter(id => on.has(fkOfRow(this.rows[this.index?.get(id)])))))];
    if (!this.marks.size && marks.length) { this.marks = new Set(marks); this.visual = act.visual; }
    act.dropped = drop.length;
    // (Why it was refused is on the line at the bottom: so is what else didn't go.)
    if (drop.length && this.error?.message) this.error = { ...this.error, message: `${this.error.message} (and ${drop.length === 1
      ? "the change asked after it wasn't made" : `the ${drop.length} changes asked after it weren't made`})` };
  }
  // ACT answered: what it touched is read again (the scan, and each open
  // diff of its files), which shows them as they are now; until that lands
  // nothing older is used for them (guarded()). Files it can't name (an
  // undo Rift has no record of): everything.
  readBackAct(act, cx) {
    const whole = !act.fks.size;
    const entries = whole ? [...this.opened.values()] : this.entriesOf(act.fks, null);
    act.need = new Set(["s:", ...entries.map(e => `e:${e.key}`)]);
    if (whole) this.patches = {};
    else for (const k of Object.keys(this.patches)) if (act.fks.has(k.slice(k.indexOf("\u0001") + 1))) delete this.patches[k];
    this.load(cx, act.kind, !whole);
    for (const e of entries) this.loadEntry(e, cx);
  }

  // ---------------------------------------------------------------- who made each change

  // Who made each change, from what Herdr already knows: which agents are
  // working (or waiting on you) in which space, and RAM's own git watch
  // says what each file's change is now. A change that shows up (a new
  // file in the list, or new counts) is put down to every agent working,
  // just before, in a space with a folder in that repository, or to Rift
  // (a change it just made, and who it came from); a change none of them
  // made (yours, a git pull, a formatter: Rift can't tell them apart) adds
  // nobody. A file keeps every agent that changed it, each with when, until
  // it has nothing left to commit (it leaves git's list). Nothing is
  // written down: what was changed before Rift started watching has no
  // name. Every space is watched, shown or not. It reads Herdr only when
  // something can have changed (tick(), moved()): an agent that worked in
  // between is known by its state's `since` (when it last changed):
  // working, or waiting on you, now; or not any more, its state changed
  // since Rift last looked (or done, unseen, the first time Rift sees it):
  // working until then. Whether any file's agents changed (put down, or
  // forgotten).
  watchWho() {
    const now = Date.now();
    const seen0 = this.agentsSeen ??= new Map(), listed = new Set();
    for (const a of agents() ?? []) {
      const name = a.program?.name || a.app || "an agent", since = Number(a.since) || 0;
      const busy = a.status === "working" || a.status === "blocked", was = seen0.get(a.address);
      listed.add(a.address);
      seen0.set(a.address, { since, busy });
      const at = busy ? now : since > 0 && (was ? was.busy || since !== was.since : a.status === "done") ? since : null;
      if (at === null) continue;
      if (!this.working.has(a.space)) this.working.set(a.space, new Map());
      const m = this.working.get(a.space);
      m.set(name, Math.max(m.get(name) ?? 0, at));
    }
    // (An agent Herdr no longer lists is forgotten: back, it's new to Rift.)
    for (const k of [...seen0.keys()]) if (!listed.has(k)) seen0.delete(k);
    const git = this.view.gitInfo;
    const looks = this.looksSeen = new Map();
    if (!git?.git) return false;
    // Each repository once (its machine and top), with every space that has
    // a folder in it. A place whose look isn't a repository's now (not in
    // yet, or a look that failed: one over ssh) keeps the one it had (HELD),
    // whose files stay as they were: its look back isn't every file anew.
    const repos = new Map(), held = new Set(), repoOf = new Map(), wasOf = this.repoOf ?? new Map();
    for (const p of this.placesOf(spaces())) {
      for (const folder of p.folders) {
        const k = JSON.stringify([p.machine, folder]), g = git.git[k];
        looks.set(k, g);
        if (!g?.top) { if (wasOf.has(k)) { repoOf.set(k, wasOf.get(k)); held.add(wasOf.get(k)); } continue; }
        const rk = rkOf(p.machine, g.top);
        repoOf.set(k, rk);
        if (!repos.has(rk)) repos.set(rk, { g, ids: new Set(), machine: p.machine ?? null });
        repos.get(rk).ids.add(p.s.id);
      }
    }
    this.repoOf = repoOf;
    const seen = new Set(), known = this.whoRepos ??= new Set(), logs = this.whoLogs ??= new Map();
    let changed = false;
    for (const [rk, { g, ids, machine }] of repos) {
      // A repository seen the first time (Rift just started, a space opened
      // on it, its first look in): what it shows was there before.
      const first = !known.has(rk);
      known.add(rk);
      // What RAM's watch saw written in it since the last look (this
      // computer's, watched; from its top): read only when it logged more.
      const n = logs.get(rk), newest = git.logged?.(g.repo) ?? 0;
      const log = n !== undefined && newest > n && git.since ? git.since(g.repo, n) : null;
      logs.set(rk, newest);
      for (const f of g.files ?? []) {
        const key = fkOf(machine, g.top, f.path);
        if (seen.has(key)) continue;
        seen.add(key);
        const mark = `${f.xy}:${f.add}:${f.del}`;
        const was = this.last.get(key);
        this.last.set(key, mark);
        if (first) continue;
        // A file git doesn't track yet has no lines counted (git.js: ?:0:0,
        // however it's edited): the watch seeing it written is its change.
        const wrote = f.xy === "?" && Boolean(log?.paths?.has(f.path));
        if (was === mark && !wrote) continue;
        // Staging (a review) changes git's letters, not the file: who made
        // the change stays who it was. (A new file reviewed, ? to A, or that
        // taken back: git.js counts its lines only once it's added, so its
        // counts move too, from or to ?'s none.)
        const counts = m => m.slice(m.indexOf(":")), added = m => m.startsWith("A:"), fresh = m => m === "?:0:0";
        if (!wrote && was !== undefined && (counts(was) === counts(mark) || (fresh(was) && added(mark)) || (added(was) && fresh(mark)))) continue;
        const mine = this.mine.get(key);
        if (mine) this.mine.delete(key);
        const names = mine && now - mine.at < MINE_MS ? [mine.from]
          : [...ids].flatMap(id => [...(this.working.get(id) ?? new Map())].filter(([, at]) => now - at < WHO_MS).map(([n]) => n));
        const made = names.filter(n => n && n !== "you");
        if (!made.length) continue;
        const who = this.who.get(key) ?? new Map();
        for (const n of made) who.set(n, now);
        this.who.set(key, who);
        changed = true;
      }
    }
    // A file that left git's list (nothing left to commit) forgets who made
    // it, unless its repository's look isn't in now (HELD, and no other
    // place's look names it); a repository no place has any more is new to
    // Rift if it's back.
    for (const key of [...this.last.keys()]) {
      const rk = key.slice(0, key.lastIndexOf("\u0000"));
      if (seen.has(key) || (held.has(rk) && !repos.has(rk))) continue;
      this.last.delete(key);
      if (this.who.delete(key)) changed = true;
    }
    for (const rk of [...known]) if (!repos.has(rk) && !held.has(rk)) { known.delete(rk); logs.delete(rk); }
    return changed;
  }
  // Every agent that changed F in root R since it last had nothing to
  // commit, as far as Rift saw it: [{ name, at }], the newest first ([]
  // when none did, or before Rift was watching).
  whoOf(r, f) {
    const w = this.who.get(fkOf(r.machine ?? null, topOf(r), f.path));
    return w ? [...w].map(([name, at]) => ({ name, at })).sort((a, b) => b.at - a.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) : [];
  }
  // Those agents in words, as of now: ["Codex just now", "Kiro 5m ago"].
  whoWords(r, f) { return this.whoOf(r, f).map(a => { const w = ago(a.at); return `${a.name} ${w === "now" ? "just now" : `${w} ago`}`; }); }
  // Changes Rift itself makes (in ROOT, on MACHINE) are put down to whoever
  // they came from.
  noteMine(root, paths, from, machine = null) {
    const now = Date.now();
    for (const path of paths ?? []) this.mine.set(fkOf(machine, root, path), { from: from || "you", at: now });
  }

  // ---------------------------------------------------------------- reviewed is staged

  // What m and d act on. What's marked wins over the cursor: the marked
  // files whole, the marked lines (of open diffs) as lines, and both kinds
  // as one action (a file marked whole takes its marked lines with it).
  // With nothing marked: the change (the hunk) the cursor is in, on one of
  // its lines or its header; else the file it's on, or on a space's row
  // every changed file of that space. GROUPS: the lines by file, only a
  // changed file's (a place shows a file as it is): [{ e, owner, rows,
  // lines }], LINES the changed lines among them; FILES: file rows, each
  // file once; LINES (the flag): whether lines were what was asked for (the
  // marked rows, or the cursor's place), for what's said when nothing goes.
  targets() {
    const marked = this.markedLines(), files = this.uniqueFiles(this.markedFiles());
    if (marked.length || files.length) {
      const whole = new Set(files.map(r => this.rowFk(r)));
      return { groups: this.lineGroups(marked).filter(g => !whole.has(this.rowFk(g.owner))), files, lines: marked.length > 0 };
    }
    const r = this.row();
    if (r?.e && (r.kind === "line" || r.kind === "pair" || r.kind === "hunk")) {
      return { groups: this.lineGroups(this.rows.filter(x => (x.kind === "line" || x.kind === "pair") && x.e === r.e && x.hi === r.hi)),
        files: [], lines: true };
    }
    const shown = r?.kind === "file" ? [r] : r?.kind === "space" ? this.uniqueFiles(this.rows.filter(x => x.kind === "file" && x.p.s.id === r.p.s.id)) : [];
    return { groups: [], files: shown, lines: false };
  }
  // ROWS (lines of open diffs) by the changed file each is in: [{ e, owner, rows, lines }].
  lineGroups(rows) {
    return this.groups(rows).filter(g => g.e.kind === "file" && g.owner)
      .map(g => ({ ...g, lines: g.rows.flatMap(x => this.changedOf(x)) }));
  }
  // m: reviewed. What's under it is staged (targets()): what's marked, else
  // the change the cursor is in, else the file (a space's files). When all
  // of that is reviewed already, m takes the review back (unstages it); in
  // staged, where everything shown is reviewed, it always does. u puts it
  // back as it was. It shows at once (the lines reviewed or not, the file's
  // counts), and the program's answer reads the files back; a refusal puts
  // the screen back and says why. Another m while one is on its way waits
  // its turn, except on lines of a file whose lines the one before may move
  // (in todo and staged: a review moves the index's numbers), or whose diff
  // shows as its view left it until it's read again (b): that one is said,
  // for another m in a moment.
  review(cx) {
    if (this.held(cx)) return;
    const src = this.source().kind;
    if (src === "show") { this.say("A commit is already made: m reviews what isn't committed yet", cx); return; }
    const { groups, files, lines: onLines } = this.targets();
    const lines = groups.flatMap(g => g.lines);
    if (!lines.length && !files.length) {
      this.say(groups.length ? "Nothing changed there to review" : onLines ? "m reviews a change: put the cursor on one"
        : "m reviews: put the cursor on a file, a line or a change", cx);
      return;
    }
    if (files.some(x => !x.r.repo)) { this.say("Only files in a repository can be reviewed", cx); return; }
    if (files.some(x => x.f.conflict)) { this.say(`${files.find(x => x.f.conflict).f.path} is in a merge conflict: git settles that (lazygit, ^b g)`, cx); return; }
    // All of it reviewed already: the review taken back, else what isn't is reviewed.
    const unstage = src === "staged" || (lines.every(l => l.reviewed === true) && files.every(x => x.f.todo === false));
    const srcArgs = src === "todo" || src === "staged" ? ["--source", src] : [];
    const jobs = [];
    for (const g of groups) {
      const mine = unstage ? g.lines : g.lines.filter(l => l.reviewed !== true);
      if (!mine.length) continue;
      const fk = this.rowFk(g.owner), keys = new Set(mine.map(lineKey)), on = !unstage;
      jobs.push({ r: g.owner.r, path: g.owner.f.path, e: g.e, fks: new Set([fk]), rk: rkOf(g.owner.r.machine ?? null, topOf(g.owner.r)),
        args: ["--path", g.owner.f.path, "--lines", specOf(mine), ...srcArgs],
        effect: act => this.reviewLines(fk, keys, mine, on, src, act) });
    }
    const n = groups.reduce((k, g) => k + (unstage ? g.lines : g.lines.filter(l => l.reviewed !== true)).length, 0);
    const linesWhat = groups.length === 1 ? `${count(n, "line")} of ${groups[0].owner.f.path}` : count(n, "line");
    const still = jobs.find(j => this.shifting(j.fks, src));
    if (still) { this.say(`${baseName(still.path)} is still changing: m again in a moment`, cx); return; }
    const old = jobs.find(j => j.e.asLeft);
    if (old) { this.say(`${baseName(old.path)} is being read again: m again in a moment`, cx); return; }
    const whole = unstage ? files.filter(x => x.f.staged) : files.filter(x => x.f.todo !== false);
    const byRoot = new Map();
    for (const x of whole) {
      const k = `${x.r.machine ?? ""}\u0000${x.r.root}`;
      if (!byRoot.has(k)) {
        // (A whole file needs no numbers, so no source, but in staged: there
        // the program is told which view the review goes back from.)
        const j = { r: x.r, args: src === "staged" ? [...srcArgs] : [], fks: new Set(), rk: rkOf(x.r.machine ?? null, topOf(x.r)) };
        j.effect = act => this.reviewWhole(j.fks, !unstage, src, act);
        byRoot.set(k, j);
      }
      byRoot.get(k).args.push("--path", x.f.path);
      byRoot.get(k).fks.add(this.rowFk(x));
    }
    jobs.push(...byRoot.values());
    const filesWhat = whole.length === 1 ? whole[0].f.path : count(whole.length, "file");
    const what = [n ? linesWhat : "", whole.length ? filesWhat : ""].filter(Boolean).join(" and ");
    if (!jobs.length) { this.say("Nothing to review there", cx); return; }
    this.startAct({ kind: "stage", undoable: true, jobs, did: unstage ? `taking back the review of ${what}` : `reviewing ${what}`,
      run: async (act, cx) => {
        act.parts = [];
        for (const [k, j] of act.jobs.entries()) {
          const out = await this.ask(j.r.machine, ["stage", "--root", j.r.root, ...j.args, ...(unstage ? ["--unstage"] : [])], cx);
          if (!out) return k;
          if (out.undo) act.parts.push([{ root: j.r.root, machine: j.r.machine ?? null, undo: out.undo }, j]);
        }
        return null;
      },
      finish: (act, failed, cx) => {
        if (act.parts.length) this.remember(`${unstage ? "the review of" : "reviewing"} ${what}`, null, null, "review",
          act.parts.map(([part]) => part), act, act.parts.map(([, j]) => j));
        if (failed === null) this.say(unstage ? `Took the review back: ${what}` : `Reviewed ${what}`, cx);
      } }, cx, true);
  }
  // m at once, on lines: the open diffs of file FK show the lines KEYS names
  // (LINES) reviewed (ON) or not, and its entry counts them: how much of it
  // is reviewed, and in todo (what isn't staged) what's left of it too; in
  // staged (what is), the lines a review taken back leaves it with.
  reviewLines(fk, keys, lines, on, src, act) {
    this.editLines(new Set([fk]), l => changed(l) && keys.has(lineKey(l)), l => ({ ...l, reviewed: on }), act);
    const n = lines.length, plus = lines.filter(l => l.kind === "+").length, minusN = n - plus;
    this.editFiles(new Set([fk]), f => {
      if (typeof f.changed !== "number") return null;
      if (src === "staged") {
        // (Everything it shows is reviewed: what's left of it after the
        // review taken back, all of that still reviewed.)
        const changed2 = clamp(f.changed - n, 0, f.changed);
        return { ...f, changed: changed2, reviewed: changed2, staged: changed2 > 0 || Boolean(f.old_path && f.staged), todo: true,
          add: Math.max(0, (f.add ?? 0) - plus), del: Math.max(0, (f.del ?? 0) - minusN) };
      }
      const reviewed = clamp((f.reviewed ?? 0) + (on ? n : -n), 0, f.changed);
      const g = { ...f, reviewed, staged: on || reviewed > 0 || Boolean(f.old_path && f.staged), todo: reviewed < f.changed };
      if (src === "todo") { g.add = Math.max(0, (f.add ?? 0) - (on ? plus : -plus)); g.del = Math.max(0, (f.del ?? 0) - (on ? minusN : -minusN)); }
      return g;
    }, act);
  }
  // m at once, on whole files FKS: every changed line of their open diffs
  // reviewed (ON) or not, and each file all reviewed (or none of it).
  reviewWhole(fks, on, src, act) {
    this.editLines(fks, changed, l => ({ ...l, reviewed: on }), act);
    this.editFiles(fks, f => {
      const g = { ...f, staged: on || Boolean(f.old_path && f.staged), todo: !on };
      if (typeof f.changed === "number") g.reviewed = on ? f.changed : 0;
      if (src === "todo" && on) { g.add = 0; g.del = 0; }
      // (In staged a review taken back leaves nothing of the file to show.)
      if (src === "staged" && !on) { g.add = 0; g.del = 0; if (typeof f.changed === "number") g.changed = 0; }
      return g;
    }, act);
  }

  // d: throw away what isn't reviewed yet, after asking (targets()): what's
  // marked (each marked line with its partner, so a changed line goes back
  // whole; the marked files whole), else the change the cursor is in, else
  // the file. What you've reviewed (staged) is never thrown away. u puts it
  // back.
  discard(cx) {
    if (this.held(cx)) return;
    const src = this.source().kind;
    if (src === "show") { this.say("A commit can't be thrown away here: that's for git (lazygit, ^b g)", cx); return; }
    // (As the program refuses it: everything staged shows is reviewed.)
    if (src === "staged") { this.say("That's reviewed: Rift never throws a review away (m takes the review back first)", cx); return; }
    const { groups, files, lines: onLines } = this.targets();
    const all = groups.flatMap(g => g.lines);
    if (!all.length && !files.length) {
      this.say(groups.length ? "Nothing changed there to throw away" : onLines ? "d throws a change away: put the cursor on one"
        : "d throws a change away: put the cursor on a file, or on a change in its diff", cx);
      return;
    }
    if (files.some(x => !x.r.repo)) { this.say("Rift throws away only what git can bring back: files in a repository", cx); return; }
    // A changed line goes back whole: d takes each picked line's partner
    // too (withPartners()), so half of it marked is all of it.
    const lineItems = groups.map(g => ({ row: g.owner, lines: this.withPartners(g.e, g.lines.filter(l => l.reviewed !== true)) }))
      .filter(x => x.lines.length);
    const fileItems = files.filter(x => x.f.todo !== false).map(row => ({ row, lines: null }));
    if (!lineItems.length && !fileItems.length) { this.say("That's all reviewed: Rift never throws reviewed lines away (m takes the review back)", cx); return; }
    // (Lines a change of Rift's on its way may move, or lines of a diff
    // shown as its view left it, before it's read again (b): in a moment.)
    const still = lineItems.find(x => this.shifting(new Set([this.rowFk(x.row)]), src));
    if (still) { this.say(`${baseName(still.row.f.path)} is still changing: d again in a moment`, cx); return; }
    const old = lineItems.find(x => this.opened.get(x.row.id)?.asLeft);
    if (old) { this.say(`${baseName(old.row.f.path)} is being read again: d again in a moment`, cx); return; }
    // In the list's order, whichever kind each is.
    const at = x => this.index?.get(x.row.id) ?? 0;
    this.askDiscard([...lineItems, ...fileItems].sort((a, b) => at(a) - at(b)), cx);
  }
  askDiscard(items, cx) {
    const conflict = items.find(x => x.row.f.conflict);
    if (conflict) { this.say(`${conflict.row.f.path} is in a merge conflict: git settles that (lazygit, ^b g)`, cx); return; }
    const ask = this.discardWords(items);
    // What each one is as you're asked, so a change made meanwhile (an
    // agent's edit) is caught before anything goes: line numbers would name
    // other lines then, and a whole file would take the new edit with it.
    this.asking = { kind: "discard", items, source: this.source().kind, stamp: items.map(x => this.stampOf(x)) };
    openOverlay({ mod: "ram", kind: "dialog", width: 0.44, height: 0.4,
      props: { role: "rift-ask", text: ask.text, note: ask.note,
        items: ask.items.slice(0, 40), more: Math.max(0, ask.items.length - 40) } });
    cx.notify();
  }
  // d's question in plain words: what goes, and what it goes back to.
  //   one file's lines  "Throw away the change at line 40 of app.ts?"
  //                     "Line 40 goes back to how it was before. u undoes this."
  //   a file            "Throw away the changes to app.ts?" "It goes back to how
  //                     it was at the last commit (lines you reviewed stay). ..."
  //   a new file        "Delete notes.md?" "It's new, so throwing its change away deletes it. ..."
  //                     (its lines too, when they're all of it: rift discard
  //                     deletes a new file then)
  //   some of a new     "Throw away line 2 of notes.md?" "It's new, so line 2
  //   file's lines      goes and the rest of the file stays. ..." (the file stays)
  //   several files     "Throw away the changes to 3 files?", and a line for each.
  discardWords(items) {
    const UNDO = "u undoes this.";
    const whole = f => `goes back to how it was at the last commit${f.staged ? " (lines you reviewed stay)" : ""}`;
    // A new file's lines: only lines it adds, which go from it.
    const goes = x => { const w = this.lineWords(x); return `${w.name} ${this.addedCount(x) === 1 ? "goes" : "go"}`; };
    if (items.length === 1) {
      const x = items[0], f = x.row.f, name = baseName(f.path);
      if (isNew(f) && (!x.lines || this.allLines(x)))
        return { text: `Delete ${name}?`, note: `It's new, so throwing its change away deletes it. ${UNDO}`, items: [] };
      if (x.lines && isNew(f))
        return { text: `Throw away ${this.lineWords(x).name} of ${name}?`, note: `It's new, so ${goes(x)} and the rest of the file stays. ${UNDO}`, items: [] };
      if (x.lines) {
        const w = this.lineWords(x);
        return { text: `Throw away ${w.one ? "the change" : "the changes"} ${w.name ? `at ${w.name} of` : "in"} ${name}?`,
          note: `${cap(w.back)}. ${UNDO}`, items: [] };
      }
      return { text: `Throw away the changes to ${name}?`, note: `It ${whole(f)}. ${UNDO}`, items: [] };
    }
    return {
      text: items.every(x => x.lines) ? `Throw away these changes in ${count(items.length, "file")}?`
        : `Throw away the changes to ${count(items.length, "file")}?`,
      note: UNDO,
      items: items.map(x => isNew(x.row.f) && (!x.lines || this.allLines(x)) ? `${x.row.f.path} is new, so it's deleted`
        : x.lines && isNew(x.row.f) ? `${x.row.f.path}: ${goes(x)}, the rest of it stays (it's new)`
        : x.lines ? `${x.row.f.path}: ${this.lineWords(x).back}` : `${x.row.f.path} ${whole(x.row.f)}`),
    };
  }
  // How many lines X's lines add (a new file's are all added lines).
  addedCount(x) { return new Set((x.lines ?? []).filter(l => l.kind === "+").map(l => l.new)).size; }
  // LINES of open diff E, the ones d throws away, with each one's partner:
  // as side by side pairs them (sideBySide()), a run of removed lines beside
  // the added ones that replace it, the k-th with the k-th. So a changed line
  // goes back whole when only one of its halves is marked. A partner that's
  // reviewed (staged) stays: Rift never throws that away, and lineWords()
  // says what happens then. In the diff's order. ALL: every partner, reviewed
  // ones too (a message says what each line is: placeRuns()).
  withPartners(e, lines, all = false) {
    const hunks = e?.diff?.hunks ?? [];
    if (!hunks.length) return lines;
    const mine = new Set(lines);
    for (const h of hunks) {
      if (!h.lines.some(l => mine.has(l))) continue;
      for (const [a, b] of sideBySide(h.lines)) {
        if (!changed(a) || !changed(b)) continue;
        if (mine.has(a) && !mine.has(b) && (all || b.reviewed !== true)) mine.add(b);
        else if (mine.has(b) && !mine.has(a) && (all || a.reviewed !== true)) mine.add(a);
      }
    }
    return hunks.flatMap(h => h.lines).filter(l => mine.has(l));
  }
  // Whether X's lines are every changed line of their file, as rift discard
  // counts them: then a new file goes whole (deleted), as with no lines given.
  allLines(x) {
    const f = x.row.f, picked = this.addedCount(x) + new Set((x.lines ?? []).filter(l => l.kind === "-").map(l => l.old)).size;
    if (typeof f.changed === "number") return picked >= f.changed;
    const d = this.opened.get(x.row.id)?.diff;
    return Boolean(d && !d.truncated) && picked >= (d.hunks ?? []).flatMap(h => h.lines).filter(changed).length;
  }
  // A file's lines d throws away (X.lines), in words: NAME ("line 40",
  // "lines 40\u201342 and 50", "removed line 9"), ONE (a single change) and
  // BACK, what happens to them ("lines 40\u201342 go back to how they were
  // before", "removed line 9 comes back"). A line whose partner stays
  // reviewed goes alone, and says so: "line 40 goes (the line it replaced
  // stays removed: you reviewed that)", "removed line 40 comes back (the line
  // that replaced it stays: you reviewed that)".
  lineWords(x) {
    const runs = this.discardRuns(x);
    const added = runs.filter(r => !r.removed), removed = runs.filter(r => r.removed);
    const span = r => r.first === r.last ? `${r.first}` : `${r.first}\u2013${r.last}`;
    const list = rs => rs.length === 1 ? span(rs[0]) : `${rs.slice(0, -1).map(span).join(", ")} and ${span(rs.at(-1))}`;
    const single = rs => rs.length === 1 && rs[0].first === rs[0].last;
    const named = (rs, word) => rs.length ? `${word}${single(rs) ? "line" : "lines"} ${list(rs)}` : "";
    const said = (fate, word, one, many) => {
      const rs = runs.filter(r => r.fate === fate);
      return rs.length ? `${named(rs, word)} ${single(rs) ? one : many}` : "";
    };
    const back = [said("back", "", "goes back to how it was before", "go back to how they were before"),
      said("goes", "", "goes (the line it replaced stays removed: you reviewed that)",
        "go (the lines they replaced stay removed: you reviewed that)"),
      said("comes", "removed ", "comes back", "come back"),
      said("stays", "removed ", "comes back (the line that replaced it stays: you reviewed that)",
        "come back (the lines that replaced them stay: you reviewed that)")].filter(Boolean).join(", and ");
    const a = named(added, ""), b = named(removed, "removed ");
    // (An "and" in the first part already: a comma before the second's.)
    const name = a && b ? `${a}${a.includes(" and ") ? "," : ""} and ${b}` : a || b;
    return { name, one: new Set(runs.map(r => r.change)).size === 1, back: back || "they go back to how they were before" };
  }
  // X's lines as runs, a change at a time (a change: changed lines with no
  // unchanged one between them): the lines it adds, by their numbers in the
  // file, in runs that follow on; a change whose lines here only remove, by
  // the numbers those had (removed). Each run's FATE: "back" (added lines
  // that go back to how they were, the lines they replaced with them),
  // "comes" (removed lines that come back), and for a line whose partner
  // (withPartners()) stays reviewed: "goes" (an added line that goes, what
  // it replaced staying removed) or "stays" (a removed line that comes back
  // beside the line that replaced it).
  discardRuns(x) {
    const e = this.opened.get(x.row.id), at = new Map(), partner = new Map();
    for (const [hi, h] of (e?.diff?.hunks ?? []).entries()) {
      for (const [li, l] of h.lines.entries()) at.set(l, [hi, li]);
      for (const [p, q] of sideBySide(h.lines)) if (changed(p) && changed(q)) { partner.set(p, q); partner.set(q, p); }
    }
    // The change a line is in: its hunk, and where its run of changed lines
    // starts (git's "\ No newline" note between two changed lines doesn't
    // end it: sideBySide()).
    const inRun = (lines, i) => changed(lines[i]) || (lines[i]?.kind === "\\" && changed(lines[i - 1]) && changed(lines[i + 1]));
    const changeOf = l => {
      const w = at.get(l);
      if (!w) return "?";
      const lines = e.diff.hunks[w[0]].lines;
      let i = w[1];
      while (i > 0 && inRun(lines, i - 1)) i--;
      return `${w[0]}:${i}`;
    };
    const byChange = new Map();
    for (const l of x.lines ?? []) {
      const k = changeOf(l);
      if (!byChange.has(k)) byChange.set(k, []);
      byChange.get(k).push(l);
    }
    const going = new Set(x.lines ?? []);
    const alone = l => { const p = partner.get(l); return Boolean(p) && !going.has(p) && p.reviewed === true; };
    const nums = (ls, kind, lone) => ls.filter(l => l.kind === kind && alone(l) === lone)
      .map(l => (kind === "-" ? l.old : l.new)).filter(n => typeof n === "number");
    // Change K's own lines ("hunk:start", changeOf()): its run of changed lines.
    const linesOf = k => {
      const [hi, from] = String(k).split(":").map(Number), lines = e?.diff?.hunks?.[hi]?.lines ?? [];
      const out = [];
      for (let i = from; i >= 0 && i < lines.length && inRun(lines, i); i++) if (changed(lines[i])) out.push(lines[i]);
      return out;
    };
    const runs = [];
    for (const [change, ls] of byChange) {
      const back = nums(ls, "+", false);
      // The removed lines of a change that adds lines go back with them when
      // all of it goes (what isn't reviewed). When only part of it goes, a
      // removed line beside no added one comes back on its own, and is said.
      const whole = linesOf(change).every(l => going.has(l) || l.reviewed === true);
      const comes = back.length && whole ? []
        : ls.filter(l => l.kind === "-" && !alone(l) && !going.has(partner.get(l))).map(l => l.old).filter(n => typeof n === "number");
      const fates = [["back", back], ["goes", nums(ls, "+", true)], ["comes", comes], ["stays", nums(ls, "-", true)]];
      for (const [fate, ns] of fates) {
        for (const n of [...new Set(ns)].sort((p, q) => p - q)) {
          const last = runs.at(-1);
          if (last && last.change === change && last.fate === fate && n === last.last + 1) last.last = n;
          else runs.push({ change, fate, first: n, last: n, removed: fate === "comes" || fate === "stays" });
        }
      }
    }
    return runs.sort((p, q) => p.removed - q.removed || p.first - q.first);
  }
  // What a throw-away is about, as it is now: its file's open diff (for some
  // of its lines) and the file's counts in the scan.
  stampOf(x) {
    const e = x.lines ? this.opened.get(x.row.id) ?? null : null;
    const f = this.rows.find(r => r.id === x.row.id)?.f ?? null;
    return JSON.stringify([e?.diff?.patch ?? null, f ? [f.status, f.add, f.del, f.changed, f.reviewed] : null]);
  }
  // The question answered yes: each file's lines (or its whole change)
  // thrown away by the program, one run per file or per repository. What
  // goes shows going at once (dimmed and struck, lines and files); the
  // program's answer reads the files back (no new diff is made here), and a
  // refusal puts them back as they were and says why.
  doDiscard(items, src, cx) {
    const jobs = [];
    const byRoot = new Map();
    for (const x of items) {
      const fk = this.rowFk(x.row), rk = rkOf(x.row.r.machine ?? null, topOf(x.row.r));
      if (x.lines) {
        const keys = new Set(x.lines.filter(changed).map(lineKey));
        jobs.push({ r: x.row.r, paths: [x.row.f.path], fks: new Set([fk]), rk,
          args: ["--path", x.row.f.path, "--lines", specOf(x.lines), ...(src === "todo" ? ["--source", "todo"] : [])],
          effect: act => this.editLines(new Set([fk]), l => changed(l) && l.reviewed !== true && keys.has(lineKey(l)), l => ({ ...l, going: true }), act) });
        continue;
      }
      const k = `${x.row.r.machine ?? ""}\u0000${x.row.r.root}`;
      if (!byRoot.has(k)) {
        const j = { r: x.row.r, paths: [], args: [], fks: new Set(), rk };
        // A whole file: what isn't reviewed goes; the file itself when
        // nothing of it is (it goes back to the last commit, or it's new and
        // goes whole).
        j.effect = act => {
          this.editLines(j.fks, l => changed(l) && l.reviewed !== true, l => ({ ...l, going: true }), act);
          this.editFiles(j.fks, f => isNew(f) || !f.staged ? { ...f, going: true } : null, act);
        };
        byRoot.set(k, j);
        jobs.push(j);
      }
      byRoot.get(k).paths.push(x.row.f.path);
      byRoot.get(k).args.push("--path", x.row.f.path);
      byRoot.get(k).fks.add(fk);
    }
    // (What it does, in words: the undo button's hint, and its record's once
    // the program answers, for the files that went.)
    const thrown = paths => `throwing away ${paths.length === 1 ? `the change to ${paths[0]}` : `the changes to ${count(paths.length, "file")}`}`;
    this.startAct({ kind: "discard", undoable: true, jobs, did: thrown([...new Set(jobs.flatMap(j => j.paths))]),
      run: async (act, cx) => {
        act.parts = [];
        act.paths = [];
        for (const [k, j] of act.jobs.entries()) {
          const out = await this.ask(j.r.machine, ["discard", "--root", j.r.root, ...j.args], cx);
          if (!out) return k;
          this.noteMine(topOf(j.r), out.files, "you", j.r.machine);
          if (out.undo) act.parts.push([{ root: j.r.root, machine: j.r.machine ?? null, undo: out.undo }, j]);
          act.paths.push(...j.paths);
        }
        return null;
      },
      finish: (act, failed, cx) => {
        const paths = act.paths ?? [];
        if (!paths.length) return;
        const what = paths.length === 1 ? paths[0] : count(paths.length, "file");
        act.did = thrown([...new Set(paths)]);
        if (act.parts.length) this.remember(`what was thrown away from ${what}`, null, null, "review",
          act.parts.map(([part]) => part), act, act.parts.map(([, j]) => j));
        if (failed === null) this.say(`Threw away ${paths.length === 1 ? `the change to ${paths[0]}` : `the changes to ${count(paths.length, "file")}`} \u00b7 u brings it back`, cx);
      } }, cx, true);
  }

  // What the next Esc takes off, one thing at a time: what waits, the
  // visual mode, a first key, the marks, the places, every open diff, the
  // find, the filter, then the keyboard. Right after a line typed ends, what
  // it kept comes first, so "Esc again" clears it as the bar says.
  escWill() {
    if (this.waits()) return "drop";
    if (this.typed === "find" && this.find) return "find";
    if (this.typed === "filter" && this.filter) return "filter";
    if (this.visual) return "visual";
    if (this.chord) return "chord";
    if (this.marks.size) return "marks";
    if (this.spots) return "places";
    if (this.opened.size) return "diffs";
    if (this.find) return "find";
    if (this.filter) return "filter";
    return "leave";
  }

  // ---------------------------------------------------------------- the two finds

  // Find, in the two kinds the search window has: f finds a file (the list
  // keeps only the changed files whose path has its letters in that order,
  // fuzzy as fzf, and lights them) and / finds in the changes (? going up):
  // every line the diffs show (added, removed, and the unchanged ones around
  // them) in every file the list has, lit as you type, n and N going from
  // one to the next and opening each file as they get to it. One line to
  // type in the footer, live as you type. f's: Enter keeps the filter, and
  // so does Esc (Esc again clears it), as Files' f does. /'s: Enter keeps
  // the find and goes to it, Esc clears it.
  startTyping(kind, back, cx) {
    // A filter can take the file whose diff something waits in off the screen.
    if (kind === "filter" && this.held(cx)) return;
    this.endTyping(false, cx, true);
    const state = InputState.new({ value: kind === "filter" ? this.filter : "",
      placeholder: kind === "filter" ? "the files whose path has these letters\u2026" : "find in the changes\u2026" });
    const row = { kind, state, back, done: false, origin: { id: this.row()?.id ?? null, at: this.at } };
    this.typing = row;
    // (A find starts from nothing: what was found before goes until it's typed.)
    if (kind === "find") { this.find = null; this.findGo = null; }
    state.on("submit", (_e, cx) => this.endTyping(true, cx));
    state.on("change", (_e, cx) => { if (this.typing === row) { this.liveLine(row, cx); cx.notify(); } });
    // A blur ends the line only when it lasts: Herdr takes the keys for a
    // moment as a menu closes, then hands them back (main.js gives them to
    // this line), and the window going to the back blurs it too.
    state.on("focus", () => { row.focused = true; });
    state.on("blur", (_e, cx) => {
      row.focused = false;
      cx.spawn(async cx => {
        await cx.sleep(80);
        if (row.done || row.focused || window()?.active === false) return;
        this.endTyping(true, cx, true);
        cx.notify();
      });
    });
    state.focus();
    cx?.notify?.();
  }
  // The line typed in the footer ends: Enter (COMMIT), Esc, or the keyboard
  // going elsewhere (COMMIT, QUIET: it stays where it went).
  endTyping(commit, cx = null, quiet = false) {
    const row = this.typing;
    if (!row || row.done) return;
    row.done = true;
    this.typing = null;
    let text = "";
    try { text = row.state.value().trim(); } catch (_) { text = ""; }
    if (cx) cx.timer.after(0, () => { try { row.state.release(); } catch (_) { /* gone */ } });
    if (row.kind === "find") {
      // Esc clears the find: nothing lit, the cursor back where typing
      // began. Enter keeps it for n and N and goes to its first line from
      // there (opening the file it's in); the keyboard going elsewhere
      // keeps it where it was.
      if (!commit && !quiet) { this.find = null; this.findGo = null; text = ""; this.backTo(row.origin, cx); }
      else {
        this.find = text ? { text, back: row.back } : null;
        if (text && commit && !quiet && cx) {
          this.findGo = { at: this.atId, from: row.origin.id, fromAt: row.origin.at, back: row.back, here: true, start: row.origin };
          this.askGrep(cx);
          this.goFind(cx);
        }
      }
    } else if (row.kind === "filter") { if (text !== this.filter) { this.filter = text; this.settle(cx); } }
    // "Esc again clears it": the next Esc takes off what this line kept.
    this.typed = text ? row.kind : null;
    if (!quiet) this.view.kbTake?.();
    cx?.notify?.();
  }
  liveLine(row, cx) {
    let text = "";
    try { text = row.state.value().trim(); } catch (_) { return; }
    if (row.kind === "filter") {
      if (text === this.filter) return;
      this.filter = text;
      this.settle(cx);
      return;
    }
    this.find = text ? { text, back: row.back } : null;
    this.findGo = null;
    if (!text) { this.backTo(row.origin, cx); return; }
    this.askGrep(cx);
    this.preview(row, cx);
  }
  // The cursor back on the row ORIGIN names (where a line typed began).
  backTo(origin, cx) {
    const i = this.rows.findIndex(r => r.id === origin.id);
    this.moveTo(i >= 0 ? i : origin.at, cx);
  }
  // As a find is typed: the cursor on the first line that has it from where
  // typing began (that row itself counts), a file not read yet standing for
  // its lines; with none (or none known yet), where typing began.
  preview(row, cx) {
    const q = this.find?.text, i = this.rows.findIndex(r => r.id === row.origin.id), from = i >= 0 ? i : row.origin.at;
    const t = q ? this.findWalk(q, row.back, from, true) : null;
    this.moveTo(t && !t.wait ? t.i : from, cx);
  }
  // n and N: the next line found, or the one before (going round).
  findStep(back, cx) {
    const q = this.find?.text;
    if (!q) { this.say("/ finds in the changes: type what to look for", cx); return; }
    this.askGrep(cx);
    this.findGo = { at: this.atId, from: this.atId, fromAt: this.at, back, here: false, start: { id: this.atId, at: this.at } };
    this.goFind(cx);
  }
  // Where findGo says to go, from its row (BACK: up; HERE: that row itself
  // counts): a line on the list goes the cursor there; a file not read
  // opens, and the cursor goes on into it once it's read (findLanded()); a
  // folded space opens, and it looks again. While the program's search
  // isn't in for a file on the way, it waits for it (askGrep() comes back
  // here); a key that moves the cursor meanwhile drops it. Nothing found
  // (the files looked in on the way had none): said, and the cursor back
  // where the walk began (START).
  goFind(cx) {
    const q = this.find?.text;
    for (let n = 0; n <= this.spaces.length; n++) {
      const go = this.findGo;
      if (!go || go.into || !q) return;
      if (go.at !== this.atId) { this.findGo = null; return; }
      const k = go.from ? this.rows.findIndex(r => r.id === go.from) : -1;
      const t = this.findWalk(q, go.back, k >= 0 ? k : go.fromAt ?? this.at, go.here);
      if (t?.wait) return;
      this.findGo = null;
      if (!t) {
        if (go.start && this.atId !== go.start.id) this.backTo(go.start, cx);
        this.say(`Nothing in the changes has \u201c${q}\u201d`, cx);
        return;
      }
      const r = this.rows[t.i];
      if (t.how === "space") { this.toggleFold(r.p.s.id); this.settle(cx); this.findGo = go; continue; }
      this.moveTo(t.i, cx);
      if (t.how === "file") {
        // (A file this walk opens, not one open before, is marked with what
        // the find looks for: once it's read, nothing of that in it, it
        // closes again, whichever walk waits by then (findLanded()). Its
        // read lands after this: loadEntry() awaits the program.)
        const fresh = !this.opened.has(r.id);
        this.findGo = { into: r.id, back: go.back, start: go.start };
        const e = this.openEntry(r, cx);
        if (fresh) e.lookFor = q;
        this.settle(cx);
      }
      return;
    }
  }
  // A file a find opened is read (or couldn't be): the cursor goes to its
  // first line that has the find (its last, going up), or on to the next
  // line found after it when none of its lines has it now. One the find
  // opened to look in (LOOKFOR: what it looked for, goFind()) is looked in
  // once, at its first read that lands: with none of that in it, it closes
  // again, whichever walk waits by then (n again before the read, N gone on
  // past it, another key that dropped the walk), unless the cursor is in it
  // (its row, or the row saying it's being read); one open before stays
  // open, and so does one that has it. A walk doesn't look in it again for
  // this search (grepHits(): none).
  findLanded(e, cx) {
    const go = this.findGo, lookFor = e.lookFor ?? null;
    if (lookFor !== null) e.lookFor = null;
    const into = go?.into === e.key;
    if (into) this.findGo = null;
    const q = this.find?.text;
    if (into && q && this.atId === e.key) {
      this.settle(cx);
      const m = finder(q), i = this.index?.get(e.key) ?? -1;
      let to = -1;
      for (let k = i + 1; i >= 0 && k < this.rows.length && this.rows[k].e === e; k++) {
        if (rowHas(this.rows[k], m)) { to = k; if (!go.back) break; }
      }
      if (to >= 0) { this.moveTo(to, cx); return; }
      const g = this.grepped;
      if (lookFor !== null && e.diff && !e.failed && g?.text === q && g.view === e.view) this.lookedIn(e, q, cx);
      this.findGo = { at: this.atId, from: e.key, fromAt: this.at, back: go.back, here: false, start: go.start };
      this.goFind(cx);
      return;
    }
    // No walk waits on it now (one went on, or a key dropped it).
    if (lookFor === null || !e.diff || e.failed || this.atId === e.key || this.row()?.e === e || this.entryHits(e, lookFor) > 0) return;
    this.lookedIn(e, lookFor, cx);
  }
  // Open diff E, opened by the find to look for TEXT and read with none of
  // it: it closes again, known to have none for this search.
  lookedIn(e, text, cx) {
    const g = this.grepped;
    if (g?.text === text && g.view === e.view) this.grepped = { ...g, none: new Set([...g.none ?? [], this.entryFk(e)]) };
    this.closeEntry(e.key, cx);
    this.settle(cx);
  }
  // The next row a find in the changes stops at from row FROM, going round
  // (BACK: up; HERE: FROM itself counts): a line of a file's diff that has
  // Q ("line"); a file whose diff isn't read that has it ("file"), or a
  // folded space with such a file ("space"), whose lines come right under
  // its row once it opens. Null when nothing has it; { wait: true } when a
  // file it would pass first isn't known yet (the program's search for it
  // is on its way).
  findWalk(q, back, from, here) {
    const rows = this.rows, n = rows.length, m = finder(q), view = viewKey(this.source());
    if (!n) return null;
    const c = clamp(from, 0, n - 1);
    // How many lines a row holds that the list doesn't show (null: not
    // known yet; -1: past where the program stopped, so it may have some).
    const under = r => r.kind === "file" ? (this.readOf(this.opened.get(r.id)) ? 0 : this.grepHits(r.r, r.f.path, q, view))
      : r.kind === "space" && this.fold.has(r.p.s.id) ? this.spaceHits(r.p, q, view) : 0;
    const stop = (r, i) => {
      const h = under(r);
      return h === null ? { wait: true } : h > 0 || h === -1 ? { i, how: r.kind } : null;
    };
    for (let k = 0; k <= n; k++) {
      const i = back ? (c - k + n) % n : (c + k) % n, r = rows[i];
      // The row itself: FROM only when HERE, or once round to it again.
      const own = k > 0 && k < n ? true : k === 0 ? here : !here;
      // What a row holds comes right after it: going down, FROM's own too;
      // going up, FROM's only once round.
      const below = back ? k > 0 : k < n;
      if (back && below) { const s = stop(r, i); if (s) return s; }
      if (own && rowHas(r, m)) return { i, how: "line" };
      if (!back && below) { const s = stop(r, i); if (s) return s; }
    }
    return null;
  }
  // Whether open diff E is read (or couldn't be): its lines are on the list
  // (or it has none to show), so the program's search isn't asked about it.
  readOf(e) { return Boolean(e && (e.diff || e.failed)); }
  // How many of open diff E's lines have Q (once a diff and a find).
  entryHits(e, q) {
    const d = e?.diff;
    if (!d) return 0;
    const had = this.hitsMemo.get(d);
    if (had?.text === q) return had.n;
    const m = finder(q);
    let n = 0;
    for (const h of d.hunks ?? []) for (const l of h.lines ?? []) if (LINE_KINDS.has(l.kind) && m(l.text)) n++;
    this.hitsMemo.set(d, { text: q, n });
    return n;
  }
  // What the program's search found of Q in the file at PATH in root R
  // (in VIEW): how many lines; null while its answer isn't in; -1 for a
  // file past where it stopped (its first thousand, in its order: a root's
  // files by path, the roots as asked), or on a machine it couldn't search
  // on, which may have some; 0 for one a walk read on the way and found
  // none in (findLanded()).
  grepHits(r, path, q, view) {
    const g = this.grepped;
    if (!g || g.text !== q || g.view !== view) return null;
    const fk = fkOf(r.machine ?? null, topOf(r), path);
    if (g.none?.has(fk)) return 0;
    const n = g.byFile.get(fk);
    if (n) return n;
    if (g.failed?.has(r.machine ?? "")) return -1;
    const c = g.cuts.find(x => x.machine === (r.machine ?? null));
    return c && (c.later.has(r.root) || (c.root === r.root && byPath(path, c.file) > 0)) ? -1 : 0;
  }
  // File F of root R, row ID: how many of its lines have Q, from its own
  // diff once read, else from the program's search (null: not in yet).
  fileHits(id, r, f, q, view) {
    const e = this.opened.get(id);
    return this.readOf(e) ? this.entryHits(e, q) : this.grepHits(r, f.path, q, view);
  }
  // The same for a space's files (the filter's), folded: null when none is
  // known to have it and one isn't known yet; -1 when one may (past where
  // the program stopped).
  spaceHits(p, q, view) {
    const fm = this.filter ? fuzzy(this.filter) : null;
    let n = 0, unknown = false, maybe = false;
    for (const r of p.roots) {
      if (!r.repo || r.error) continue;
      for (const f of r.files ?? []) {
        if (fm && !fm(f.path)) continue;
        const h = this.fileHits(fileId(p, r, f), r, f, q, view);
        if (h === null) unknown = true; else if (h === -1) maybe = true; else n += h;
      }
    }
    return n || (!unknown && !maybe) ? n : unknown ? null : -1;
  }
  // The find's count over every file the list has (folded spaces too):
  // lines, files, whether all of it is known yet, whether the program
  // stopped at its first thousand, and why it couldn't search a file not
  // read (FAILED: grepFailure()'s, the first; null: it could). Counted again
  // only when what it's made from changed (a read, an answer, the scan, the
  // filter, the find).
  findTotal(q) {
    const view = viewKey(this.source());
    const key = [q, view, this.grepped, this.spaces, this.filter, ...[...this.opened.values()].flatMap(e => [e, e.diff, e.failed])];
    if (this.totals && sameList(this.totals.key, key)) return this.totals.value;
    const fm = this.filter ? fuzzy(this.filter) : null;
    let n = 0, files = 0, known = true, failed = null;
    for (const p of this.spaces) for (const r of p.roots) {
      if (!r.repo || r.error) continue;
      for (const f of r.files ?? []) {
        if (fm && !fm(f.path)) continue;
        const h = this.fileHits(fileId(p, r, f), r, f, q, view);
        if (h === null) known = false; else if (h > 0) { n += h; files++; }
        else if (h === -1) failed ??= this.grepped?.failed?.get(r.machine ?? "") ?? null;
      }
    }
    const value = { n, files, known, more: Boolean(this.grepped?.more && this.grepped.text === q && this.grepped.view === view), failed };
    this.totals = { key, value };
    return value;
  }
  // The program's search for the find (rift grep --all: every line the
  // diffs show) in the files whose diff Rift hasn't read, every repository
  // shown at once, one machine after another. One at a time: what's typed
  // while it runs is asked when it answers, so typing fast asks the
  // program twice, not once a key, and the panel never waits for it. An
  // answer about the text and the view shown now is used even when the list
  // was read again meanwhile (and that is then asked again). A machine the
  // program couldn't search on (its rift too old for it, gone, too slow)
  // leaves its files unknown, and that's said (findTotal()); it's asked
  // again GREP_AGAIN after, at the next draw or key, never by a timer.
  askGrep(cx) {
    const text = this.find?.text;
    if (!text || this.grepping) return;
    const view = viewKey(this.source()), roots = this.roots, g = this.grepped;
    if (g && g.text === text && g.view === view && g.roots === roots && !(g.failed?.size && Date.now() - g.at >= GREP_AGAIN)) return;
    const want = this.grepWant();
    if (!want) return;
    // (The view's --source as of now, with VIEW: b pressed while one machine
    // searches doesn't change what the next one is asked.)
    const src = this.sourceArgs();
    const asked = this.grepping = { text, view, roots };
    cx.spawn(async cx => {
      const byFile = new Map(), cuts = [], failed = new Map();
      let more = false;
      for (const { machine, list } of want.values()) {
        const args = ["grep", "--find", text, "--all", ...src, ...list.flatMap(x => ["--root", x])];
        const { out, why } = await this.askRaw(machine, args, cx, true);
        if (!out) { failed.set(machine ?? "", grepFailure(why, machine)); continue; }
        for (const q of out.places ?? []) {
          const fk = fkOf(machine, q.top ?? q.root, q.file);
          byFile.set(fk, (byFile.get(fk) ?? 0) + 1);
        }
        // Stopped at its first thousand: where, so the files after it are
        // known to be unknown (n opens them to look).
        const last = out.more === true ? out.places?.at(-1) : null;
        if (last) {
          const i = list.indexOf(last.root);
          cuts.push({ machine, root: last.root, file: last.file, later: new Set(i >= 0 ? list.slice(i + 1) : list.filter(x => x !== last.root)) });
        }
        more ||= out.more === true;
      }
      if (this.grepping === asked) this.grepping = null;
      if (this.find?.text === text && viewKey(this.source()) === view) {
        // (The files a walk read on the way and found none in stay known
        // for this scan: findLanded().)
        const was = this.grepped, none = was && was.text === text && was.view === view && was.roots === roots ? was.none : new Set();
        this.grepped = { text, view, roots, byFile, cuts, more, failed, at: Date.now(), none };
        // As it's typed, the cursor goes where the answer says; n, N or
        // Enter waiting for it go now.
        if (this.typing?.kind === "find" && !this.typing.done) this.preview(this.typing, cx);
        else this.goFind(cx);
      }
      this.askGrep(cx);
      cx.notify();
    });
  }
  // The repositories the program is to search, by machine (every one shown
  // with a changed file: the filter can change without asking again), or
  // null when every file the list has is read already.
  grepWant() {
    const fm = this.filter ? fuzzy(this.filter) : null, machines = new Map();
    let unread = false;
    for (const p of this.spaces) for (const r of p.roots) {
      if (!r.repo || r.error || !(r.files ?? []).length) continue;
      const k = r.machine ?? "";
      if (!machines.has(k)) machines.set(k, { machine: r.machine ?? null, list: [] });
      if (!machines.get(k).list.includes(r.root)) machines.get(k).list.push(r.root);
      unread ||= r.files.some(f => (!fm || fm(f.path)) && !this.readOf(this.opened.get(fileId(p, r, f))));
    }
    return unread ? machines : null;
  }

  // ---------------------------------------------------------------- drags in

  // Where the pointer is in the window, and Rift's own bottom edge (window
  // px), from every move: a menu opens there and never below that edge, so
  // it can't cover the hint bar under the column.
  notePointer(e, root = false) {
    if (!e?.position) return;
    this.pointer = { x: e.position.x, y: e.position.y };
    // A part's own event carries that part's box (a row's, a button's), so
    // Rift's edge comes only from its root's (every move, its right-press),
    // and so does where Rift is in the window (the links menu opens under
    // its button, worked out from there: linkAnchor()).
    if (!root) return;
    const l = e.local_position, b = e.bounds;
    if (l && b && Number.isFinite(b.height)) this.bottom = e.position.y - l.y + b.height;
    if (l && Number.isFinite(l.x) && Number.isFinite(l.y)) this.origin = { x: e.position.x - l.x, y: e.position.y - l.y };
  }
  // The waiting code's header dragged onto another line (held left button):
  // where it would go is drawn as RAM's drags draw it, an amber line above or
  // below that line. Let go there and it goes there; anywhere else, nothing.
  moveMove(e, cx) {
    const m = this.moving;
    if (!m) return;
    if (e?.pressed_button !== "left" || !this.pending) { this.moving = null; cx.notify(); return; }
    const l = e.local_position, b = e.bounds;
    const zoom = this.ui.z;
    m.over = Boolean(l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    m.land = m.over ? this.landing((l?.y ?? 0) / zoom, true) : null;
    cx.notify();
  }
  moveUp(e, cx) {
    const m = this.moving;
    if (!m) return;
    this.moving = null;
    cx.notify();
    const land = m.over ? m.land : null;
    if (!land || (land.where !== "above" && land.where !== "below")) return;
    const r = this.rows.find(x => x.id === land.id);
    const line = r ? this.lineOf(r) : null;
    if (!line || line.kind === "-" || typeof line.new !== "number" || r.e?.key !== this.pending?.key || !this.putPending(line.new, land.where, cx)) {
      this.say("Drop it on a line of its own file (not a removed one)", cx);
    }
  }
  // The clipboard dragged in from the strip's button (shared CLIP_DRAG, set
  // as its press began): over Rift, where it would land is drawn as the
  // waiting code's is, and the bottom line says it (clipSays()). Let go on a
  // line and it goes there, waiting, as a paste does (over the marked lines
  // when there are some); on the list, it's what a paste there is.
  clipOn() {
    const c = shared(CLIP_DRAG);
    return Boolean(c && Date.now() - (Number(c.at) || 0) < 120000);
  }
  clipMove(e, cx) {
    if (e?.pressed_button !== "left" || !this.clipOn()) {
      // No button held: the drag is over, wherever its release went (one
      // let go outside the window never reaches anyone), so a later drag
      // over Rift can't paste the clipboard by mistake.
      if (e?.pressed_button !== "left" && this.clipOn()) setShared(CLIP_DRAG, null);
      this.clipWhat = null;
      if (this.clip) { this.clip = null; cx.notify(); }
      return;
    }
    // What's on the clipboard, read once a drag: it decides where letting go
    // puts it. (More than Rift takes is known by its length alone: it isn't
    // read through, for its name either.)
    const at = shared(CLIP_DRAG)?.at;
    if (this.clipWhat?.at !== at) {
      let text = "";
      try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
      text = String(text);
      const kind = clipKind(text);
      this.clipWhat = { at, kind, name: kind === "big" ? null : baseName(text.trim()) };
    }
    const l = e.local_position, b = e.bounds;
    const zoom = this.ui.z;
    const over = Boolean(l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    const land = over ? this.clipLanding((l?.y ?? 0) / zoom) : null;
    if (this.clip?.over === over && JSON.stringify(this.clip?.land) === JSON.stringify(land)) return;
    this.clip = { over, land };
    cx.notify();
  }
  // Where the clipboard let go at Y would land, by what it holds: code (text,
  // or the path of a code file Rift wrote) on a line goes above or below it,
  // or with lines marked over every run of them, as p puts it; a change
  // wherever it's put (a diff, a message, the path of one) is the whole
  // list's, as anything let go on the list is (text there: the file:line
  // places it names).
  clipLanding(y) {
    // (While something waits for Enter or Esc, letting go puts nothing anywhere.)
    if (this.waits()) return { id: null, where: "none" };
    const kind = this.clipWhat?.kind ?? "text", land = this.landing(y, true);
    if (kind !== "text" && kind !== "codefile" && kind !== "dragfile") return { id: land.id, where: "list" };
    if ((land.where === "above" || land.where === "below") && this.markedLines().length) return { id: land.id, where: "over" };
    return land;
  }
  // What letting the clipboard go at LAND does, in words for the bottom line:
  // "Let go: below line 12 of app.ts" (as pasteCode() would put it).
  clipSays(land) {
    const w = this.clipWhat ?? { kind: "text" };
    if (land.where === "none") return `Let go: nothing, ${this.change && !this.change.going ? "a change" : "code"} is waiting (Enter keeps it, Esc drops it)`;
    if (w.kind === "empty") return "Let go: nothing, the clipboard is empty";
    if (w.kind === "big") return "Let go: nothing, the clipboard holds too much";
    if (w.kind === "message") return "Let go: Rift reads the message on the clipboard";
    if (w.kind === "diff") return "Let go: the diff on the clipboard waits as a change";
    if (w.kind === "file") return `Let go: Rift reads ${w.name}`;
    if (land.where === "list") return w.kind === "text" ? "Let go: Rift opens the file:line places it names"
      : w.kind === "dragfile" ? `Let go: Rift reads ${w.name}` : "Let go: nothing, a code file goes on the lines it's for";
    if (land.where === "over") {
      const marked = this.markedLines(), e = this.entryOf(marked[0]);
      if (marked.some(x => this.entryOf(x) !== e)) return "Let go: nothing, the marks are in several files (mark lines in one)";
      const runs = this.runsOf(marked).filter(x => x.lines.every(l => l.kind !== "-"));
      if (!runs.length) return "Let go: nothing, the marked lines aren't in the file any more";
      return `Let go: over ${runWords(runs)} of ${baseName(e?.path)}${runs.length > 1 ? " (one copy each)" : ""}`;
    }
    const r = this.rows.find(x => x.id === land.id), line = r ? this.lineOf(r) : null;
    if (!line || line.kind === "-" || typeof line.new !== "number") return "Let go: nothing, that line isn't in the file any more";
    return `Let go: ${land.where} line ${line.new} of ${baseName(this.entryOf(r)?.path)}`;
  }
  clipUp(e, cx) {
    const c = this.clip;
    this.clip = null;
    this.clipWhat = null;
    if (!c || !this.clipOn()) return;
    setShared(CLIP_DRAG, null);
    cx.notify();
    if (!c.over) return;
    this.claim();
    if (this.held(cx)) return;
    const land = c.land ?? { id: null, where: "list" };
    const i = land.id ? this.rows.findIndex(r => r.id === land.id) : -1;
    if (i >= 0) { this.at = i; this.atId = land.id; }
    if (land.where === "list" && i < 0) { this.at = 0; this.atId = this.rows[0]?.id ?? null; }
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    if (!String(text).trim()) { this.say("Nothing on the clipboard", cx); return; }
    // Over the marked lines it goes over every run of them, as p does;
    // above or below a line, exactly there.
    this.takeText(String(text), land.where === "list" ? "below" : land.where, cx, null, land.where !== "over");
  }
  // Where something let go at Y (design px from Rift's top) would land:
  // above or below a line of a diff, or on the list (a whole change). PLAIN:
  // above or below only (marked lines don't count).
  landing(y, plain = false) {
    const at = y - this.drawn(TOP_H);
    if (at < 0 || at > this.room) return { id: null, where: "list" };
    let used = 0;
    for (let i = this.top; i < this.rows.length; i++) {
      const r = this.rows[i], h = this.rowHeight(r);
      if (at < used + h) {
        if (r.kind !== "line" && r.kind !== "pair") return { id: r.id, where: "list" };
        if (!plain && this.marks.has(r.id) && this.markedLines().length) return { id: r.id, where: "over" };
        return { id: r.id, where: at - used < h / 2 ? "above" : "below" };
      }
      used += h;
    }
    return { id: null, where: "list" };
  }
  // A row's height as drawn: its own, in whole screen pixels (drawn()). A
  // line takes one row of DIFF_ROW, or wrapped (w) as many as its pieces need
  // at this width (wrapLines(): Rift lays those rows out itself, so a line is
  // exactly as tall as counted), and a side by side pair as many as its
  // taller half. The list, the scrolling, G and where a drop lands all count it.
  rowHeight(r) {
    if (r.kind !== "line" && r.kind !== "pline" && r.kind !== "pair") return this.drawn(r.h);
    return this.lineRows(r) * this.drawn(DIFF_ROW);
  }
  lineRows(r) {
    if (!this.wrap()) return 1;
    const rows = (line, half) => line ? this.laidOut(r, line, half, null, null, true) : 1;
    return r.kind === "pair" ? Math.max(rows(r.pair[0], "left"), rows(r.pair[1], "right")) : rows(r.line, null);
  }
  // Row R's LINE in pieces (pieces()), in the rows it wraps to while w is on
  // (rowsOf()), else in one; COUNT: only how many rows. HALF: a pair's
  // "left" or "right", else null; FG and WORD: its text's colour and its
  // changed words'. Worked out once and kept with the row (build() keeps
  // the rows while nothing they show changed), until what it depends on
  // changes: what / finds, the colours (FG, WORD and the theme's for each
  // kind of code) and, wrapped, the room (Rift's width, the screen's scale,
  // the zoom, and how GPUI lays out the font: setAdvance()'s key; a
  // reviewed line's ✓ takes OK_W of it, which the line itself says: a review
  // makes a new line object). So j and k redraw a line without splitting or
  // wrapping it again.
  laidOut(r, line, half, fg, word, count = false) {
    // (What / finds is lit in the lines of the files' diffs: what n and N go to.)
    const wrap = this.wrap(), find = (r.kind === "line" || r.kind === "pair") && r.e?.kind === "file" && LINE_KINDS.has(line?.kind)
      ? this.find?.text ?? null : null, ok = changed(line) && line.reviewed === true;
    const room = wrap ? `${this.width}\u0000${this.scale}\u0000${this.ui.z}\u0000${this.runKey ?? this.adv}` : "-";
    const slot = `${count ? "n" : "p"}${half}`;
    const key = count ? `${find}\u0000${room}` : `${find}\u0000${room}\u0000${fg}\u0000${word}\u0000${this.ui.kinds}`;
    let mine = this.laid.get(r);
    if (!mine) this.laid.set(r, mine = new Map());
    const had = mine.get(slot);
    if (had?.key === key && had.line === line) return had.value;
    const list = pieces(line, fg, word, this.ui.t, find);
    const value = count ? this.rowsOf(list, r, half, ok).length : wrap ? this.rowsOf(list, r, half, ok) : [list];
    mine.set(slot, { key, line, value });
    return value;
  }
  // H design px as the screen draws them, in whole screen pixels, once the
  // screen's scale is known (measureScale()); H itself until then.
  drawn(h) {
    const s = this.scale, z = this.ui.z;
    return s ? devicePx(h, z, s) / (s * z) : h;
  }
  // The screen's scale, from the two probes render() draws (a quarter and
  // half a window px tall at any zoom). GPUI rounds a length to whole screen
  // pixels, half toward zero (taffy.rs round_to_device_pixel), so a probe
  // of H px is one screen pixel (1/S window px) on a screen of scale S from
  // 1/(2H) up to 3/(2H), none below: the half px one on scales above 1 up
  // to 3, the quarter px one above 2 up to 6 (Hyprland runs at 2.5 or 3;
  // above 3 the half px one is two pixels). Fractional scales are 120ths
  // (Wayland's), and GPUI keeps the scale as an f32: so is this.
  // (The quarter's answer comes first, as it's drawn first; one never
  // given counts as none.)
  measureScale(size, cx, probe = "half") {
    const h = Number(size?.height);
    (this.probes ??= {})[probe] = h > 0 && h <= 1 ? h : 0;
    const one = this.probes.quarter > 0 ? this.probes.quarter : this.probes.half;
    const n = one > 0 ? Math.round(120 / one) : 120;
    const s = one > 0 && Math.abs(120 / one - n) > 0.01 ? f32(1 / one) : f32(n / 120);
    if (s !== this.scale) { this.scale = s; this.setAdvance(); cx.notify(); }
  }
  // A character's width in the diff's font, in window px, from the other
  // probe render() draws: PROBE_N characters of it, hidden, in the font and
  // size the diff's lines are drawn in, so the width GPUI reports is the one
  // its rows get (N2: counted at 0.6 em, a row's last piece ran past the edge
  // on the PC, whose font draws 9 px where 8.86 were counted). It is read
  // again whenever the width changes (the zoom, the font, the screen).
  measureAdvance(size, cx) {
    const w = Number(size?.width);
    if (!(w > 0)) return;
    this.probeW = w;
    if (this.setAdvance()) cx.notify();
  }
  // How GPUI lays out the diff's text (widths.js): the probe's text, as wide
  // as GPUI laid it out without the rounding to the screen's pixels its
  // reported width has (ownWidth()), is a whole number of window px; the
  // font's own advance (whole font units over its units per em, at the size
  // Herdr draws it: the design size times the zoom, in f32) is the one whose
  // PROBE_N glyphs, summed as GPUI sums them, come to that (fitRun()). Each
  // piece then counts as GPUI lays it out: on Linux its words' f32 running
  // sums, on the Mac CoreText's f64 sum (the PC: a probe of 14176 px is an
  // advance of 7.0875001 in f32, its 2000 glyphs summing to 14175.25; read
  // as 14176 / 2000 = 7.088, 57 characters counted 507 screen px where GPUI
  // draws them in 505, and Rift wrapped a character early). Read again for
  // another zoom, font or screen. Whether it changed.
  setAdvance() {
    if (!(this.probeW > 0)) return false;
    const z = this.ui.z, mac = window()?.platform === "macos", font = this.ui.font;
    const I = ownWidth(this.probeW, this.scale);
    const key = `${I}\u0000${z}\u0000${mac}\u0000${font}`;
    if (key === this.runKey) return false;
    this.runKey = key;
    this.runFont = font;
    this.textRun = fitRun(I, f32(f32(DIFF_SIZE) * f32(z)), mac, font);
    this.adv = this.textRun.adv;
    return true;
  }
  // A line's pieces (LIST) in the rows they take wrapped on row R (HALF: a
  // pair's left or right half), as lineRow() and pairRow() draw them: a piece
  // wider than a row split where the row ends (wrapLines()). Each piece is as
  // wide as GPUI lays its text out (this.textRun: setAdvance()) rounded up to
  // whole window px (elements/text.rs), then to whole screen pixels
  // (taffy.rs), and the room is the text's own: the row's width less what's
  // before and after it (OK: a reviewed line's ✓ column and its gap too).
  rowsOf(list, r, half, ok = false) {
    const d = r.depth ?? 0, s = this.scale, z = this.ui.z;
    const adv = this.adv ?? DIFF_SIZE * ADV_GUESS * z;
    if (!s) {
      const room = (half ? halfOf(this.width, d) - NUM_W - 4 * U : this.width - (TREE_X + TREE_STEP * d) - NUM_W - 24 * U)
        - (ok ? OK_W + (half ? 4 : 6) * U : 0);
      return wrapLines(list, room, (_cps, _from, n) => n * adv / z);
    }
    // In screen pixels: Rift's width (the column's, less its border), the
    // indent, the right padding, the number, the sign and two gaps (a
    // half: its width, its number and its gap), each rounded as drawn.
    const px = h => devicePx(h, z, s), run = this.textRun ?? guess(adv);
    const room = (half ? px(halfOf(this.width, d)) - px(NUM_W) - px(4 * U)
      : Math.round((this.width + 2) * z * s) - 2 * strokePx(1, z, s) - px(TREE_X + TREE_STEP * d) - px(6 * U) - px(NUM_W) - 3 * px(6 * U))
      - (ok ? px(OK_W) + px((half ? 4 : 6) * U) : 0);
    return wrapLines(list, room, (cps, from, n) => screenPx(run.whole(cps, from, n), s));
  }
  // What letting go now would do to row R: "above", "below", "over", or null.
  landsOn(r) {
    const land = this.moving?.over ? this.moving.land : this.clip?.over ? this.clip.land : null;
    if (!land) return null;
    if (land.where === "over") return this.marks.has(r.id) ? "over" : null;
    return land.id === r.id ? land.where : null;
  }
  // Files dropped from Finder: a diff or a patch is a change, a .json a
  // message. Only for a folder on this computer, where those files are.
  dropFiles(paths, cx) {
    if (this.held(cx)) return;
    const path = paths.find(x => /\.(json|diff|patch)$/i.test(x));
    if (!path) { this.say(paths.length ? "Drop a .diff, a .patch or a Rift .json here" : "Nothing came with that drop", cx); return; }
    const root = this.rootNow();
    if (root?.machine) { this.say("Files from this computer go to a space on this computer", cx); return; }
    this.claim();
    this.takeFile(path, cx);
  }

  // ---------------------------------------------------------------- the spaces shown

  // @ (and the top row's link button): every other space, ticked when Rift
  // shows it beside this one. Each space keeps its own: what shows with api
  // needn't show with web.
  linkMenu(cx) {
    cx?.stop_propagation?.();
    const here = this.here();
    if (!here) { this.say("Open a space first", cx); return; }
    const props2 = { role: "rift-menu", links: true, sp: here };
    // Under its button, whether @ or a click opened it (not at the pointer).
    this.openMenu(props2, 280, this.linkAnchor() ?? this.pointer);
  }
  // Where the links menu opens: under the top row's link button, at its left
  // edge (window px), worked out from where Rift is in the window (its root's
  // events say it) and the top row's parts before the button, as drawn: the
  // row's padding, RIFT, a gap, the compare box, a gap. RIFT's and the box's
  // widths are the layout's own (noteTop()); until it has said them, as GPUI
  // lays them out (its text rounded up, then to the screen's pixels; the
  // box's padding and border, the padding and the gaps rounded to them, the
  // border at least one). The button's bottom: centred in the row above its
  // bottom border, rounded the same way.
  linkAnchor() {
    const o = this.origin;
    if (!o) return null;
    const z = this.ui.z, s = this.scale;
    const len = h => s ? devicePx(h, z, s) / s : h * z, text = (w, size) => s ? textPx(w, size, z, s) / s : Math.ceil(f32(textW(w, size) * z));
    // (The padding and gaps as the row has them at this width, fitTop(): RIFT
    // only while it's drawn.)
    const fit = this.topFit ?? { pad: 8 * U, gap: 6 * U, title: true };
    const title = fit.title ? (this.topW?.title ?? text("RIFT", 10.5 * U)) + len(fit.gap) : 0;
    const base = this.topW?.base ?? 2 * len(4 * U) + 2 * (s ? strokePx(1, z, s) / s : z) + text(this.baseLabel(), 10 * U);
    const x = len(fit.pad) + title + base + len(fit.gap);
    const y = s ? (Math.ceil((devicePx(TOP_H, z, s) - strokePx(1, z, s) - devicePx(15 * U, z, s)) / 2 - 0.5) + devicePx(15 * U, z, s)) / s
      : ((TOP_H - 1 - 15 * U) / 2 + 15 * U) * z;
    return { x: o.x + x, y: o.y + y };
  }
  // RIFT's and the compare box's widths as the layout drew them (window px,
  // from on_size_change), for linkAnchor().
  noteTop(part, size) {
    const w = Number(size?.width);
    if (Number.isFinite(w) && w > 0) this.topW = { ...(this.topW ?? {}), [part]: w };
  }
  // The compare box's word: diff, todo, staged, show (show~2 two commits back).
  baseLabel() {
    const src = this.source();
    return src.kind === "show" && src.back ? `show~${src.back}` : src.kind;
  }
  // ARG: the space to show or not, as { sp, id } from the menu (the space
  // it was opened for, which the SP view may have left since), or an id for
  // the space here.
  toggleLink(arg, cx) {
    const id = arg?.id ?? arg, here = arg?.sp ?? this.here();
    if (!here || !id || id === here) return;
    const all = { ...(shared(RIFT_LINKS) ?? {}) }, now = all[here] ?? [];
    // Taking a space out takes its files off the screen: not while something waits.
    if (now.includes(id) && this.held(cx)) return;
    const next = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
    if (next.length) all[here] = next; else delete all[here];
    // Spaces that are gone take their links with them.
    const ids = new Set(spaces().map(s => s.id));
    for (const k of Object.keys(all)) {
      if (!ids.has(k)) { delete all[k]; continue; }
      all[k] = all[k].filter(x => ids.has(x));
      if (!all[k].length) delete all[k];
    }
    setShared(RIFT_LINKS, all);
    this.load(cx, "links");
    cx?.notify?.();
  }

  // ---------------------------------------------------------------- keys

  // A key while the column has the keyboard (main.js kbKey()): whether it
  // was one of Rift's. After a first key only its second keys count.
  key(e, cx) {
    if (this.typing) {
      if (e.key === "escape") { this.endTyping(false, cx); return true; }
      return false;
    }
    const k = riftSpell(e);
    if (this.chord) {
      const first = this.chord;
      this.chord = null;
      if (k === "escape") { cx.notify(); return true; }
      const entry = riftEntry(`${first} ${k}`);
      if (!entry) { this.say(`${keyText(first)} ${keyText(k)} does nothing`, cx); return true; }
      this.run(entry[1], cx);
      return true;
    }
    if (RIFT_CHORDS[k] && !riftEntry(k)) { this.chord = k; cx.notify(); return true; }
    const entry = riftEntry(k);
    if (!entry) return false;
    this.run(entry[1], cx);
    return true;
  }

  run(action, cx) {
    if (action !== "escape") this.typed = null;
    // (n or N waiting for the program's search, or for a file's read, is
    // dropped by any other key: that key says where to go now.)
    if (action !== "findnext" && action !== "findprev") this.findGo = null;
    // What was refused was said; your next key moves on from it.
    if (this.error && !this.error.read && this.error.code !== "exec" && this.error.code !== "no_rift" && this.error.code !== "old_git") this.error = null;
    const i = this.at, r = this.row(), page = Math.max(1, this.fits - 1), half = Math.max(1, Math.floor(this.fits / 2));
    const moves = { next: i + 1, prev: i - 1, top: 0, bottom: this.rows.length - 1,
      halfup: i - half, halfdown: i + half, pageup: i - page, pagedown: i + page };
    if (action in moves) { this.moveTo(moves[action], cx); return; }
    switch (action) {
      // ^j ^k: the next (previous) file, from anywhere in a diff: the
      // nearest file row after (before) the cursor, so from inside a diff ^k
      // goes to the file it's in first; in the list of places, a place, and
      // in a change waiting to go in, its files. None that way: said, so the
      // cursor never seems stuck.
      case "nextfile": case "prevfile": {
        const item = x => x.kind === "file" || x.kind === "spot" || x.kind === "pendfile";
        const by = action === "nextfile" ? 1 : -1;
        let k = i + by;
        while (k >= 0 && k < this.rows.length && !item(this.rows[k])) k += by;
        if (k >= 0 && k < this.rows.length) {
          // A file below the screen whose diff is open comes to the top, its
          // diff under it (else the list scrolls as for j: just enough).
          if (by > 0 && this.rows[k].open && k > this.top) {
            let used = 0;
            for (let q = this.top; q <= k; q++) used += this.rowHeight(this.rows[q]);
            if (used > this.room) this.top = k;
          }
          this.moveTo(k, cx);
          return;
        }
        this.say(!this.rows.some(item) ? "No file here to go to"
          : by > 0 ? "That's the last file: there is none after it" : "That's the first file: there is none before it", cx);
        break;
      }
      // Enter: a change waiting to go in is kept; else as l.
      case "keep":
        if (this.pending || this.change) { if (this.waits()) this.keep(cx); break; }
        // falls through
      case "open":
        if (r?.kind === "file") this.openFile(r, cx);
        else if (r?.kind === "spot") this.openSpot(r.i, cx);
        else if (r?.kind === "space") { if (!this.held(cx)) { this.toggleFold(r.p.s.id); this.settle(cx); } }
        break;
      case "leave": {
        // On a line of an open diff (or of a place): close it, and back to
        // its file's row, as h goes up a folder in Files. Not while code
        // waits on it.
        const e = this.entryOf(r);
        if ((r?.kind === "file" || r?.kind === "spot") && r.open) {
          if (!(this.pending?.key === r.id && this.held(cx))) this.closeEntry(r.id, cx);
        } else if (r?.e && e && (r.kind === "line" || r.kind === "pair" || r.kind === "hunk" || r.kind === "pline" || r.kind === "pendhead" || r.kind === "note")) {
          if (this.pending?.key === e.key && this.held(cx)) break;
          this.closeEntry(e.key, cx);
          this.build();
          const k = this.rows.findIndex(x => x.id === e.key);
          if (k >= 0) this.moveTo(k, cx);
        }
        else if (r?.kind === "spot" || r?.kind === "spothead") this.moveTo(this.rows.findIndex(x => x.id === "rq:head"), cx);
        else if (r && r.kind !== "space") this.toSpace(cx);
        else if (r?.kind === "space" && !this.fold.has(r.p.s.id)) { if (!this.held(cx)) { this.toggleFold(r.p.s.id); this.settle(cx); } }
        break;
      }
      case "toggle":
        // In a change waiting to go in, Space ticks a file (or one change of
        // one) in or out of it.
        if (r?.kind === "pendfile") { this.tickFile(r.path); this.moveTo(i + 1, cx); break; }
        if (r?.kind === "hunk" && r.c) { this.tickHunk(r.path, r.hi); this.moveTo(i + 1, cx); break; }
        if (r && canMark(r)) { this.mark(r.id); this.moveTo(i + 1, cx); }
        else this.say("Space marks a line of a diff, or a file", cx);
        break;
      case "visual": case "unset": {
        const mode = action === "unset" ? "unset" : "set";
        if (this.visual?.mode === mode) this.visual = null;
        else { this.visual = { mode, from: i }; this.markRange(i, i); }
        break;
      }
      case "all": {
        // The lines of the open diffs, or the files when none is open.
        const lines = this.rows.filter(row => row.kind === "line" || row.kind === "pair");
        for (const row of lines.length ? lines : this.rows.filter(x => x.kind === "file")) this.marks.add(row.id);
        this.marks = new Set(this.marks);
        break;
      }
      case "invert":
        for (const row of this.rows) {
          if (!canMark(row)) continue;
          if (this.marks.has(row.id)) this.marks.delete(row.id); else this.marks.add(row.id);
        }
        this.marks = new Set(this.marks);
        break;
      // Esc takes one thing off at a time, then gives the keyboard back.
      case "escape": {
        const what = this.escWill();
        this.typed = null;
        if (what === "drop") this.drop(cx);
        else if (what === "visual") this.visual = null;
        else if (what === "chord") this.chord = null;
        else if (what === "marks") this.marks = new Set();
        else if (what === "places") { this.spots = null; this.closeSpots(cx); this.settle(cx); }
        else if (what === "diffs") {
          const e = this.entryOf(r);
          this.closeAll(cx);
          this.build();
          const k = e ? this.rows.findIndex(x => x.id === e.key) : -1;
          if (k >= 0) this.moveTo(k, cx);
        }
        else if (what === "find") this.find = null;
        else if (what === "filter") { this.filter = ""; this.settle(cx); }
        else this.quit();
        break;
      }
      case "quit": this.quit(); break;
      case "yank": this.copy("code", cx); break;
      case "copyjson": this.copy("json", cx); break;
      case "copymsg": this.copy("msgpath", cx); break;
      case "copycode": this.copy("codepath", cx); break;
      case "copypath": this.copy("path", cx); break;
      case "copydir": this.copy("dir", cx); break;
      case "copyname": this.copy("name", cx); break;
      case "paste": this.paste("below", cx); break;
      case "pasteabove": this.paste("above", cx); break;
      case "movedown": this.movePending(1, cx); break;
      case "moveup": this.movePending(-1, cx); break;
      case "undo": this.undo(cx); break;
      case "redo": this.redo(cx); break;
      case "find": this.startTyping("find", false, cx); break;
      case "findback": this.startTyping("find", true, cx); break;
      case "findnext": this.findStep(Boolean(this.find?.back), cx); break;
      case "findprev": this.findStep(!this.find?.back, cx); break;
      case "filter": this.startTyping("filter", false, cx); break;
      case "review": this.review(cx); break;
      case "discard": this.discard(cx); break;
      case "links": this.linkMenu(cx); break;
      case "base": {
        if (this.held(cx)) break;
        const now = this.source();
        const next = nextOf(now.kind);
        this.setSource({ kind: next, back: 0 }, cx);
        this.say(next === "show" ? "show: the last commit's own change \u00b7 H older, L newer" : `${next}: ${SAYS[next]}`, cx);
        break;
      }
      case "older": case "newer": {
        if (this.held(cx)) break;
        const now = this.source();
        if (now.kind !== "show") { this.say("H and L step through commits: b shows them (show)", cx); break; }
        // Older, while the scan for this commit hasn't landed (H held down,
        // H again at once): waits, or it would step past the first commit
        // before the list could say so (R2).
        if (action === "older" && this.loading && !this.rootsFor(now).length) { this.say("Reading this commit\u2026 H waits for it", cx); break; }
        // The first commit of every repository shown (rift says none of them
        // has a parent, or that there is no commit that far back): there is
        // nothing older to go to.
        if (action === "older" && this.atFirst(now)) {
          this.say(this.anyCommit(now) ? "That's the first commit: there is none older"
            : now.back ? "No commit that far back: L goes back to a newer one" : "No commit yet: there is nothing to step through", cx);
          break;
        }
        const back = Math.max(0, now.back + (action === "older" ? 1 : -1));
        if (back === now.back) { this.say("That's the last commit: there is none newer", cx); break; }
        this.setSource({ kind: "show", back }, cx);
        break;
      }
      case "wrap": setShared(RIFT_WRAP, !this.wrap()); break;
      case "split":
        if (this.view.size.width < SPLIT_FROM && shared(RIFT_SPLIT) !== true) {
          this.say("The column is too narrow for side by side: drag its edge wider", cx);
        }
        setShared(RIFT_SPLIT, shared(RIFT_SPLIT) !== true);
        break;
      case "keys": openKeys("rift", "rift"); break;
      default: return;
    }
    this.settle(cx);
    cx.notify();
  }

  // The row's space, for h on a file or a diff line.
  toSpace(cx) {
    const r = this.row();
    if (!r) return;
    const id = r.p?.s?.id ?? this.ownerOf(r)?.p?.s?.id;
    const i = this.rows.findIndex(x => x.kind === "space" && x.p.s.id === id);
    if (i >= 0) this.moveTo(i, cx);
  }
  quit() {
    this.visual = null;
    this.chord = null;
    this.dropBar();
    this.view.kbLeave?.();
  }

  // ---------------------------------------------------------------- drawing

  // WIDTH x HEIGHT design px: the top row (what it's comparing, the spaces
  // shown, find, keys, wrap and side by side), the rows, the which-key box
  // after a first key, and the footer (what's here, or what went wrong).
  render(width, height, cx) {
    this.shown = true;
    // (Wrapped rows' heights follow the width: known before anything counts them.)
    this.width = width;
    // (What git said when Rift last looked stays as it was: shown again
    // after a read was dropped, what changed meanwhile is read too, gitPlan().)
    if (!this.loadedAt && !this.loading) this.load(cx, "first");
    // What Rift compares changed elsewhere (another copy, a menu), or the
    // SP view shows another space: read again. Quietly: a render may change
    // nothing that asks for another.
    else if (!this.loading && (this.srcSeen !== JSON.stringify(this.source())
      || this.spacesSeen !== this.places().map(p => p.s.id).join(","))) {
      if (this.srcSeen !== JSON.stringify(this.source())) this.closeAll(null);
      this.load(cx, "source");
    }
    // An open diff whose read was dropped (the column hid meanwhile) is read
    // again: its first read, or a read again of one it shows already.
    for (const e of this.opened.values()) if (!e.loading && (e.again || (!e.diff && !e.failed))) this.loadEntry(e, cx);
    this.take(cx);
    // A find kept (or being typed): the program searches the files not read
    // yet, once for this find, this view and this scan (askGrep()).
    if (this.find) this.askGrep(cx);
    // (The theme, zoom and font once, for this render and the handlers until the next.)
    this.ui = this.look();
    // (Another font since the probe was measured, as wide as the last one,
    // Fira Mono for JetBrains Mono: how GPUI lays out this one.)
    if (this.runFont !== undefined && this.runFont !== this.ui.font) this.setAdvance();
    const t = this.ui.t, z = this.ui.z;
    this.build();
    // (A diff read again with other lines in it: the cursor's row found
    // again by its id in the rows built now, loadEntry().)
    if (this.resync) {
      this.resync = false;
      const i = this.atId ? this.rows.findIndex(r => r.id === this.atId) : -1;
      if (i >= 0) this.at = i;
    }
    this.outFiles(cx);
    this.outShown = this.outNow();
    this.shareBar(cx);
    const whichH = this.chord ? 1 + 4 * U + this.whichRows(width).rows.length * WHICH_ROW : 0;
    const listH = Math.max(DIFF_ROW, height - TOP_H - FOOT_H - whichH - 2);
    this.room = listH;
    this.fits = Math.max(1, Math.floor(listH / this.drawn(DIFF_ROW)));
    this.keepTop();
    return v_flex().id("ram-rift").relative().w_full().h(height).flex_none().overflow_hidden()
      // A press in Rift that no part kept gives it the keyboard, as a click
      // in Files does.
      .on_mouse_down("left", () => this.claim())
      .on_mouse_down("right", (e, cx) => this.rightPress(null, e, cx))
      // A drag out of Rift is followed while the pointer is anywhere in the
      // window (⇧ says what a drag of lines carries, and a modifier never
      // arrives as a key here), and so are drags coming in: the waiting
      // code's head, the clipboard.
      .on_window_mouse_move((e, cx) => { this.notePointer(e, true); this.watchDrag(e, cx); this.moveMove(e, cx); this.clipMove(e, cx); })
      .on_window_mouse_up("left", (e, cx) => { this.letGo(e, cx); this.moveUp(e, cx); this.clipUp(e, cx); })
      // Files from Finder: a diff, a patch, or a message.
      .on_drop((e, cx) => this.dropFiles(e?.paths ?? [], cx))
      // The screen's scale, for counting rows as they're drawn (measureScale()):
      // a quarter and half a window px tall, which the screen rounds to whole pixels.
      .child(div().id("rift-scale-fine").absolute().top(0).left(0).w(1).h(0.25 / z)
        .on_size_change((size, cx) => this.measureScale(size, cx, "quarter")))
      .child(div().id("rift-scale").absolute().top(0).left(0).w(1).h(0.5 / z)
        .on_size_change((size, cx) => this.measureScale(size, cx, "half")))
      // And a character's width in the diff's font (measureAdvance()): a
      // hidden line of PROBE_N of them, as the diff's lines are drawn.
      .child(div().id("rift-advance").absolute().top(0).left(0).invisible().whitespace_nowrap()
        .font_family(this.ui.font).text_size(DIFF_SIZE).child(PROBE)
        .on_size_change((size, cx) => this.measureAdvance(size, cx)))
      .child(this.topRow(width, t))
      .child(this.list(listH, width, t))
      .when(Boolean(this.chord), el => el.child(this.whichKey(width, t)))
      .child(this.footer(t));
  }

  // A menu's or a window's answer (shared RIFT_DO), once. As Files does it:
  // from a timer just after the render, because a render may change nothing.
  take(cx) {
    const r = shared(RIFT_DO);
    if (!r || !(Number(r.at) > this.lastReq)) return;
    this.lastReq = Number(r.at);
    cx.timer.after(0, cx => { this.act(r.action, cx, r.arg ?? null); cx.notify(); });
  }
  act(action, cx, arg = null) {
    const go = {
      code: () => this.copy("code", cx),
      json: () => this.copy("json", cx),
      msgpath: () => this.copy("msgpath", cx),
      codepath: () => this.copy("codepath", cx),
      path: () => this.copy("path", cx),
      dir: () => this.copy("dir", cx),
      name: () => this.copy("name", cx),
      // The menu's below and above are the line right-clicked, whatever is
      // marked ("over" is the marked lines); on the list, a whole change.
      below: () => this.paste("below", cx, true),
      above: () => this.paste("above", cx, true),
      over: () => this.paste("over", cx),
      paste: () => this.paste("below", cx),
      keep: () => this.keep(cx),
      drop: () => this.drop(cx),
      undo: () => this.undo(cx),
      redo: () => this.redo(cx),
      diff: () => { const r = this.row(); if (r?.kind === "file") this.openFile(r, cx); },
      place: () => { const r = this.row(); if (r?.kind === "spot") this.openSpot(r.i, cx); },
      review: () => this.review(cx),
      discard: () => this.discard(cx),
      base: () => this.run("base", cx),
      older: () => this.run("older", cx),
      newer: () => this.run("newer", cx),
      find: () => this.startTyping("find", false, cx),
      findback: () => this.startTyping("find", true, cx),
      filter: () => this.startTyping("filter", false, cx),
      nofind: () => { this.find = null; this.findGo = null; },
      nofilter: () => { this.filter = ""; this.settle(cx); },
      links: () => this.linkMenu(cx),
      link: () => this.toggleLink(arg, cx),
      // A question answered (rift-ask): what it was about.
      yes: () => {
        const a = this.asking;
        this.asking = null;
        if (a?.kind !== "discard") return;
        if (a.items.some((x, i) => this.stampOf(x) !== a.stamp[i])) {
          this.say("It changed while you were asked: nothing was thrown away (d asks again)", cx);
          return;
        }
        // (Lines a change of Rift's sent meanwhile may move: in a moment.)
        const still = a.items.find(x => x.lines && this.shifting(new Set([this.rowFk(x.row)]), a.source));
        if (still) { this.say(`${baseName(still.row.f.path)} is still changing: nothing was thrown away (d again in a moment)`, cx); return; }
        // (Nor lines of a diff shown as its view left it, not read again yet: b and back meanwhile.)
        const old = a.items.find(x => x.lines && this.opened.get(x.row.id)?.asLeft);
        if (old) { this.say(`${baseName(old.row.f.path)} is being read again: nothing was thrown away (d again in a moment)`, cx); return; }
        this.doDiscard(a.items, a.source, cx);
      },
      no: () => { this.asking = null; },
      noplaces: () => { if (!this.held(cx)) { this.spots = null; this.closeSpots(cx); this.settle(cx); } },
      wrap: () => setShared(RIFT_WRAP, !this.wrap()),
      split: () => setShared(RIFT_SPLIT, shared(RIFT_SPLIT) !== true),
      close: () => { const e = this.entryOf(this.row()); if (e && !(this.pending?.key === e.key && this.held(cx))) this.closeEntry(e.key, cx); },
    }[action];
    go?.();
  }

  claim() { this.typed = null; this.view.kbClaim?.(); }
  grab(_e, cx) { cx.stop_propagation(); this.claim(); }
  // A right-press on row R (null: on Rift itself): the cursor goes there,
  // its menu opens, and only then is the keyboard claimed, as Files does it.
  // With the menu open, Herdr only notes that the column is to have the
  // keys (pane.go) and hands them over as the menu closes; claimed first,
  // the keys came to the column at once and its "focus" took them from the
  // menu that opened just after.
  rightPress(r, e, cx) {
    cx.stop_propagation();
    if (r) this.goTo(r, cx);
    this.notePointer(e, !r);
    this.menu(cx);
    this.claim();
  }

  // The first row shown, kept inside the list.
  keepTop() {
    this.top = clamp(this.top, 0, Math.max(0, this.rows.length - 1));
    // Never leave empty room at the bottom while rows are above.
    let used = 0, first = this.rows.length;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      used += this.rowHeight(this.rows[i]);
      if (used > this.room) break;
      first = i;
    }
    this.top = Math.min(this.top, first);
  }

  // A small square of the top row, as Files' are: lit amber while it's on;
  // DIM: nothing for it to do just now (a button still, so its hint says so).
  box(id, label, on, tip, key, act, t, dim = false) {
    return hint(div().id(id).size(15 * U).flex_none().flex().items_center().justify_center()
      .rounded(2).border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_size(10 * U).text_color(on ? AMBER : dim ? t.dim : t.muted).when(dim, el => el.opacity(0.45))
      .cursor_pointer().hover(st => st.bg(t.hover)), id, tip, key, 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); this.notePointer(ev); act(cx); cx.notify(); })
      .child(label);
  }

  // What of the top row fits Rift's WIDTH (design px), so nothing runs past
  // its edge: each part as GPUI measures it (0.6 em a character, rounded up,
  // a pixel more for the screen's rounding), the compare box saying LABEL,
  // the link button LINKS, the totals ADD and DEL. As the column narrows the
  // file count SAID goes first (its words would be cut), then the totals
  // (the row's hint says both), then RIFT (the switch above says Rift), then
  // the padding and gaps tighten, and last the room between the link button
  // and the boxes; the buttons always stay.
  fitTop(width, label, said, links, add, del) {
    const txt = (s, size) => Math.ceil(textW(s, size)) + 1;
    const always = [2 * 4 * U + 2 + txt(label, 10 * U), 2 * 3 * U + 2 + 10 * U + (links ? 2 * U + txt(String(links), 9.5 * U) : 0),
      ...Array(6).fill(15 * U)];
    const totals = [add > 0 ? txt(`+${add}`, 10.5 * U) : 0, del > 0 ? txt(minus(del), 10.5 * U) : 0].filter(w => w > 0);
    const wide = { pad: 8 * U, gap: 6 * U }, tight = { pad: 4 * U, gap: 2 * U };
    const tries = [{ ...wide, title: true, totals: true, said: true, spacer: false }, { ...wide, title: true, totals: true, said: false, spacer: true },
      { ...wide, title: true, totals: false, said: false, spacer: true }, { ...wide, title: false, totals: false, said: false, spacer: true },
      { ...tight, title: false, totals: false, said: false, spacer: true }, { ...tight, title: false, totals: false, said: false, spacer: false }];
    const need = f => {
      const parts = [...always, ...(f.title ? [txt("RIFT", 10.5 * U)] : []), ...(f.totals ? totals : []),
        ...(f.said ? [txt(said, 11 * U)] : f.spacer ? [0] : [])];
      return 2 * f.pad + parts.reduce((a, b) => a + b, 0) + f.gap * (parts.length - 1);
    };
    return tries.find(f => need(f) <= width) ?? tries.at(-1);
  }

  topRow(width, t) {
    const files = this.fileRows ?? 0;
    const add = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.add ?? 0), 0), 0);
    const del = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.del ?? 0), 0), 0);
    const wrap = this.wrap(), split = shared(RIFT_SPLIT) === true, wide = this.view.size.width >= SPLIT_FROM;
    const said = this.loading && !this.loadedAt ? "Reading\u2026" : `${count(files, "file")}`;
    const src = this.source();
    const label = this.baseLabel();
    const long = src.kind === "show"
      ? `${src.back ? `the commit ${src.back} before the last` : "the last commit"}: its own change (H older, L newer)`
      : SAYS[src.kind];
    const next = nextOf(src.kind);
    // u and U: what each would put back or do again, as its hint (dim: nothing).
    const un = this.undoWhat(false), re = this.undoWhat(true);
    const here = this.here(), all = spaces(), links = ((shared(RIFT_LINKS) ?? {})[here] ?? []).filter(id => all.some(s => s.id === id));
    const fit = this.topFit = this.fitTop(width, label, said, links.length, add, del);
    const base = hint(div().id("rift-base").flex_none().h(15 * U).px(4 * U).flex().items_center().rounded(2)
      .border(1).border_color(src.kind === "diff" ? t.input : CYAN).when(src.kind !== "diff", el => el.bg(CYAN + "1f"))
      .text_size(10 * U).text_color(src.kind === "diff" ? t.muted : CYAN).cursor_pointer().hover(st => st.bg(t.hover)),
      "rift-base", `${label}: ${long} \u00b7 Click: ${next} (${SAYS[next]})`, "b", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.run("base", cx); cx.notify(); })
      // (Its width as drawn: where the link button after it is, linkAnchor().)
      .on_size_change(size => this.noteTop("base", size))
      .child(label);
    const names = links.map(id => all.find(s => s.id === id)?.name).filter(Boolean);
    const link = hint(h_flex().id("rift-links").flex_none().h(15 * U).px(3 * U).gap(2 * U).items_center().justify_center().rounded(2)
      .border(1).border_color(links.length ? AMBER : t.input).when(links.length > 0, el => el.bg(AMBER + "1f"))
      .text_size(9.5 * U).text_color(links.length ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), "rift-links",
      `${links.length ? `Shown with ${all.find(s => s.id === here)?.name ?? "this space"}: ${names.join(", ")}` : "Only this space's changes"}`
      + " \u00b7 Click: pick the spaces Rift shows beside it", "@", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); this.notePointer(ev); this.linkMenu(cx); })
      .child(svg(LINK).size(10 * U).flex_none())
      .when(links.length > 0, el => el.child(div().child(String(links.length))));
    const shown = this.shownSpaces().map(s => s.name).join(", ");
    return h_flex().id("rift-top").h(TOP_H).flex_none().px(fit.pad).gap(fit.gap).items_center().border_b(1).border_color(t.border)
      .when(true, el => hint(el, "rift-top",
        `Rift: ${long}, in ${shown || "no space yet"} \u00b7 ${said}${add ? `, +${add}` : ""}${del ? ` ${minus(del)}` : ""}`))
      .when(fit.title, el => el.child(div().id("rift-title").flex_none().text_size(10.5 * U).text_color(CYAN)
        .on_size_change(size => this.noteTop("title", size)).child("RIFT")))
      .child(base)
      .child(link)
      .when(fit.said, el => el.child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.muted).child(said)))
      .when(!fit.said && fit.spacer, el => el.child(div().id("rift-top-gap").flex_1().min_w(0)))
      .when(fit.totals && add > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(GREEN).child(`+${add}`)))
      .when(fit.totals && del > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(RED).child(minus(del))))
      .child(this.findButton(t))
      .child(this.box("rift-undo", svg(UNDO_ICON).size(10 * U), false, !un ? "Nothing of Rift's to undo"
        : un.can ? `Undo ${un.did} \u00b7 Click: put it back as it was (U does it again)` : `Undo ${un.did}: it can't be undone (Rift kept nothing to do it with)`,
        "u", cx => this.undo(cx), t, !un?.can))
      .child(this.box("rift-redo", svg(REDO_ICON).size(10 * U), false, !re ? "Nothing to redo (what u puts back can be done again)"
        : re.can ? `Redo ${re.did} \u00b7 Click: do it again (u puts it back)` : `Redo ${re.did}: it can't be done again (Rift kept nothing to do it with)`,
        "U", cx => this.redo(cx), t, !re?.can))
      .child(this.box("rift-keys", "?", false, "Rift's keys \u00b7 Click: the list (^b ? has every key)", "~",
        () => openKeys("rift", "rift"), t))
      .child(this.box("rift-wrap", "w", wrap, wrap ? "Long lines wrap \u00b7 Click: one row each, scrolling sideways"
        : "Long lines scroll sideways \u00b7 Click: wrap them", "w", () => setShared(RIFT_WRAP, !wrap), t))
      .child(this.box("rift-split", "\u2016", split, wide || split ? (split ? "Side by side \u00b7 Click: one column"
        : "One column \u00b7 Click: side by side") : "Side by side needs a wider column \u00b7 Click: turn it on anyway",
        "|", () => setShared(RIFT_SPLIT, !split), t));
  }

  // The two finds, for the mouse (f and / for keys): lit while either is on.
  findButton(t) {
    const on = Boolean(this.find?.text || this.filter);
    const what = [this.filter ? `filter \u201c${this.filter}\u201d` : "",
      this.find?.text ? `finding \u201c${this.find.text}\u201d in the changes` : ""].filter(Boolean).join(", ");
    return hint(div().id("rift-find").size(15 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_color(on ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), "rift-find",
      `Find${what ? ` (${what})` : ""} \u00b7 Click: find a file, or find in the changes`, "/", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); this.notePointer(ev); this.findMenu(cx); })
      .child(svg(SEARCH).size(10 * U));
  }

  list(listH, width, t) {
    const box = v_flex().id("rift-list").relative().flex_1().min_h(0).overflow_hidden()
      .on_mouse_down("left", (_e, cx) => { this.marks = new Set(); this.visual = null; this.claim(); cx.notify(); })
      .on_scroll_wheel((e, cx) => {
        const z = this.ui.z, dy = e?.delta_lines ? e.delta_lines.y : (e?.delta?.y ?? 0) / (DIFF_ROW * z);
        this.wheel -= dy;
        const by = Math.trunc(this.wheel);
        if (!by) return;
        this.wheel -= by;
        const top = clamp(this.top + by, 0, Math.max(0, this.rows.length - 1));
        if (top !== this.top) { this.top = top; this.keepTop(); cx.notify(); }
      });
    if (!this.rows.length) {
      const text = this.loading ? "Reading\u2026" : this.error ? this.error.message : "No space with a folder here";
      return box.child(div().id("rift-empty").px(10 * U).py(8 * U).text_size(11.5 * U)
        .text_color(this.error ? RED : t.dim).child(text));
    }
    // Only the rows that fit are drawn, as Files draws its list (a wrapped
    // line as tall as its rows: rowHeight()).
    const shown = [];
    let used = 0;
    for (let i = this.top; i < this.rows.length; i++) {
      const r = this.rows[i], h = this.rowHeight(r);
      if (used + h > listH && shown.length) break;
      shown.push({ r, i });
      used += h;
    }
    box.children(shown.map(({ r, i }) => this.draw(r, i, width, t)));
    // The clipboard dragged over something that isn't a line goes to the
    // whole list (a diff, a message, file:line places): the list says so.
    if (this.clip?.over && this.clip.land?.where === "list") {
      box.child(div().id("rift-drop-list").absolute().top(0).left(0).right(0).bottom(0).border(2).border_color(AMBER).rounded(2));
    }
    if (shown.length < this.rows.length) {
      const th = Math.max(14 * U, listH * shown.length / this.rows.length);
      const y = (listH - th) * this.top / Math.max(1, this.rows.length - shown.length);
      box.child(div().id("rift-scrollbar").absolute().right(1).top(y).w(3 * U).h(th).rounded(2).bg(t.border));
    }
    return box;
  }

  // One row. The cursor is drawn as Files draws it: the row lit, the mark
  // bar amber down its left edge when it's marked. What / finds is lit in
  // the lines of the files' diffs (laidOut()), as Files lights its finds.
  draw(r, i, width, t) {
    const here = i === this.at;
    return r.kind === "spothead" ? this.spotHead(r, t)
      : r.kind === "incoming" ? this.incomingRow(r, t)
      : r.kind === "spot" ? this.spotRow(r, here, t)
      : r.kind === "pendhead" ? this.pendHead(r, t)
      : r.kind === "pendfile" ? this.pendFile(r, here, t)
      : r.kind === "pline" ? this.lineRow(r, here, t, true)
      : r.kind === "space" ? this.spaceRow(r, here, t)
      : r.kind === "repo" ? this.repoRow(r, here, t)
      : r.kind === "note" ? this.noteRow(r, here, t)
      : r.kind === "file" ? this.fileRow(r, here, t)
      : r.kind === "hunk" ? this.hunkRow(r, here, t)
      : r.kind === "pair" ? this.pairRow(r, here, width, t)
      : this.lineRow(r, here, t);
  }

  // A space, as the main stick draws one: its address, its name and its git
  // marks (they already say when nothing changed). A space linked to the one
  // the SP view shows has a link before its name.
  spaceRow(r, here, t) {
    const { p, files } = r, open = !this.fold.has(p.s.id);
    // Its name, whether it's the one shown and its place among the spaces as
    // Herdr says them now (a rename shows at once), not as the scan found them.
    const all = spaces(), s = all.find(x => x.id === p.s.id) ?? p.s, at = all.indexOf(s) + 1 || p.i;
    const sum = this.view.gitInfo?.summary(s, panes());
    const linked = this.shownSpaces()[0]?.id !== p.s.id;
    return hint(h_flex().id(`rift-${r.id}`).h(SPACE_ROW).flex_none().pl(TREE_X - 4 * U).pr(6 * U).gap(5 * U).items_center()
      .cursor_pointer().when(here, el => el.bg(t.selected)).when(!here && s.active, el => el.bg(AMBER + "14"))
      .when(!here, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${ADDR(at)} ${s.name}${p.machine ? ` @${p.machine}` : ""}: ${files ? count(files, "changed file") : NOTHING[this.source().kind]}`
      + `${sum?.tip ? ` \u00b7 ${sum.tip}` : ""}${linked ? " \u00b7 shown beside this one (@)" : ""}`
      + `${files ? ` \u00b7 Click: ${open ? "fold it" : "its files"}` : ""} \u00b7 Right-click: its menu`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      // A right-click is about this space (its menu pastes a change into it,
      // or reviews its files), as one on a line or a file is about that.
      .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); if (files && !this.held(cx)) { this.toggleFold(p.s.id); this.settle(cx); } cx.notify(); })
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(t.dim).child(files ? (open ? "\u25be" : "\u25b8") : ""))
      .child(div().flex_none().text_size(10.5 * U).text_color(p.machine ? ROM : s.active ? AMBER : CYAN).child(ADDR(at)))
      .when(linked, el => el.child(svg(LINK).size(9 * U).flex_none().text_color(t.dim)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold()
        .text_color(s.active ? AMBER : t.foreground).child(s.name))
      .children(sum?.repo ? marks(sum, 10 * U) : []);
  }

  // A waiting change's own line: what it is, who it's from, and its ✓ and ✕
  // (Enter and Esc). Code waiting on a line is moved by dragging this line
  // onto another (J and K step it).
  pendHead(r, t) {
    const c = r.c, p = r.p;
    const many = this.roots.filter(x => !x.error && (x.repo || x.ok)).length > 1;
    const repo = c && many ? (this.roots.find(x => x.root === c.root)?.repo?.name ?? baseName(c.root)) : null;
    const runs = p?.mode === "replace" ? p.ranges : null;
    const what = c
      ? `${count(c.files.length, "file")}${c.from && c.from !== "you" ? ` from ${c.from}` : ""}${repo ? ` in ${repo}` : ""}`
      : `${count(p.lines.length, "line")}${p.from ? ` from ${p.from}` : ""} ${p.lost ? "waiting: what it goes beside isn't in the diff any more"
        : runs ? (runs.length > 1 ? `to go over ${runs.length} runs of lines, one copy each`
          : `to replace ${runs[0].first === runs[0].last ? `line ${runs[0].first}` : `lines ${runs[0].first}\u2013${runs[0].last}`}`)
        : p.mode === "above" ? `to put above line ${p.at}` : `to put below line ${p.at}`}`;
    const bad = c ? !c.lands : p.lost;
    // Sent (Enter): on its way into the file, until the file is read back with it.
    const going = Boolean(c ? c.going : p.going);
    const movable = Boolean(p) && !p.lost && !going && !(runs && runs.length > 1);
    const button = (id, label, tip, key, act, color, off = false) => hint(h_flex().id(id).flex_none().h(14 * U).px(5 * U).items_center()
      .rounded(2).border(1).border_color(off ? t.border : color).text_size(9.5 * U).text_color(off ? t.dim : color)
      .when(!off, el => el.cursor_pointer().hover(st => st.bg(color + "33"))), id, tip, key, 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); if (!off) act(cx); cx.notify(); })
      .child(label);
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(AMBER + (this.moving ? "33" : "1f")).border_t(1).border_b(1).border_color(bad ? RED : AMBER)
      .when(movable, el => el.cursor_grab())
      .when(movable, el => el.on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.moving = { over: false, land: null }; cx.notify(); }))
      // One that can't be dragged only takes the keyboard (on the list, a
      // press would clear the marks).
      .when(!movable, el => el.on_mouse_down("left", (e, cx) => this.grab(e, cx))),
      `rift-${r.id}`,
      going ? "Going in: Rift is putting it in the file" : `${bad ? (c ? "This change doesn't fit the files as they are now" : "The lines it goes beside changed: it can't go in")
        : "Waiting: nothing has changed yet"} \u00b7 Enter keeps it \u00b7 Esc drops it${movable ? " \u00b7 Drag: onto another line (J K step it)" : ""}`)
      .child(div().flex_none().px(3 * U).rounded(2).bg(going ? GREEN : bad ? RED : AMBER).text_size(9.5 * U)
        .text_color(t.accent_foreground ?? "#0a100d").child(going ? "GOING IN" : bad ? "WON'T FIT" : "WAITING"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(what))
      .child(button("rift-keep", "\u2713 keep", going ? "On its way in" : bad ? "It doesn't fit as things are: Esc drops it" : "Keep it: the change goes in",
        "enter", cx => this.keep(cx), GREEN, bad || going))
      .child(button("rift-drop", "\u2715 drop", going ? "On its way in: u takes it out once it's in" : "Drop it: nothing changes", "escape", cx => this.drop(cx), RED, going));
  }

  // One file of a waiting change, with its tick box.
  pendFile(r, here, t) {
    const on = r.c.ticked.has(r.path), f = r.f;
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP).pr(6 * U).gap(6 * U)
      .items_center().cursor_pointer().when(here, el => el.bg(t.selected)).when(!here, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${f.path}: +${f.add} ${minus(f.del)} \u00b7 Click: ${on ? "leave it out" : "put it back in"}`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); this.tickFile(r.path); cx.notify(); })
      .child(div().size(10 * U).flex_none().flex().items_center().justify_center().rounded(2)
        .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER))
        .text_size(8 * U).text_color("#0a100d").child(on ? "\u2713" : ""))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(on ? t.foreground : t.dim).child(f.path))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del))));
  }

  repoRow(r, here, t) {
    const repo = r.r.repo, text = `${repo?.name ?? baseName(r.r.root)} \u00b7 ${repo?.branch ?? "detached"}`;
    // Its words in full on the hint bar (a long name or branch is cut here).
    return hint(h_flex().id(`rift-${r.id}`).h(NOTE_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).items_center(),
      `rift-${r.id}`, `${text} \u00b7 ${r.r.root}`)
      .text_size(10 * U).text_color(t.dim).when(here, el => el.bg(t.selected))
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); })
      .child(div().min_w(0).truncate().child(text));
  }

  noteRow(r, here, t) {
    const el = h_flex().id(`rift-${r.id}`).relative().h(NOTE_ROW).flex_none().pl(TREE_X + TREE_STEP * (r.depth ?? 1)).pr(6 * U)
      .items_center().text_size(10 * U).text_color(r.bad ? RED : r.said ? t.foreground : t.dim)
      .when(here, e2 => e2.bg(t.selected))
      // A press only takes the keyboard (on the list it would clear the
      // marks); a click puts the cursor here.
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); })
      // A space's own note (a folder that couldn't be read): a right-click
      // is about that space, as on its row.
      .when(Boolean(r.p), e2 => e2.on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx)))
      .child(div().min_w(0).truncate().child(r.text));
    // Words a message or a reply said, set off as a review's comment is: a
    // bar down their left, in the colour of things waiting on you. All its
    // words are on the hint bar (a long one is cut here).
    return hint(r.said
      ? el.when(!here, e2 => e2.bg(AMBER + "12")).child(div().absolute().top(0).bottom(0).left(TREE_X + TREE_STEP * (r.depth ?? 1) - 5 * U).w(2 * U).bg(AMBER))
      : el, `rift-${r.id}`, r.tip ?? r.text);
  }

  // Something pasted on its way to the program: what it is, until it's read.
  incomingRow(r, t) {
    const text = r.what === "places" ? "Finding the places it names\u2026" : "Reading the change\u2026";
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(CYAN + "14").border_t(1).border_b(1).border_color(CYAN)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx)), `rift-${r.id}`,
      r.what === "places" ? "Rift is finding the file:line places that text names" : "Rift is reading what was pasted: what it changes shows here")
      .child(div().flex_none().px(3 * U).rounded(2).bg(CYAN).text_size(9.5 * U).text_color("#0a100d").child("READING"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(text));
  }
  // The list of places: how many, from what, and how to put it away.
  spotHead(r, t) {
    const s = r.s, n = s.items.length;
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(CYAN + "14").border_t(1).border_b(1).border_color(CYAN)
      // A press only takes the keyboard (on the list it would clear the marks).
      .on_mouse_down("left", (e, cx) => this.grab(e, cx)), `rift-${r.id}`,
      `${count(n, "place")} ${s.what} \u00b7 Enter on one shows its lines \u00b7 Esc puts the list away`)
      .child(div().flex_none().px(3 * U).rounded(2).bg(CYAN).text_size(9.5 * U).text_color("#0a100d").child("PLACES"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(`${count(n, "place")} ${s.what}`))
      .child(hint(div().id("rift-places-close").flex_none().size(14 * U).flex().items_center().justify_center().rounded(2)
        .text_size(10 * U).text_color(t.dim).cursor_pointer().hover(st => st.bg(t.hover).text_color(t.foreground)),
        "rift-places-close", "Put the places away", "escape", 1)
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); this.act("noplaces", cx); cx.notify(); })
        .child("\u2715"));
  }
  // One place: the file and its lines, where it is now if it moved, and the
  // start of its note.
  spotRow(r, here, t) {
    const q = r.q, [a, b] = q.at ?? q.lines;
    const parts = q.path.split("/"), name = parts.pop(), dir = parts.length ? `${parts.join("/")}/` : "";
    const state = q.state === "moved" ? `moved from ${spanWords(q.lines)}` : q.state === "changed" ? "changed"
      : q.state === "twice" ? "in it twice" : q.state === "missing" ? "no such file" : "";
    const bad = q.state === "changed" || q.state === "twice" || q.state === "missing";
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP).pr(6 * U).gap(6 * U)
      .items_center().cursor_pointer()
      .when(here, el => el.bg(t.selected)).when(!here, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${q.path} ${spanWords([a, b])}${state ? ` (${state})` : ""}${q.note ? ` \u00b7 ${q.note}` : ""}`
      + ` \u00b7 Click: ${r.open ? "hide its lines" : "show its lines"}`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); if ((ev?.click_count ?? 1) > 1) return; this.goTo(r, cx); this.openSpot(r.i, cx); })
      .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx))
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(t.dim).child(r.open ? "\u25be" : "\u25b8"))
      .child(h_flex().flex_none().max_w(220 * U).min_w(0).text_size(11 * U)
        .child(div().min_w(0).truncate().text_color(t.dim).child(dir))
        .child(div().flex_none().text_color(r.open ? AMBER : t.foreground).child(name)))
      .child(div().flex_none().text_size(10 * U).text_color(CYAN).child(a === b ? `:${a}` : `:${a}\u2013${b}`))
      .when(Boolean(state), el => el.child(div().flex_none().text_size(10 * U).text_color(bad ? RED : t.dim).child(state)))
      .child(div().flex_1().min_w(0).truncate().text_size(10 * U).text_color(t.muted ?? t.dim).child(q.note ?? ""));
  }

  // A changed file, as a folder in a tree: ▸ closed, ▾ open. How much of it
  // you've reviewed shows as a percentage (a ✓ when it all is), how many of
  // its lines have what / finds, and a robot when agents changed it; the
  // words (who, and when) are in the hint bar.
  fileRow(r, here, t) {
    const { f, depth } = r, marked = this.marks.has(r.id);
    const parts = f.path.split("/"), name = parts.pop(), dir = parts.length ? `${parts.join("/")}/` : "";
    const words = f.binary ? "binary" : `+${f.add} ${minus(f.del)}`;
    const src = this.source().kind;
    // (In staged a file shows only what's staged of it, all of it reviewed:
    // a binary one too, whatever its copy on disk is since.)
    const done = src !== "show" && (f.binary ? f.staged && (src === "staged" || f.todo === false) : f.changed > 0 && f.reviewed === f.changed);
    const pct = src !== "show" && !done && f.changed > 0 && f.reviewed > 0 ? Math.max(1, Math.min(99, Math.round(100 * f.reviewed / f.changed))) : 0;
    // Every agent that changed it (since it last had nothing to commit),
    // the newest first, each with when: as of the pointer coming onto the
    // row too (no timer moves "just now" on; whoWords()).
    const who = this.whoWords(r.r, f);
    // f's letters, lit in its path.
    const runs = r.lit ?? [];
    // How many of its lines have what / finds.
    const q = this.find?.text, hits = q ? this.fileHits(r.id, r.r, f, q, viewKey(this.source())) : null;
    // Being thrown away (d, the whole file), put back (u) or done again (U),
    // until the program's answer: struck and dim, or a ↶ (↷).
    const going = f.going === true, back = f.back === true || f.back === "redo", redo = f.back === "redo";
    const said = hint(h_flex().id(`rift-${r.id}`).relative().h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP * depth - MARK_W).pr(6 * U)
      .gap(5 * U).items_center().cursor_pointer()
      .when(here || marked, el => el.bg(t.selected)).when(!here && !marked, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${f.path}: ${f.untracked ? "new file" : words}${f.old_path ? `, was ${f.old_path}` : ""}`
      + `${done ? ", reviewed" : pct ? `, ${pct}% reviewed (${f.reviewed} of ${f.changed} lines)` : src !== "show" ? ", not reviewed" : ""}`
      + `${going ? ", going: Rift is throwing it away" : redo ? ", being done again" : back ? ", being put back as it was" : ""}`
      + `${hits > 0 ? `, ${count(hits, "line")} with \u201c${q}\u201d` : ""}`
      + `${who.length ? `, changed by ${andList(who)}` : ""}`
      + ` \u00b7 Click: ${r.open ? "close its diff" : "its diff"} \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu`,
      // (Its words of who and when drawn a while ago: the pointer on it has
      // the column draw again, with them as of now.)
      "", 0, who.length ? (on, cx) => { if (on && this.whoWords(r.r, f).join("\n") !== who.join("\n")) cx.notify(); } : null)
      .on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
      .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx))
      .on_click((ev, cx) => this.clickFile(r, ev, cx))
      .child(div().w(MARK_W).h_full().flex_none().bg(marked ? AMBER : "#00000000"))
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(r.open ? AMBER : t.dim).child(r.open ? "\u25be" : "\u25b8"))
      .child(div().w(9 * U).flex_none().text_size(10.5 * U).text_color(LETTER[f.status] ?? AMBER).child(f.status))
      .child(h_flex().flex_1().min_w(0).text_size(11 * U).when(going, el => el.opacity(GOING_TEXT).line_through())
        .child(lit(div().min_w(0).truncate().text_color(t.dim), dir, 0, runs, `rift-dir-${r.id}`))
        .child(lit(div().flex_none().max_w(200 * U).truncate().text_color(r.open ? AMBER : done ? t.dim : t.foreground), name, dir.length, runs,
          `rift-name-${r.id}`)))
      // How many of its lines / finds, lit as what it finds is.
      .when(hits > 0, el => el.child(div().id(`rift-hits-${r.id}`).flex_none().px(3 * U).rounded(2).bg(AMBER + "30")
        .text_size(9.5 * U).text_color(AMBER).child(commas(hits))))
      .when(back, el => el.child(div().id(`rift-back-${r.id}`).flex_none().text_size(10.5 * U).text_color(CYAN).child(redo ? "\u21b7" : "\u21b6")))
      .when(done, el => el.child(div().id(`rift-seen-${r.id}`).flex_none().text_size(10 * U).text_color(GREEN).child("\u2713")))
      .when(pct > 0, el => el.child(div().id(`rift-pct-${r.id}`).flex_none().text_size(9.5 * U).text_color(GREEN + "b0").child(`${pct}%`)))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del))))
      // Agents changed it: the robot alone (who and when are on the hint
      // bar). Nothing for a change no agent made: Rift can't tell yours from
      // a git pull or a formatter's.
      .when(who.length > 0, el => el.child(h_flex().id(`rift-who-${r.id}`).flex_none().items_center().text_color(t.muted)
        .child(svg(BOT).size(10 * U).flex_none())));
    return this.dragFrom(said, r);
  }

  // A press on a row takes the keyboard and keeps it from the rows behind
  // it, and picks what a drag would carry, as Files does: a row that isn't
  // picked becomes the pick (the cursor goes there and the marks go), while
  // pressing a marked one keeps every mark, so a drag carries them all. What
  // a click does (open a diff, mark a line) waits for the release, so a
  // press on a file to drag it never closes it. ⌘, ctrl and ⇧ are the
  // click's: the press leaves them be.
  pressRow(r, ev, cx) {
    cx.stop_propagation();
    // What a drag starting here would carry, as the row was drawn
    // (dragFrom()), for watchDrag() to follow.
    const out = this.outShown, path = out && this.carries(r) ? (out.lines ? out.dragPath : out.path) : null;
    this.press = path && ev?.position ? { x: ev.position.x, y: ev.position.y, out, path } : null;
    // (A pick whose files couldn't be written has nothing to drag: tried
    // again now, for the next drag.)
    if (!path && this.outFail && this.carries(r)) this.outFail = { ...this.outFail, at: -Infinity };
    this.claim();
    const m = ev?.modifiers ?? {};
    if (m.platform || m.control || m.shift || this.marks.has(r.id)) return;
    if (!this.marks.size && this.row()?.id === r.id) return;
    this.marks = new Set();
    this.visual = null;
    this.goTo(r, cx);
  }
  // A click on a file: its diff opens or closes; ⌘ marks it (or takes the
  // mark away), shift marks the files from the first marked one to here.
  clickFile(r, ev, cx) {
    cx.stop_propagation();
    // (A click: the press made no drag.)
    this.press = null;
    if ((ev?.click_count ?? 1) > 1) return;
    const m = ev?.modifiers ?? {};
    const i = this.rows.indexOf(r);
    if (i >= 0) { this.at = i; this.atId = r.id; }
    if (m.platform || m.control) this.mark(r.id);
    else if (m.shift) {
      const from = this.rows.findIndex(x => this.marks.has(x.id) && x.kind === r.kind);
      this.visual = { mode: "set", from: from < 0 ? i : from };
      this.markRange(this.visual.from, i, "file");
      this.visual = null;
    } else this.openFile(r, cx);
    cx.notify();
  }

  // One change's header. Since the last commit, a ✓ when you've reviewed
  // all of it. Inside a change waiting to go in it has a tick box of its own,
  // so one change of a file can be left out while the rest goes in.
  hunkRow(r, here, t) {
    const h = r.hunk, pend = Boolean(r.c);
    // A file shown as it is: which of its lines these are.
    if (r.show) {
      const last = h.new_start + Math.max(0, h.new_lines - 1);
      // A press here only takes the keyboard (it would clear the marks if it
      // went on to the list); a click puts the cursor here, as on any row.
      return h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
        .items_center().bg(here ? t.selected : t.raised).text_size(10 * U).text_color(t.dim)
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); })
        .child(div().flex_none().child(`lines ${h.new_start}\u2013${last}${r.total ? ` of ${r.total}` : ""}`))
        .child(div().flex_1().min_w(0).truncate().child("as the file is now"));
    }
    if (!pend) {
      const lines = (h.lines ?? []).filter(changed);
      const done = lines.length > 0 && lines.every(l => l.reviewed === true);
      return hint(h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
        .items_center().bg(here ? t.selected : t.raised).text_size(10 * U).text_color(t.dim)
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); })
        .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx)), `rift-${r.id}`,
      `Change ${r.hi + 1}: lines ${h.new_start}\u2013${h.new_start + Math.max(0, h.new_lines - 1)}${done ? ", reviewed" : ""}`
        + " \u00b7 m reviews it, d throws away what isn't reviewed")
        .child(div().flex_none().child(`@@ ${h.new_start},${h.new_lines}`))
        .child(div().flex_1().min_w(0).truncate().child(h.section ?? ""))
        .when(done, el => el.child(div().flex_none().text_color(GREEN).child("\u2713")));
    }
    const on = this.hunkOn(r.path, r.hi);
    return hint(h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
      .items_center().bg(here ? t.selected : t.raised).text_size(10 * U).text_color(t.dim)
      .cursor_pointer().hover(st => st.bg(t.hover)), `rift-${r.id}`,
      `Change ${r.hi + 1} of ${r.path} \u00b7 Click: ${on ? "leave it out" : "put it back in"}`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.goTo(r, cx); this.tickHunk(r.path, r.hi); cx.notify(); })
      .child(div().size(10 * U).flex_none().flex().items_center().justify_center().rounded(2)
        .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER))
        .text_size(8 * U).text_color("#0a100d").child(on ? "\u2713" : ""))
      .child(div().flex_none().child(`@@ ${h.new_start},${h.new_lines}`))
      .child(div().flex_1().min_w(0).truncate().child(h.section ?? ""));
  }

  // One line of a diff, in one column: its number, then its text in pieces.
  // A reviewed line is drawn darker; the cursor's and the marked ones are
  // lit, the marked ones with the amber bar.
  lineRow(r, here, t, waiting = false) {
    const { line } = r, marked = !waiting && this.marks.has(r.id);
    const kind = line.kind, ok = !waiting && line.reviewed === true, going = !waiting && line.going === true;
    const bg = kind === "+" ? (ok ? ADD_BG_OK : ADD_BG) : kind === "-" ? (ok ? DEL_BG_OK : DEL_BG) : null;
    const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
    const wordBg = kind === "+" ? (ok ? ADD_WORD_OK : ADD_WORD) : (ok ? DEL_WORD_OK : DEL_WORD);
    const number = kind === "-" ? line.old : line.new;
    const lit = (here && !waiting) || marked;
    const text = this.textRows(line, fg, wordBg, r, null, ok, going);
    const state = changed(line) && !waiting ? (going ? ", going: Rift is throwing it away" : ok ? ", reviewed" : line.reviewed === false ? ", not reviewed yet" : "") : "";
    // As tall as Rift counts it (rowHeight()): each of its rows a line of
    // text, the line height set (GPUI's own is 1.6 times the font, taller).
    const el = hint(h_flex().id(`rift-${r.id}`).relative().h(this.rowHeight(r)).flex_none()
      .pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U).items_start().cursor_pointer()
      .font_family(this.ui.font).text_size(DIFF_SIZE).line_height(`${this.drawn(DIFF_ROW)}px`)
      .when(Boolean(bg) && !lit, el2 => el2.bg(bg))
      .when(lit, el2 => el2.bg(t.selected))
      .when(!lit && !waiting, el2 => el2.hover(st => st.bg(kind === " " ? t.hover : (bg ?? t.hover))))
      .when(marked || waiting, el2 => el2.child(div().absolute().left(0).top(0).bottom(0).w(MARK_W).bg(waiting ? CYAN : AMBER)))
      .when(this.landsOn(r) === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(AMBER)))
      .when(this.landsOn(r) === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)))
      .when(this.landsOn(r) === "over", el2 => el2.bg(AMBER + "33")),
      `rift-${r.id}`, waiting ? "Waiting to go in \u00b7 Enter keeps it \u00b7 Esc drops it"
        : `${kind === "+" ? "added" : kind === "-" ? "removed" : "unchanged"} line ${number ?? ""}${state}`
      + ` \u00b7 Click: mark it \u00b7 ${addClick()}: one more \u00b7 Shift-click: a range \u00b7 Drag: what's marked to a terminal (\u21e7: just the code)`)
      .when(!waiting, el2 => el2.on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
        .on_click((ev, cx) => this.clickLine(r, ev, cx))
        .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx)))
      .when(waiting, el2 => el2.on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); }))
      .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim).child(number === undefined || number === null ? "" : String(number)))
      // The sign as the diff shows it, waiting or not: - removed, + added.
      .child(div().w(6 * U).flex_none().text_color(kind === "+" ? (ok ? GREEN + "80" : GREEN) : kind === "-" ? (ok ? RED + "80" : RED) : t.dim)
        .child(kind.trim()))
      .child(text)
      // Reviewed: a small ✓ at the right end, the same place on every
      // reviewed line, on the line's last row (wrapped, it's the bottom
      // one); the text has OK_W less room (rowsOf()), so nothing is pushed
      // past the edge.
      .when(ok && changed(line), el2 => el2.child(this.okMark(r)));
    return this.dragFrom(el, r);
  }
  // The ✓ of a reviewed line of row R: a column OK_W wide, as tall as the
  // row, the ✓ in its last line (the row's rows are each a line tall).
  okMark(r, which = null) {
    const R = this.drawn(DIFF_ROW);
    return v_flex().id(`rift-ok-${r.id}${which ? `-${which}` : ""}`).w(OK_W).h_full().flex_none().justify_end()
      .child(div().h(R).flex_none().flex().items_center().justify_center().text_size(9 * U).text_color(GREEN).child("\u2713"));
  }

  // Side by side: the removed line left, the added one right. Wrapped (w),
  // each half wraps in its own width and the row is as tall as the taller
  // half; the half with no line has a quiet fill of its own, so it reads as
  // nothing there (not lit with the row, as the other half isn't).
  pairRow(r, here, width, t) {
    const [left, right] = r.pair;
    const half = halfOf(width, r.depth);
    const marked = this.marks.has(r.id), lit = here || marked;
    const side = (line, which) => {
      const kind = line?.kind ?? " ", ok = line?.reviewed === true, going = line?.going === true;
      const bg = !line ? EMPTY_HALF : kind === "+" ? (ok ? ADD_BG_OK : ADD_BG) : kind === "-" ? (ok ? DEL_BG_OK : DEL_BG) : null;
      const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
      const number = which === "left" ? line?.old : line?.new;
      // (A reviewed half gets its ✓ at its own right end: a pair half
      // reviewed shows the ✓ on that half alone.)
      return h_flex().id(`rift-${r.id}-${which}`).w(half).flex_none().gap(4 * U).items_start().overflow_hidden()
        .when(Boolean(bg) && !lit, el => el.bg(bg))
        .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim)
          .child(number === undefined || number === null ? "" : String(number)))
        .child(this.textRows(line, fg, kind === "+" ? (ok ? ADD_WORD_OK : ADD_WORD) : (ok ? DEL_WORD_OK : DEL_WORD), r, which, ok, going))
        .when(ok && changed(line), el => el.child(this.okMark(r, which)));
    };
    const land = this.landsOn(r);
    const done = l => changed(l) ? (l.going === true ? ", going: Rift is throwing it away" : l.reviewed === true ? ", reviewed" : l.reviewed === false ? ", not reviewed yet" : "") : "";
    const say = [left?.kind === "-" ? `removed line ${left.old}${done(left)}` : null,
      right ? `${right.kind === "+" ? "added" : "unchanged"} line ${right.new}${done(right)}` : null].filter(Boolean).join(", ")
      || "git's note: no newline at the end";
    // Both halves as tall as the row (the taller one, as rowHeight() counts
    // it), so each one's wash or fill covers it.
    const el = hint(h_flex().id(`rift-${r.id}`).relative().h(this.rowHeight(r)).flex_none().pl(TREE_X + TREE_STEP * r.depth)
      .gap(4 * U).items_stretch().cursor_pointer()
      .font_family(this.ui.font).text_size(DIFF_SIZE).line_height(`${this.drawn(DIFF_ROW)}px`)
      .when(lit, el => el.bg(t.selected))
      .when(marked, el2 => el2.child(div().absolute().left(0).top(0).bottom(0).w(MARK_W).bg(AMBER)))
      .when(land === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(AMBER)))
      .when(land === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)))
      .when(land === "over", el2 => el2.bg(AMBER + "33")),
      `rift-${r.id}`, `${say} \u00b7 Click: mark it \u00b7 ${addClick()}: one more \u00b7 Shift-click: a range`)
      .on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
      .on_click((ev, cx) => this.clickLine(r, ev, cx))
      .on_mouse_down("right", (e, cx) => this.rightPress(r, e, cx))
      .child(side(left, "left"))
      .child(side(right, "right"));
    return this.dragFrom(el, r);
  }

  // A line's text (its pieces, LIST) on row R (HALF: a pair's left or right
  // half): one row cut at the edge, or wrapped (w) the rows rowsOf() counts,
  // laid out here (not by GPUI's flex wrap) and each one line tall, so the
  // row is exactly as tall as counted.
  textRows(line, fg, word, r, half, ok, going = false) {
    const rows = line ? this.laidOut(r, line, half, fg, word) : [[]], R = this.drawn(DIFF_ROW);
    return v_flex().flex_1().min_w(0).overflow_hidden().when(ok, el => el.opacity(DONE_TEXT)).when(going, el => el.opacity(GOING_TEXT))
      .children(rows.map(row => h_flex().h(R).flex_none().overflow_hidden().children(pieceEls(row, going))));
  }

  // A row that is part of what's picked drags the file Rift wrote for it: for
  // lines, a file of their own holding the JSON, or just the code while ⇧
  // is down as you let go (pushDrag() writes it again as ⇧ goes down or up);
  // for files, the message with their change. A terminal it is dropped on
  // types that path, which is how the chat gets it.
  dragFrom(el, r) {
    const out = this.outShown;
    const path = out && this.carries(r) ? (out.lines ? out.dragPath : out.path) : null;
    return path ? el.drag_paths([path], { on: out.machine ?? null }) : el;
  }
  // Whether row R is part of what a drag would carry: a picked file's row,
  // or a picked line's (the marked ones, else the cursor's).
  carries(r) {
    return r.kind === "file"
      ? this.markedFiles().some(x => x.id === r.id) || (!this.marks.size && this.row()?.id === r.id)
      : this.marks.has(r.id) || (!this.marks.size && this.row()?.id === r.id);
  }

  // A drag out of Rift: a press on a row that drags a file (pressRow() notes
  // which), then the pointer more than 2 px from it with the button held,
  // where GPUI makes it a drag. While it's held, ⇧ says what the file of a
  // drag of lines holds (shiftTo()), as every pointer move says what keys
  // are held; a move to the place the last one was at says nothing (on a
  // Mac GPUI repeats the last move every 16 ms while the pointer is still,
  // with the keys held then). A move without the button ends it (a release
  // the window never saw), as letting go does (letGo()).
  watchDrag(e, cx) {
    const at = e?.position ?? null;
    if (e?.pressed_button !== "left") { if (this.dragging) this.letGo(null, cx); this.press = null; return; }
    if (!this.dragging) {
      const p = this.press;
      if (!p || !at || Math.hypot(at.x - p.x, at.y - p.y) <= DRAG_FROM) return;
      this.press = null;
      const o = p.out;
      // (HAS: what its file holds, as its last write said: the JSON, as it's
      // made; FLIGHT: what a write on its way puts there; FAILED: what a
      // write couldn't, not asked again until ⇧ changes.)
      this.dragging = { path: p.path, machine: o.machine ?? null, lines: Boolean(o.lines), key: o.dragKey ?? null,
        json: o.json ?? null, code: o.lines ? o.code ?? null : null, shift: false, has: "json", flight: null, failed: null, at: null };
      cx.notify();
    }
    const d = this.dragging;
    if (at && d.at && at.x === d.at.x && at.y === d.at.y) return;
    d.at = at ? { x: at.x, y: at.y } : null;
    this.shiftTo(Boolean(e?.modifiers?.shift), cx);
  }
  // ⇧ going down or up (the side column's root hears it while it has the
  // keyboard, which a press in Rift asks for).
  modifiers(e, cx) { if (this.dragging) this.shiftTo(Boolean(e?.modifiers?.shift), cx); }
  // ⇧ down (SHIFT) while a drag of lines is held: its file is to hold just
  // the code; up: the JSON again (pushDrag() writes it).
  shiftTo(shift, cx) {
    const d = this.dragging;
    if (!d?.lines || !d.code || shift === d.shift) return;
    d.shift = shift;
    d.failed = null;
    this.pushDrag(d, cx);
    cx.notify();
  }
  // Drag D's file made to hold what ⇧ says (d.shift), one write at a time:
  // one on its way lands first, then the file is written again if ⇧ changed
  // meanwhile (only where ⇧ ended up counts). The bottom line says what the
  // file holds once a write has landed (dragWords()), and that it's being
  // written while one is on its way, so it never names what a drop wouldn't
  // get. A write starts here, not in a task: the one the release asks for is
  // under way before Herdr drops the file (letGo()). This computer's file,
  // under 1 MiB, Herdr writes whole in one step (writeTextFile, as Rift last
  // left it): a thread starts as it's asked, so a terminal on another
  // machine, which copies the file at the drop with a program Herdr starts
  // after the drop, gets what was let go with. Another machine's file goes
  // through a temp there (put()): Herdr drops it only on that machine's own
  // terminals, which type its path, read later.
  pushDrag(d, cx) {
    const want = d.shift ? "code" : "json";
    if (d.flight || want === d.has || want === d.failed) return;
    const text = want === "code" ? d.code : d.json, held = d.has === "code" ? d.code : d.json;
    d.flight = want;
    const going = !d.machine && !overBytes(text, WRITE_MAX) && !overBytes(held, WRITE_MAX)
      ? writeTextFile(d.path, text, held).then(() => ({ code: 0 }), e => ({ code: 1, stderr: errorWords(e) }))
      : put(SWAP_SH, d.path.replace(/\/[^/]*$/, ""), d.path, "", text, d.machine);
    cx.spawn(async cx => {
      const r = await going;
      d.flight = null;
      if (r?.code === 0) d.has = want;
      else {
        d.failed = want;
        this.error = { code: "io", message: `can't write ${d.path}`, help: lastLine(r?.stderr) };
      }
      this.pushDrag(d, cx);
      cx.notify();
    });
  }
  // The drag let go (E: the release, with the keys held as it came; null: a
  // move without the button, or a release the window never saw). Its file
  // gets what ⇧ said then (written now if it holds the other, before Herdr
  // drops it), and from now on it's the agent's: Rift writes it no more, and
  // the next drag of the same pick gets a file of its own (outFiles() makes it).
  letGo(e, cx) {
    const d = this.dragging;
    this.press = null;
    if (!d) return;
    if (e?.modifiers && d.lines && d.code) {
      const shift = Boolean(e.modifiers.shift);
      if (shift !== d.shift) { d.shift = shift; d.failed = null; }
      this.pushDrag(d, cx);
    }
    this.dragging = null;
    if (d.lines) {
      if (this.drags.get(d.key) === d.path) this.drags.delete(d.key);
      if (this.out?.dragPath === d.path) { this.out = { ...this.out, dragPath: null }; this.outId = null; }
    }
    cx.notify();
  }

  // The keyboard onto a row (a click on it).
  goTo(r, cx) {
    const i = this.rows.indexOf(r);
    if (i >= 0) { this.at = i; this.atId = r.id; }
    cx?.notify?.();
  }
  // A file of a waiting change, in or out of it.
  tickFile(path) {
    const c = this.change;
    if (!c) return;
    if (c.ticked.has(path)) c.ticked.delete(path); else c.ticked.add(path);
    c.ticked = new Set(c.ticked);
    // A file put back in comes back whole.
    if (c.ticked.has(path)) {
      c.off = new Set([...c.off].filter(k => !k.startsWith(`${path}\u0000`)));
    }
  }
  // One change inside a file, in or out of it. The last one of a file taken
  // out takes the file out with it, so what's ticked is what will go in.
  tickHunk(path, hi) {
    const c = this.change;
    if (!c) return;
    const f = c.files.find(x => x.path === path);
    const key = `${path}\u0000${hi}`;
    const off = new Set(c.off);
    if (off.has(key)) off.delete(key); else off.add(key);
    const total = (f?.hunks ?? []).length;
    const left = total - [...off].filter(k => k.startsWith(`${path}\u0000`)).length;
    c.off = off;
    if (left <= 0) {
      c.ticked = new Set([...c.ticked].filter(p => p !== path));
      c.off = new Set([...off].filter(k => !k.startsWith(`${path}\u0000`)));
    } else if (!c.ticked.has(path)) {
      c.ticked = new Set([...c.ticked, path]);
    }
  }
  // Is that change of that file going in?
  hunkOn(path, hi) { return Boolean(this.change?.ticked.has(path) && !this.change.off.has(`${path}\u0000${hi}`)); }
  // What `--only` has to say for a waiting change: a whole file where every
  // change of it is ticked, else each change by its number (1 up, as the
  // program counts them).
  onlyArgs(c) {
    const out = [];
    for (const f of c.files) {
      if (!c.ticked.has(f.path)) continue;
      const hunks = (f.hunks ?? []).map((_, hi) => hi).filter(hi => !c.off.has(`${f.path}\u0000${hi}`));
      if (!hunks.length) continue;
      if (hunks.length === (f.hunks ?? []).length) out.push(f.path);
      else for (const hi of hunks) out.push(`${f.path}@${hi + 1}`);
    }
    return out;
  }

  // A click on a line (let go without a drag): it alone is marked; ⌘ adds it
  // or takes it away, shift marks from the first marked line to here.
  clickLine(r, ev, cx) {
    cx.stop_propagation();
    // (A click: the press made no drag.)
    this.press = null;
    const m = ev?.modifiers ?? {}, i = this.rows.indexOf(r);
    if (i >= 0) { this.at = i; this.atId = r.id; }
    if (m.platform || m.control) this.mark(r.id);
    else if (m.shift) {
      const from = this.rows.findIndex(x => this.marks.has(x.id) && (x.kind === "line" || x.kind === "pair"));
      this.visual = { mode: "set", from: from < 0 ? i : from };
      this.markRange(this.visual.from, i, "line");
      this.visual = null;
    } else {
      this.marks = new Set([r.id]);
    }
    cx.notify();
  }

  // After a first key: its second keys and what they do (yazi's which-key,
  // as Files has it).
  whichRows(width) {
    const items = riftChordKeys(this.chord), size = 10 * U;
    const room = width - 16 * U - textW(`${keyText(this.chord)}\u2026`, size) - 10 * U;
    const rows = [[]];
    let used = 0, left = 0;
    for (const [k, what] of items) {
      const w = textW(keyText(k), size) + 4 * U + textW(what, size) + 10 * U;
      if (used + w > room && rows.at(-1).length) {
        if (rows.length === WHICH_MAX) { left = items.length - rows.flat().length; break; }
        rows.push([]);
        used = 0;
      }
      rows.at(-1).push([k, what]);
      used += w;
    }
    return { rows, left };
  }
  whichKey(width, t) {
    const { rows, left } = this.whichRows(width), size = 10 * U;
    return h_flex().id("rift-which").flex_none().px(8 * U).py(2 * U).gap(10 * U).items_start()
      .border_t(1).border_color(AMBER)
      .child(div().flex_none().h(WHICH_ROW).flex().items_center().text_size(size).font_semibold().text_color(AMBER)
        .child(`${keyText(this.chord)}\u2026`))
      .child(v_flex().flex_1().min_w(0)
        .children(rows.map((row, k) => h_flex().id(`rift-which-${k}`).h(WHICH_ROW).flex_none().gap(10 * U).items_center()
          .overflow_hidden()
          .children(row.map(([key, what]) => h_flex().flex_none().gap(4 * U).items_center()
            .child(div().text_size(size).font_semibold().text_color(AMBER).child(keyText(key)))
            .child(div().text_size(size).text_color(t.muted).child(what)))))))
      .when(left > 0, el => el.child(div().flex_none().text_size(size).text_color(t.dim).child(`+${left}`)));
  }

  // The bottom line: what's marked, else what went wrong (a click opens it
  // whole), else where the diff shown comes from.
  footer(t) {
    // A line being typed (a find, a filter) takes the footer.
    if (this.typing) {
      const label = this.typing.kind === "filter" ? "Filter" : this.typing.back ? "Find \u2191" : "Find";
      // A find says how many lines have what's typed, in every file listed,
      // as soon as that's known: a count, red when it's none (the words are
      // on the hint bar); in red what stopped the program searching the
      // files not read, when it couldn't.
      const q = this.typing.kind === "find" ? this.find?.text : null, f = q ? this.findTotal(q) : null;
      return h_flex().id("rift-foot").h(FOOT_H).flex_none().px(8 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
        .child(div().flex_none().text_size(10.5 * U).text_color(AMBER).child(label))
        .child(div().id("rift-line").flex_1().min_w(0).h(16 * U).px(4 * U).flex().items_center().rounded(2)
          .border(1).border_color(AMBER).bg(t.background ?? t.chrome).cursor_text()
          .on_mouse_down("left", stop)
          .child(Input.new(this.typing.state).h_full().text_size(10.5 * U).text_color(t.foreground)))
        .when(Boolean(f?.failed), el => el.child(hint(div().id("rift-found-n").flex_none().px(3 * U).rounded(2)
          .bg(RED + "33").text_size(9.5 * U).text_color(RED).child(f.failed.old ? "rift too old" : "search failed"), "rift-found-n", failedWords(f, q))))
        .when(Boolean(f?.known && !f.failed), el => el.child(hint(div().id("rift-found-n").flex_none().px(3 * U).rounded(2)
          .bg((f.n ? CYAN : RED) + "33").text_size(9.5 * U).text_color(f.n ? CYAN : RED)
          .child(f.n ? `${commas(f.n)}${f.more ? "+" : ""}` : "0"), "rift-found-n", foundWords(f, q))))
        // (The clipboard dragged in, or lines dragged out: what letting go does, over the line typed.)
        .when(Boolean(this.clip?.over || this.dragging), el => this.dragOver(el, t));
    }
    const lines = this.markedLines().length, files = this.markedFiles().length;
    const e = this.error;
    let text = "", color = t.dim, said = "";
    // What went wrong comes before a passing notice: it needs reading.
    if (e) {
      text = e.message;
      color = RED;
      said = `${e.message}${e.help ? ` \u00b7 ${e.help}` : ""} \u00b7 Click: the whole thing`;
    } else if (this.busy) { text = "Changing\u2026"; color = AMBER; said = "Rift is making the change"; }
    // Something pasted on its way to the program.
    else if (this.incoming) {
      text = this.incoming.what === "places" ? "Finding the places it names\u2026" : "Reading the change\u2026";
      color = CYAN;
      said = text;
    }
    // The clipboard on its way in: what letting go does.
    else if (this.clip?.over) {
      text = this.clipSays(this.clip.land ?? { id: null, where: "list" });
      color = AMBER;
      said = text;
    }
    // A drag out of Rift, held: what its file holds now, which is what a
    // drop gets, or that it's being written (dragWords()).
    else if (this.dragging) {
      text = this.dragWords(this.dragging);
      color = AMBER;
      said = `${text} \u00b7 A terminal you let go on types the path of a file holding it`;
    }
    // Something waiting to go in comes before a passing notice: it is what
    // you have to decide on.
    else if (this.waits()) {
      const n = this.change ? this.change.ticked.size : this.pending.lines.length;
      text = this.change ? `${count(n, "file")} ticked \u00b7 Enter keeps them` : `${count(n, "line")} waiting \u00b7 Enter keeps them`;
      color = AMBER;
      said = this.change ? `${text} \u00b7 Esc drops it \u00b7 Space ticks a file or a change`
        : `${text} \u00b7 Esc drops them \u00b7 J K or a drag of their header moves them`;
      // A notice about it (held back, as far as it goes), for a moment.
      if (this.note) text = this.note.text;
    } else if (this.note) { text = this.note.text; color = t.muted; said = this.note.text; }
    else if (lines || files) {
      const parts = [lines ? count(lines, "line") : "", files ? count(files, "file") : ""].filter(Boolean);
      text = `${parts.join(", ")} marked`;
      color = AMBER;
      said = `${text} \u00b7 m reviews them, y copies the code, c j the JSON, c c the file's path \u00b7 Drag: to a terminal`;
    } else if (this.find) {
      const q = this.find.text, f = this.findTotal(q);
      text = `find \u201c${q}\u201d: ${f.failed ? (f.failed.old ? "rift is older than CATALYST" : "search failed") : !f.known ? "looking\u2026"
        : f.n ? `${linesWords(f)} in ${count(f.files, "file")}` : "nothing has it"} \u00b7 n N`;
      color = f.failed ? RED : AMBER;
      said = `${f.failed ? failedWords(f, q) : f.known ? foundWords(f, q) : `Finding \u201c${q}\u201d in the changes\u2026`} \u00b7 n N: the next, the one before`
        + `${this.escWill() === "find" ? " \u00b7 Esc stops finding" : ""}`;
    } else if (this.filter) {
      const n = this.rows.filter(r => r.kind === "file").length;
      const esc = this.escWill() === "filter";
      text = `filter \u201c${this.filter}\u201d: ${count(n, "file")}${esc ? " \u00b7 Esc clears it" : ""}`;
      color = AMBER;
      said = `Only the changed files whose path has \u201c${this.filter}\u201d's letters, in that order \u00b7 f changes it${esc ? ", Esc clears it" : ""}`;
    } else if (this.spots) {
      text = `${count(this.spots.items.length, "place")} \u00b7 Enter shows one`;
      color = CYAN;
      said = `${text}${this.escWill() === "places" ? " \u00b7 Esc puts the list away" : ""}`;
    } else {
      const e2 = this.entryOf(this.row());
      if (e2) {
        text = `${e2.path}${e2.diff?.language ? ` \u00b7 ${e2.diff.language}` : ""}`;
        said = `${e2.path} in ${baseName(e2.root)}${e2.machine ? ` on ${e2.machine}` : ""}`;
      } else if (this.loading) text = "Reading\u2026";
    }
    const row = h_flex().id("rift-foot").h(FOOT_H).flex_none().px(8 * U).gap(8 * U).items_center()
      .border_t(1).border_color(t.border)
      .child(div().id("rift-said").flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(color).child(text));
    // The whole error opens on the click (let go), as every part acts.
    if (e) row.on_mouse_down("left", (ev, cx) => this.grab(ev, cx)).on_click((_ev, cx) => { cx.stop_propagation(); this.showError(cx); });
    return said ? hint(row, "rift-foot", said, "") : row;
  }
  // What drag D out of Rift carries, for the bottom line: what its file
  // holds, as its last write left it (what a drop gets), or that it's being
  // written; the longer words where they fit, else the shorter (the side
  // column can be 240 px wide; RAM's font is monospaced, as textW() counts).
  dragWords(d) {
    const [long, short] = !d.lines ? ["Dragging the change, as JSON", "The change, as JSON"]
      : !d.code ? ["Dragging the JSON", "Dragging the JSON"]
      : d.flight === "code" ? ["Writing just the code\u2026", "Writing just the code\u2026"]
      : d.flight ? ["Writing the JSON\u2026", "Writing the JSON\u2026"]
      : d.has === "code" ? ["Dragging just the code \u00b7 let go of \u21e7: the JSON", "Just the code \u00b7 no \u21e7: JSON"]
      : ["Dragging the JSON \u00b7 \u21e7: just the code", "The JSON \u00b7 \u21e7: just the code"];
    return Math.ceil(textW(long, 10.5 * U)) <= this.width - 16 * U ? long : short;
  }
  // Over the line typed in the footer (EL: its row), while the clipboard is
  // dragged in (or lines out): what letting go does, as the bottom line says
  // it then. The line stays beneath, as it was, the keys still its own.
  dragOver(el, t) {
    const text = this.clip?.over ? this.clipSays(this.clip.land ?? { id: null, where: "list" }) : this.dragWords(this.dragging);
    return el.relative().child(div().id("rift-foot-drag").absolute().left(0).right(0).top(0).bottom(0).px(8 * U).flex().items_center()
      .bg(t.chrome).child(div().id("rift-said-drag").flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(AMBER).child(text)));
  }

  // A menu at the pointer (RiftMenu), or AT (window px), kept off the hint
  // bar: it opens above Rift's bottom edge, and scrolls when it's taller
  // than the room there.
  openMenu(props2, width, at = this.pointer) {
    const items = riftMenuItems(props2), m = menuAt(riftMenuHeight(items), at, this.bottom);
    // As wide as its longest item, at least WIDTH (ui.js menuWidth()).
    openOverlay({ mod: "ram", kind: "popup", width: menuWidth(items, width), height: m.height, ...(m.at ? { at: m.at } : {}),
      props: { ...props2, ...m.props } });
  }
  // The right-click menu: what it offers depends on what is picked, and its
  // answer comes back through RIFT_DO.
  menu(cx) {
    cx?.stop_propagation?.();
    // (m and d as their keys would act now: targets().)
    const p = this.picks(), tg = this.targets(), lines = tg.groups.flatMap(g => g.lines), files = tg.files;
    const src = this.source().kind;
    const props2 = { role: "rift-menu", picked: p.kind, lines: p.kind === "lines" ? p.lines.length : 0,
      files: p.kind === "files" ? p.files.length : 0, open: this.opened.size > 0, waiting: this.waits(),
      // How many files the pick is in (several: their paths, folders, names).
      paths: p.kind === "lines" ? this.groups(p.lines).filter(g => g.owner).length : p.kind === "files" ? p.files.length : 0,
      bad: Boolean(this.change ? !this.change.lands : this.pending?.lost),
      undos: this.undos.length, marked: this.marks.size, spot: this.row()?.kind === "spot",
      fileOpen: this.row()?.kind === "file" && this.opened.has(this.row().id),
      places: Boolean(this.spots), source: src,
      review: src !== "show" && (lines.length > 0 || files.length > 0),
      // (In staged everything shown is reviewed: m takes the review back, and nothing is thrown away.)
      reviewed: (lines.length > 0 || files.length > 0) && (src === "staged" || (lines.every(l => l.reviewed === true) && files.every(x => x.f.todo === false))),
      away: src !== "show" && src !== "staged" && (lines.some(l => l.reviewed !== true) || files.some(x => x.f.todo !== false)) };
    this.openMenu(props2, 270);
  }
  // The top row's find button: find a file, or find in the changes.
  findMenu(cx) {
    cx?.stop_propagation?.();
    const props2 = { role: "rift-menu", finding: true, find: Boolean(this.find?.text), filter: this.filter || "" };
    this.openMenu(props2, 300);
  }

  // The whole error, in a window of its own with a Copy button: the line at
  // the panel's bottom only has room for its first part.
  showError(cx) {
    const e = this.error;
    if (!e) return;
    openOverlay({ mod: "ram", kind: "dialog", width: 0.56,
      props: { role: "rift-error", code: e.code ?? "", message: e.message ?? "", help: e.help ?? "", where: e.at ?? "" } });
    cx?.notify?.();
  }

  // The window's hint bar while the column has the keyboard (main.js
  // hintBar()): RIFT, then these keys. Another copy draws it, so it goes
  // through the shared state, written only when it changes.
  shareBar(cx) {
    const next = this.keyboard() || this.typing ? { badge: this.typing ? (this.typing.kind === "filter" ? "FILTER" : "FIND")
      : this.chord ? `${keyText(this.chord)}\u2026`
      : this.visual ? (this.visual.mode === "unset" ? "UNMARK" : "VISUAL") : "RIFT",
      keys: riftBarKeys({ chord: this.chord, visual: this.visual?.mode, open: this.opened.size > 0,
        waiting: this.waits(), files: Boolean(this.change && !this.change.going),
        marked: this.marks.size > 0, places: Boolean(this.spots), show: this.source().kind === "show", staged: this.source().kind === "staged",
        find: Boolean(this.find), typing: this.typing?.kind ?? null }) } : null;
    const now = shared(RIFT_BAR) ?? null;
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    setShared(RIFT_BAR, next);
    void cx;
  }
  dropBar() { if (shared(RIFT_BAR)) setShared(RIFT_BAR, null); }
}

// ---------------------------------------------------------------- helpers

// "line 4" or "lines 4\u20139", for words about a place.
function spanWords(lines) {
  const [a, b] = lines ?? [];
  return a === b ? `line ${a}` : `lines ${a}\u2013${b}`;
}
// TEXT in lines of at most CHARS characters, broken between words (a word
// longer than a line is cut).
function wrapWords(text, chars) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      for (let w = word; w.length; ) {
        const room = line ? chars - line.length - 1 : chars;
        if (w.length <= room) { line = line ? `${line} ${w}` : w; w = ""; }
        else if (!line) { out.push(w.slice(0, chars)); w = w.slice(chars); }
        else { out.push(line); line = ""; }
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}
// The folder a root's file paths are from: its repository's top, else the
// folder itself.
function topOf(r) { return r?.repo?.top ?? r?.top ?? r?.root ?? ""; }
// A file as one string (its machine, its repository's top, its path), a
// repository as one, and a root of a scan (its machine and the folder as it
// was given): what Rift's own changes and the reads are matched by.
const fkOf = (machine, top, path) => `${machine ?? ""}\u0000${top}\u0000${path}`;
const rkOf = (machine, top) => `${machine ?? ""}\u0000${top}`;
const rootKeyOf = r => `${r?.machine ?? ""}\u0000${r?.given ?? r?.root}`;
// A path a watch named covers a file when it is the file or a folder it's in.
const covers = (paths, path) => [...paths].some(p => p === "" || path === p || path.startsWith(`${p}/`));
// The same objects in the same order (a list made again from the same parts).
const sameList = (a, b) => Boolean(a && b) && a.length === b.length && a.every((x, i) => x === b[i]);
// A changed line as one string, to find it in another read of its file.
const lineKey = l => `${l.kind}:${l.old ?? ""}:${l.new ?? ""}`;
// Paths in the order the rift program lists files (Rust's: by code point).
const byPath = (a, b) => {
  const x = [...String(a)], y = [...String(b)];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d) return d;
  }
  return x.length - y.length;
};
// What RAM's git watch knows of one folder, as one string (Rift.gitMark()):
// its branch, counts and files' states, and its stamp (its files or its
// index changed, though git may count them the same); "-" when it isn't a
// repository or hasn't been looked at yet.
const markOf = g => g ? `${g.top}:${g.branch}:${g.dirty}:${g.ahead}:${g.behind}:${g.stamp ?? 0}:${(g.files ?? []).map(x => `${x.path}${x.state}${x.add}${x.del}`).join(",")}` : "-";

// Rows a mark can go on: a line of an open diff, or a file.
function canMark(r) {
  return r.kind === "line" || r.kind === "pair" || r.kind === "file";
}

// Lines as `rift stage --lines` (and discard) want them: +N for an added
// line (its number in the file), -N for a removed one (its number in what
// it's compared with), runs as A:B.
export function specOf(lines) {
  const out = [];
  for (const sign of ["-", "+"]) {
    const nums = [...new Set(lines.filter(l => l.kind === sign).map(l => (sign === "-" ? l.old : l.new))
      .filter(n => typeof n === "number"))].sort((a, b) => a - b);
    for (let i = 0; i < nums.length; i++) {
      let j = i;
      while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
      out.push(j > i ? `${sign}${nums[i]}:${nums[j]}` : `${sign}${nums[i]}`);
      i = j;
    }
  }
  return out.join(",");
}

// f's filter: the letters of Q, in that order, anywhere in a path (fuzzy,
// as fzf; smart case: a capital letter makes it exact). The function it
// gives answers where they matched, as [from, to) runs, or null.
export function fuzzy(q) {
  const query = String(q ?? "").replace(/\s+/g, "");
  const exact = /[A-Z]/.test(query), want = exact ? query : query.toLowerCase();
  const chars = [...want];
  return text => {
    const s = exact ? String(text ?? "") : String(text ?? "").toLowerCase();
    const at = [];
    let i = 0;
    for (const c of chars) {
      const j = s.indexOf(c, i);
      if (j < 0) return null;
      const last = at.at(-1);
      if (last && last[1] === j) last[1] = j + c.length; else at.push([j, j + c.length]);
      i = j + c.length;
    }
    return at;
  };
}
// EL with TEXT in it, the runs of RANGES (from OFFSET in the whole text) lit
// as Files lights what a find matched: amber, on a faint amber wash. f's
// filter lights its letters so (/ lights what it finds in a line: pieces()).
function lit(el, text, offset, ranges, id) {
  const mine = (ranges ?? []).map(([a, b]) => [a - offset, b - offset]).filter(([a, b]) => b > 0 && a < text.length)
    .map(([a, b]) => [Math.max(0, a), Math.min(text.length, b)]);
  if (!mine.length || !text) return el.child(text);
  const parts = [];
  let at = 0;
  for (const [a, b] of mine) {
    if (a > at) parts.push([text.slice(at, a), false]);
    parts.push([text.slice(a, b), true]);
    at = b;
  }
  if (at < text.length) parts.push([text.slice(at), false]);
  return el.id(id).flex().children(parts.map(([s, on], k) => div().id(`${id}-${k}`)
    .when(k < parts.length - 1, x => x.flex_none()).when(k === parts.length - 1, x => x.min_w(0).truncate())
    .when(on, x => x.text_color(AMBER).bg(AMBER + "30").rounded(2)).child(s)));
}
// Where / finds QUERY in TEXT (smart case, as Files' find: fileops.js), as
// [from, to) runs.
function matchRuns(text, query) {
  const out = [];
  if (!query) return out;
  let at = 0;
  for (const [s, on] of splitMatches(String(text ?? ""), query)) {
    if (on) out.push([at, at + s.length]);
    at += s.length;
  }
  return out;
}
// Whether a line has what / finds, Q: by the rule that lights it
// (splitMatches(): smart case, and a line whose lower case is another
// length matched case and all), so a line counts exactly when some of it
// is lit.
function finder(q) {
  const exact = /[A-Z]/.test(q), low = String(q).toLowerCase();
  return s => {
    const text = String(s ?? "");
    if (exact) return text.includes(q);
    const l = text.toLowerCase();
    return l.length === text.length ? l.includes(low) : text.includes(q);
  };
}
// The lines of a diff / finds in: added, removed and unchanged (not git's
// "\ No newline" note, which isn't a line of the file).
const LINE_KINDS = new Set(["+", "-", " "]);
// Whether row R is a line of a file's diff that M finds (side by side, in
// either half).
function rowHas(r, m) {
  if (r?.e?.kind !== "file") return false;
  if (r.kind === "line") return LINE_KINDS.has(r.line?.kind) && m(r.line.text);
  if (r.kind === "pair") return r.pair.some(l => Boolean(l) && LINE_KINDS.has(l.kind) && m(l.text));
  return false;
}
// A changed file's row id, as build() makes it.
const fileId = (p, r, f) => `rf:${p.s.id}\u0000${r.root}\u0000${f.path}`;
// "A", "A and B", "A, B and C".
const andList = list => list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
// The find's count (findTotal()) in words: "12 lines in 3 files have
// “let”" ("1,000+ lines": the program stops at its first thousand), or none.
const linesWords = f => `${commas(f.n)}${f.more ? "+" : ""} ${f.n === 1 && !f.more ? "line" : "lines"}`;
const foundWords = (f, q) => f.n
  ? `${linesWords(f)} in ${count(f.files, "file")} ${f.n === 1 && !f.more ? "has" : "have"} \u201c${q}\u201d${f.more ? " (the program stops at its first 1,000)" : ""}`
  : `Nothing in the changes has \u201c${q}\u201d`;
// Why the program couldn't search on MACHINE (askRaw()'s WHY), as the find
// says it ({ old, machine, message, help }): a rift that doesn't know what
// RAM asks of it (no such option, no such source) is older than RAM, and
// the words say how to put in the new one.
const grepFailure = (why, machine) => why?.code === "bad_args" && /^no such (option|source)\b/.test(String(why.message ?? ""))
  ? { old: true, machine: machine ?? null, message: `rift on ${machine ?? "this machine"} is older than CATALYST`, help: NEW_RIFT }
  : { old: false, machine: machine ?? null, message: String(why?.message || "rift said nothing"), help: String(why?.help ?? "") };
// The find's count with a search that failed (findTotal()'s failed), in
// words: at least what the files read have, and why the others weren't searched.
const failedWords = (f, q) => `${f.n ? `At least ${count(f.n, "line")} in ${count(f.files, "file")} ${f.n === 1 ? "has" : "have"} \u201c${q}\u201d; ` : ""}`
  + `Rift couldn't search the files that aren't open: ${f.failed.message}${f.failed.help ? ` \u00b7 ${f.failed.help}` : ""}`;

// A line's pieces, with their colors: what each piece is (a keyword, a
// string) in the theme's colors, and a brighter wash on the words that
// changed. FIND: what / looks for, cut out of the pieces it falls in and lit
// (found) as Files lights its finds. Tabs are drawn as spaces, to the next
// stop of TAB columns from the line's start (expandTabs()): GPUI lays each
// piece out on its own, so a tab's own width would depend on where the
// piece starts (cosmic-text: to the next multiple of 4 cells within the
// piece; CoreText: of 28 points), and nothing counting the rows could
// follow it (F3). The line's own text keeps its tabs: copies and the JSON
// send it as it is.
export function pieces(line, fg, wordBg, t, find = null) {
  const classes = CLASS(t);
  const parts = line.parts?.length ? line.parts : [{ text: line.text ?? "", class: null, word: false }];
  const whole = parts.map(p => p.text ?? "").join(""), runs = matchRuns(whole, find), out = [];
  let at = 0;
  for (const p of parts) {
    const text = p.text ?? "", end = at + text.length;
    const color = p.class && classes[p.class] ? classes[p.class] : fg, bg = p.word ? wordBg : null;
    let k = at;
    for (const [a, b] of runs) {
      if (b <= k || a >= end) continue;
      if (a > k) out.push({ text: whole.slice(k, a), color, bg, found: false });
      out.push({ text: whole.slice(Math.max(a, k), Math.min(b, end)), color: AMBER, bg: AMBER + "30", found: true });
      k = Math.min(b, end);
    }
    if (k < end) out.push({ text: whole.slice(k, end), color, bg, found: false });
    else if (!text) out.push({ text: " ", color, bg, found: false });
    at = end;
  }
  if (whole.includes("\t")) {
    let col = 0;
    for (const p of out) { p.text = expandTabs(p.text, col); col += [...p.text].length; }
  }
  return out;
}
// Tabs every TAB columns, as most editors show code (and as GPUI itself
// draws a tab at the start of a piece on Linux: 4 cells). TEXT with each tab
// as the spaces to the next stop, starting at column COL of its line.
const TAB = 4;
function expandTabs(text, col) {
  if (!text.includes("\t")) return text;
  let out = "";
  for (const ch of text) {
    if (ch === "\t") { const n = TAB - (col % TAB); out += " ".repeat(n); col += n; }
    else { out += ch; col++; }
  }
  return out;
}
// Those pieces drawn, side by side (rowsOf() splits one that's wider than a row).
const pieceEls = (list, struck = false) => list.map(p => div().flex_none()
  .when(struck, el => el.line_through())
  .when(p.found, el => el.bg(p.bg).rounded(2))
  .when(!p.found && Boolean(p.bg), el => el.bg(p.bg).rounded(1))
  .text_color(p.color).child(p.text));
// A line's pieces (LIST) in rows wrapped at ROOM. A piece goes on a row while
// it fits; one that doesn't fit what's left of its row goes to the next one
// whole, unless it's wider than a whole row (a long comment, string, name or
// URL): that one is split by characters where each row ends, from where it
// starts, and nothing of it is lost; each part keeps the piece's colour, its
// wash (a word that changed) and whether it's a find. W(CPS, FROM, N): how
// wide the N characters (code points) from FROM are, drawn as a text of
// their own, in ROOM's units (GPUI's widths: widths.js; a part split off is
// one text too).
function wrapLines(list, room, w) {
  const rows = [[]];
  let used = 0;
  for (const p of list) {
    const chars = [...String(p.text ?? "")], cps = chars.map(c => c.codePointAt(0)), pw = w(cps, 0, cps.length);
    if (used + pw <= room + 1e-6) { rows.at(-1).push(p); used += pw; continue; }
    if (pw <= room + 1e-6) { rows.push([p]); used = pw; continue; }
    // The most of the LEFT characters from AT that fit in ROOM_LEFT (a
    // longer part is never narrower).
    const most = (at, roomLeft, left) => {
      let lo = 0, hi = left;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (w(cps, at, mid) <= roomLeft + 1e-6) lo = mid; else hi = mid - 1; }
      return lo;
    };
    for (let at = 0; at < chars.length;) {
      let n = most(at, room - used, chars.length - at);
      if (!n && used > 0) { rows.push([]); used = 0; continue; }
      // (A row too narrow for even one still takes one: the line goes on.)
      n = Math.max(1, n);
      rows.at(-1).push({ ...p, text: chars.slice(at, at + n).join("") });
      used += w(cps, at, n);
      at += n;
      if (at < chars.length) { rows.push([]); used = 0; }
    }
  }
  return rows;
}
// Side by side: each half's width, in a row of WIDTH at DEPTH.
const halfOf = (width, depth) => Math.max(60 * U, (width - (TREE_X + TREE_STEP * depth) - 8 * U) / 2);

// Side by side: each run of removed lines beside the added ones that replace
// it (the k-th with the k-th), and unchanged lines on both sides. git's "\ No
// newline at end of file" is a note on the line before it, not a line of its
// own: it ends no run, so a file's last line without a newline pairs with the
// one that replaced it, as the rift program pairs them when it puts a line
// back (d's partner, withPartners(), and the view agree with it). The note
// still shows: right under the pair its removed line is in, and a note on an
// added line after the change's pairs.
export function sideBySide(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.kind === " ") { out.push([line, line]); i++; continue; }
    if (line.kind === "\\") { out.push([line, null]); i++; continue; }
    const removed = [], added = [], notes = [];
    let oldNote = null, oldAt = -1;
    while (i < lines.length && lines[i].kind === "-") {
      removed.push(lines[i++]);
      if (lines[i]?.kind === "\\") { oldNote = lines[i++]; oldAt = removed.length - 1; }
    }
    while (i < lines.length && lines[i].kind === "+") {
      added.push(lines[i++]);
      if (lines[i]?.kind === "\\") notes.push(lines[i++]);
    }
    if (!removed.length && !added.length) { i++; continue; }
    for (let k = 0; k < Math.max(removed.length, added.length); k++) {
      out.push([removed[k] ?? null, added[k] ?? null]);
      if (k === oldAt) out.push([oldNote, null]);
    }
    for (const n of notes) out.push([n, null]);
  }
  return out;
}

// ---------------------------------------------------------------- the question before throwing a change away

// A dialog (role "rift-ask") with what will happen, the files it names, and
// Yes or No, laid out and keyed as Files' question is: y or Enter says yes,
// n, Esc or a click outside says no. The answer goes back through RIFT_DO.
export class RiftAsk {
  constructor(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.answered = false;
  }
  answer(yes) {
    if (this.answered) return;
    this.answered = true;
    setShared(RIFT_DO, { at: Date.now(), action: yes ? "yes" : "no", arg: null });
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  // Esc is Herdr's (it closes the dialog), and so is a click outside it: both say no.
  close() {
    if (!this.answered) { this.answered = true; setShared(RIFT_DO, { at: Date.now(), action: "no", arg: null }); }
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
  }
  key(e, cx) {
    const k = e.key, ch = e.key_char;
    if (k === "enter" || ch === "y") this.answer(true);
    else if (k === "escape" || ch === "n") this.answer(false);
    else return;
    cx.stop_propagation();
  }
  render() {
    const t = theme(), p = props() ?? {}, items = p.items ?? [], font = settings()?.font_family ?? "JetBrains Mono";
    const button = (id, label, key, yes) => hint(h_flex().id(id).h(26 * U).px(12 * U).gap(6 * U).flex_none().items_center().rounded(3)
      .bg(yes ? RED : t.raised).text_color(yes ? "#2a0f14" : t.foreground)
      .cursor_pointer().hover(st => st.opacity(0.85)), id, `${label} \u00b7 Click: ${yes ? "throw it away" : "keep it"}`, key)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.answer(yes); })
      .child(div().text_size(12 * U).font_semibold().child(label))
      .child(div().text_size(10.5 * U).opacity(0.75).child(key));
    return v_flex().id("ram-rift-ask").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(v_flex().flex_1().min_h(0).p(16 * U).gap(8 * U)
        .child(div().flex_none().text_size(13.5 * U).font_semibold().text_color(t.foreground).child(p.text ?? ""))
        .when(Boolean(p.note), el => el.child(div().flex_none().text_size(11 * U).text_color(t.dim).child(p.note)))
        // Each file's line whole: wrapped to the window's width (R5: cut
        // short, a long path's words at the end couldn't be read), so the
        // list scrolls when there are many.
        .child(v_flex().id("rift-ask-items").flex_1().min_h(0).overflow_y_scrollbar().gap(1 * U)
          .children(items.map((n, i) => div().id(`rift-ask-item-${i}`).flex_none().w_full().min_w(0).whitespace_normal().text_size(11 * U)
            .font_family(font).text_color(t.muted).child(n)))
          .when(p.more > 0, el => el.child(div().flex_none().text_size(11 * U).text_color(t.dim).child(`+${p.more} more`))))
        .child(h_flex().flex_none().gap(8 * U).items_center()
          .child(button("rift-ask-yes", "Throw away", "y", true))
          .child(button("rift-ask-no", "Keep it", "n", false))))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "throw it away"], ["n", "keep it"], ["escape", "keep it"]])));
  }
}

// ---------------------------------------------------------------- the error window

// A whole error (role "rift-error"), as the program wrote it: what it is, in
// words, and where. Copy puts all of it on the clipboard, so it can go
// straight to an agent; Esc or q closes it.
export class RiftError {
  constructor(cx) {
    this.p = { ...(props() ?? {}) };
    this.copied = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }
  text() {
    const p = this.p;
    return [`rift: ${p.message ?? ""}`, p.code ? `code: ${p.code}` : "", p.help ? `help: ${p.help}` : "",
      p.where ? `in: ${p.where}` : ""].filter(Boolean).join("\n");
  }
  copy(cx) {
    cx.write_to_clipboard(this.text());
    this.copied = true;
    cx.notify();
  }
  leave() {
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  close() {
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
  }
  key(e, cx) {
    const k = e.key, ks = e.keystroke ?? k;
    if (k === "escape" || k === "q") this.leave();
    // (On Linux ^c too, as in Rift itself: riftkeys.js RIFT_ON.)
    else if (ks === "y" || ks === "cmd-c" || ks === "ctrl-insert" || (ks === "ctrl-c" && !isMac())) this.copy(cx);
    else return;
    cx.stop_propagation();
  }
  render() {
    const t = theme(), p = this.p;
    const line = (label, text, color) => h_flex().flex_none().gap(8 * U).items_start()
      .child(div().w(46 * U).flex_none().text_size(10.5 * U).text_color(t.dim).child(label))
      .child(div().flex_1().min_w(0).text_size(11.5 * U).text_color(color).child(text));
    const copy = hint(h_flex().id("rift-error-copy").h(24 * U).px(10 * U).gap(6 * U).flex_none().items_center().rounded(3)
      .bg(this.copied ? t.raised : AMBER).text_color(this.copied ? t.foreground : t.accent_foreground ?? "#0a100d")
      .cursor_pointer().hover(st => st.opacity(0.85)), "rift-error-copy",
      "Copy the whole thing \u00b7 Click: onto the clipboard", "y")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.copy(cx); })
      .child(div().text_size(11.5 * U).font_semibold().child(this.copied ? "Copied" : "Copy"));
    return v_flex().id("ram-rift-error").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().id("rift-error-head").h(36 * U).flex_none().px(14 * U).gap(8 * U).items_center()
        .border_b(1).border_color(t.border)
        .child(div().flex_none().text_size(12.5 * U).font_semibold().text_color(RED).child("Rift couldn't do that"))
        .child(div().flex_1())
        .child(copy))
      .child(v_flex().flex_1().min_h(0).p(14 * U).gap(6 * U).overflow_y_scrollbar()
        .child(line("what", p.message ?? "", t.foreground))
        .when(Boolean(p.help), el => el.child(line("help", p.help, t.muted)))
        .when(Boolean(p.where), el => el.child(line("in", p.where, t.muted)))
        .when(Boolean(p.code), el => el.child(line("code", p.code, t.dim))))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "copy"], ["escape", "close"]])));
  }
}

// ---------------------------------------------------------------- the right-click menu

// What the menu offers for props P (Rift.menu()): what to copy, where to
// paste, review or throw away, and what to do with a change that's waiting;
// as Files' menu does, only what applies to what was right-clicked (a line,
// a file, a place, the list), with what can't be done just now dimmed. The
// top row's find button opens the same menu with P.finding (find a file,
// find in the changes); its link button with P.links (the spaces Rift
// shows beside this one: a tick each, and a pick doesn't close the menu).
// Each item is { id, label, icon, key, keys (what picks it in the menu:
// one key, one item), line, off, tip (the hint bar's words, when the label
// isn't all of it) }.
export function riftMenuItems(p) {
  const it = (id, label, name, key, keys, more = {}) => ({ id, label,
    icon: name.includes("/") ? name : `mods/ram/icons/${name}.svg`, key: keyText(key), keys, ...more });
  if (p.links) {
    const all = spaces(), mine = ((shared(RIFT_LINKS) ?? {})[p.sp] ?? []);
    const here = all.find(s => s.id === p.sp);
    const others = all.filter(s => s.id !== p.sp);
    if (!others.length) return [it("none", "No other space to show beside this one", "space", "", [], { off: true })];
    return others.map((s, i) => it("link", `${s.name}${s.machine ? ` @${s.machine}` : ""}`, "space", i < 9 ? String(i + 1) : "",
      i < 9 ? [String(i + 1)] : [], { arg: { sp: p.sp, id: s.id }, on: mine.includes(s.id), stay: true,
        tip: `${mine.includes(s.id) ? "Shown" : "Not shown"} beside ${here?.name ?? "this space"} \u00b7 Click: ${mine.includes(s.id) ? "take it out" : "show its changes too"}` }));
  }
  if (p.waiting) return [
    it("keep", "Keep it", "check", "enter", [], { off: Boolean(p.bad), tip: "Keep it: the change goes in" }),
    it("drop", "Drop it", "mods/pane/close.svg", "escape", [], { tip: "Drop it: nothing changes" }),
    it("undo", "Undo the last change", "undo", "u", ["u"], { line: true, off: !p.undos }),
  ];
  // The two finds, as the search window has them (a file, or in the
  // changes), then what's on to put away.
  if (p.finding) return [
    it("filter", "Find a file\u2026", "file", "f", ["f"], { tip: "Find a file: only the changed files whose path has your letters, in order (fuzzy)" }),
    it("find", "Find in the changes\u2026", "search", "/", ["/"],
      { tip: "Find in the changes: every line the diffs show, in every file listed (smart case); n N go through them, opening the files" }),
    ...(p.find ? [it("nofind", "Stop finding", "mods/pane/close.svg", "escape", [], { line: true })] : []),
    ...(p.filter ? [it("nofilter", `Clear the filter \u201c${p.filter}\u201d`, "mods/pane/close.svg", "escape", [], { line: !p.find })] : []),
  ];
  const lines = p.picked === "lines", files = p.picked === "files", show = p.source === "show";
  const paste = `${MENU_ICONS}paste.svg`;
  // Copy's and paste's keys; on Linux ^c, ^Insert, ^v and ⇧Insert too, as in Rift itself (riftkeys.js RIFT_ON).
  const linux = !isMac(), copyKeys = ["y", "cmd-c", ...(linux ? ["ctrl-c", "ctrl-insert"] : [])],
    pasteKeys = ["p", "cmd-v", ...(linux ? ["ctrl-v", "shift-insert"] : [])];
  // Picks in several files copy each file's path, folder or name, a line each.
  const many = (p.paths ?? 0) > 1;
  const copies = () => [
    it("path", many ? "Copy the files' paths" : "Copy the file's path", "link", "c c", ["c"], many ? { tip: "Copy each file's path, one a line" } : {}),
    it("dir", many ? "Copy their folders' paths" : "Copy its folder's path", "link", "c d", [],
      many ? { tip: "Copy each file's folder's path, one a line (a folder once)" } : {}),
    it("name", many ? "Copy their names" : "Copy its name", "link", "c f", [], many ? { tip: "Copy each file's name, one a line (a name once)" } : {})];
  const items = [];
  if (lines) items.push(
    it("code", "Copy the code", `${MENU_ICONS}copy.svg`, "y", copyKeys),
    it("json", "Copy the JSON", "file-code", "c j", [], { tip: "Copy the JSON: the lines, where they are, and room for an answer" }),
    it("msgpath", "Copy the JSON's path", "link", "c m", [], { tip: "Copy the path of a file holding the JSON" }),
    it("codepath", "Copy the code's path", "link", "c y", [], { tip: "Copy the path of a file holding just the code" }),
    ...copies(),
    // p and \u2318V paste as they do in the panel: over the marked lines when
    // there are some, else below the line.
    it("below", "Paste below this line", paste, p.marked ? "" : "p", p.marked ? [] : pasteKeys, { line: true }),
    it("above", "Paste above this line", paste, "P", ["P"]),
    it("over", p.marked > 1 ? `Paste over the ${p.marked} marked lines` : p.marked ? "Paste over the marked line" : "Paste over this line",
      paste, p.marked ? "p" : "", p.marked ? pasteKeys : [],
      { tip: "Paste over them: each run of marked lines gets its own copy, waiting for Enter" }));
  else if (files) items.push(
    ...(p.files === 1 ? [it("diff", p.fileOpen ? "Close its diff" : "Open its diff", "external", "l", ["l"])] : []),
    it("json", "Copy the JSON", "file-code", "c j", [], { line: p.files === 1, tip: "Copy the JSON: its change as a diff" }),
    it("msgpath", "Copy the JSON's path", "link", "c m", []),
    ...copies(),
    it("paste", "Paste a change", paste, "p", pasteKeys, { line: true, tip: "Paste a change: a diff, a message, or file:line places" }));
  else if (p.spot) items.push(
    it("place", "Show its lines", "external", "l", ["l"]),
    it("path", "Copy the file's path", "link", "c c", ["c"]),
    it("dir", "Copy its folder's path", "link", "c d", []),
    it("name", "Copy its name", "link", "c f", []));
  else items.push(it("paste", "Paste a change (a diff, a message, file:line places)", paste, "p", pasteKeys));
  if (p.places) items.push(it("noplaces", "Put the places away", "mods/pane/close.svg", "escape", [], { line: !p.spot }));
  if (!show && p.review) items.push(
    it("review", p.reviewed ? "Take the review back" : "Mark reviewed", "check", "m", ["m"], { line: true,
      tip: p.reviewed ? "Take the review back: unstage it" : "Mark it reviewed: it's staged in git (lazygit shows it there too)" }),
    it("discard", "Throw away what isn't reviewed\u2026", "trash", "d", ["d"], { off: !p.away,
      tip: p.source === "staged" ? "That's reviewed: Rift never throws a review away (m takes the review back first)"
        : p.away ? "Throw away what isn't reviewed, after asking: reviewed lines stay" : "It's all reviewed: nothing to throw away" }));
  items.push(
    it("base", `Compare: ${nextOf(p.source)}`, "frame/settings/refresh.svg", "b", ["b"], { line: true, tip: NEXT_TIP[nextOf(p.source)] }),
    ...(show ? [it("older", "An older commit", "external", "H", ["H"]), it("newer", "A newer commit", "external", "L", ["L"])] : []),
    it("links", "Spaces shown here\u2026", "link", "@", ["@"], { tip: "The spaces Rift shows beside this one: tick them" }),
    it("undo", "Undo the last thing Rift did", "undo", "u", ["u"], { off: !p.undos,
      tip: "Undo the last thing Rift did: a change, a review or a throw-away (U does it again)" }));
  return items;
}
// A menu's height, as Herdr's are measured: rows of 31, dividers of 9, 10 of padding.
export const riftMenuHeight = items => 10 + items.length * 31 + items.filter((x, i) => i > 0 && x.line).length * 9;

// The menu itself (role "rift-menu"), drawn as RAM's other menus are: ↑↓
// (j k) and Enter, or an item's own key; Esc closes. The pointer's item and
// the keys' are the same one, and its full words show in the window's hint
// bar. A menu taller than the room above the bar scrolls. A pick goes to
// the side column (shared RIFT_DO), which does it.
export class RiftMenu {
  constructor(cx) {
    this.at = Math.max(0, this.items().findIndex(x => !x.off));
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();
  }
  items() { return riftMenuItems(props() ?? {}); }
  close() {
    shareMenuHint(null);
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.scroll?.release?.(); } catch (_) { /* gone */ }
  }
  pick(it) {
    if (!it || it.off) return;
    setShared(RIFT_DO, { at: Date.now(), action: it.id, arg: it.arg ?? null });
    if (!it.stay) { shareMenuHint(null); closeOverlay(props()?.overlay); }
  }
  key(e, list, cx) {
    const k = e.key, ks = e.keystroke ?? k, ch = e.key_char;
    const step = by => {
      for (let n = 1; n <= list.length; n++) {
        const i = (this.at + by * n + list.length * n) % list.length;
        if (!list[i].off) { this.at = i; return; }
      }
    };
    if (k === "escape") { shareMenuHint(null); closeOverlay(props()?.overlay); }
    else if (k === "down" || ks === "j") step(1);
    else if (k === "up" || ks === "k") step(-1);
    else if (k === "enter" || (k === "space" && props()?.links)) this.pick(list[this.at]);
    else {
      const it = list.find(x => x.keys.includes(ks) || (ch && x.keys.includes(ch)));
      // A dim item's key does nothing, and its words never light the bar.
      if (!it || it.off) return;
      this.at = list.indexOf(it);
      this.pick(it);
    }
    try { this.scroll.scroll_to_item(this.at); } catch (_) { /* not laid out yet */ }
    cx.stop_propagation();
    cx.notify();
  }
  render() {
    const t = theme(), list = this.items(), p = props() ?? {};
    this.at = clamp(this.at, 0, Math.max(0, list.length - 1));
    shareMenuHint(list[this.at]);
    return v_flex().id("ram-rift-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(Boolean(p.scroll), el => el.h(p.menuH).overflow_y_scroll().track_scroll(this.scroll))
      .on_key_down((e, cx) => this.key(e, list, cx))
      .children(list.map((it, i) => v_flex().flex_none()
        .when(i > 0 && Boolean(it.line), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`rift-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center()
          .text_color(it.off ? t.dim : t.foreground)
          .when(i === this.at && !it.off, el => el.bg(t.selected))
          .when(!it.off, el => el.cursor_pointer())
          .on_hover((on, cx) => { if (on && !it.off && this.at !== i) { this.at = i; cx.notify(); } })
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); if (it.off) return; this.at = i; this.pick(it); cx.notify(); })
          .child(svg(it.icon).size(14).flex_none().text_color(it.off ? t.dim : t.muted))
          .child(div().flex_1().min_w(0).truncate().child(it.label))
          .when(it.on !== undefined, el => el.child(div().size(13).flex_none().flex().items_center().justify_center().rounded(3)
            .border(1).border_color(it.on ? AMBER : t.input).when(it.on, x => x.bg(AMBER))
            .text_size(9).text_color("#0a100d").child(it.on ? "\u2713" : "")))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(it.key)))));
  }
}

// ---------------------------------------------------------------- small helpers

// A name for what's in a file: not a secret, just a name, so the same pick
// is the same file and /tmp doesn't fill up with copies (FNV-1a, 8 hex).
export function hash(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff;
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    if (s.charCodeAt(i) > 0xff) { h ^= s.charCodeAt(i) >> 8; h = (h * 0x01000193) >>> 0; }
  }
  return h.toString(16).padStart(8, "0");
}

// What a code file is called, so an agent reading it knows the language: the
// file's own extension (PATH).
export function extOf(path) {
  const name = String(path ?? "").split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot) : ".txt";
}

// What text pasted or let go in Rift is (TEXT), which decides what happens
// to it (takeText()): "message", a rift message (JSON whose top level has
// "rift"; or what only looks like one, "rift": and a number, so rift says
// what's wrong with it); "file", the path of a .json, .diff or .patch file
// (a message or a change); "dragfile", the path of the file a drag of lines
// carried (rift-lines-…: the JSON or the code, whichever it holds now);
// "codefile", the path of a code file Rift wrote (c y's: its code); "diff",
// a change; "empty"; else "text" (code on a line, file:line places on the
// list). JSON that isn't Rift's ({"name": "rift"}, an error report) is text.
// (Rift's folder is rift-out in $TMPDIR, or rift-out-<uid> in /tmp; a name
// taken by other text gets -2.)
// Before all that, "big": more than MAX_OUT, told by its length before
// anything reads it through. Whatever it is, nothing takes it: a message, a
// diff or file:line text goes to the program in a file Rift writes, code in
// the JSON Enter writes, and write() refuses more.
export function clipKind(text) {
  if (String(text ?? "").length > MAX_OUT) return "big";
  const t = String(text ?? "").trim();
  if (!t) return "empty";
  if (t.startsWith("{") && isMessage(t)) return "message";
  if (/^\S+$/.test(t) && /\.(json|diff|patch)$/i.test(t)) return "file";
  if (/^\S*\/rift-out(-\d+)?\/rift-lines-[0-9a-f]{8}(-\d+)?\.txt$/.test(t)) return "dragfile";
  if (/^\S*\/rift-out(-\d+)?\/rift-[0-9a-f]{8}(-\d+)?\.[^/\s]+$/.test(t)) return "codefile";
  if (/^(diff --git |--- |@@ )/m.test(t) && /^[+-]/m.test(t)) return "diff";
  return "text";
}
function isMessage(t) {
  try {
    const o = JSON.parse(t);
    return Boolean(o) && typeof o === "object" && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, "rift");
  } catch (_) { return /"rift"\s*:\s*-?\d/.test(t); }
}
// Runs of lines ({ first, last }) in words: "line 4", "lines 4–9",
// "lines 1, 4 and 9–10".
function runWords(runs) {
  const span = r => r.first === r.last ? `${r.first}` : `${r.first}\u2013${r.last}`;
  const one = runs.length === 1 && runs[0].first === runs[0].last;
  return `${one ? "line" : "lines"} ${runs.length === 1 ? span(runs[0]) : `${runs.slice(0, -1).map(span).join(", ")} and ${span(runs.at(-1))}`}`;
}

// LIST with MORE added at its end, one at a time: a spread call takes at
// most 65,535 arguments in Herdr's engine (a paste or a pick of more lines
// than that threw).
function append(list, more) { for (const x of more) list.push(x); return list; }
// Code copied out of a chat comes with the chat's own left margin on it.
// Every line gives up the spaces they all share, so it lines up where it
// lands instead of drifting right.
export function dedent(lines) {
  const used = lines.filter(l => l.trim());
  if (!used.length) return lines;
  let least = Infinity;
  for (const l of used) least = Math.min(least, l.match(/^[ \t]*/)[0].length);
  return least ? lines.map(l => (l.trim() ? l.slice(least) : l.trimEnd())) : lines;
}
