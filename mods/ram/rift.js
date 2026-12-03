// RAM's Rift: what changed in your code, in the SP view's side column (the
// switch at its top flips Stack | Rift, and so does ctrl-b d). It shows the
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
//   ctrl-b h): j k move, h l close and open a file's diff (several can be
//   open), Space marks a line, v marks as you move, m reviews, d throws away
//   what isn't reviewed, b goes round diff, todo and show, w wraps long
//   lines, | side by side, Esc takes one thing off at a time and then gives
//   the keyboard back, q always does, ~ lists Rift's keys.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { exec, home, theme, settings, shared, setShared, panes, spaces, window, props, openOverlay,
  closeOverlay, agents } from "herdr";
import { AMBER, CYAN, GREEN, RED, ROM, U, ADDR, textW, hint, hintLine, stop, marks, ago, menuAt, shareMenuHint } from "./ui.js";
import { riftSpell, riftEntry, riftChordKeys, riftKeyWord, riftBarKeys, RIFT_CHORDS } from "./riftkeys.js";
import { openKeys } from "./keys.js";
import { matcher } from "./fileops.js";
import { spPlace } from "./pointers.js";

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
// reviewed is staged), or a commit's own change (show: git show HEAD~n, H
// and L step through the commits).
export const SOURCES = ["diff", "todo", "show"];
const SAYS = { diff: "everything not committed yet", todo: "what's left to review: what isn't staged",
  show: "a commit's own change" };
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
// The tree's indents: a space's address starts TREE_X in, its files a step
// further, so they read as that space's rows and not as more spaces.
const TREE_X = 8 * U, TREE_STEP = 12 * U;
// The mark bar down a marked row's left edge, as Files has it.
const MARK_W = 3 * U;
// How long a scan may take (a huge change on a slow machine), and how often
// another machine's folders are read again.
const SCAN_MS = 60000, REMOTE_MS = 5000;
// The most that goes out in one file (a few hundred lines of code, or a
// file's diff), and how many of Rift's own changes u can put back.
const MAX_OUT = 512 * 1024, UNDOS = 20;
// Lines shown above and below a place's own, so it is read in its context.
const SHOW_AROUND = 6;
// What each copy says it copied.
const COPIED = { code: "the code", json: "the JSON", msgpath: "the JSON's path",
  codepath: "the code's path", path: "the path", dir: "the folder", name: "the name" };

// GitHub's dark high-contrast red and green, on this theme's near-black: the
// line's own wash, and a brighter one for the words that changed. A line
// you've reviewed (staged) gets the same colors, darker, and its text dims,
// so what's left to review stands out.
const ADD_BG = "#0d2e18", ADD_WORD = "#1d6f36", ADD_FG = "#d6ffe0";
const DEL_BG = "#3a1016", DEL_WORD = "#8b1e2b", DEL_FG = "#ffd7dc";
const ADD_BG_OK = "#0a1c11", ADD_WORD_OK = "#15442a", DEL_BG_OK = "#210c10", DEL_WORD_OK = "#531720";
const DONE_TEXT = 0.62;
// What each piece of a line is, in the theme's colors (the file preview's).
const MENU_ICONS = "mods/ram-menu/";
const BOT = "mods/ram/icons/bot.svg", LINK = "mods/ram/icons/link.svg", SEARCH = "mods/ram/icons/search.svg";
const CLASS = t => ({ keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4,
  type: t.ansi3, number: t.ansi1, constant: t.ansi6 });
// A file's letter, as GIT and the main stick color them.
const LETTER = { A: GREEN, D: RED, U: RED, R: CYAN, M: AMBER };

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const minus = n => `\u2212${n}`;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const lastLine = s => String(s ?? "").trim().split("\n").pop() ?? "";
const baseName = p => String(p ?? "").replace(/\/+$/, "").split("/").pop() ?? "";
const changed = l => Boolean(l) && (l.kind === "+" || l.kind === "-");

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
// Named after what's in it, so a file of that name already there is the same
// text, unless something changed it since (an agent answering in the file
// itself): then it is kept, and this text gets the name with -2 (-3...) on
// it. A file of Rift's is never written over.
const WRITE_SH = [
  'd=$2',
  'name=$3',
  'stem=${name%.*}',
  'ext=""',
  '[ "$stem" != "$name" ] && ext=".${name##*.}"',
  'p="$d/$name"',
  'n=1',
  'while [ -e "$p" ] || [ -L "$p" ]; do',
  '  [ -f "$p" ] && [ ! -L "$p" ] && [ "$(cat -- "$p"; printf x)" = "$1x" ] && { printf %s "$p"; exit 0; }',
  '  n=$((n + 1)); p="$d/$stem-$n$ext"',
  'done',
  'printf %s "$1" > "$p" && printf %s "$p"'].join("\n");

async function shRun(script, args, machine) {
  try { return await exec("sh", ["-c", script, "sh", ...args], { on: machine ?? null, timeout: 20000 }); }
  catch (e) { return { code: -1, stdout: "", stderr: String(e?.message ?? e) }; }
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
  const r = await shRun(WRITE_SH, [text, dir, name], machine);
  return r?.code === 0 && r.stdout ? { path: r.stdout } : { error: r?.stderr?.trim() || `can't write ${dir}/${name}` };
}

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
    this.away = new Set();    // the diffs that closed when their space went from Rift, to open again when it's back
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
    this.change = null;       // a whole change waiting: { files, patch, ticked }
    this.spots = null;        // places to look at: { what, items: [{ root, path, lines, at, state, note }] }
    this.undos = [];          // Rift's own changes, newest last, for u
    this.patches = {};        // each file's own diff, once read
    this.out = null;          // the files a drag carries: { path, codePath }
    this.tmp = {};            // Rift's folder under /tmp, per machine
    this.writing = null;
    this.reading = false;
    this.busy = false;
    this.shift = false;       // ⇧ held: a drag carries the code, not the JSON
    this.want = null;         // a reload asked for while one was running
    this.room = 200;          // the list's height, for keeping the cursor on screen
    this.width = 390;
    this.srcSeen = null;      // the source the list was last read for
    this.who = new Map();     // "root\0path" -> who made the change as it shows now: { names, at }
    this.last = new Map();    // "root\0path" -> what the last read said about it, to see what's new
    this.working = new Map(); // space -> agent name -> when it was last seen working there
    this.mine = new Map();    // "root\0path" -> { from, at }: changes Rift itself just made
    this.asking = null;       // a question waiting for its answer (a change about to be thrown away)
    this.typed = null;        // what a line typed just kept (find, filter, search): the Esc right after takes it off
    this.typing = null;       // the line being typed in the footer: { kind: "find" | "filter" | "search", state, back, origin }
    this.find = null;         // what / or ? looks for: { text, back }
    this.filter = "";         // f: only the files whose path has these letters, in order
    this.searchSeq = 0;       // S: the newest search's number (an older answer is dropped)
    this.moving = null;       // the waiting code dragged to another line: { over, land }
    this.clip = null;         // the clipboard dragged in from the strip: { over, land }
    this.pointer = null;      // where the pointer is in the window, and Rift's bottom edge (for menus)
    this.bottom = null;
    this.loadFrom = 0;        // when the scan the list shows was started
    this.outId = null;        // the pick the drag files were last worked out for
    this.outShown = null;     // those files, when they are the pick's as it is now
    // Nothing is open in a copy that just started (Herdr restarted, RAM
    // reloaded): what the main stick lights from before goes.
    if (shared(RIFT_OPEN)) setShared(RIFT_OPEN, null);
  }

  // What Rift compares now: { kind, back } (back: how many commits before
  // HEAD, for a commit's own change).
  source() {
    const s = shared(RIFT_SOURCE);
    const kind = SOURCES.includes(s?.kind) ? s.kind : "diff";
    return { kind, back: kind === "show" ? Math.max(0, Number(s?.back) || 0) : 0 };
  }
  sourceArgs(src = this.source()) {
    return src.kind === "todo" ? ["--source", "todo"]
      : src.kind === "show" ? ["--source", "show", "--rev", src.back ? `HEAD~${src.back}` : "HEAD"] : [];
  }
  // The source a root was read with (every root is read with the same one).
  srcArgsOf(r) { return this.sourceArgs(r?.src ?? this.source()); }
  setSource(next, cx) {
    if (this.held(cx)) return false;
    setShared(RIFT_SOURCE, next);
    this.closeAll(cx);
    this.marks = new Set();
    this.load(cx, "source");
    cx?.notify?.();
    return true;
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
  async ask(machine, args, cx) {
    const bin = await this.bin(machine ?? null, cx);
    if (!bin) return null;
    let r = null;
    try { r = await exec(bin, [...args, "--json"], { on: machine ?? null, timeout: SCAN_MS }); }
    catch (e) { this.error = { code: "exec", message: String(e?.message ?? e) }; return null; }
    let out = null;
    try { out = JSON.parse(r.stdout || "null"); } catch (_) { out = null; }
    if (out?.kind === "error") { this.error = out; return null; }
    if (!out) {
      this.error = { code: "exec", message: lastLine(r.stderr) || `rift exited ${r.code}` };
      return null;
    }
    return out;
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
      i: all.indexOf(s) + 1,
      machine: s.machine ?? null,
      folders: (git ? git.folders(s, ps) : [s.folder].filter(Boolean)).filter(Boolean),
    })).filter(x => x.folders.length);
  }
  places() { return this.placesOf(this.shownSpaces()); }

  // One scan per machine (its folders in one run), then grouped by space.
  load(cx, why = "") {
    if (this.loading) { this.want = why || "again"; return; }
    const places = this.places();
    const seq = ++this.seq;
    const src = this.source();
    const started = Date.now();
    this.srcSeen = JSON.stringify(src);
    this.spacesSeen = places.map(p => p.s.id).join(",");
    this.loading = true;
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
          found.set(`${machine ?? ""}\u0000${root.given ?? root.root}`, { ...root, machine: machine ?? null, src });
        }
        // A folder the program never answered for (it died early) still has a row.
        for (const f of list) {
          const key = `${machine ?? ""}\u0000${f}`;
          if (!found.has(key)) found.set(key, { root: f, machine: machine ?? null, ok: false, repo: null, files: [],
            add: 0, del: 0, error: why ?? { code: "exec", message: "rift said nothing" } });
        }
      }
      if (seq !== this.seq) return;
      this.roots = [...found.values()];
      // Each file's own diff was read for what the files were; they may
      // have changed since, so it is read again when it's next needed.
      this.patches = {};
      this.spaces = places.map(p => {
        const seen = new Set();
        const roots = [];
        for (const f of p.folders) {
          const got = found.get(`${p.machine ?? ""}\u0000${f}`);
          // Two folders of one repository are one row.
          const id = got?.repo?.top ?? got?.root ?? f;
          if (!got || seen.has(id)) continue;
          seen.add(id);
          roots.push(got);
        }
        return { ...p, roots };
      }).filter(x => x.roots.length);
      this.loading = false;
      this.loadedAt = Date.now();
      this.loadFrom = started;
      if (this.error?.code === "exec" && this.roots.some(r => r.ok)) this.error = null;
      this.settle(cx);
      const again = this.want;
      this.want = null;
      if (again) this.load(cx, again);
      cx.notify();
    });
  }

  // ---------------------------------------------------------------- open diffs

  // ROW's diff (a changed file's) or lines (a place's), open under it.
  // Several are open at once, each read on its own.
  openEntry(row, cx) {
    if (this.opened.has(row.id)) return this.opened.get(row.id);
    const e = row.kind === "spot"
      ? { key: row.id, n: ++this.serial, kind: "spot", spot: row.i, root: row.q.root, path: row.q.path,
        machine: row.q.machine ?? null, show: [...(row.q.at ?? row.q.lines)], marked: false, diff: null, seq: 0 }
      : { key: row.id, n: ++this.serial, kind: "file", space: row.p.s.id, root: row.r.root, top: topOf(row.r), path: row.f.path,
        machine: row.r.machine ?? null, src: this.srcArgsOf(row.r), diff: null, seq: 0 };
    this.opened.set(row.id, e);
    this.loadEntry(e, cx);
    this.shareOpen();
    cx?.notify?.();
    return e;
  }
  // One open diff closed. Code waiting on its lines can't wait off the
  // screen: it goes, and says so (a key that would close it is held back
  // instead; this is the file leaving the list, say, when it was committed).
  closeEntry(key, cx) {
    const e = this.opened.get(key);
    if (!e) return;
    if (this.pending?.key === key) {
      this.pending = null;
      this.moving = null;
      this.say(`The code waiting for ${baseName(e.path)} went: its diff closed`, cx);
    }
    this.opened.delete(key);
    e.seq++;
    this.dropMarks(e);
    this.shareOpen();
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
    e.loading = true;
    cx.spawn(async cx => {
      // A place is the file as it is now, around its lines; a changed file
      // is its diff.
      const args = e.kind === "spot"
        ? ["show", "--root", e.root, "--path", e.path, "--lines", `${e.show[0]}-${e.show[1]}`, "--context", String(SHOW_AROUND)]
        : ["diff", "--root", e.root, "--path", e.path, ...(e.src ?? [])];
      const out = await this.ask(e.machine, args, cx);
      if (seq !== e.seq || this.opened.get(e.key) !== e) return;
      e.loading = false;
      // A diff that can't be read says so, and is read again only when git
      // sees a change (not on every frame).
      e.failed = !out;
      if (!out && this.error && !this.error.read) this.error = { ...this.error, read: true };
      const prev = e.diff;
      e.diff = out ?? prev;
      // Read again with other lines in it (an agent's edit, an undo): the
      // marks were rows of the old diff, so they go rather than land on
      // other code; the code waiting to go in follows its lines.
      if (prev && out && prev.patch !== out.patch) this.dropMarks(e);
      if (out) this.findPending();
      if (out && e.kind === "spot" && !e.marked) this.markSpot(e, out, cx);
      // Its own diff comes with it, so sending that file's change on needs
      // no second look.
      if (out?.patch) this.patches[`${e.root}\u0000${e.path}`] = out.patch;
      if (out && this.error?.read) this.error = null;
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

  // Every 250 ms, from the side column's timer: a reload when git saw a
  // change here (or SP went to another space), another machine's folders
  // every few seconds.
  tick(cx) {
    this.watchWho();
    if (!this.shown) return;
    const now = Date.now();
    if (this.note && now > this.note.until) { this.note = null; cx.notify(); }
    const mark = this.gitMark();
    if (mark !== this.gitSeen) {
      this.gitSeen = mark;
      if (this.loadedAt) { this.load(cx, "git"); this.loadDiffs(cx); }
    } else if (!this.loading && this.roots.some(r => r.machine) && window()?.active && now - this.loadedAt > REMOTE_MS) {
      this.load(cx, "remote");
    }
  }

  // What RAM's own git watch knows about the spaces shown, as one string:
  // when it changes, the repositories changed (or other spaces show), so
  // Rift reads again. It costs nothing, and it is the same signal GIT and
  // the main stick follow.
  gitMark() {
    const git = this.view.gitInfo;
    const places = this.places();
    const parts = [places.map(p => p.s.id).join(",")];
    if (!git) return parts[0];
    for (const p of places) {
      for (const f of p.folders) {
        const g = git.git?.[JSON.stringify([p.machine, f])];
        parts.push(g ? `${g.top}:${g.branch}:${g.dirty}:${g.ahead}:${g.behind}:${(g.files ?? []).map(x => `${x.path}${x.xy}${x.add}${x.del}`).join(",")}` : "-");
      }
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
    for (const e of this.opened.values()) { e.seq++; e.loading = false; }
    this.loading = false;
    this.dropBar();
  }

  // ---------------------------------------------------------------- rows

  // Every row in order, so the keyboard, the mouse and the drawing all read
  // the same list: each space, its folders' files, and under each file whose
  // diff is open, that diff's own rows. A space with nothing changed is just
  // its row (its git marks say so, as the stack's do).
  build() {
    const rows = [];
    this.listed = new Set();
    // A change waiting to go in comes first: it is what you are deciding on.
    // Then the places a message, a reply or a search pointed at.
    if (this.change) this.changeRows(rows);
    if (this.spots) this.spotRows(rows);
    const fm = this.filter ? fuzzy(this.filter) : null;
    for (const p of this.spaces) {
      const list = p.roots.map(r => ({ r, files: (r.files ?? []).filter(x => !fm || fm(x.path)) }));
      const files = list.reduce((n, x) => n + (x.r.repo ? x.files.length : 0), 0);
      for (const r of p.roots) for (const f of r.files ?? []) this.listed.add(`rf:${p.s.id}\u0000${r.root}\u0000${f.path}`);
      rows.push({ kind: "space", id: `rs:${p.s.id}`, h: SPACE_ROW, p, files });
      if (this.fold.has(p.s.id)) continue;
      // A space's repositories; a folder that isn't one has nothing to list
      // (changes get into those through Rift itself).
      const many = p.roots.filter(r => r.repo).length > 1;
      for (const { r, files: shown } of list) {
        if (r.error) {
          rows.push({ kind: "note", id: `re:${p.s.id}:${r.root}`, h: NOTE_ROW, depth: 1, p,
            text: `${baseName(r.root)}: ${r.error.message}`, bad: true,
            tip: `${r.root}: ${r.error.message}${r.error.help ? ` \u00b7 ${r.error.help}` : ""}` });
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
    this.rows = rows;
    return rows;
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

  // Places to look at: what a review's notes point at, the file:line places
  // a reply names, or what a search found. A row each; an open one's lines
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
  markedLines() {
    return this.rows.filter(r => (r.kind === "line" || r.kind === "pair") && this.marks.has(r.id));
  }
  markedFiles() {
    return this.rows.filter(r => r.kind === "file" && this.marks.has(r.id));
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
  // Places to look at, from a message's places, a reply's file:line ones or
  // a search. The first that can be shown opens. SEARCH: the text that
  // found them (S), so the next keystroke's answer takes their place.
  showSpots(what, items, cx, search = null) {
    if (!search) { this.pending = null; this.change = null; }
    this.closeSpots(cx);
    this.spots = { what, items, search };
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
    if (k >= 0) { this.at = k; this.atId = id; this.scrollTo(k); }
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
    if (k >= 0) { this.at = k; this.atId = ids[0]; this.scrollTo(Math.min(this.rows.length - 1, k + (b - a) + 1)); this.scrollTo(k); }
    cx.notify();
  }

  // Open the diff of ROOT/PATH as soon as Rift knows about it: a click on a
  // changed file in the main stick arrives before the first scan has landed.
  // It only opens: a file already open stays open, with the cursor on it. A
  // file that isn't in what Rift compares (todo, say) is said once a scan
  // begun after the click has landed, and dropped.
  openPath(at, cx) {
    this.waiting = { ...at, asked: Date.now() };
    if (!this.applyWaiting(cx)) this.load(cx, "open");
  }
  applyWaiting(cx) {
    const a = this.waiting;
    if (!a) return false;
    const same = x => x && (x.root === a.root || x.repo?.top === a.root || x.given === a.root);
    const p = this.spaces.find(x => x.s.id === a.space && x.roots.some(same)) ?? this.spaces.find(x => x.roots.some(same));
    const r = p?.roots.find(same);
    const f = r?.files?.find(x => x.path === a.path);
    if (!p || !r || !f) {
      if (this.loadedAt && this.loadFrom >= (a.asked ?? 0)) {
        this.waiting = null;
        const src = this.source().kind;
        const none = src === "diff" ? "has nothing that isn't committed" : src === "todo" ? "has nothing left to review"
          : "isn't in this commit";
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
    this.build();
    const i = this.rows.findIndex(x => x.id === id);
    if (i >= 0) { this.at = i; this.atId = id; this.scrollTo(i); }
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
      // the space is back. A file gone from its space's scan stays closed.
      if (e.kind === "file" && !this.spaces.some(p => key.startsWith(`rf:${p.s.id}\u0000`))) this.away.add(key);
      this.closeEntry(key, cx);
      closed = true;
    }
    for (const key of [...this.away]) {
      if (!this.spaces.some(p => key.startsWith(`rf:${p.s.id}\u0000`))) continue;
      this.away.delete(key);
      const row = this.listed.has(key) ? this.rows.find(r => r.id === key) : null;
      if (row && !this.opened.has(key)) { this.openEntry(row, cx); closed = true; }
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
    this.scrollTo(next);
    cx?.notify?.();
  }
  // Keeps row I on screen, counting the heights of the rows above it.
  scrollTo(i) {
    if (i < this.top) { this.top = i; return; }
    let used = 0;
    for (let k = i; k >= 0; k--) {
      used += this.rows[k]?.h ?? DIFF_ROW;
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
  // A changed file's own diff, once it has been read (patchOf fills it).
  patchKey(r) { return `${r.r.root}\u0000${r.f.path}`; }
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

  // The code of what's picked, as it reads in the file: the lines' own text,
  // in the order the diff shows them.
  codeOf(p = this.picks()) {
    if (p.kind !== "lines") return "";
    return this.groups(p.lines).map(g => this.pickedLines(g.rows).map(l => l.text ?? "").join("\n")).join("\n");
  }

  // What goes out, as a rift message: picked lines are its places (one for
  // each run of lines in each file), with room for an answer and whether
  // you've reviewed them; picked files are one diff carrying their changes.
  // Null when nothing is picked, or when a file's diff isn't read yet.
  messageOf(p = this.picks()) {
    if (p.kind === "lines") {
      const places = [];
      for (const g of this.groups(p.lines)) {
        if (!g.owner) return null;
        for (const run of this.runsOf(g.rows)) {
          const mine = run.lines.filter(changed);
          places.push({ file: g.owner.f.path, lines: [run.first, run.last], code: run.lines.map(l => l.text ?? "").join("\n"),
            reviewed: mine.length > 0 && mine.every(l => l.reviewed === true), replace_with: null, note: null });
        }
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
  // open ones').
  readPatches(files, cx) {
    const want = files.filter(r => !this.patchOf(r));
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

  // The files a drag carries, written as the picks change: one with the
  // message, one with just the code. They go in a folder of Rift's own under
  // /tmp, named after what's in them, so the same pick is the same file and a
  // restart is allowed to forget them. Worked out once per pick (the cursor
  // passing a huge file costs one look, not one per frame); a pick too big
  // to send is said when it is sent (a copy, a drag), not as the cursor
  // passes it.
  outFiles(cx) {
    const p = this.picks();
    if (p.kind === "files" && p.files.some(r => !this.patchOf(r))) { this.readPatches(p.files, cx); return; }
    const id = this.pickId(p);
    if (!id) { this.out = null; this.outId = null; return; }
    if (id === this.outId) return;
    this.outId = id;
    const code = this.codeOf(p), msg = this.messageOf(p);
    if (!msg) { this.out = null; return; }
    const text = JSON.stringify(msg, null, 2) + "\n";
    const machine = (p.kind === "lines" ? this.groups(p.lines)[0]?.e?.machine : p.files[0].r.machine) ?? null;
    if (text.length > MAX_OUT || code.length > MAX_OUT) { this.out = { id, big: true, machine }; return; }
    const key = `${hash(text)}:${hash(code)}`;
    if (this.out?.key === key) { this.out = { ...this.out, id }; return; }
    this.writing = key;
    cx.spawn(async cx => {
      const dir = await this.tmpDir(machine, cx);
      const path = dir ? await this.write(dir, `rift-${hash(text)}.json`, text, machine, cx) : null;
      const codePath = dir && code
        ? await this.write(dir, `rift-${hash(code)}${this.extOf(p)}`, code.endsWith("\n") ? code : `${code}\n`, machine, cx)
        : null;
      if (this.writing === key) this.writing = null;
      // Written for a pick that is still the one picked, or a later one has
      // its own on the way.
      if (path && this.outId === id) { this.out = { id, key, machine, path, codePath }; cx.notify(); }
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
  // Rift's own folder under /tmp on that machine (made once).
  async tmpDir(machine, cx) {
    const key = machine ?? "";
    if (this.tmp[key]) return this.tmp[key];
    const r = await outDir(machine);
    if (r.error) { this.error = { code: "io", message: r.error }; cx.notify(); return null; }
    this.tmp[key] = r.dir;
    return r.dir;
  }
  // TEXT into DIR/NAME, here or on another machine. The path comes back.
  async write(dir, name, text, machine, cx) {
    const r = await writeOut(dir, name, text, machine);
    if (r.big) {
      this.error = { code: "too_big", message: "that's too much to send at once",
        help: "a few hundred lines at a time; a whole file's change goes out as its diff" };
      cx.notify();
      return null;
    }
    if (r.error) { this.error = { code: "io", message: r.error }; cx.notify(); return null; }
    return r.path;
  }
  async sh(script, args, machine) { return shRun(script, args, machine); }

  // y, ⌘C and the c keys. WHAT: "code", "json", "msgpath", "codepath", "path", "dir", "name".
  copy(what, cx) {
    const p = this.picks();
    // A place's row has a file too, for its path.
    const spot = this.row()?.kind === "spot" ? this.row() : null;
    if (p.kind === "none" && !(spot && (what === "path" || what === "dir" || what === "name"))) {
      this.say("Mark a line or put the cursor on a file first", cx);
      return;
    }
    const file = p.kind === "lines" ? this.groups(p.lines)[0]?.owner : p.kind === "files" ? p.files[0] : spot;
    // A file's path is from its repository's top (or the plain folder).
    const full = file ? `${topOf(file.r)}/${file.f.path}` : "";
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
      : what === "path" ? full
      : what === "dir" ? full.replace(/\/[^/]*$/, "")
      : what === "name" ? full.split("/").pop()
      : "";
    if (!text) {
      this.say(what === "code" ? "y copies lines: open a file's diff and mark some"
        : what === "msgpath" || what === "codepath" || what === "json" ? "Not written yet: try again in a moment"
        : "Nothing to copy", cx);
      return;
    }
    cx.write_to_clipboard(text);
    this.say(`Copied ${COPIED[what] ?? "it"}`, cx);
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
  // is decides, then where it was pasted:
  //   a rift message (or the path of a file holding one), anywhere;
  //   a diff (or the path of one), anywhere: a whole change;
  //   the path of a code file Rift wrote, on a line: the code in it;
  //   anything else on a file's lines: code, to go in there;
  //   anything else on the list of files: the file:line places it names.
  // EXACT: the line itself, not the marked lines (the menu's below, above).
  takeText(text, where, cx, from = null, exact = false) {
    if (this.held(cx)) return;
    const trimmed = text.trim();
    const r = this.row();
    // Marked lines are lines to paste over, wherever the cursor went since.
    const onLine = r?.kind === "line" || r?.kind === "pair" || (!exact && this.markedLines().length > 0);
    if (trimmed.startsWith("{") && trimmed.includes('"rift"')) { this.takeMessage(trimmed, cx); return; }
    if (/^\S+$/.test(trimmed) && /\.(json|diff|patch)$/i.test(trimmed)) { this.takeFile(trimmed, cx); return; }
    // (Rift's folder is rift-out in $TMPDIR, or rift-out-<uid> in /tmp; a
    // name taken by other content gets -2.)
    if (/^\S*\/rift-out(-\d+)?\/rift-[0-9a-f]{8}(-\d+)?\.[^/\s]+$/.test(trimmed)) { this.takeCodeFile(trimmed, where, onLine, cx, exact); return; }
    if (/^(diff --git |--- |@@ )/m.test(trimmed) && /^[+-]/m.test(trimmed)) { this.takePatch(text, cx, from); return; }
    if (onLine) { this.pasteCode(text, where, cx, from, exact); return; }
    this.takePlaces(text, cx);
  }
  // A code file Rift wrote (a drag with ⇧ carries one), maybe changed by an
  // agent since: what's in it goes in as code, on the lines it's for.
  takeCodeFile(path, where, onLine, cx, exact = false) {
    if (!onLine) { this.say("Paste a code file on the lines it's for", cx); return; }
    const machine = this.entryOf(this.row())?.machine ?? null;
    cx.spawn(async cx => {
      const r = await this.sh('cat -- "$1"', [path], machine);
      if (r?.code !== 0) { this.error = { code: "no_such_file", message: `can't read ${path}`, help: lastLine(r?.stderr) }; cx.notify(); return; }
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
    cx.spawn(async cx => {
      const dir = await this.tmpDir(machine, cx);
      const path = dir ? await this.write(dir, `rift-text-${hash(text)}.txt`, text, machine, cx) : null;
      if (!path) return;
      const args = ["places"];
      for (const x of roots) args.push("--root", x.root);
      args.push("--text", path);
      const out = await this.ask(machine, args, cx);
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
    cx.spawn(async cx => {
      const dir = await this.tmpDir(root.machine, cx);
      const path = dir ? await this.write(dir, `rift-in-${hash(text)}.json`, text.endsWith("\n") ? text : `${text}\n`, root.machine, cx) : null;
      if (path) this.askPatch(root, ["--message", path], path, cx);
    });
  }
  // A file holding a message or a diff (its name says which).
  takeFile(path, cx) {
    const root = this.rootNow();
    if (!root) { this.say("Open a space first", cx); return; }
    // (A name's case says nothing: X.JSON is a message too, as a drop reads it.)
    this.askPatch(root, [/\.json$/i.test(path) ? "--message" : "--patch", path], path, cx);
  }
  // A diff pasted as text.
  takePatch(text, cx, from = null) {
    const root = this.rootNow();
    if (!root) { this.say("Open a space first", cx); return; }
    cx.spawn(async cx => {
      const dir = await this.tmpDir(root.machine, cx);
      const path = dir ? await this.write(dir, `rift-in-${hash(text)}.diff`, text.endsWith("\n") ? text : `${text}\n`, root.machine, cx) : null;
      if (path) this.askPatch(root, ["--patch", path], path, cx, from);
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
  // What the change would do, asked of the program: nothing is changed yet,
  // and what comes back is drawn like any other diff.
  askPatch(root, args, path, cx, from = null) {
    cx.spawn(async cx => {
      const out = await this.ask(root.machine, ["patch", "--root", root.root, ...args], cx);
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
        from: out.from ?? from ?? "you", note: out.note ?? null, base: out.base ?? null, notes: out.notes ?? [] };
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
    if (!p || anchor === null) return false;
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
    if (!p || !e?.diff) return;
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
  // kept or lost without you seeing it.
  held(cx) {
    if (!this.pending && !this.change) return false;
    this.note = { text: this.change ? "A change is waiting: Enter keeps it, Esc drops it" : "Code is waiting: Enter keeps it, Esc drops it",
      until: Date.now() + 3000, held: true };
    cx?.notify?.();
    return true;
  }

  // Enter: the waiting change is made, through the program (git apply, so all
  // of it or none); the patch it keeps is the undo.
  keep(cx) {
    if (this.busy) return;
    if (this.pending) this.keepPaste(cx);
    else if (this.change) this.keepChange(cx);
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
    this.busy = true;
    cx.spawn(async cx => {
      const dir = await this.tmpDir(p.machine, cx);
      const path = dir ? await this.write(dir, `rift-put-${hash(text)}.json`, text, p.machine, cx) : null;
      if (path) {
        const out = await this.ask(p.machine, ["apply", "--root", p.root, "--message", path], cx);
        if (out) {
          this.noteMine(out.root ?? p.root, out.files, p.from);
          this.remember(`${p.lines.length === 1 ? "a line" : `${p.lines.length} lines`}${places.length > 1 ? ` in ${places.length} places` : ""} in ${p.path}`, p, out.undo);
          this.pending = null;
          this.say(`Put ${p.lines.length === 1 ? "that line" : `those ${p.lines.length} lines`} ${many}`, cx);
          this.load(cx, "applied");
          this.loadDiffs(cx);
        }
      }
      this.busy = false;
      cx.notify();
    });
  }
  keepChange(cx) {
    const c = this.change, only = this.onlyArgs(c);
    if (!only.length) { this.say("Nothing ticked: Space ticks a file", cx); return; }
    const files = [...c.ticked].filter(p => (c.files.find(f => f.path === p)?.hunks ?? []).some((_, hi) => !c.off.has(`${p}\u0000${hi}`)));
    const what = files.length === 1 ? files[0] : `${files.length} files`;
    this.busy = true;
    cx.spawn(async cx => {
      const args = ["apply", "--root", c.root, /\.json$/i.test(c.path) ? "--message" : "--patch", c.path];
      for (const pick of only) args.push("--only", pick);
      const out = await this.ask(c.machine, args, cx);
      if (out) {
        this.noteMine(out.root ?? c.root, out.files, c.from === "you" ? "you" : c.from);
        this.remember(what, c, out.undo);
        this.change = null;
        this.say(`Changed ${what}`, cx);
        this.load(cx, "applied");
        this.loadDiffs(cx);
      }
      this.busy = false;
      cx.notify();
    });
  }
  // KIND "apply": UNDO is the patch that went in (applied backwards, it puts
  // everything back); "review": what a stage, an unstage or a throw-away
  // kept (rift undo puts it back). One thing done in several repositories
  // is one undo with a part for each (PARTS: [{ root, machine, undo }]).
  remember(what, where, undo, kind = "apply", parts = null) {
    this.undos.push({ kind, what, parts: parts ?? [{ root: where.root, machine: where.machine ?? null, undo: undo ?? null }] });
    if (this.undos.length > UNDOS) this.undos.shift();
  }
  // Esc: the waiting change goes, and nothing was touched.
  drop(cx) {
    if (!this.pending && !this.change) return false;
    this.pending = null;
    this.change = null;
    this.moving = null;
    this.error = null;
    cx?.notify?.();
    return true;
  }
  // u: the last thing Rift did, put back: a change's patch applied
  // backwards, or what a review or a throw-away replaced.
  undo(cx) {
    const last = this.undos.at(-1);
    if (!last) { this.say("Nothing of Rift's to undo", cx); return; }
    if (!last.parts.length || last.parts.some(x => !x.undo)) { this.say("That one can't be undone", cx); return; }
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      // The last part first; one that's refused stays, with the ones before
      // it, for another u once whatever stood in the way is sorted.
      while (last.parts.length) {
        const part = last.parts.at(-1);
        const args = last.kind === "review" ? ["undo", "--root", part.root, "--undo", part.undo]
          : ["apply", "--root", part.root, "--patch", part.undo, "--reverse"];
        const out = await this.ask(part.machine, args, cx);
        if (!out) break;
        if (out.files) this.noteMine(out.root ?? part.root, out.files, "you");
        last.parts.pop();
      }
      if (!last.parts.length) {
        this.undos.pop();
        this.say(`Put back ${last.what}`, cx);
      }
      this.load(cx, "undone");
      // (A refusal, the file moved on since, stays on the line at the bottom:
      // reading the diffs again leaves it, loadEntry().)
      this.loadDiffs(cx);
      this.busy = false;
      cx.notify();
    });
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

  // ---------------------------------------------------------------- who made each change

  // Who made each change, from what Herdr already knows: every tick notes
  // which agents are working (or waiting on you) in which space, and RAM's
  // own git watch says what each file's change is now. A change that shows
  // up (a new file in the list, or new counts) is put down to the agents
  // seen working in that space just before, else to Rift (a change it just
  // made, and who it came from), else to nobody. Nothing is written down: it
  // lasts while the file stays changed, and what was changed before Rift
  // started watching has no name. Every space is watched, shown or not.
  watchWho() {
    const now = Date.now();
    for (const a of agents() ?? []) {
      if (a.status !== "working" && a.status !== "blocked") continue;
      const name = a.program?.name || a.app || "an agent";
      if (!this.working.has(a.space)) this.working.set(a.space, new Map());
      this.working.get(a.space).set(name, now);
    }
    const git = this.view.gitInfo;
    if (!git?.git) return;
    const seen = new Set();
    let any = false;
    for (const p of this.placesOf(spaces())) {
      for (const folder of p.folders) {
        const g = git.git[JSON.stringify([p.machine, folder])];
        if (!g?.top) continue;
        any = true;
        for (const f of g.files ?? []) {
          const key = `${g.top}\u0000${f.path}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const mark = `${f.xy}:${f.add}:${f.del}`;
          const was = this.last.get(key);
          this.last.set(key, mark);
          if (was === mark || (was === undefined && !this.watched)) continue;
          // Staging (a review) changes git's letters, not the file: who made
          // the change stays who it was.
          if (was !== undefined && was.split(":").slice(1).join(":") === mark.split(":").slice(1).join(":")) continue;
          const mine = this.mine.get(key);
          if (mine) this.mine.delete(key);
          if (mine && now - mine.at < MINE_MS) { this.who.set(key, { names: [mine.from], at: now }); continue; }
          const names = [...(this.working.get(p.s.id) ?? new Map())].filter(([, at]) => now - at < WHO_MS).map(([n]) => n);
          this.who.set(key, { names: names.sort(), at: now });
        }
      }
    }
    if (!any) return;
    for (const key of [...this.last.keys()]) if (!seen.has(key)) { this.last.delete(key); this.who.delete(key); }
    this.watched = true;
  }
  // The agents that made F's change in root R ([] when it was you, or before
  // Rift was watching), and when.
  whoOf(r, f) {
    const w = this.who.get(`${topOf(r)}\u0000${f.path}`);
    if (!w) return { names: [], at: 0 };
    return { names: w.names.filter(n => n && n !== "you"), at: w.at };
  }
  // Changes Rift itself makes are put down to whoever they came from.
  noteMine(root, paths, from) {
    const now = Date.now();
    for (const path of paths ?? []) this.mine.set(`${root}\u0000${path}`, { from: from || "you", at: now });
  }

  // ---------------------------------------------------------------- reviewed is staged

  // The files a review or a throw-away of whole files acts on: the marked
  // files, else the file the cursor is on, else every changed file of the
  // space on a space's row.
  reviewFiles() {
    const marked = this.markedFiles();
    if (marked.length) return this.uniqueFiles(marked);
    const r = this.row();
    if (r?.kind === "file") return [r];
    if (r?.kind === "space") return this.uniqueFiles(this.rows.filter(x => x.kind === "file" && x.p.s.id === r.p.s.id));
    return [];
  }
  // The lines m and d act on, by file: the marked lines, else the change
  // (the hunk) the cursor is in, on one of its lines or its header. Only a
  // changed file's (a place shows a file as it is). [{ e, owner, lines }],
  // LINES: the changed lines among them.
  lineTargets() {
    const marked = this.markedLines();
    const r = this.row();
    const rows = marked.length ? marked
      : r?.e && (r.kind === "line" || r.kind === "pair" || r.kind === "hunk")
        ? this.rows.filter(x => (x.kind === "line" || x.kind === "pair") && x.e === r.e && x.hi === r.hi) : [];
    return this.groups(rows).filter(g => g.e.kind === "file" && g.owner)
      .map(g => ({ ...g, lines: g.rows.flatMap(x => this.changedOf(x)) }));
  }
  // Whether m and d act on lines (marked ones, or the cursor's change).
  onLines() {
    const r = this.row();
    return this.markedLines().length > 0 || Boolean(r?.e && (r.kind === "line" || r.kind === "pair" || r.kind === "hunk"));
  }
  // m: reviewed. What's under it is staged: the marked lines, else the
  // change the cursor is in, else the file (the marked files, a space's).
  // When all of that is reviewed already, m takes the review back
  // (unstages it). u puts it back as it was.
  review(cx) {
    if (this.held(cx)) return;
    const src = this.source().kind;
    if (src === "show") { this.say("A commit is already made: m reviews what isn't committed yet", cx); return; }
    if (this.busy) return;
    const jobs = [];
    let unstage = false, what = "";
    if (this.onLines()) {
      const groups = this.lineTargets();
      const lines = groups.flatMap(g => g.lines);
      if (!lines.length) { this.say(groups.length ? "Nothing changed there to review" : "m reviews a change: put the cursor on one", cx); return; }
      unstage = lines.every(l => l.reviewed === true);
      for (const g of groups) {
        const mine = unstage ? g.lines : g.lines.filter(l => l.reviewed !== true);
        if (!mine.length) continue;
        jobs.push({ r: g.owner.r, args: ["--path", g.owner.f.path, "--lines", specOf(mine), ...(src === "todo" ? ["--source", "todo"] : [])] });
      }
      const n = groups.reduce((k, g) => k + (unstage ? g.lines : g.lines.filter(l => l.reviewed !== true)).length, 0);
      what = groups.length === 1 ? `${count(n, "line")} of ${groups[0].owner.f.path}` : count(n, "line");
    } else {
      const files = this.reviewFiles();
      if (!files.length) { this.say("m reviews: put the cursor on a file, a line or a change", cx); return; }
      if (files.some(x => !x.r.repo)) { this.say("Only files in a repository can be reviewed", cx); return; }
      if (files.some(x => x.f.conflict)) { this.say(`${files.find(x => x.f.conflict).f.path} is in a merge conflict: git settles that (lazygit, ^b g)`, cx); return; }
      const left = files.filter(x => x.f.todo !== false);
      unstage = !left.length;
      const mine = unstage ? files.filter(x => x.f.staged) : left;
      const byRoot = new Map();
      for (const x of mine) {
        const k = `${x.r.machine ?? ""}\u0000${x.r.root}`;
        if (!byRoot.has(k)) byRoot.set(k, { r: x.r, args: [] });
        byRoot.get(k).args.push("--path", x.f.path);
      }
      jobs.push(...byRoot.values());
      what = mine.length === 1 ? mine[0].f.path : count(mine.length, "file");
    }
    if (!jobs.length) { this.say("Nothing to review there", cx); return; }
    this.busy = true;
    cx.spawn(async cx => {
      let done = 0;
      const parts = [];
      for (const j of jobs) {
        const out = await this.ask(j.r.machine, ["stage", "--root", j.r.root, ...j.args, ...(unstage ? ["--unstage"] : [])], cx);
        if (!out) break;
        if (out.undo) parts.push({ root: j.r.root, machine: j.r.machine ?? null, undo: out.undo });
        done++;
      }
      if (parts.length) this.remember(`${unstage ? "the review of" : "reviewing"} ${what}`, null, null, "review", parts);
      this.busy = false;
      if (done === jobs.length) this.say(unstage ? `Took the review back: ${what}` : `Reviewed ${what}`, cx);
      this.marks = new Set();
      this.visual = null;
      this.load(cx, "review");
      this.loadDiffs(cx);
      cx.notify();
    });
  }

  // d: throw away what isn't reviewed yet, after asking: the marked lines,
  // else the change the cursor is in, else the file (marked files too). What
  // you've reviewed (staged) is never thrown away. u puts it back.
  discard(cx) {
    if (this.held(cx)) return;
    const src = this.source().kind;
    if (src === "show") { this.say("A commit can't be thrown away here: that's for git (lazygit, ^b g)", cx); return; }
    if (this.onLines()) {
      const groups = this.lineTargets();
      const all = groups.flatMap(g => g.lines);
      if (!all.length) { this.say(groups.length ? "Nothing changed there to throw away" : "d throws a change away: put the cursor on one", cx); return; }
      const items = groups.map(g => ({ row: g.owner, lines: g.lines.filter(l => l.reviewed !== true) })).filter(x => x.lines.length);
      if (!items.length) { this.say("That's all reviewed: Rift never throws reviewed lines away (m takes the review back)", cx); return; }
      this.askDiscard(items, cx);
      return;
    }
    const files = this.reviewFiles();
    if (!files.length) { this.say("d throws a change away: put the cursor on a file, or on a change in its diff", cx); return; }
    if (files.some(x => !x.r.repo)) { this.say("Rift throws away only what git can bring back: files in a repository", cx); return; }
    const left = files.filter(x => x.f.todo !== false);
    if (!left.length) { this.say("That's all reviewed: Rift never throws reviewed lines away (m takes the review back)", cx); return; }
    this.askDiscard(left.map(row => ({ row, lines: null })), cx);
  }
  askDiscard(items, cx) {
    const conflict = items.find(x => x.row.f.conflict);
    if (conflict) { this.say(`${conflict.row.f.path} is in a merge conflict: git settles that (lazygit, ^b g)`, cx); return; }
    const names = items.map(x => x.lines
      ? `${x.row.f.path}: ${count(x.lines.length, "line")}`
      : `${x.row.f.path}${x.row.f.untracked ? " (new: the file goes)" : x.row.f.staged ? " (what isn't reviewed)" : ""}`);
    const whole = items.length === 1
      ? (items[0].lines ? `${items[0].lines.length === 1 ? "that line" : `those ${items[0].lines.length} lines`}` : `the change to ${items[0].row.f.path}`)
      : `the changes to ${count(items.length, "file")}`;
    // What each one is as you're asked, so a change made meanwhile (an
    // agent's edit) is caught before anything goes: line numbers would name
    // other lines then, and a whole file would take the new edit with it.
    this.asking = { kind: "discard", items, source: this.source().kind, stamp: items.map(x => this.stampOf(x)) };
    openOverlay({ mod: "ram", kind: "dialog", width: 0.44, height: 0.4,
      props: { role: "rift-ask", text: `Throw away ${whole}?`,
        note: "What isn't reviewed goes back to what's staged (or the last commit); reviewed lines stay. u brings it back until the computer restarts.",
        items: names.slice(0, 40), more: Math.max(0, names.length - 40) } });
    cx.notify();
  }
  // What a throw-away is about, as it is now: its file's open diff (for some
  // of its lines) and the file's counts in the scan.
  stampOf(x) {
    const e = x.lines ? this.opened.get(x.row.id) ?? null : null;
    const f = this.rows.find(r => r.id === x.row.id)?.f ?? null;
    return JSON.stringify([e?.diff?.patch ?? null, f ? [f.status, f.add, f.del, f.changed, f.reviewed] : null]);
  }
  // The question answered yes: each file's lines (or its whole change)
  // thrown away by the program, one run per file or per repository.
  doDiscard(items, src, cx) {
    this.busy = true;
    cx.spawn(async cx => {
      const jobs = [];
      const byRoot = new Map();
      for (const x of items) {
        if (x.lines) { jobs.push({ r: x.row.r, paths: [x.row.f.path], args: ["--path", x.row.f.path, "--lines", specOf(x.lines), ...(src === "todo" ? ["--source", "todo"] : [])] }); continue; }
        const k = `${x.row.r.machine ?? ""}\u0000${x.row.r.root}`;
        if (!byRoot.has(k)) { byRoot.set(k, { r: x.row.r, paths: [], args: [] }); jobs.push(byRoot.get(k)); }
        byRoot.get(k).paths.push(x.row.f.path);
        byRoot.get(k).args.push("--path", x.row.f.path);
      }
      const parts = [], paths = [];
      let refused = false;
      for (const j of jobs) {
        const out = await this.ask(j.r.machine, ["discard", "--root", j.r.root, ...j.args], cx);
        if (!out) { refused = true; break; }
        this.noteMine(topOf(j.r), out.files, "you");
        if (out.undo) parts.push({ root: j.r.root, machine: j.r.machine ?? null, undo: out.undo });
        paths.push(...j.paths);
      }
      if (paths.length) {
        const what = paths.length === 1 ? paths[0] : count(paths.length, "file");
        if (parts.length) this.remember(`what was thrown away from ${what}`, null, null, "review", parts);
        if (!refused) this.say(`Threw away ${paths.length === 1 ? `the change to ${paths[0]}` : `the changes to ${count(paths.length, "file")}`} \u00b7 u brings it back`, cx);
      }
      this.busy = false;
      this.marks = new Set();
      this.load(cx, "discarded");
      this.loadDiffs(cx);
      cx.notify();
    });
  }

  // ---------------------------------------------------------------- searching what the changes add

  // S: the lines the changes add (in what Rift compares, in the spaces it
  // shows) that have TEXT, as you type it: smart case, as ripgrep's. What it
  // finds opens as places, each with its line as the note; the newest
  // search's answer is the one that shows.
  search(text, cx) {
    const seq = ++this.searchSeq;
    // What was asked last, so ending the line typed doesn't ask it again;
    // how many places it found, for the count beside the line typed.
    this.lastSearch = text;
    this.searchFound = null;
    if (!text) {
      if (this.spots?.search) { this.spots = null; this.closeSpots(cx); this.settle(cx); }
      return;
    }
    const byMachine = new Map();
    for (const p of this.spaces) {
      for (const r of p.roots) {
        // (A folder that couldn't be read has no repository either.)
        if (!r.repo) continue;
        const k = r.machine ?? "";
        if (!byMachine.has(k)) byMachine.set(k, { machine: r.machine ?? null, roots: [] });
        if (!byMachine.get(k).roots.includes(r.root)) byMachine.get(k).roots.push(r.root);
      }
    }
    if (!byMachine.size) { this.say("No repository here to search", cx); return; }
    cx.spawn(async cx => {
      const items = [];
      let more = false;
      for (const { machine, roots } of byMachine.values()) {
        const args = ["grep", "--find", text, ...this.sourceArgs()];
        for (const root of roots) args.push("--root", root);
        const out = await this.ask(machine, args, cx);
        if (seq !== this.searchSeq) return;
        if (!out) { cx.notify(); return; }
        more ||= out.more === true;
        for (const q of out.places ?? []) {
          items.push({ root: q.root, top: q.top, machine, path: q.file, lines: q.lines, at: q.lines, state: "here", note: q.note ?? null });
        }
      }
      if (seq !== this.searchSeq) return;
      this.searchFound = { text, n: items.length, more };
      if (!items.length) {
        if (this.spots?.search) { this.spots = null; this.closeSpots(cx); this.settle(cx); }
        this.say(`No line the changes add has \u201c${text}\u201d`, cx);
        cx.notify();
        return;
      }
      this.showSpots(`for \u201c${text}\u201d${more ? " (the first 1,000)" : ""}`, items, cx, text);
    });
  }

  // What the next Esc takes off, one thing at a time: what waits, the
  // visual mode, a first key, the marks, the places, every open diff, the
  // find, the filter, then the keyboard. Right after a line typed ends, what
  // it kept comes first, so "Esc again" clears it as the bar says.
  escWill() {
    if (this.pending || this.change) return "drop";
    if (this.typed === "find" && this.find) return "find";
    if (this.typed === "filter" && this.filter) return "filter";
    if (this.typed === "search" && this.spots?.search) return "places";
    if (this.visual) return "visual";
    if (this.chord) return "chord";
    if (this.marks.size) return "marks";
    if (this.spots) return "places";
    if (this.opened.size) return "diffs";
    if (this.find) return "find";
    if (this.filter) return "filter";
    return "leave";
  }

  // ---------------------------------------------------------------- find, filter and search

  // / and ? find, f filters, S searches: one line to type in the footer,
  // live as you type. Find goes to the next row whose text has it (a file's
  // path, a line's code, a place, a note), smart case, and lights every
  // match; Enter keeps it for n and N. The filter keeps only the changed
  // files whose path has its letters in that order (fuzzy, as fzf), and
  // lights them. Esc stops typing and keeps what was typed; Esc again
  // clears it.
  startTyping(kind, back, cx) {
    // A filter or a search can take the file whose diff something waits in
    // off the screen.
    if ((kind === "filter" || kind === "search") && this.held(cx)) return;
    this.endTyping(false, cx, true);
    const value = kind === "filter" ? this.filter : kind === "search" ? (this.spots?.search ?? "") : "";
    const state = InputState.new({ value, placeholder: kind === "filter" ? "the files whose path has these letters\u2026"
      : kind === "search" ? "the lines the changes add that have\u2026" : "find\u2026" });
    const row = { kind, state, back, done: false, origin: { id: this.row()?.id ?? null, at: this.at } };
    this.typing = row;
    state.on("submit", (_e, cx) => this.endTyping(true, cx));
    state.on("change", (_e, cx) => { if (this.typing === row) { this.liveLine(row, cx); cx.notify(); } });
    state.on("blur", (_e, cx) => {
      cx.spawn(async cx => {
        await cx.sleep(80);
        if (row.done || window()?.active === false) return;
        this.endTyping(true, cx, true);
        cx.notify();
      });
    });
    state.focus();
    cx?.notify?.();
  }
  // The line typed in the footer ends (Enter, Esc, or the keyboard going
  // elsewhere); QUIET leaves the keyboard where it is.
  endTyping(commit, cx = null, quiet = false) {
    const row = this.typing;
    if (!row || row.done) return;
    row.done = true;
    this.typing = null;
    let text = "";
    try { text = row.state.value().trim(); } catch (_) { text = ""; }
    if (cx) cx.timer.after(0, () => { try { row.state.release(); } catch (_) { /* gone */ } });
    // Enter and Esc both keep what was typed, as Files does: n N go on from
    // a find, the filter and the search's places stay, and Esc again clears
    // each.
    if (row.kind === "find") this.find = text ? { text, back: row.back } : null;
    else if (row.kind === "filter") { if (text !== this.filter) { this.filter = text; this.settle(cx); } }
    else if (cx && text !== (this.lastSearch ?? "")) this.search(text, cx);
    // "Esc again clears it": the next Esc takes off what this line kept.
    this.typed = text ? row.kind : null;
    void commit;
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
    if (row.kind === "search") { this.search(text, cx); return; }
    this.find = text ? { text, back: row.back } : null;
    if (!text) return;
    const from = this.rows.findIndex(r => r.id === row.origin.id);
    this.findNext(row.back, cx, from < 0 ? row.origin.at : from, true);
  }
  // The words a row is found by.
  textOf(r) {
    switch (r.kind) {
      case "file": return r.f.path;
      case "spot": return `${r.q.path} ${r.q.note ?? ""}`;
      case "pendfile": return r.path;
      case "line": case "pline": return r.line?.text ?? "";
      case "pair": return `${r.pair[0]?.text ?? ""} ${r.pair[1]?.text ?? ""}`;
      case "note": return r.text ?? "";
      case "space": return r.p.s.name ?? "";
      default: return "";
    }
  }
  found(r) { return Boolean(this.find?.text) && matcher(this.find.text)(this.textOf(r)); }
  // n and N (and what's typed, live): the next row that has it, going round.
  // FROM: where to start; HERE: the row itself counts (as you type).
  findNext(back, cx, from = this.at, here = false) {
    if (!this.find?.text) { this.say("/ finds: type what to look for", cx); return; }
    const m = matcher(this.find.text), n = this.rows.length, step = back ? -1 : 1;
    // (No rows yet, or none at all: nothing has it.)
    for (let k = here ? 0 : 1; n > 0 && k <= n; k++) {
      const i = ((from + step * k) % n + n) % n;
      if (m(this.textOf(this.rows[i]))) { this.moveTo(i, cx); return; }
    }
    this.say(`Nothing here has \u201c${this.find.text}\u201d`, cx);
  }

  // ---------------------------------------------------------------- drags in

  // Where the pointer is in the window, and Rift's own bottom edge (window
  // px), from every move: a menu opens there and never below that edge, so
  // it can't cover the hint bar under the column.
  notePointer(e, root = false) {
    if (!e?.position) return;
    this.pointer = { x: e.position.x, y: e.position.y };
    // A part's own event carries that part's box (a row's, a button's), so
    // Rift's edge comes only from its root's (every move, its right-press).
    if (!root) return;
    const l = e.local_position, b = e.bounds;
    if (l && b && Number.isFinite(b.height)) this.bottom = e.position.y - l.y + b.height;
  }
  // The waiting code's header dragged onto another line (held left button):
  // where it would go is drawn as RAM's drags draw it, an amber line above or
  // below that line. Let go there and it goes there; anywhere else, nothing.
  moveMove(e, cx) {
    const m = this.moving;
    if (!m) return;
    if (e?.pressed_button !== "left" || !this.pending) { this.moving = null; cx.notify(); return; }
    const l = e.local_position, b = e.bounds;
    const zoom = Number(settings()?.zoom) || 1;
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
  // waiting code's is. Let go on a line and it goes there, waiting, as a
  // paste does; on the list, it's what a paste there is.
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
      if (this.clip) { this.clip = null; cx.notify(); }
      return;
    }
    const l = e.local_position, b = e.bounds;
    const zoom = Number(settings()?.zoom) || 1;
    const over = Boolean(l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    const land = over ? this.landing((l?.y ?? 0) / zoom, true) : null;
    if (this.clip?.over === over && JSON.stringify(this.clip?.land) === JSON.stringify(land)) return;
    this.clip = { over, land };
    cx.notify();
  }
  clipUp(e, cx) {
    const c = this.clip;
    this.clip = null;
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
    // On a line it goes above or below that line, not over lines marked
    // somewhere else.
    let text = "";
    try { text = cx.read_from_clipboard() ?? ""; } catch (_) { text = ""; }
    if (!String(text).trim()) { this.say("Nothing on the clipboard", cx); return; }
    this.takeText(String(text), land.where === "list" ? "below" : land.where, cx, null, true);
  }
  // Where something let go at Y (design px from Rift's top) would land:
  // above or below a line of a diff, or on the list (a whole change). PLAIN:
  // above or below only (marked lines don't count).
  landing(y, plain = false) {
    const at = y - TOP_H;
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
  // A row's height as drawn: a wrapped line takes as many rows as its text
  // needs at this width (the diff's font is monospaced).
  rowHeight(r) {
    if (!this.wrap() || r.kind !== "line") return r.h;
    const room = this.width - (TREE_X + TREE_STEP * (r.depth ?? 0)) - 6 * U - NUM_W - 6 * U - 6 * U;
    const cols = Math.max(8, Math.floor(room / (DIFF_SIZE * 0.6)));
    return Math.max(1, Math.ceil(String(r.line?.text ?? "").length / cols)) * DIFF_ROW;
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
    this.openMenu(props2, 280);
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
      if (!entry) { this.say(`${riftKeyWord(first)} ${riftKeyWord(k)} does nothing`, cx); return true; }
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
    // What was refused was said; your next key moves on from it.
    if (this.error && !this.error.read && this.error.code !== "exec" && this.error.code !== "no_rift") this.error = null;
    const i = this.at, r = this.row(), page = Math.max(1, this.fits - 1), half = Math.max(1, Math.floor(this.fits / 2));
    const moves = { next: i + 1, prev: i - 1, top: 0, bottom: this.rows.length - 1,
      halfup: i - half, halfdown: i + half, pageup: i - page, pagedown: i + page };
    if (action in moves) { this.moveTo(moves[action], cx); return; }
    switch (action) {
      // Enter: a change waiting to go in is kept; else as l.
      case "keep":
        if (this.pending || this.change) { this.keep(cx); break; }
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
        else if (what === "places") { this.searchSeq++; this.spots = null; this.closeSpots(cx); this.settle(cx); }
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
      case "find": this.startTyping("find", false, cx); break;
      case "findback": this.startTyping("find", true, cx); break;
      case "findnext": this.findNext(Boolean(this.find?.back), cx); break;
      case "findprev": this.findNext(!this.find?.back, cx); break;
      case "filter": this.startTyping("filter", false, cx); break;
      case "search": this.startTyping("search", false, cx); break;
      case "review": this.review(cx); break;
      case "discard": this.discard(cx); break;
      case "links": this.linkMenu(cx); break;
      case "base": {
        if (this.held(cx)) break;
        const now = this.source();
        const next = SOURCES[(SOURCES.indexOf(now.kind) + 1) % SOURCES.length];
        this.setSource({ kind: next, back: 0 }, cx);
        this.say(next === "show" ? "show: the last commit's own change \u00b7 H older, L newer" : `${next}: ${SAYS[next]}`, cx);
        break;
      }
      case "older": case "newer": {
        if (this.held(cx)) break;
        const now = this.source();
        if (now.kind !== "show") { this.say("H and L step through commits: b shows them (show)", cx); break; }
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
    if (!this.loadedAt && !this.loading) { this.gitSeen = this.gitMark(); this.load(cx, "first"); }
    // What Rift compares changed elsewhere (another copy, a menu), or the
    // SP view shows another space: read again. Quietly: a render may change
    // nothing that asks for another.
    else if (!this.loading && (this.srcSeen !== JSON.stringify(this.source())
      || this.spacesSeen !== this.places().map(p => p.s.id).join(","))) {
      if (this.srcSeen !== JSON.stringify(this.source())) this.closeAll(null);
      this.load(cx, "source");
    }
    // An open diff whose read was dropped (the column hid meanwhile) is read again.
    for (const e of this.opened.values()) if (!e.diff && !e.loading && !e.failed) this.loadEntry(e, cx);
    this.take(cx);
    const t = theme();
    this.build();
    this.outFiles(cx);
    this.outShown = this.outNow();
    this.shareBar(cx);
    const whichH = this.chord ? 1 + 4 * U + this.whichRows(width).rows.length * WHICH_ROW : 0;
    const listH = Math.max(DIFF_ROW, height - TOP_H - FOOT_H - whichH - 2);
    this.room = listH;
    this.fits = Math.max(1, Math.floor(listH / DIFF_ROW));
    this.keepTop();
    this.width = width;
    return v_flex().id("ram-rift").relative().w_full().h(height).flex_none().overflow_hidden()
      // A press in Rift that no part kept gives it the keyboard, as a click
      // in Files does.
      .on_mouse_down("left", () => this.claim())
      .on_mouse_down("right", (e, cx) => { this.claim(); this.notePointer(e, true); this.menu(cx); })
      // ⇧ decides what a drag carries, so it is watched while the pointer is
      // anywhere in the window (a modifier never arrives as a key here), and
      // so are drags coming in: the waiting code's head, the clipboard.
      .on_window_mouse_move((e, cx) => { this.notePointer(e, true); this.watchShift(e, cx); this.moveMove(e, cx); this.clipMove(e, cx); })
      .on_window_mouse_up("left", (e, cx) => { this.moveUp(e, cx); this.clipUp(e, cx); })
      // Files from Finder: a diff, a patch, or a message.
      .on_drop((e, cx) => this.dropFiles(e?.paths ?? [], cx))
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
      search: () => this.startTyping("search", false, cx),
      nofind: () => { this.find = null; },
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
        this.doDiscard(a.items, a.source, cx);
      },
      no: () => { this.asking = null; },
      noplaces: () => { if (!this.held(cx)) { this.searchSeq++; this.spots = null; this.closeSpots(cx); this.settle(cx); } },
      wrap: () => setShared(RIFT_WRAP, !this.wrap()),
      split: () => setShared(RIFT_SPLIT, shared(RIFT_SPLIT) !== true),
      close: () => { const e = this.entryOf(this.row()); if (e && !(this.pending?.key === e.key && this.held(cx))) this.closeEntry(e.key, cx); },
    }[action];
    go?.();
  }

  claim() { this.typed = null; this.view.kbClaim?.(); }
  grab(_e, cx) { cx.stop_propagation(); this.claim(); }

  // The first row shown, kept inside the list.
  keepTop() {
    this.top = clamp(this.top, 0, Math.max(0, this.rows.length - 1));
    // Never leave empty room at the bottom while rows are above.
    let used = 0, first = this.rows.length;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      used += this.rows[i].h;
      if (used > this.room) break;
      first = i;
    }
    this.top = Math.min(this.top, first);
  }

  // A small square of the top row, as Files' are: lit amber while it's on.
  box(id, label, on, tip, key, act, t) {
    return hint(div().id(id).size(15 * U).flex_none().flex().items_center().justify_center()
      .rounded(2).border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_size(10 * U).text_color(on ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), id, tip, key, 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); this.notePointer(ev); act(cx); cx.notify(); })
      .child(label);
  }

  topRow(width, t) {
    const files = this.rows.filter(r => r.kind === "file").length;
    const add = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.add ?? 0), 0), 0);
    const del = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.del ?? 0), 0), 0);
    const wrap = this.wrap(), split = shared(RIFT_SPLIT) === true, wide = this.view.size.width >= SPLIT_FROM;
    const said = this.loading && !this.loadedAt ? "Reading\u2026" : `${count(files, "file")}`;
    const src = this.source();
    const label = src.kind === "show" && src.back ? `show~${src.back}` : src.kind;
    const long = src.kind === "show"
      ? `${src.back ? `the commit ${src.back} before the last` : "the last commit"}: its own change (H older, L newer)`
      : SAYS[src.kind];
    const next = SOURCES[(SOURCES.indexOf(src.kind) + 1) % SOURCES.length];
    const base = hint(div().id("rift-base").flex_none().h(15 * U).px(4 * U).flex().items_center().rounded(2)
      .border(1).border_color(src.kind === "diff" ? t.input : CYAN).when(src.kind !== "diff", el => el.bg(CYAN + "1f"))
      .text_size(10 * U).text_color(src.kind === "diff" ? t.muted : CYAN).cursor_pointer().hover(st => st.bg(t.hover)),
      "rift-base", `${label}: ${long} \u00b7 Click: ${next} (${SAYS[next]})`, "b", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.run("base", cx); cx.notify(); })
      .child(label);
    const here = this.here(), all = spaces(), links = ((shared(RIFT_LINKS) ?? {})[here] ?? []).filter(id => all.some(s => s.id === id));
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
    return h_flex().id("rift-top").h(TOP_H).flex_none().px(8 * U).gap(6 * U).items_center().border_b(1).border_color(t.border)
      .when(true, el => hint(el, "rift-top",
        `Rift: ${long}, in ${shown || "no space yet"} \u00b7 ${said}${add ? `, +${add}` : ""}${del ? ` ${minus(del)}` : ""}`))
      .child(div().flex_none().text_size(10.5 * U).text_color(CYAN).child("RIFT"))
      .child(base)
      .child(link)
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.muted).child(said))
      .when(add > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(GREEN).child(`+${add}`)))
      .when(del > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(RED).child(minus(del))))
      .child(this.findButton(t))
      .child(this.box("rift-keys", "?", false, "Rift's keys \u00b7 Click: the list (^b ? has every key)", "~",
        () => openKeys("rift", "rift"), t))
      .child(this.box("rift-wrap", "w", wrap, wrap ? "Long lines wrap \u00b7 Click: one row each, scrolling sideways"
        : "Long lines scroll sideways \u00b7 Click: wrap them", "w", () => setShared(RIFT_WRAP, !wrap), t))
      .child(this.box("rift-split", "\u2016", split, wide || split ? (split ? "Side by side \u00b7 Click: one column"
        : "One column \u00b7 Click: side by side") : "Side by side needs a wider column \u00b7 Click: turn it on anyway",
        "|", () => setShared(RIFT_SPLIT, !split), t));
  }

  // Find, filter and search, for the mouse (/ f S for keys): lit while a
  // find, a filter or a search is on.
  findButton(t) {
    const on = Boolean(this.find?.text || this.filter || this.spots?.search);
    const what = [this.find?.text ? `finding \u201c${this.find.text}\u201d` : "", this.filter ? `filter \u201c${this.filter}\u201d` : "",
      this.spots?.search ? `searching \u201c${this.spots.search}\u201d` : ""].filter(Boolean).join(", ");
    return hint(div().id("rift-find").size(15 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_color(on ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), "rift-find",
      `Find${what ? ` (${what})` : ""} \u00b7 Click: find, filter the files by name, or search the lines the changes add`, "/", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((ev, cx) => { cx.stop_propagation(); this.notePointer(ev); this.findMenu(cx); })
      .child(svg(SEARCH).size(10 * U));
  }

  list(listH, width, t) {
    const box = v_flex().id("rift-list").relative().flex_1().min_h(0).overflow_hidden()
      .on_mouse_down("left", (_e, cx) => { this.marks = new Set(); this.visual = null; this.claim(); cx.notify(); })
      .on_scroll_wheel((e, cx) => {
        const z = Number(settings()?.zoom) || 1, dy = e?.delta_lines ? e.delta_lines.y : (e?.delta?.y ?? 0) / (DIFF_ROW * z);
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
    // Only the rows that fit are drawn, as Files draws its list.
    const shown = [];
    let used = 0;
    for (let i = this.top; i < this.rows.length; i++) {
      const r = this.rows[i];
      if (used + r.h > listH && shown.length) break;
      shown.push({ r, i });
      used += r.h;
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
  // bar amber down its left edge when it's marked.
  draw(r, i, width, t) {
    const here = i === this.at;
    const el = r.kind === "spothead" ? this.spotHead(r, t)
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
    // What / found, lit on every row that has it.
    return this.found(r) ? el.relative().child(div().id(`rift-found-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)) : el;
  }

  // A space, as the main stick draws one: its address, its name and its git
  // marks (they already say when nothing changed). A space linked to the one
  // the SP view shows has a link before its name.
  spaceRow(r, here, t) {
    const { p, files } = r, open = !this.fold.has(p.s.id);
    const sum = this.view.gitInfo?.summary(p.s, panes());
    const linked = this.shownSpaces()[0]?.id !== p.s.id;
    return hint(h_flex().id(`rift-${r.id}`).h(SPACE_ROW).flex_none().pl(TREE_X - 4 * U).pr(6 * U).gap(5 * U).items_center()
      .cursor_pointer().when(here, el => el.bg(t.selected)).when(!here && p.s.active, el => el.bg(AMBER + "14"))
      .when(!here, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${ADDR(p.i)} ${p.s.name}${p.machine ? ` @${p.machine}` : ""}: ${files ? count(files, "changed file") : "nothing changed"}`
      + `${sum?.tip ? ` \u00b7 ${sum.tip}` : ""}${linked ? " \u00b7 shown beside this one (@)" : ""}`
      + `${files ? ` \u00b7 Click: ${open ? "fold it" : "its files"}` : ""} \u00b7 Right-click: its menu`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      // A right-click is about this space (its menu pastes a change into it,
      // or reviews its files), as one on a line or a file is about that.
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); })
      .on_click((_e, cx) => { cx.stop_propagation(); if (files && !this.held(cx)) { this.toggleFold(p.s.id); this.settle(cx); } cx.notify(); })
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(t.dim).child(files ? (open ? "\u25be" : "\u25b8") : ""))
      .child(div().flex_none().text_size(10.5 * U).text_color(p.machine ? ROM : p.s.active ? AMBER : CYAN).child(ADDR(p.i)))
      .when(linked, el => el.child(svg(LINK).size(9 * U).flex_none().text_color(t.dim)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold()
        .text_color(p.s.active ? AMBER : t.foreground).child(p.s.name))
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
    const movable = Boolean(p) && !p.lost && !(runs && runs.length > 1);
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
      `${bad ? (c ? "This change doesn't fit the files as they are now" : "The lines it goes beside changed: it can't go in")
        : "Waiting: nothing has changed yet"} \u00b7 Enter keeps it \u00b7 Esc drops it${movable ? " \u00b7 Drag: onto another line (J K step it)" : ""}`)
      .child(div().flex_none().px(3 * U).rounded(2).bg(bad ? RED : AMBER).text_size(9.5 * U)
        .text_color(t.accent_foreground ?? "#0a100d").child(bad ? "WON'T FIT" : "WAITING"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(what))
      .child(button("rift-keep", "\u2713 keep", bad ? "It doesn't fit as things are: Esc drops it" : "Keep it: the change goes in",
        "\u23ce", cx => this.keep(cx), GREEN, bad))
      .child(button("rift-drop", "\u2715 drop", "Drop it: nothing changes", "Esc", cx => this.drop(cx), RED));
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
      .when(Boolean(r.p), e2 => e2.on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); }))
      .child(div().min_w(0).truncate().child(r.text));
    // Words a message or a reply said, set off as a review's comment is: a
    // bar down their left, in the colour of things waiting on you. All its
    // words are on the hint bar (a long one is cut here).
    return hint(r.said
      ? el.when(!here, e2 => e2.bg(AMBER + "12")).child(div().absolute().top(0).bottom(0).left(TREE_X + TREE_STEP * (r.depth ?? 1) - 5 * U).w(2 * U).bg(AMBER))
      : el, `rift-${r.id}`, r.tip ?? r.text);
  }

  // The list of places: how many, from what, and how to put it away.
  spotHead(r, t) {
    const s = r.s, n = s.items.length;
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(CYAN + "14").border_t(1).border_b(1).border_color(CYAN)
      // A press only takes the keyboard (on the list it would clear the marks).
      .on_mouse_down("left", (e, cx) => this.grab(e, cx)), `rift-${r.id}`,
      `${count(n, "place")} ${s.what} \u00b7 Enter on one shows its lines \u00b7 Esc puts the list away`)
      .child(div().flex_none().px(3 * U).rounded(2).bg(CYAN).text_size(9.5 * U).text_color("#0a100d").child(s.search ? "FOUND" : "PLACES"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(`${count(n, "place")} ${s.what}`))
      .child(hint(div().id("rift-places-close").flex_none().size(14 * U).flex().items_center().justify_center().rounded(2)
        .text_size(10 * U).text_color(t.dim).cursor_pointer().hover(st => st.bg(t.hover).text_color(t.foreground)),
        "rift-places-close", "Put the places away", "Esc", 1)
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
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); })
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(t.dim).child(r.open ? "\u25be" : "\u25b8"))
      .child(h_flex().flex_none().max_w(220 * U).min_w(0).text_size(11 * U)
        .child(div().min_w(0).truncate().text_color(t.dim).child(dir))
        .child(div().flex_none().text_color(r.open ? AMBER : t.foreground).child(name)))
      .child(div().flex_none().text_size(10 * U).text_color(CYAN).child(a === b ? `:${a}` : `:${a}\u2013${b}`))
      .when(Boolean(state), el => el.child(div().flex_none().text_size(10 * U).text_color(bad ? RED : t.dim).child(state)))
      .child(div().flex_1().min_w(0).truncate().text_size(10 * U).text_color(t.muted ?? t.dim).child(q.note ?? ""));
  }

  // A changed file, as a folder in a tree: ▸ closed, ▾ open. How much of it
  // you've reviewed shows as a percentage (a ✓ when it all is), and an agent
  // that changed it as a small bot and its name; the words are in the hint
  // bar.
  fileRow(r, here, t) {
    const { f, depth } = r, marked = this.marks.has(r.id);
    const parts = f.path.split("/"), name = parts.pop(), dir = parts.length ? `${parts.join("/")}/` : "";
    const words = f.binary ? "binary" : `+${f.add} ${minus(f.del)}`;
    const src = this.source().kind;
    const done = src !== "show" && (f.binary ? f.staged && f.todo === false : f.changed > 0 && f.reviewed === f.changed);
    const pct = src !== "show" && !done && f.changed > 0 && f.reviewed > 0 ? Math.max(1, Math.min(99, Math.round(100 * f.reviewed / f.changed))) : 0;
    const who = this.whoOf(r.r, f);
    const when = who.at ? ago(who.at) : "";
    const said = hint(h_flex().id(`rift-${r.id}`).relative().h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP * depth - MARK_W).pr(6 * U)
      .gap(5 * U).items_center().cursor_pointer()
      .when(here || marked, el => el.bg(t.selected)).when(!here && !marked, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${f.path}: ${f.untracked ? "new file" : words}${f.old_path ? `, was ${f.old_path}` : ""}`
      + `${done ? ", reviewed" : pct ? `, ${pct}% reviewed (${f.reviewed} of ${f.changed} lines)` : src !== "show" ? ", not reviewed" : ""}`
      + `${who.names.length ? `, changed by ${who.names.join(", ")}${when ? ` ${when === "now" ? "just now" : `${when} ago`}` : ""}` : ""}`
      + ` \u00b7 Click: ${r.open ? "close its diff" : "its diff"} \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu`)
      .on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); })
      .on_click((ev, cx) => this.clickFile(r, ev, cx))
      .child(div().w(MARK_W).h_full().flex_none().bg(marked ? AMBER : "#00000000"))
      .child(div().w(9 * U).flex_none().text_size(9 * U).text_color(r.open ? AMBER : t.dim).child(r.open ? "\u25be" : "\u25b8"))
      .child(div().w(9 * U).flex_none().text_size(10.5 * U).text_color(LETTER[f.status] ?? AMBER).child(f.status))
      .child(h_flex().flex_1().min_w(0).text_size(11 * U)
        .child(lit(div().min_w(0).truncate().text_color(t.dim), dir, 0, r.lit, `rift-dir-${r.id}`))
        .child(lit(div().flex_none().max_w(200 * U).truncate().text_color(r.open ? AMBER : done ? t.dim : t.foreground), name, dir.length, r.lit,
          `rift-name-${r.id}`)))
      .when(done, el => el.child(div().id(`rift-seen-${r.id}`).flex_none().text_size(10 * U).text_color(GREEN).child("\u2713")))
      .when(pct > 0, el => el.child(div().id(`rift-pct-${r.id}`).flex_none().text_size(9.5 * U).text_color(GREEN + "b0").child(`${pct}%`)))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del))))
      .when(who.names.length > 0, el => el.child(h_flex().id(`rift-who-${r.id}`).flex_none().max_w(90 * U).gap(2 * U).items_center()
        .text_size(9.5 * U).text_color(t.muted)
        .child(svg(BOT).size(10 * U).flex_none())
        .child(div().min_w(0).truncate().child(who.names.join(", ")))));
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
        .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); }), `rift-${r.id}`,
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
    const kind = line.kind, ok = !waiting && line.reviewed === true;
    const bg = kind === "+" ? (ok ? ADD_BG_OK : ADD_BG) : kind === "-" ? (ok ? DEL_BG_OK : DEL_BG) : null;
    const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
    const wordBg = kind === "+" ? (ok ? ADD_WORD_OK : ADD_WORD) : (ok ? DEL_WORD_OK : DEL_WORD);
    const number = kind === "-" ? line.old : line.new;
    const lit = (here && !waiting) || marked;
    const text = h_flex().flex_1().min_w(0).when(!this.wrap(), el => el.overflow_hidden())
      .when(this.wrap(), el => el.flex_wrap()).when(ok, el => el.opacity(DONE_TEXT))
      .children(pieces(line, fg, wordBg, t).map(p => div().flex_none()
        .when(Boolean(p.bg), el => el.bg(p.bg).rounded(1)).text_color(p.color).child(p.text)));
    const state = changed(line) && !waiting ? (ok ? ", reviewed" : line.reviewed === false ? ", not reviewed yet" : "") : "";
    const el = hint(h_flex().id(`rift-${r.id}`).relative().min_h(DIFF_ROW).flex_none()
      .pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U).items_start().cursor_pointer()
      .font_family(settings()?.font_family ?? "JetBrains Mono").text_size(DIFF_SIZE)
      .when(Boolean(bg) && !lit, el2 => el2.bg(bg))
      .when(lit, el2 => el2.bg(t.selected))
      .when(!lit && !waiting, el2 => el2.hover(st => st.bg(kind === " " ? t.hover : (bg ?? t.hover))))
      .when(marked || waiting, el2 => el2.child(div().absolute().left(0).top(0).bottom(0).w(MARK_W).bg(waiting ? CYAN : AMBER)))
      .when(this.landsOn(r) === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(AMBER)))
      .when(this.landsOn(r) === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)))
      .when(this.landsOn(r) === "over", el2 => el2.bg(AMBER + "33")),
      `rift-${r.id}`, waiting ? "Waiting to go in \u00b7 Enter keeps it \u00b7 Esc drops it"
        : `${kind === "+" ? "added" : kind === "-" ? "removed" : "unchanged"} line ${number ?? ""}${state}`
      + ` \u00b7 Click: mark it \u00b7 \u2318-click: one more \u00b7 Shift-click: a range \u00b7 Drag: what's marked to a terminal (\u21e7: just the code)`)
      .when(!waiting, el2 => el2.on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
        .on_click((ev, cx) => this.clickLine(r, ev, cx))
        .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); }))
      .when(waiting, el2 => el2.on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); }))
      .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim).child(number === undefined || number === null ? "" : String(number)))
      .child(div().w(6 * U).flex_none().text_color(waiting ? CYAN : kind === "+" ? (ok ? GREEN + "80" : GREEN) : kind === "-" ? (ok ? RED + "80" : RED) : t.dim)
        .child(waiting ? "\u00b7" : kind.trim()))
      .child(text);
    return this.dragFrom(el, r);
  }

  // Side by side: the removed line left, the added one right.
  pairRow(r, here, width, t) {
    const [left, right] = r.pair;
    const half = Math.max(60 * U, (width - (TREE_X + TREE_STEP * r.depth) - 8 * U) / 2);
    const marked = this.marks.has(r.id), lit = here || marked;
    const side = (line, which) => {
      const kind = line?.kind ?? " ", ok = line?.reviewed === true;
      const bg = !line ? t.canvas : kind === "+" ? (ok ? ADD_BG_OK : ADD_BG) : kind === "-" ? (ok ? DEL_BG_OK : DEL_BG) : null;
      const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
      const number = which === "left" ? line?.old : line?.new;
      return h_flex().id(`rift-${r.id}-${which}`).w(half).flex_none().gap(4 * U).items_start().overflow_hidden()
        .when(Boolean(bg) && !lit, el => el.bg(bg))
        .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim)
          .child(number === undefined || number === null ? "" : String(number)))
        .child(h_flex().flex_1().min_w(0).overflow_hidden().when(ok, el => el.opacity(DONE_TEXT))
          .children(line ? pieces(line, fg, kind === "+" ? (ok ? ADD_WORD_OK : ADD_WORD) : (ok ? DEL_WORD_OK : DEL_WORD), t).map(p =>
            div().flex_none().when(Boolean(p.bg), el => el.bg(p.bg).rounded(1))
              .text_color(p.color).child(p.text)) : []));
    };
    const land = this.landsOn(r);
    const done = l => changed(l) ? (l.reviewed === true ? ", reviewed" : l.reviewed === false ? ", not reviewed yet" : "") : "";
    const say = [left?.kind === "-" ? `removed line ${left.old}${done(left)}` : null,
      right ? `${right.kind === "+" ? "added" : "unchanged"} line ${right.new}${done(right)}` : null].filter(Boolean).join(", ")
      || "git's note: no newline at the end";
    const el = hint(h_flex().id(`rift-${r.id}`).relative().min_h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth)
      .gap(4 * U).items_start().cursor_pointer()
      .font_family(settings()?.font_family ?? "JetBrains Mono").text_size(DIFF_SIZE)
      .when(lit, el => el.bg(t.selected))
      .when(marked, el2 => el2.child(div().absolute().left(0).top(0).bottom(0).w(MARK_W).bg(AMBER)))
      .when(land === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(AMBER)))
      .when(land === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)))
      .when(land === "over", el2 => el2.bg(AMBER + "33")),
      `rift-${r.id}`, `${say} \u00b7 Click: mark it \u00b7 \u2318-click: one more \u00b7 Shift-click: a range`)
      .on_mouse_down("left", (e, cx) => this.pressRow(r, e, cx))
      .on_click((ev, cx) => this.clickLine(r, ev, cx))
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.notePointer(e); this.menu(cx); })
      .child(side(left, "left"))
      .child(side(right, "right"));
    return this.dragFrom(el, r);
  }

  // A row that is part of what's picked drags the file Rift wrote for it: the
  // message, or (with ⇧ held before the press) just the code. A terminal it
  // is dropped on types that path, which is how the chat gets it.
  dragFrom(el, r) {
    const out = this.outShown;
    if (!out?.path) return el;
    const mine = r.kind === "file"
      ? this.markedFiles().some(x => x.id === r.id) || (!this.marks.size && this.row()?.id === r.id)
      : this.marks.has(r.id) || (!this.marks.size && this.row()?.id === r.id);
    if (!mine) return el;
    const path = this.shift && out.codePath ? out.codePath : out.path;
    return el.drag_paths([path], { on: out.machine ?? null });
  }

  // ⇧ is watched on every pointer move in the window, so the rows already
  // carry the code's file by the time the press starts a drag. (⌥-drag is
  // taken: OmniWM moves the window with it.)
  watchShift(e, cx) {
    const shift = Boolean(e?.modifiers?.shift);
    if (shift !== this.shift) { this.shift = shift; cx.notify(); }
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
    const room = width - 16 * U - textW(`${riftKeyWord(this.chord)}\u2026`, size) - 10 * U;
    const rows = [[]];
    let used = 0, left = 0;
    for (const [k, what] of items) {
      const w = textW(riftKeyWord(k), size) + 4 * U + textW(what, size) + 10 * U;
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
        .child(`${riftKeyWord(this.chord)}\u2026`))
      .child(v_flex().flex_1().min_w(0)
        .children(rows.map((row, k) => h_flex().id(`rift-which-${k}`).h(WHICH_ROW).flex_none().gap(10 * U).items_center()
          .overflow_hidden()
          .children(row.map(([key, what]) => h_flex().flex_none().gap(4 * U).items_center()
            .child(div().text_size(size).font_semibold().text_color(AMBER).child(riftKeyWord(key)))
            .child(div().text_size(size).text_color(t.muted).child(what)))))))
      .when(left > 0, el => el.child(div().flex_none().text_size(size).text_color(t.dim).child(`+${left}`)));
  }

  // The bottom line: what's marked, else what went wrong (a click opens it
  // whole), else where the diff shown comes from.
  footer(t) {
    // A line being typed (find, filter or search) takes the footer.
    if (this.typing) {
      const label = this.typing.kind === "filter" ? "Filter" : this.typing.kind === "search" ? "Search"
        : this.typing.back ? "Find \u2191" : "Find";
      // A search says how many places have what's typed, as you type: a
      // count, red when it's none (the words are on the hint bar).
      let typed = "";
      try { typed = this.typing.state.value().trim(); } catch (_) { typed = ""; }
      const f = this.typing.kind === "search" && this.searchFound?.text === typed ? this.searchFound : null;
      return h_flex().id("rift-foot").h(FOOT_H).flex_none().px(8 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
        .child(div().flex_none().text_size(10.5 * U).text_color(AMBER).child(label))
        .child(div().id("rift-line").flex_1().min_w(0).h(16 * U).px(4 * U).flex().items_center().rounded(2)
          .border(1).border_color(AMBER).bg(t.background ?? t.chrome).cursor_text()
          .on_mouse_down("left", stop)
          .child(Input.new(this.typing.state).h_full().text_size(10.5 * U).text_color(t.foreground)))
        .when(Boolean(f), el => el.child(hint(div().id("rift-found-n").flex_none().px(3 * U).rounded(2)
          .bg((f.n ? CYAN : RED) + "33").text_size(9.5 * U).text_color(f.n ? CYAN : RED)
          .child(f.n ? `${f.n}${f.more ? "+" : ""}` : "0"), "rift-found-n",
          f.n ? `${count(f.n, "place")}${f.more ? " (the first 1,000)" : ""} with \u201c${f.text}\u201d` : `No line the changes add has \u201c${f.text}\u201d`)));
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
    // The clipboard on its way in: what letting go does.
    else if (this.clip?.over) {
      const land = this.clip.land ?? { where: "list" };
      text = land.where === "above" ? "Let go: the clipboard goes above this line (it waits)"
        : land.where === "below" ? "Let go: the clipboard goes below this line (it waits)"
        : "Let go: the clipboard as a change, a message or file:line places";
      color = AMBER;
      said = text;
    }
    // Something waiting to go in comes before a passing notice: it is what
    // you have to decide on.
    else if (this.pending || this.change) {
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
      const n = this.rows.filter(r => this.found(r)).length;
      text = `find \u201c${this.find.text}\u201d: ${count(n, "match", "matches")} \u00b7 n N`;
      color = AMBER;
      said = `${text}${this.escWill() === "find" ? " \u00b7 Esc stops finding" : ""}`;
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

  // A menu at the pointer (RiftMenu), kept off the hint bar: it opens above
  // Rift's bottom edge, and scrolls when it's taller than the room there.
  openMenu(props2, width) {
    const m = menuAt(riftMenuHeight(riftMenuItems(props2)), this.pointer, this.bottom);
    openOverlay({ mod: "ram", kind: "popup", width, height: m.height, ...(m.at ? { at: m.at } : {}), props: { ...props2, ...m.props } });
  }
  // The right-click menu: what it offers depends on what is picked, and its
  // answer comes back through RIFT_DO.
  menu(cx) {
    cx?.stop_propagation?.();
    const p = this.picks(), lines = this.onLines() ? this.lineTargets().flatMap(g => g.lines) : [];
    const files = this.onLines() ? [] : this.reviewFiles();
    const src = this.source().kind;
    const props2 = { role: "rift-menu", picked: p.kind, lines: p.kind === "lines" ? p.lines.length : 0,
      files: p.kind === "files" ? p.files.length : 0, open: this.opened.size > 0, waiting: Boolean(this.pending || this.change),
      bad: Boolean(this.change ? !this.change.lands : this.pending?.lost),
      undos: this.undos.length, marked: this.marks.size, spot: this.row()?.kind === "spot",
      fileOpen: this.row()?.kind === "file" && this.opened.has(this.row().id),
      places: Boolean(this.spots), source: src,
      review: src !== "show" && (lines.length > 0 || files.length > 0),
      reviewed: lines.length ? lines.every(l => l.reviewed === true) : files.length > 0 && files.every(x => x.f.todo === false),
      away: src !== "show" && (lines.length ? lines.some(l => l.reviewed !== true) : files.some(x => x.f.todo !== false)) };
    this.openMenu(props2, 270);
  }
  // The top row's find button: find, filter and search.
  findMenu(cx) {
    cx?.stop_propagation?.();
    const props2 = { role: "rift-menu", finding: true, find: Boolean(this.find?.text), filter: this.filter || "",
      search: this.spots?.search ?? "" };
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
    const next = this.keyboard() || this.typing ? { badge: this.typing ? ({ filter: "FILTER", search: "SEARCH" }[this.typing.kind] ?? "FIND")
      : this.chord ? `${riftKeyWord(this.chord)}\u2026`
      : this.visual ? (this.visual.mode === "unset" ? "UNMARK" : "VISUAL") : "RIFT",
      keys: riftBarKeys({ chord: this.chord, visual: this.visual?.mode, open: this.opened.size > 0,
        waiting: Boolean(this.pending || this.change), files: Boolean(this.change),
        marked: this.marks.size > 0, places: Boolean(this.spots), show: this.source().kind === "show",
        typing: this.typing?.kind ?? null }) } : null;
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
// EL with TEXT in it, the runs of RANGES (from OFFSET in the whole path)
// lit amber: what f's filter matched.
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
    .when(on, x => x.text_color(AMBER)).child(s)));
}

// A line's pieces, with their colors: what each piece is (a keyword, a
// string) in the theme's colors, and a brighter wash on the words that
// changed.
function pieces(line, fg, wordBg, t) {
  const classes = CLASS(t);
  const parts = line.parts?.length ? line.parts : [{ text: line.text ?? "", class: null, word: false }];
  return parts.map(p => ({
    text: p.text === "" ? " " : p.text,
    color: p.class && classes[p.class] ? classes[p.class] : fg,
    bg: p.word ? wordBg : null,
  }));
}

// Side by side: each run of removed lines beside the added ones that replace
// it, and unchanged lines on both sides.
export function sideBySide(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.kind === " ") { out.push([line, line]); i++; continue; }
    if (line.kind === "\\") { out.push([line, null]); i++; continue; }
    const removed = [];
    while (i < lines.length && lines[i].kind === "-") removed.push(lines[i++]);
    const added = [];
    while (i < lines.length && lines[i].kind === "+") added.push(lines[i++]);
    if (!removed.length && !added.length) { i++; continue; }
    for (let k = 0; k < Math.max(removed.length, added.length); k++) out.push([removed[k] ?? null, added[k] ?? null]);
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
  close() { if (!this.answered) { this.answered = true; setShared(RIFT_DO, { at: Date.now(), action: "no", arg: null }); } }
  key(e, cx) {
    const k = e.key, ch = e.key_char;
    if (k === "enter" || ch === "y") this.answer(true);
    else if (k === "escape" || ch === "n") this.answer(false);
    else return;
    cx.stop_propagation();
  }
  render() {
    const t = theme(), p = props() ?? {}, items = p.items ?? [];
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
        .child(v_flex().id("rift-ask-items").flex_1().min_h(0).overflow_y_scrollbar().gap(1 * U)
          .children(items.map((n, i) => div().id(`rift-ask-item-${i}`).flex_none().min_w(0).truncate().text_size(11 * U)
            .font_family(settings()?.font_family ?? "JetBrains Mono").text_color(t.muted).child(n)))
          .when(p.more > 0, el => el.child(div().flex_none().text_size(11 * U).text_color(t.dim).child(`+${p.more} more`))))
        .child(h_flex().flex_none().gap(8 * U).items_center()
          .child(button("rift-ask-yes", "Throw away", "y", true))
          .child(button("rift-ask-no", "Keep it", "n", false))))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "throw it away"], ["n", "keep it"], ["Esc", "keep it"]])));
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
  key(e, cx) {
    const k = e.key, ks = e.keystroke ?? k;
    if (k === "escape" || k === "q") this.leave();
    else if (ks === "y" || ks === "cmd-c" || ks === "ctrl-insert") this.copy(cx);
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
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "copy"], ["Esc", "close"]])));
  }
}

// ---------------------------------------------------------------- the right-click menu

// What the menu offers for props P (Rift.menu()): what to copy, where to
// paste, review or throw away, and what to do with a change that's waiting;
// as Files' menu does, only what applies to what was right-clicked (a line,
// a file, a place, the list), with what can't be done just now dimmed. The
// top row's find button opens the same menu with P.finding (find, filter,
// search); its link button with P.links (the spaces Rift shows beside this
// one: a tick each, and a pick doesn't close the menu). Each item is { id,
// label, icon, key, keys (what picks it in the menu: one key, one item),
// line, off, tip (the hint bar's words, when the label isn't all of it) }.
export function riftMenuItems(p) {
  const it = (id, label, name, key, keys, more = {}) => ({ id, label,
    icon: name.includes("/") ? name : `mods/ram/icons/${name}.svg`, key, keys, ...more });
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
    it("keep", "Keep it", "frame/settings/check.svg", "\u23ce", [], { off: Boolean(p.bad), tip: "Keep it: the change goes in" }),
    it("drop", "Drop it", "mods/pane/close.svg", "Esc", [], { tip: "Drop it: nothing changes" }),
    it("undo", "Undo the last change", "frame/settings/refresh.svg", "u", ["u"], { line: true, off: !p.undos }),
  ];
  if (p.finding) return [
    it("find", "Find\u2026", "search", "/", ["/"], { tip: "Find a file, a line, a place or a note on screen (smart case); n N the next" }),
    it("filter", "Filter the files\u2026", "eye", "f", ["f"], { tip: "Only the changed files whose path has your letters, in order (fuzzy)" }),
    it("search", "Search the lines the changes add\u2026", "search", "S", ["S"],
      { tip: "The lines the changes add that have your text (smart case), as places" }),
    ...(p.find ? [it("nofind", "Stop finding", "mods/pane/close.svg", "Esc", [], { line: true })] : []),
    ...(p.filter ? [it("nofilter", `Clear the filter \u201c${p.filter}\u201d`, "mods/pane/close.svg", "Esc", [], { line: !p.find })] : []),
    ...(p.search ? [it("noplaces", `Clear the search \u201c${p.search}\u201d`, "mods/pane/close.svg", "Esc", [], { line: !p.find && !p.filter })] : []),
  ];
  const lines = p.picked === "lines", files = p.picked === "files", show = p.source === "show";
  const paste = `${MENU_ICONS}paste.svg`;
  const items = [];
  if (lines) items.push(
    it("code", "Copy the code", `${MENU_ICONS}copy.svg`, "y", ["y", "cmd-c"]),
    it("json", "Copy the JSON", "file-code", "c j", [], { tip: "Copy the JSON: the lines, where they are, and room for an answer" }),
    it("msgpath", "Copy the JSON's path", "link", "c m", [], { tip: "Copy the path of a file holding the JSON (a drag types it)" }),
    it("codepath", "Copy the code's path", "link", "c y", [], { tip: "Copy the path of a file holding just the code (a \u21e7-drag types it)" }),
    it("path", "Copy the file's path", "link", "c c", ["c"]),
    it("dir", "Copy its folder's path", "link", "c d", []),
    it("name", "Copy its name", "link", "c f", []),
    // p and \u2318V paste as they do in the panel: over the marked lines when
    // there are some, else below the line.
    it("below", "Paste below this line", paste, p.marked ? "" : "p", p.marked ? [] : ["p", "cmd-v"], { line: true }),
    it("above", "Paste above this line", paste, "P", ["P"]),
    it("over", p.marked > 1 ? `Paste over the ${p.marked} marked lines` : p.marked ? "Paste over the marked line" : "Paste over this line",
      paste, p.marked ? "p" : "", p.marked ? ["p", "cmd-v"] : [],
      { tip: "Paste over them: each run of marked lines gets its own copy, waiting for Enter" }));
  else if (files) items.push(
    ...(p.files === 1 ? [it("diff", p.fileOpen ? "Close its diff" : "Open its diff", "external", "l", ["l"])] : []),
    it("json", "Copy the JSON", "file-code", "c j", [], { line: p.files === 1, tip: "Copy the JSON: its change as a diff" }),
    it("msgpath", "Copy the JSON's path", "link", "c m", []),
    it("path", p.files > 1 ? "Copy the first file's path" : "Copy the file's path", "link", "c c", ["c"]),
    it("dir", p.files > 1 ? "Copy the first file's folder's path" : "Copy its folder's path", "link", "c d", []),
    it("name", p.files > 1 ? "Copy the first file's name" : "Copy its name", "link", "c f", []),
    it("paste", "Paste a change", paste, "p", ["p", "cmd-v"], { line: true, tip: "Paste a change: a diff, a message, or file:line places" }));
  else if (p.spot) items.push(
    it("place", "Show its lines", "external", "l", ["l"]),
    it("path", "Copy the file's path", "link", "c c", ["c"]),
    it("dir", "Copy its folder's path", "link", "c d", []),
    it("name", "Copy its name", "link", "c f", []));
  else items.push(it("paste", "Paste a change (a diff, a message, file:line places)", paste, "p", ["p", "cmd-v"]));
  if (p.places) items.push(it("noplaces", "Put the places away", "mods/pane/close.svg", "Esc", [], { line: !p.spot }));
  if (!show && p.review) items.push(
    it("review", p.reviewed ? "Take the review back" : "Mark reviewed", "frame/settings/check.svg", "m", ["m"], { line: true,
      tip: p.reviewed ? "Take the review back: unstage it" : "Mark it reviewed: it's staged in git (lazygit shows it there too)" }),
    it("discard", "Throw away what isn't reviewed\u2026", "trash", "d", ["d"], { off: !p.away,
      tip: p.away ? "Throw away what isn't reviewed, after asking: reviewed lines stay" : "It's all reviewed: nothing to throw away" }));
  items.push(
    it("base", `Compare: ${p.source === "diff" ? "todo" : p.source === "todo" ? "show" : "diff"}`, "frame/settings/refresh.svg", "b", ["b"], {
      line: true, tip: p.source === "diff" ? "todo: only what isn't reviewed (staged) yet"
        : p.source === "todo" ? "show: the last commit's own change (H older, L newer)" : "diff: everything not committed yet" }),
    ...(show ? [it("older", "An older commit", "external", "H", ["H"]), it("newer", "A newer commit", "external", "L", ["L"])] : []),
    it("links", "Spaces shown here\u2026", "link", "@", ["@"], { tip: "The spaces Rift shows beside this one: tick them" }),
    it("undo", "Undo the last thing Rift did", "frame/settings/refresh.svg", "u", ["u"], { off: !p.undos,
      tip: "Undo the last thing Rift did: a change, a review or a throw-away" }));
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

// Code copied out of a chat comes with the chat's own left margin on it.
// Every line gives up the spaces they all share, so it lines up where it
// lands instead of drifting right.
export function dedent(lines) {
  const used = lines.filter(l => l.trim());
  if (!used.length) return lines;
  const least = Math.min(...used.map(l => l.match(/^[ \t]*/)[0].length));
  return least ? lines.map(l => (l.trim() ? l.slice(least) : l.trimEnd())) : lines;
}
