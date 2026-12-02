// RAM's Rift: what changed in your code, in the SP view's side column (the
// switch at its top flips Stack | Rift, and so does ctrl-b d). It replaces
// the main stick's old diff view, and will replace hunk once it's good.
//
// It draws nothing itself from git: the `rift` program reads the
// repositories and answers in JSON (one scan for every space, one diff for
// the file you open), says what each piece of a line is (a keyword, a
// string, a comment) and marks the words that changed. So the colors here
// are the layout's own, and the hard parts are tested without a window.
//   Keys (once the column has the keyboard: a click in Rift, ctrl-b d or
//   ctrl-b h): j k move, h l close and open a file's diff, Enter opens,
//   Space marks a line, v marks as you move, ^a all, w wraps long lines,
//   | side by side, R reads again, Esc takes one thing off at a time and
//   then gives the keyboard back, q always does, ~ lists every key.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { exec, home, theme, settings, shared, setShared, panes, spaces, window, props, openOverlay,
  closeOverlay, run, focused, terminals, agents } from "herdr";
import { AMBER, CYAN, GREEN, RED, ROM, U, ADDR, textW, hint, hintLine, stop } from "./ui.js";
import { riftSpell, riftEntry, riftChordKeys, riftKeyWord, riftBarKeys, RIFT_CHORDS, RIFT_KEYS } from "./riftkeys.js";
import { openKeys } from "./keys.js";
import { matcher } from "./fileops.js";

// Shared: whether each view shows Rift, what the hint bar says while Rift
// has the keyboard, how it draws (wrapped, side by side) and what a menu or
// window picked.
export const RIFT_ON = "ram.rift.on", RIFT_BAR = "ram.rift.bar", RIFT_WRAP = "ram.rift.wrap",
  RIFT_SPLIT = "ram.rift.split", RIFT_DO = "ram.rift.do", RIFT_OPEN = "ram.rift.open", RIFT_SOURCE = "ram.rift.source";
// What Rift compares, in order (b goes round them): everything since the
// last commit, since you last looked (marked reviewed; H and L step back and
// forth through the rounds of review), or one commit's own change (HEAD~n,
// H and L step through the commits).
const SOURCES = ["worktree", "seen", "commit"];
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
// How long a scan may take (a huge change on a slow machine), and how often
// another machine's folders are read again.
const SCAN_MS = 60000, REMOTE_MS = 5000;
// The most that goes out in one file (a few hundred lines of code, or a
// file's diff), and how many of Rift's own changes u can put back.
const MAX_OUT = 512 * 1024, UNDOS = 20;
// Lines shown above and below a place's own, so it is read in its context.
const SHOW_AROUND = 6;
// How long a terminal's copy takes to reach the clipboard (the live probe
// read it back exactly at 60 ms).
const COPY_MS = 80;
// What each copy says it copied.
const COPIED = { code: "the code", json: "the JSON", msgpath: "the message's path",
  codepath: "the code's path", path: "the path", dir: "the folder", name: "the name" };

// GitHub's dark high-contrast red and green, on this theme's near-black: the
// line's own wash, and a brighter one for the words that changed.
const ADD_BG = "#0d2e18", ADD_WORD = "#1d6f36", ADD_FG = "#d6ffe0";
const DEL_BG = "#3a1016", DEL_WORD = "#8b1e2b", DEL_FG = "#ffd7dc";
// What each piece of a line is, in the theme's colors (the file preview's).
const MENU_ICONS = "mods/ram-menu/";
const CLASS = t => ({ keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4,
  type: t.ansi3, number: t.ansi1, constant: t.ansi6 });
// A file's letter, as GIT and the main stick color them.
const LETTER = { A: GREEN, D: RED, U: RED, R: CYAN, M: AMBER };

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const minus = n => `\u2212${n}`;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const lastLine = s => String(s ?? "").trim().split("\n").pop() ?? "";
const baseName = p => String(p ?? "").replace(/\/+$/, "").split("/").pop() ?? "";

export class Rift {
  // VIEW: the side column's copy (its size, its gitInfo, its keyboard and
  // its drags). H: main.js's level().
  constructor(view, h) {
    this.view = view;
    this.level = h.level;
    this.roots = [];          // what `rift scan` said, per folder
    this.spaces = [];         // those folders grouped by space, for the tree
    this.open = null;         // { space, root, path, machine } whose diff is shown
    this.diff = null;         // what `rift diff` said about it
    this.rows = [];           // every row drawn, in order
    this.top = 0;             // the first row shown
    this.fits = 10;
    this.at = 0;              // the row the keyboard is on
    this.marks = new Set();   // row ids: lines of the open diff, and files
    this.visual = null;       // { from, mode } while v or V is on
    this.fold = new Set();    // spaces folded shut
    this.chord = null;        // the first key of a two-key command
    this.wheel = 0;
    this.shown = false;
    this.loading = false;
    this.loadedAt = 0;
    this.seq = 0;
    this.diffSeq = 0;
    this.error = null;        // what went wrong, for the line at the bottom
    this.note = null;         // a short notice, with a time it goes
    this.bins = {};           // where the rift program is, per machine
    this.missing = new Set(); // machines without it
    this.lastReq = Number(shared(RIFT_DO)?.at) || 0;
    this.pending = null;      // code waiting to go in: { path, mode, at, lines }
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
    this.alt = false;         // ⌥ held: a drag carries the code, not the JSON
    this.want = null;         // a reload asked for while one was running
    this.room = 200;          // the list's height, for keeping the cursor on screen
    this.width = 390;
    this.highs = new Map();   // each terminal's highlight, as it was at the last release
    this.outside = false;     // the button went down outside Rift (in a terminal, say)
    this.chat = null;         // a terminal's text being dragged in: { terminal, rows, from, n, over, x, y, land }
    this.srcSeen = null;      // the source the list was last read for
    this.who = new Map();     // "root\0path" -> who made the change as it shows now: { names, at }
    this.last = new Map();    // "root\0path" -> what the last read said about it, to see what's new
    this.working = new Map(); // space -> agent name -> when it was last seen working there
    this.mine = new Map();    // "root\0path" -> { from, at }: changes Rift itself just made
    this.asking = null;       // a question waiting for its answer (a change about to be thrown away)
    this.typing = null;       // the line being typed in the footer: { kind: "find" | "filter", state, back, origin }
    this.find = null;         // what / or ? looks for: { text, back }
    this.filter = "";         // f: only the files whose path has this
    this.moving = null;       // the waiting code dragged to another line: { over, land }
    this.loadFrom = 0;        // when the scan the list shows was started
    this.outId = null;        // the pick the drag files were last worked out for
    this.outShown = null;     // those files, when they are the pick's as it is now
  }

  // What Rift compares now: { kind, back } (back: how many commits before
  // HEAD, for a commit's own change).
  source() {
    const s = shared(RIFT_SOURCE);
    const kind = SOURCES.includes(s?.kind) ? s.kind : "worktree";
    return { kind, back: kind === "worktree" ? 0 : Math.max(0, Number(s?.back) || 0) };
  }
  sourceArgs(src = this.source()) {
    return src.kind === "seen" ? ["--source", "seen", ...(src.back ? ["--back", String(src.back)] : [])]
      : src.kind === "commit" ? ["--source", "commit", "--rev", src.back ? `HEAD~${src.back}` : "HEAD"] : [];
  }
  // The source a root was read with (every root is read with the same one).
  srcArgsOf(r) { return this.sourceArgs(r?.src ?? this.source()); }
  setSource(next, cx) {
    if (this.held(cx)) return false;
    setShared(RIFT_SOURCE, next);
    this.close(cx);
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

  // Every folder a space has a terminal in, grouped by space: the same
  // folders GIT and the main stick use (git.js folders()), so Rift covers a
  // space whose tabs are in different projects.
  places() {
    const git = this.view.gitInfo, ps = panes();
    return spaces().map((s, i) => ({
      s,
      i: i + 1,
      machine: s.machine ?? null,
      folders: (git ? git.folders(s, ps) : [s.folder].filter(Boolean)).filter(Boolean),
    })).filter(x => x.folders.length);
  }

  // One scan per machine (its folders in one run), then grouped by space.
  load(cx, why = "") {
    if (this.loading) { this.want = why || "again"; return; }
    const places = this.places();
    const seq = ++this.seq;
    const src = this.source();
    const started = Date.now();
    this.srcSeen = JSON.stringify(src);
    this.loading = true;
    cx.spawn(async cx => {
      const byMachine = new Map();
      for (const p of places) {
        const key = p.machine ?? "";
        if (!byMachine.has(key)) byMachine.set(key, { machine: p.machine, folders: new Set() });
        for (const f of p.folders) byMachine.get(key).folders.add(f);
      }
      const found = new Map();   // "machine\0folder as Herdr spells it" -> what the scan said
      for (const { machine, folders } of byMachine.values()) {
        const list = [...folders];
        const args = ["scan", ...this.sourceArgs(src)];
        for (const f of list) args.push("--root", f);
        const out = await this.ask(machine, args, cx);
        if (seq !== this.seq) return;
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
            add: 0, del: 0, error: this.error ?? { code: "exec", message: "rift said nothing" } });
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

  // The open file's diff.
  loadDiff(cx) {
    const open = this.open;
    if (!open) { this.diff = null; return; }
    const seq = ++this.diffSeq;
    cx.spawn(async cx => {
      // A place is the file as it is now, around its lines; a changed file
      // is its diff.
      const args = open.show
        ? ["show", "--root", open.root, "--path", open.path, "--lines", `${open.show[0]}-${open.show[1]}`, "--context", String(SHOW_AROUND)]
        : ["diff", "--root", open.root, "--path", open.path];
      if (!open.show) args.push(...(open.src ?? []));
      const out = await this.ask(open.machine, args, cx);
      if (seq !== this.diffSeq || this.open !== open) return;
      const prev = this.diff;
      this.diff = out;
      // Read again with other lines in it (an agent's edit, an undo): the
      // marks were rows of the old diff, so they go rather than land on
      // other code; the code waiting to go in follows its lines.
      if (prev && out && prev.patch !== out.patch) {
        this.marks = new Set([...this.marks].filter(id => id.startsWith("rf:")));
        this.visual = null;
      }
      if (out) this.findPending();
      if (out && open.show && !open.marked) this.markSpot(open, out, cx);
      // Its own diff comes with it, so sending that file's change on needs
      // no second look.
      if (out?.patch) this.patches[`${open.root}\u0000${open.path}`] = out.patch;
      if (out) this.error = null;
      cx.notify();
    });
  }

  // Every 250 ms, from the side column's timer: a reload when git saw a
  // change here, another machine's folders every few seconds.
  tick(cx) {
    this.watchWho();
    if (!this.shown) return;
    const now = Date.now();
    if (this.note && now > this.note.until) { this.note = null; cx.notify(); }
    const mark = this.gitMark();
    if (mark !== this.gitSeen) {
      this.gitSeen = mark;
      if (this.loadedAt) { this.load(cx, "git"); this.loadDiff(cx); }
    } else if (!this.loading && this.roots.some(r => r.machine) && window()?.active && now - this.loadedAt > REMOTE_MS) {
      this.load(cx, "remote");
    }
  }

  // What RAM's own git watch knows, as one string: when it changes, the
  // repositories changed, so Rift reads again. It costs nothing, and it is
  // the same signal GIT and the main stick follow.
  gitMark() {
    const git = this.view.gitInfo;
    if (!git) return "";
    const parts = [];
    for (const p of this.places()) {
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
    this.seq++;
    this.diffSeq++;
    this.loading = false;
    this.dropBar();
  }

  // ---------------------------------------------------------------- rows

  // Every row in order, so the keyboard, the mouse and the drawing all read
  // the same list: each space, its folders' files, and under the file whose
  // diff is open, that diff's own rows.
  build() {
    const rows = [];
    // A change waiting to go in comes first: it is what you are deciding on.
    // Then the places a message or a reply pointed at.
    if (this.change) this.changeRows(rows);
    if (this.spots) this.spotRows(rows);
    for (const p of this.spaces) {
      const add = p.roots.reduce((n, r) => n + (r.add ?? 0), 0);
      const del = p.roots.reduce((n, r) => n + (r.del ?? 0), 0);
      const files = p.roots.reduce((n, r) => n + (r.files?.length ?? 0), 0);
      rows.push({ kind: "space", id: `rs:${p.s.id}`, h: SPACE_ROW, p, add, del, files });
      if (this.fold.has(p.s.id)) continue;
      // A space's repositories; the folders of it that aren't one are a
      // single line, since changes get into those through Rift itself.
      const repos = p.roots.filter(r => r.repo);
      const many = repos.length > 1;
      for (const r of p.roots) {
        if (r.error) {
          rows.push({ kind: "note", id: `re:${p.s.id}:${r.root}`, h: NOTE_ROW, depth: 1, p,
            text: `${baseName(r.root)}: ${r.error.message}`, bad: true });
          continue;
        }
        if (!r.repo) continue;
        if (many) rows.push({ kind: "repo", id: `rr:${p.s.id}:${r.root}`, h: NOTE_ROW, depth: 1, r, p });
        const depth = many ? 2 : 1;
        // A commit says which one it is.
        if (r.commit) rows.push({ kind: "note", id: `rk:${p.s.id}:${r.root}`, h: NOTE_ROW, depth, p,
          text: `${r.commit.short} ${r.commit.subject} \u00b7 ${r.commit.author}` });
        // Further back than this repository's reviews go: since its first.
        const want = r.src?.kind === "seen" ? r.src.back : 0;
        if (want && typeof r.back === "number" && r.back < want) rows.push({ kind: "note", id: `rb:${p.s.id}:${r.root}`, h: NOTE_ROW,
          depth, p, text: r.rounds ? `Since its first review: it has ${count(r.rounds, "round")}` : "Not reviewed yet: since the last commit" });
        const fm = this.filter ? matcher(this.filter) : null;
        for (const f of (r.files ?? []).filter(x => !fm || fm(x.path))) {
          const open = this.isOpen(p, r, f);
          rows.push({ kind: "file", id: `rf:${p.s.id}\u0000${r.root}\u0000${f.path}`, h: FILE_ROW, depth, p, r, f, open });
          if (open) this.diffRows(rows, depth + 1);
        }
        if (this.filter && (r.files ?? []).length && !(r.files ?? []).some(x => fm(x.path))) rows.push({ kind: "note",
          id: `rq0:${p.s.id}:${r.root}`, h: NOTE_ROW, depth, p, text: `No changed file here has \u201c${this.filter}\u201d` });
        if (!(r.files ?? []).length && !many) rows.push({ kind: "note", id: `rc:${p.s.id}:${r.root}`, h: NOTE_ROW,
          depth: 1, p, text: r.source?.kind === "seen" ? (r.seen ? "Nothing changed since you last looked" : "Nothing changed here")
            : r.source?.kind === "commit" ? "Nothing in this commit" : "Nothing changed here" });
      }
      if (!repos.length && !p.roots.some(r => r.error)) rows.push({ kind: "note", id: `rp:${p.s.id}`, h: NOTE_ROW,
        depth: 1, p, text: "Not a repository: changes come in through Rift" });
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
  saidRows(rows, id, text, depth, bad = false) {
    if (!text) return;
    const chars = Math.max(16, Math.floor((this.view.size.width - TREE_X - TREE_STEP * depth - 18 * U) / (6.1 * U)));
    for (const [k, line] of wrapWords(String(text), chars).entries()) {
      rows.push({ kind: "note", id: `${id}:${k}`, h: NOTE_ROW, depth, text: line, said: !bad, bad, first: k === 0 });
    }
  }

  // Places to look at: what a review's notes point at, or the file:line
  // places a reply names. A row each; the open one's lines come right under
  // it, the place's own lines marked, with its note under them.
  spotRows(rows) {
    const s = this.spots;
    rows.push({ kind: "spothead", id: "rq:head", h: FILE_ROW, s });
    for (const [i, q] of s.items.entries()) {
      const open = this.open?.spot === i;
      rows.push({ kind: "spot", id: `rq:${i}`, h: FILE_ROW, depth: 1, q, i, open,
        r: { root: q.root, top: q.top ?? q.root, machine: q.machine ?? null, repo: null }, f: { path: q.path } });
      if (!open) continue;
      if (q.state === "changed") this.saidRows(rows, `rqw:${i}`, "The code here changed since the message was made: these are the lines it named", 2, true);
      if (q.state === "twice") this.saidRows(rows, `rqw:${i}`, "That code is in the file twice now: these are the lines the message named", 2, true);
      // A place that wasn't found shows its note before the lines.
      if (!q.at) this.saidRows(rows, `rqn:${i}`, q.note, 2);
      this.diffRows(rows, 2);
    }
  }

  // Code waiting to go in, where it would land.
  pendRows(rows, depth) {
    const p = this.pending;
    rows.push({ kind: "pendhead", id: "rk:head", h: FILE_ROW, depth, p });
    p.lines.forEach((text, i) => rows.push({ kind: "pline", id: `rk:${i}`, h: DIFF_ROW, depth,
      line: { kind: "+", old: null, new: null, text, parts: [{ text, class: null, word: false }] } }));
  }

  isOpen(p, r, f) {
    const o = this.open;
    return Boolean(o && o.space === p.s.id && o.root === r.root && o.path === f.path);
  }

  // The open diff's rows: its hunks, each hunk's header and lines, and a
  // line when it was cut short or has nothing to show.
  diffRows(rows, depth) {
    const d = this.diff;
    if (!d) {
      rows.push({ kind: "note", id: "rd:loading", h: NOTE_ROW, depth, text: "Reading the diff\u2026" });
      return;
    }
    // The code waiting to go in, on this diff's lines. When those lines
    // aren't in it any more it shows at the top, to be seen and dropped.
    const o = this.open, p = this.pending;
    const mine = p && o && p.root === o.root && p.path === o.path ? p : null;
    if (mine?.lost) this.pendRows(rows, depth);
    if (d.file?.binary || (d.binary && !d.hunks.length)) {
      rows.push({ kind: "note", id: "rd:binary", h: NOTE_ROW, depth, text: "A binary file: nothing to show" });
      return;
    }
    if (!d.hunks.length) {
      rows.push({ kind: "note", id: "rd:empty", h: NOTE_ROW, depth,
        text: this.open?.show ? "An empty file" : d.file?.status === "R" ? "Moved, with no change inside" : "No change inside" });
      return;
    }
    // A diff too long to send whole says so at the top, where it's seen,
    // not under four thousand rows.
    if (d.truncated) rows.push({ kind: "note", id: "rd:cut", h: NOTE_ROW, depth,
      text: "Only the first part of this diff: it's very long" });
    const show = Boolean(this.open?.show);
    const split = this.split() && !show;
    const q = show ? this.spots?.items[this.open.spot] : null;
    // Whether the waiting code goes beside LINE (a line of the new file).
    const here = line => Boolean(mine && !mine.lost && line && line.kind !== "-" && line.new === mine.at);
    for (const [hi, h] of d.hunks.entries()) {
      rows.push({ kind: "hunk", id: `rh:${hi}`, h: DIFF_ROW, depth, hunk: h, show, total: d.lines ?? null, hi });
      if (split) {
        // Side by side, it goes under (or over) the pair whose new side is
        // its line, the width of both.
        for (const [li, pair] of sideBySide(h.lines).entries()) {
          const on = here(pair[1]);
          if (on && mine.mode === "above") this.pendRows(rows, depth);
          rows.push({ kind: "pair", id: `rp:${hi}:${li}`, h: DIFF_ROW, depth, hi, pair });
          if (on && mine.mode !== "above") this.pendRows(rows, depth);
        }
      } else {
        for (const [li, line] of h.lines.entries()) {
          const on = here(line);
          if (on && mine.mode === "above") this.pendRows(rows, depth);
          rows.push({ kind: "line", id: `rl:${hi}:${li}`, h: DIFF_ROW, depth, hi, li, line });
          if (on && mine.mode !== "above") this.pendRows(rows, depth);
          // A place's note goes under its last line, as a review's would.
          if (q?.at && q.note && line.new === q.at[1]) this.saidRows(rows, `rqn:${this.open.spot}`, q.note, depth);
        }
      }
    }
  }

  // ---------------------------------------------------------------- what's picked

  // Whether Rift has the keyboard (the column does, and this is what it shows).
  keyboard() { return Boolean(this.view.kbOn?.()); }
  // The row the keyboard is on.
  row() { return this.rows[clamp(this.at, 0, Math.max(0, this.rows.length - 1))] ?? null; }
  // Marked lines of the open diff, in order, as the list drew them.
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

  // A click or Enter on a file: its diff opens under it, or closes.
  openFile(p, r, f, cx) {
    if (this.held(cx)) return;
    if (this.isOpen(p, r, f)) { this.close(cx); return; }
    this.open = { space: p.s.id, root: r.root, path: f.path, machine: r.machine ?? null, src: this.srcArgsOf(r) };
    this.diff = null;
    this.marks = new Set([...this.marks].filter(id => id.startsWith("rf:")));
    this.loadDiff(cx);
    setShared(RIFT_OPEN, { root: r.root, path: f.path, at: Date.now() });
    cx.notify();
  }
  // Places to look at, from a message's places or a reply's file:line
  // ones. The first that can be shown opens.
  showSpots(what, items, cx) {
    this.pending = null;
    this.change = null;
    this.close(cx);
    this.spots = { what, items };
    this.marks = new Set();
    this.at = 0;
    this.top = 0;
    this.atId = "rq:head";
    const first = items.findIndex(q => q.state !== "missing");
    if (first >= 0) this.openSpot(first, cx);
    else cx.notify();
  }
  // Place I's lines, under its row (again: closes them).
  openSpot(i, cx) {
    const q = this.spots?.items[i];
    if (!q) return;
    if (this.held(cx)) return;
    if (this.open?.spot === i) { this.close(cx); return; }
    if (q.state === "missing") { this.say(`${q.path} isn't in ${baseName(q.root)}`, cx); return; }
    const [a, b] = q.at ?? q.lines;
    this.open = { spot: i, root: q.root, path: q.path, machine: q.machine ?? null, show: [a, b], marked: false };
    this.diff = null;
    this.marks = new Set();
    this.loadDiff(cx);
    this.build();
    const k = this.rows.findIndex(r => r.id === `rq:${i}`);
    if (k >= 0) { this.at = k; this.atId = this.rows[k].id; this.scrollTo(k); }
    cx.notify();
  }
  // Once a place's lines are read: its own lines marked, and the keyboard
  // on the first of them, so y, c j and a drag take them straight away.
  markSpot(open, out, cx) {
    open.marked = true;
    const [a, b] = open.show;
    const ids = [];
    for (const [hi, h] of (out.hunks ?? []).entries()) {
      for (const [li, l] of h.lines.entries()) if (l.new >= a && l.new <= b) ids.push(`rl:${hi}:${li}`);
    }
    this.marks = new Set(ids);
    this.build();
    const k = this.rows.findIndex(r => r.id === ids[0]);
    if (k >= 0) { this.at = k; this.atId = ids[0]; this.scrollTo(Math.min(this.rows.length - 1, k + (b - a) + 1)); this.scrollTo(k); }
    cx.notify();
  }

  // Open the diff of ROOT/PATH as soon as Rift knows about it: a click on a
  // changed file in the main stick arrives before the first scan has landed.
  // A file that isn't in what Rift compares (since you last looked, say)
  // is said once a scan begun after the click has landed, and dropped.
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
        this.say(`${baseName(a.path)} isn't in what Rift compares now (${src === "seen" ? "since you last looked"
          : src === "commit" ? "one commit's change" : "since the last commit"})${src === "worktree" ? "" : ": b changes that"}`, cx);
      }
      return false;
    }
    this.waiting = null;
    if (this.held(cx)) return true;
    if (this.fold.has(p.s.id)) this.fold.delete(p.s.id);
    this.openFile(p, r, f, cx);
    this.build();
    const i = this.rows.findIndex(x => x.kind === "file" && x.p.s.id === p.s.id && x.r.root === r.root && x.f.path === f.path);
    if (i >= 0) { this.at = i; this.atId = this.rows[i].id; this.scrollTo(i); }
    return true;
  }

  close(cx) {
    // Code waiting on these lines can't wait off the screen: it goes, and
    // says so (a key that would close the diff is held back instead; this is
    // the file leaving the list, say, when its change was committed).
    if (this.pending && this.open && this.open.root === this.pending.root && this.open.path === this.pending.path) {
      this.pending = null;
      this.moving = null;
      this.say(`The code waiting for ${baseName(this.open.path)} went: its diff closed`, cx);
    }
    this.open = null;
    this.diff = null;
    this.diffSeq++;
    this.marks = new Set([...this.marks].filter(id => id.startsWith("rf:")));
    setShared(RIFT_OPEN, null);
    cx?.notify?.();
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
    // The open file closed itself (committed, or put back); a place stays
    // open for as long as its list does.
    if (this.open && !this.open.show && !this.rows.some(r => r.kind === "file" && this.isOpen(r.p, r.r, r.f))) this.close(cx);
    if (this.open?.show && !this.spots) this.close(cx);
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
  markRange(from, to) {
    const [lo, hi] = from <= to ? [from, to] : [to, from];
    for (let i = lo; i <= hi; i++) {
      const r = this.rows[i];
      if (!r || !canMark(r)) continue;
      if (this.visual?.mode === "unset") this.marks.delete(r.id); else this.marks.add(r.id);
    }
    this.marks = new Set(this.marks);
  }
  mark(id) {
    if (this.marks.has(id)) this.marks.delete(id); else this.marks.add(id);
    this.marks = new Set(this.marks);
  }


  // ---------------------------------------------------------------- what's picked

  // What a copy, a drag or a paste acts on: the marked lines of the open
  // diff, else the marked files, else the row the keyboard is on.
  picks() {
    const lines = this.markedLines();
    if (lines.length) return { kind: "lines", lines, file: this.openRow() };
    const files = this.uniqueFiles(this.markedFiles());
    if (files.length) return { kind: "files", files };
    const r = this.row();
    if (r?.kind === "line" || r?.kind === "pair") return { kind: "lines", lines: [r], file: this.openRow() };
    if (r?.kind === "file") return { kind: "files", files: [r] };
    return { kind: "none" };
  }
  // The row of the file whose diff is open.
  openRow() { return this.rows.find(r => (r.kind === "file" || r.kind === "spot") && r.open) ?? null; }
  // A row's line, whichever side it is (side by side keeps a pair).
  lineOf(r) { return r.kind === "pair" ? (r.pair[1] ?? r.pair[0]) : r.line; }
  // A changed file's own diff, once it has been read (patchOf fills it).
  patchKey(r) { return `${r.r.root}\u0000${r.f.path}`; }
  patchOf(r) { return this.patches[this.patchKey(r)] ?? null; }

  // The picked rows' lines as the file has them now: a removed line isn't in
  // it any more, so it is left out when any picked line is (an answer could
  // never replace it); a pick of removed lines alone keeps them.
  pickedLines(p) {
    const lines = p.lines.map(r => this.lineOf(r)).filter(l => l && l.kind !== "\\");
    const now = lines.filter(l => l.kind !== "-");
    return now.length ? now : lines;
  }

  // The code of what's picked, as it reads in the file: the lines' own text,
  // in the order the diff shows them.
  codeOf(p = this.picks()) {
    if (p.kind !== "lines") return "";
    return this.pickedLines(p).map(l => l.text ?? "").join("\n");
  }

  // Which lines the picked rows are, as a message counts them: the new file's
  // numbers where there are any, else the old file's.
  spanOf(p) {
    const nums = this.pickedLines(p).map(l => (l.kind === "-" ? l.old : l.new)).filter(n => typeof n === "number");
    if (!nums.length) return null;
    return { first: Math.min(...nums), last: Math.max(...nums) };
  }

  // What goes out, as a rift message: picked lines are a "code" message with
  // room for an answer; picked files are a "change" message carrying their
  // diffs. Null when nothing is picked, or when a file's diff isn't read yet.
  messageOf(p = this.picks()) {
    if (p.kind === "lines") {
      const file = p.file, span = this.spanOf(p);
      if (!file || !span) return null;
      return { rift: 1, kind: "code", places: [{ file: file.f.path, lines: [span.first, span.last],
        code: this.codeOf(p), replace_with: null, note: null }] };
    }
    if (p.kind === "files") {
      const parts = p.files.map(r => this.patchOf(r));
      if (parts.some(x => !x)) return null;
      const first = p.files[0];
      return { rift: 1, kind: "change", from: "you", space: first.p?.s?.name ?? null, root: first.r.root,
        note: p.files.map(r => r.f.path).join(", "), base: first.r.repo?.head ?? null, diff: parts.join("") };
    }
    return null;
  }

  // Each picked file's own diff, read once and kept (the panel only has the
  // open file's).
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
    const machine = (p.kind === "lines" ? p.file?.r?.machine : p.files[0].r.machine) ?? null;
    if (text.length > MAX_OUT || code.length > MAX_OUT) { this.out = { id, big: true, machine }; return; }
    const key = `${hash(text)}:${hash(code)}`;
    if (this.out?.key === key) { this.out = { ...this.out, id }; return; }
    this.writing = key;
    cx.spawn(async cx => {
      const dir = await this.tmpDir(machine, cx);
      const path = dir ? await this.write(dir, `rift-${hash(text)}.json`, text, machine, cx) : null;
      const codePath = dir && code
        ? await this.write(dir, `rift-${hash(code)}${extOf(p)}`, code.endsWith("\n") ? code : `${code}\n`, machine, cx)
        : null;
      if (this.writing === key) this.writing = null;
      // Written for a pick that is still the one picked, or a later one has
      // its own on the way.
      if (path && this.outId === id) { this.out = { id, key, machine, path, codePath }; cx.notify(); }
    });
  }
  // What a pick is, as one string: the same pick (the same rows of the same
  // read of a diff, the same files with the same diffs) is the same files.
  pickId(p) {
    if (p.kind === "lines") return `l:${this.diffSeq}:${p.file?.id ?? ""}:${p.lines.map(r => r.id).join(",")}`;
    if (p.kind === "files") return `f:${p.files.map(r => `${r.id}:${this.patchOf(r)?.length ?? "-"}`).join(",")}`;
    return null;
  }
  // The files written for the pick as it is now, or null (not yet, or too
  // big to send).
  outNow() {
    const o = this.out;
    return o && !o.big && o.path && o.id === this.pickId(this.picks()) ? o : null;
  }
  // Rift's own folder under /tmp on that machine (made once), readable by
  // nobody else: in $TMPDIR (macOS gives each user one), else in /tmp under
  // a name with the user's id; a link, or someone else's folder, is refused.
  async tmpDir(machine, cx) {
    const key = machine ?? "";
    if (this.tmp[key]) return this.tmp[key];
    const r = await this.sh([
      'if [ -n "${TMPDIR:-}" ]; then d="${TMPDIR%/}/rift-out"; else d="/tmp/rift-out-$(id -u)"; fi',
      '[ -L "$d" ] && { echo "$d is a link: Rift won\'t write there" >&2; exit 1; }',
      'mkdir -p "$d" || exit 1',
      '[ -d "$d" ] && [ -O "$d" ] || { echo "$d isn\'t a folder of yours: Rift won\'t write there" >&2; exit 1; }',
      'chmod 700 "$d" || exit 1',
      'printf %s "$d"'].join("\n"), [], machine);
    if (r?.code !== 0) {
      this.error = { code: "io", message: r?.stderr?.trim() || "can't make a folder in /tmp" };
      cx.notify();
      return null;
    }
    this.tmp[key] = r.stdout.trim();
    return this.tmp[key];
  }
  // TEXT into DIR/NAME, here or on another machine. The path comes back.
  async write(dir, name, text, machine, cx) {
    if (text.length > MAX_OUT) {
      this.error = { code: "too_big", message: "that's too much to send at once",
        help: "a few hundred lines at a time; a whole file's change goes out as its diff" };
      cx.notify();
      return null;
    }
    // Named after what's in it, so a file of that name already there is the
    // same text, unless something changed it since (an agent answering in
    // the file itself): then it is kept, and this text gets the name with
    // -2 (-3...) on it. A file of Rift's is never written over.
    const r = await this.sh([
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
      'printf %s "$1" > "$p" && printf %s "$p"'].join("\n"), [text, dir, name], machine);
    if (r?.code !== 0 || !r.stdout) {
      this.error = { code: "io", message: r?.stderr?.trim() || `can't write ${dir}/${name}` };
      cx.notify();
      return null;
    }
    return r.stdout;
  }
  async sh(script, args, machine) {
    try { return await exec("sh", ["-c", script, "sh", ...args], { on: machine ?? null, timeout: 20000 }); }
    catch (e) { return { code: -1, stdout: "", stderr: String(e?.message ?? e) }; }
  }

  // y, ⌘C and the c keys. WHAT: "code", "json", "msgpath", "path", "dir", "name".
  copy(what, cx) {
    const p = this.picks();
    // A place's row has a file too, for its path.
    const spot = this.row()?.kind === "spot" ? this.row() : null;
    if (p.kind === "none" && !(spot && (what === "path" || what === "dir" || what === "name"))) {
      this.say("Mark a line or put the cursor on a file first", cx);
      return;
    }
    const file = p.kind === "lines" ? p.file : p.kind === "files" ? p.files[0] : spot;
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
    const onLine = r?.kind === "line" || r?.kind === "pair";
    if (trimmed.startsWith("{") && trimmed.includes('"rift"')) { this.takeMessage(trimmed, cx); return; }
    if (/^\S+$/.test(trimmed) && /\.(json|diff|patch)$/.test(trimmed)) { this.takeFile(trimmed, cx); return; }
    // (Rift's folder is rift-out in $TMPDIR, or rift-out-<uid> in /tmp; a
    // name taken by other content gets -2.)
    if (/^\S*\/rift-out(-\d+)?\/rift-[0-9a-f]{8}(-\d+)?\.[^/\s]+$/.test(trimmed)) { this.takeCodeFile(trimmed, where, onLine, cx, exact); return; }
    if (/^(diff --git |--- |@@ )/m.test(trimmed) && /^[+-]/m.test(trimmed)) { this.takePatch(text, cx, from); return; }
    if (onLine) { this.pasteCode(text, where, cx, from, exact); return; }
    this.takePlaces(text, cx);
  }
  // A code file Rift wrote (a drag with \u2325 carries one), maybe changed by
  // an agent since: what's in it goes in as code, on the lines it's for.
  takeCodeFile(path, where, onLine, cx, exact = false) {
    if (!onLine) { this.say("Paste a code file on the lines it's for", cx); return; }
    const machine = this.openRow()?.r?.machine ?? null;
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
    const p = r?.p ?? this.spaces.find(x => x.s.active) ?? this.spaces[0];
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
    this.askPatch(root, [path.endsWith(".json") ? "--message" : "--patch", path], path, cx);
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
  // The folder a change coming in is against: the open file's, else the
  // row the keyboard is on, else the space you're in (a repository first,
  // since that is where changes usually are; a folder that isn't one takes
  // a change too).
  rootNow() {
    // Where the cursor is decides: its file's folder (a line is the open
    // file's), else its space's.
    const cur = this.row();
    const onDiff = cur && !cur.r && (cur.kind === "line" || cur.kind === "pair" || cur.kind === "hunk" || (cur.kind === "note" && !cur.p));
    const r = cur?.r?.root ? cur : onDiff ? (this.openRow() ?? cur) : cur;
    const mine = r?.r?.root ? r.r : null;
    const roots = p => (p?.roots ?? []).filter(x => !x.error);
    const space = r?.p ?? this.spaces.find(p => p.s.active);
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
      this.pending = null;
      this.note = null;
      this.change = { root: root.root, machine: root.machine, path, files: out.files, patch: out.patch ?? "",
        lands: out.lands === true, why: out.why ?? null, ticked: new Set(out.files.map(f => f.path)), off: new Set(),
        // A message says who it's from; a plain diff is whoever's terminal it
        // was dragged out of, else yours.
        from: out.from ?? from ?? "you", note: out.note ?? null, base: out.base ?? null, notes: out.notes ?? [] };
      if (out.lands !== true && out.why) this.error = out.why;
      this.at = 0;
      this.top = 0;
      cx.notify();
    });
  }

  // Code pasted on a file's lines: it waits there in its own colour until you
  // say yes (Enter) or no (Esc), and J K move it a line at a time.
  pasteCode(text, where, cx, from = null, exact = false) {
    if (this.held(cx)) return;
    const file = this.openRow(), r = this.row();
    if (!file || !r) { this.say("Open a file's diff first", cx); return; }
    // The keys paste over the marked lines when there are some; the menu's
    // "below" and "above" mean the line that was right-clicked.
    const marked = exact ? [] : this.markedLines();
    const over = where === "over" || marked.length > 0;
    const rows = over ? (marked.length ? marked : [r]) : [r];
    const nums = rows.map(x => { const l = this.lineOf(x); return l?.new ?? null; }).filter(n => typeof n === "number");
    if (!nums.length) {
      this.say("Those lines aren't in the file any more: paste onto a line that is", cx);
      return;
    }
    const first = Math.min(...nums), last = Math.max(...nums);
    const mode = over ? "replace" : where === "above" ? "above" : "below";
    const at = mode === "above" ? first : last;
    // What it goes beside (or over), as the file has it now: kept with it, so
    // Enter puts it exactly there, and it can follow those lines if the diff
    // is read again with others above them.
    const anchor = this.textAt(at, at), code = this.textAt(first, last);
    if (anchor === null || code === null) {
      this.say("Those lines aren't in the file any more: paste onto a line that is", cx);
      return;
    }
    this.change = null;
    // What it is says itself in the footer now, not what went before.
    this.note = null;
    this.pending = { path: file.f.path, root: file.r.root, machine: file.r.machine ?? null, mode, from,
      first, last, lines: dedent(String(text).replace(/\n$/, "").split("\n")), at, anchor, code, lost: false };
    cx.notify();
  }
  // The new file's line numbers the open diff shows, in order.
  shownLines() {
    const nums = [];
    for (const h of this.diff?.hunks ?? []) for (const l of h.lines) if (l.kind !== "-" && typeof l.new === "number") nums.push(l.new);
    return nums;
  }
  // J and K: the waiting code onto the next line down or up that the diff
  // shows (off the marked lines first, when it was going over them).
  movePending(by, cx) {
    const p = this.pending;
    if (!p) { if (this.change) this.say("J and K move code waiting on a line: a whole change goes where its diff says", cx); return; }
    if (p.lost) { this.say("Its lines aren't in the diff any more: Esc drops it", cx); return; }
    if (p.mode === "replace") {
      this.putPending(by > 0 ? p.last : p.first, by > 0 ? "below" : "above", cx);
      return;
    }
    const nums = this.shownLines(), i = nums.indexOf(p.at);
    const next = i < 0 ? null : nums[i + by];
    if (typeof next !== "number") { this.say("That's as far as the diff shows", cx); return; }
    this.putPending(next, p.mode, cx);
  }
  // The waiting code to go above or below line AT of the open diff (J and K,
  // or a drag of its header there).
  putPending(at, where, cx) {
    const p = this.pending;
    const anchor = this.textAt(at, at);
    if (!p || anchor === null) return false;
    p.at = at;
    p.first = at;
    p.last = at;
    p.mode = where === "above" ? "above" : "below";
    p.anchor = anchor;
    p.code = anchor;
    p.lost = false;
    cx?.notify?.();
    return true;
  }
  // The diff was read again (a change on disk, an undo, R): the waiting code
  // follows the lines it goes beside, found by their text nearest to where
  // they were, as the program finds a place; when they're gone it can't go
  // in, and says so.
  findPending() {
    const p = this.pending, o = this.open;
    if (!p || !o || o.root !== p.root || o.path !== p.path) return;
    const lines = (this.diff?.hunks ?? []).flatMap(h => h.lines).filter(l => l.kind !== "-" && typeof l.new === "number");
    const want = (p.mode === "replace" ? p.code : p.anchor).split("\n");
    const from = p.mode === "replace" ? p.first : p.at;
    let best = null;
    for (let i = 0; i + want.length <= lines.length; i++) {
      if (!want.every((text, k) => lines[i + k].text === text && lines[i + k].new === lines[i].new + k)) continue;
      if (best === null || Math.abs(lines[i].new - from) < Math.abs(best - from)) best = lines[i].new;
    }
    if (best === null) { p.lost = true; return; }
    const by = best - from;
    p.first += by;
    p.last += by;
    p.at += by;
    p.lost = false;
  }

  // While code or a change waits to go in, whatever would take it off the
  // screen (another file, what's compared, a review, a filter, a throw-away,
  // another paste) waits too: Enter or Esc first, so nothing is kept or lost
  // without you seeing it.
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
    const p = this.pending;
    const o = this.open;
    if (p.lost || !o || o.root !== p.root || o.path !== p.path) {
      this.say("The lines it goes beside aren't in the diff any more: Esc drops it, then paste it again", cx);
      return;
    }
    const anchor = p.anchor;
    // The code takes the indent of the line it lands beside, so pasted code
    // sits where it belongs instead of at the left edge.
    const beside = p.mode === "replace" ? p.code.split("\n")[0] : anchor;
    const indent = (String(beside).match(/^[ \t]*/) ?? [""])[0];
    const lines = indent ? p.lines.map(l => (l.trim() ? indent + l : l)) : p.lines;
    const place = p.mode === "replace"
      ? { first: p.first, last: p.last, code: p.code, replace_with: lines.join("\n") }
      : p.mode === "above"
        ? { first: p.at, last: p.at, code: anchor, replace_with: [...lines, anchor].join("\n") }
        : { first: p.at, last: p.at, code: anchor, replace_with: [anchor, ...lines].join("\n") };
    const msg = { rift: 1, kind: "code", places: [{ file: p.path, lines: [place.first, place.last],
      code: place.code, replace_with: place.replace_with, note: null }] };
    const text = JSON.stringify(msg, null, 2) + "\n";
    this.busy = true;
    cx.spawn(async cx => {
      const dir = await this.tmpDir(p.machine, cx);
      const path = dir ? await this.write(dir, `rift-put-${hash(text)}.json`, text, p.machine, cx) : null;
      if (path) {
        const out = await this.ask(p.machine, ["apply", "--root", p.root, "--message", path], cx);
        if (out) {
          this.noteMine(out.root ?? p.root, out.files, p.from);
          this.remember(`${p.lines.length === 1 ? "a line" : `${p.lines.length} lines`} in ${p.path}`, p, out.undo);
          this.pending = null;
          this.say(`Put ${p.lines.length === 1 ? "that line" : `those ${p.lines.length} lines`} in`, cx);
          this.load(cx, "applied");
          this.loadDiff(cx);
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
      const args = ["apply", "--root", c.root, c.path.endsWith(".json") ? "--message" : "--patch", c.path];
      for (const pick of only) args.push("--only", pick);
      const out = await this.ask(c.machine, args, cx);
      if (out) {
        this.noteMine(out.root ?? c.root, out.files, c.from === "you" ? "you" : c.from);
        this.remember(what, c, out.undo);
        this.change = null;
        this.say(`Changed ${what}`, cx);
        this.load(cx, "applied");
        this.loadDiff(cx);
      }
      this.busy = false;
      cx.notify();
    });
  }
  remember(what, where, undo) {
    this.undos.push({ what, root: where.root, machine: where.machine ?? null, undo: undo ?? null });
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
  // u: the last change Rift made, put back (its patch applied backwards).
  undo(cx) {
    const last = this.undos.at(-1);
    if (!last) { this.say("Nothing of Rift's to undo", cx); return; }
    if (last.kind !== "seen" && !last.undo) { this.say("That one can't be undone", cx); return; }
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      // A review put back is the record as it was; a change, its diff the
      // other way round from how it went in.
      const args = last.kind === "seen"
        ? ["seen", "--root", last.root, ...(last.before ? ["--set", last.before] : ["--clear"])]
        : ["apply", "--root", last.root, "--patch", last.undo, ...(last.forward ? [] : ["--reverse"])];
      const out = await this.ask(last.machine, args, cx);
      if (out?.files) this.noteMine(out.root ?? last.root, out.files, "you");
      if (out) {
        this.undos.pop();
        this.say(`Put back ${last.what}`, cx);
        this.load(cx, "undone");
        this.loadDiff(cx);
      }
      this.busy = false;
      cx.notify();
    });
  }
  // The text of lines FIRST..LAST of the open diff, as the file has them
  // (the removed lines aren't in it any more), or null when none of them is
  // in the diff. One empty line is "": a line all the same.
  textAt(first, last) {
    const out = [];
    for (const h of this.diff?.hunks ?? []) {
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
  // made), else to nobody it can name. Nothing is written down: it lasts
  // while the file stays changed, and what was changed before Rift started
  // watching has no name.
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
    for (const p of this.places()) {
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
          const mine = this.mine.get(key);
          if (mine) this.mine.delete(key);
          if (mine && now - mine.at < MINE_MS) { this.who.set(key, { names: [mine.from], at: now }); continue; }
          const names = [...(this.working.get(p.s.id) ?? new Map())].filter(([, at]) => now - at < WHO_MS).map(([n]) => n);
          this.who.set(key, { names: names.length ? names.sort() : [null], at: now });
        }
      }
    }
    if (!any) return;
    for (const key of [...this.last.keys()]) if (!seen.has(key)) { this.last.delete(key); this.who.delete(key); }
    this.watched = true;
  }
  // Who made F's change in root R, in words, or "" when it was there before
  // Rift was watching.
  whoOf(r, f) {
    const w = this.who.get(`${topOf(r)}\u0000${f.path}`);
    if (!w) return "";
    const names = w.names.filter(Boolean);
    return names.length ? names.join(", ") : "not an agent";
  }
  // Changes Rift itself makes are put down to whoever they came from.
  noteMine(root, paths, from) {
    const now = Date.now();
    for (const path of paths ?? []) this.mine.set(`${root}\u0000${path}`, { from: from || "you", at: now });
  }

  // ---------------------------------------------------------------- reviewed, and changes thrown away

  // The files a review key acts on: the marked files, else the file of the
  // row the keyboard is on (a file, or a line of its open diff), else every
  // changed file of the space on a space's row.
  reviewFiles() {
    const marked = this.markedFiles();
    if (marked.length) return this.uniqueFiles(marked);
    const r = this.row();
    if (r?.kind === "file") return [r];
    if (r?.kind === "space") return this.rows.filter(x => x.kind === "file" && x.p.s.id === r.p.s.id);
    const open = this.openRow();
    return open?.kind === "file" ? [open] : [];
  }
  // m: reviewed. The files (as they are now) become what "since you last
  // looked" compares with. u puts the record back as it was.
  markSeen(cx) {
    if (this.held(cx)) return;
    const files = this.reviewFiles();
    if (!files.length) { this.say("m marks a file reviewed: put the cursor on one", cx); return; }
    if (files.some(r => !r.r.repo)) { this.say("Only files in a repository can be marked reviewed", cx); return; }
    if (this.source().kind === "commit") { this.say("A commit is already done: m is for what's changing", cx); return; }
    const byRoot = new Map();
    for (const r of files) {
      const k = `${r.r.machine ?? ""}\u0000${r.r.root}`;
      if (!byRoot.has(k)) byRoot.set(k, { r: r.r, paths: [] });
      byRoot.get(k).paths.push(r.f.path, ...(r.f.old_path ? [r.f.old_path] : []));
    }
    const what = files.length === 1 ? files[0].f.path : `${files.length} files`;
    this.busy = true;
    cx.spawn(async cx => {
      for (const { r, paths } of byRoot.values()) {
        const args = ["seen", "--root", r.root];
        for (const path of paths) args.push("--path", path);
        const out = await this.ask(r.machine, args, cx);
        if (!out) break;
        this.undos.push({ kind: "seen", what: `reviewed ${what}`, root: r.root, machine: r.machine ?? null, before: out.before ?? null });
        if (this.undos.length > UNDOS) this.undos.shift();
      }
      this.busy = false;
      if (!this.error) this.say(`Reviewed ${what}`, cx);
      this.marks = new Set();
      this.load(cx, "seen");
      cx.notify();
    });
  }
  // M: forget what was reviewed in the repository here, so since you last
  // looked starts again from the last commit (u brings the record back).
  forgetSeen(cx) {
    if (this.held(cx)) return;
    const r = this.row(), root = r?.r?.repo ? r.r : (r?.p?.roots ?? []).find(x => x.repo) ?? this.openRow()?.r;
    if (!root?.repo) { this.say("M forgets what was reviewed in a repository: put the cursor in one", cx); return; }
    if (!root.seen) { this.say("Nothing was reviewed here yet", cx); return; }
    cx.spawn(async cx => {
      const out = await this.ask(root.machine, ["seen", "--root", root.root, "--clear"], cx);
      if (out) {
        this.undos.push({ kind: "seen", what: "what was reviewed", root: root.root, machine: root.machine ?? null, before: out.before ?? null });
        if (this.undos.length > UNDOS) this.undos.shift();
        this.say(`Forgot what was reviewed in ${root.repo.name}`, cx);
        this.load(cx, "seen");
      }
      cx.notify();
    });
  }
  // d: throw a change away, after asking: the marked files' (or the file
  // the cursor is on), or, inside an open diff, the changes the marked lines
  // (or the cursor's line) are in. It is the change's own diff applied
  // backwards, so u puts it back exactly (until the computer restarts:
  // the diff is kept in /tmp).
  discard(cx) {
    if (this.held(cx)) return;
    if (this.source().kind === "commit") { this.say("A commit can't be thrown away here: that's for git", cx); return; }
    const open = this.openRow(), r = this.row();
    const lines = this.markedLines().length ? this.markedLines() : (r?.kind === "line" || r?.kind === "pair" || (r?.kind === "hunk" && !r.c)) ? [r] : [];
    if (open?.kind === "file" && lines.length && !this.open?.show) {
      const his = [...new Set(lines.map(x => x.hi).filter(x => x !== undefined))].sort((a, b) => a - b);
      if (!his.length) { this.say("Put the cursor on a change first", cx); return; }
      // The changes are numbered in the diff on screen, so that diff is what
      // goes, even if the file is read again while you answer.
      this.askDiscard([{ row: open, hunks: his, patch: this.diff?.patch ?? null }], cx);
      return;
    }
    const files = this.uniqueFiles(this.markedFiles().length ? this.markedFiles() : r?.kind === "file" ? [r] : []);
    if (!files.length) { this.say("d throws a change away: put the cursor on a file, or on a change in its diff", cx); return; }
    this.askDiscard(files.map(row => ({ row, hunks: null })), cx);
  }
  askDiscard(items, cx) {
    const staged = items.filter(x => x.row.f.staged);
    if (staged.length) {
      this.say(`${staged[0].row.f.path} has staged changes: Rift leaves those to git (lazygit, ^b g)`, cx);
      return;
    }
    const names = items.map(x => x.hunks
      ? `${x.row.f.path}: ${x.hunks.length === 1 ? `change ${x.hunks[0] + 1}` : `${x.hunks.length} changes`}`
      : `${x.row.f.path}${x.row.f.untracked || x.row.f.status === "A" ? " (new: the file goes)" : ""}`);
    const whole = items.length === 1 ? (items[0].hunks ? (items[0].hunks.length === 1 ? "that change" : "those changes") : `the change to ${items[0].row.f.path}`)
      : `the changes to ${items.length} files`;
    this.asking = { kind: "discard", items };
    openOverlay({ mod: "ram", kind: "dialog", width: 0.44, height: 0.4,
      props: { role: "rift-ask", text: `Throw away ${whole}?`,
        note: this.source().kind === "seen" ? "They go back to how they were when you last looked. u brings them back until the computer restarts."
          : "They go back to how they were at the last commit. u brings them back until the computer restarts.",
        items: names.slice(0, 40), more: Math.max(0, names.length - 40) } });
    cx.notify();
  }
  // The question answered yes: each file's change (or just the changes
  // asked for) applied backwards, one run per repository, all or nothing.
  doDiscard(items, cx) {
    this.busy = true;
    // The changes asked about inside an open diff are the ones that were on
    // screen: that diff, as it was when d was pressed (kept with the
    // question). A whole file's is read now, so all of its change goes, as
    // asked. Either way git refuses a diff the file no longer matches, so
    // nothing that changed since is touched by mistake.
    cx.spawn(async cx => {
      const fresh = new Map();
      for (const x of items) {
        const r = x.row;
        if (x.hunks && x.patch) { fresh.set(this.patchKey(r), x.patch); continue; }
        const out = await this.ask(r.r.machine, ["diff", "--root", r.r.root, "--path", r.f.path, "--no-syntax", "--no-words",
          ...this.srcArgsOf(r.r)], cx);
        if (out?.patch) fresh.set(this.patchKey(r), out.patch);
      }
      const byRoot = new Map();
      for (const x of items) {
        const k = `${x.row.r.machine ?? ""}\u0000${x.row.r.root}`;
        if (!byRoot.has(k)) byRoot.set(k, { r: x.row.r, parts: [], only: [], paths: [] });
        const g = byRoot.get(k);
        const patch = fresh.get(this.patchKey(x.row));
        if (!patch) { this.error = { code: "exec", message: `can't read the change to ${x.row.f.path}` }; break; }
        g.parts.push(patch.endsWith("\n") ? patch : `${patch}\n`);
        g.paths.push(x.row.f.path);
        if (x.hunks) for (const hi of x.hunks) g.only.push(`${x.row.f.path}@${hi + 1}`);
        else g.only.push(x.row.f.path);
      }
      for (const { r, parts, only, paths } of this.error ? [] : byRoot.values()) {
        const text = parts.join("");
        const dir = await this.tmpDir(r.machine, cx);
        const path = dir ? await this.write(dir, `rift-away-${hash(text)}.diff`, text, r.machine, cx) : null;
        if (!path) break;
        const args = ["apply", "--root", r.root, "--patch", path, "--reverse"];
        for (const o of only) args.push("--only", o);
        const out = await this.ask(r.machine, args, cx);
        if (!out) break;
        this.noteMine(topOf(r), paths, "you");
        this.undos.push({ kind: "apply", what: `the change to ${paths.length === 1 ? paths[0] : `${paths.length} files`}`,
          root: r.root, machine: r.machine ?? null, undo: out.undo ?? null, forward: true });
        if (this.undos.length > UNDOS) this.undos.shift();
        this.say(`Threw away ${paths.length === 1 ? `the change to ${paths[0]}` : `the changes to ${paths.length} files`} \u00b7 u brings it back`, cx);
      }
      for (const x of items) delete this.patches[this.patchKey(x.row)];
      this.busy = false;
      this.marks = new Set();
      this.load(cx, "discarded");
      this.loadDiff(cx);
      cx.notify();
    });
  }



  // ---------------------------------------------------------------- saved searches

  // S and a second key: a saved search over the lines the changes add (what
  // Rift compares now), for what agents leave behind: TODOs, debug prints,
  // unwrap and panics, skipped tests, lints turned off. What it finds opens
  // as places, each with its line as the note.
  saved(name, cx) {
    if (this.held(cx)) return;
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
    this.say("Searching the changes\u2026", cx);
    cx.spawn(async cx => {
      const items = [];
      let what = name;
      for (const { machine, roots } of byMachine.values()) {
        const args = ["grep", "--find", name, ...this.sourceArgs()];
        for (const root of roots) args.push("--root", root);
        const out = await this.ask(machine, args, cx);
        if (!out) { cx.notify(); return; }
        what = out.what ?? what;
        for (const q of out.places ?? []) {
          items.push({ root: q.root, top: q.top, machine, path: q.file, lines: q.lines, at: q.lines, state: "here", note: q.note ?? null });
        }
      }
      if (!items.length) { this.say(`No line the changes add has ${what}`, cx); return; }
      this.showSpots(`for ${what}`, items, cx);
    });
  }

  // ---------------------------------------------------------------- find and filter

  // / and ? find, f filters, as in Files: one line to type in the footer,
  // smart case (a capital letter makes it exact), live as you type. Find
  // goes to the next row whose text has it (a file's path, a line's code, a
  // place, a note) and lights every match; Enter keeps it for n and N. The
  // filter keeps only the changed files whose path has it; Esc clears it.
  startTyping(kind, back, cx) {
    // A filter can take the file whose diff something waits in off the list.
    if (kind === "filter" && this.held(cx)) return;
    this.endTyping(false, cx, true);
    const value = kind === "filter" ? this.filter : "";
    const state = InputState.new({ value, placeholder: kind === "filter" ? "show the files whose path has\u2026" : "find\u2026" });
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
    // a find, the filter stays, and Esc again clears each.
    if (row.kind === "find") this.find = text ? { text, back: row.back } : null;
    else if (text !== this.filter) { this.filter = text; this.settle(cx); }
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
    for (let k = here ? 0 : 1; k <= n; k++) {
      const i = ((from + step * k) % n + n) % n;
      if (m(this.textOf(this.rows[i]))) { this.moveTo(i, cx); return; }
    }
    this.say(`Nothing here has \u201c${this.find.text}\u201d`, cx);
  }


  // ---------------------------------------------------------------- why did the agent write this?

  // W on a line: the prompt that made Kiro write it, and what Kiro said
  // after, from Kiro's own session logs (the program finds the edit whose
  // new text has this line). A window shows them; nothing is kept.
  why(cx) {
    const r = this.row(), file = this.openRow();
    const line = r?.kind === "line" ? r.line : r?.kind === "pair" ? (r.pair[1] ?? r.pair[0]) : null;
    if (!line || !file) { this.say("W asks why a line is there: put the cursor on one", cx); return; }
    if (line.kind === "-") { this.say("That line was taken out: W asks about the lines that are there", cx); return; }
    if (String(line.text ?? "").trim().length < 3) { this.say("That line is too short to tell where it came from", cx); return; }
    if (file.r.machine) { this.say("Kiro's logs are on this computer: W works for its spaces", cx); return; }
    cx.spawn(async cx => {
      this.say("Looking through Kiro's sessions\u2026", cx);
      const out = await this.ask(null, ["why", "--root", file.r.root, "--path", file.f.path, "--line", line.text], cx);
      if (!out) { cx.notify(); return; }
      if (!out.found) {
        this.say("No Kiro session wrote that line (it was there before, or something else wrote it)", cx);
        return;
      }
      this.note = null;
      openOverlay({ mod: "ram", kind: "dialog", width: 0.6, height: 0.6,
        props: { role: "rift-why", path: file.f.path, line: line.text, prompt: out.prompt ?? "", said: out.said ?? "",
          when: out.when ?? "", title: out.title ?? "", tool: out.tool ?? "" } });
      cx.notify();
    });
  }

  // ---------------------------------------------------------------- text dragged in from a terminal

  // A terminal's highlight dragged into Rift: an agent's answer, a diff it
  // printed, the places it named. The terminal keeps that drag for itself;
  // Rift only sees the pointer move over it with the button held, and the
  // terminal's selection change. So Rift remembers each terminal's
  // highlight at every release. When a press that began outside Rift comes
  // in with the button held, either the person pressed on their highlight
  // to drag it (the new selection starts inside the old one) and that
  // highlight is what comes, or they are selecting as they go, and it's the
  // selection as the pointer came in.
  pressOut(e) {
    if (e?.button === "left") this.outside = true;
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
    if (!line || line.kind === "-" || typeof line.new !== "number" || !this.putPending(line.new, land.where, cx)) {
      this.say("Drop it on a line that's in the file (not a removed one)", cx);
    }
  }

  chatMove(e, cx) {
    if (e?.pressed_button !== "left") {
      // No button held: whatever was pressed is over (let go outside the
      // window, no release came here), so the next drag starts fresh.
      this.outside = false;
      if (this.chat) { this.chat = null; cx.notify(); }
      return;
    }
    if (!this.outside) return;
    const l = e.local_position, b = e.bounds;
    const over = Boolean(l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (!this.chat) {
      if (!over) return;
      const f = focused();
      const sel = f?.terminal ? f.selection : null;
      if (!sel) return;
      const old = this.highs.get(f.terminal);
      const pick = old && cellIn(sel.start, old) ? old : sel;
      const a = Math.min(pick.start.row, pick.end.row), z = Math.max(pick.start.row, pick.end.row);
      const term = (terminals() ?? []).find(x => x.address === f.terminal);
      this.chat = { terminal: f.terminal, rows: [a, z], n: z - a + 1,
        from: term?.program?.agent ? term.program.name : null, over: false, x: 0, y: 0, land: null };
    }
    const zoom = Number(settings()?.zoom) || 1;
    const c = this.chat;
    c.over = over;
    c.x = (l?.x ?? 0) / zoom;
    c.y = (l?.y ?? 0) / zoom;
    c.land = over ? this.landing(c.y) : null;
    cx.notify();
  }
  // The release: over Rift, the text goes where the bar showed, as a paste
  // there would. Anywhere else nothing happens. Either way the terminal's
  // highlight is noted for the next drag.
  chatUp(e, cx) {
    const c = this.chat;
    this.chat = null;
    this.outside = false;
    if (!c) { this.noteHigh(); return; }
    cx.notify();
    if (!c.over) { this.noteHigh(); return; }
    // Something waiting goes in (or not) first.
    if (this.held(cx)) { this.noteHigh(); return; }
    cx.spawn(async cx => {
      const text = await this.grabRows(c, cx);
      // Then the keyboard comes here, as with a click, so the Enter that
      // keeps what came doesn't go to the terminal it came from. Not before:
      // the terminal's copy takes the selection of the terminal that has
      // the keyboard.
      this.claim();
      // The rows taken are the highlight now (they were selected to copy).
      this.highs.set(c.terminal, { start: { row: c.rows[0], col: 0 }, end: { row: c.rows[1], col: 1e6 } });
      if (!text || !text.trim()) { this.say("Nothing came with that drag", cx); return; }
      const land = c.land ?? { id: null, where: "list" };
      const i = land.id ? this.rows.findIndex(r => r.id === land.id) : -1;
      if (i >= 0) { this.at = i; this.atId = land.id; }
      // On a line that isn't marked, it goes above or below that line, not
      // over lines marked somewhere else.
      if (land.where === "above" || land.where === "below") this.marks = new Set();
      if (land.where === "list" && i < 0) { this.at = 0; this.atId = this.rows[0]?.id ?? null; }
      this.takeText(text, land.where === "list" ? "below" : land.where, cx, c.from);
    });
  }
  noteHigh() {
    const f = focused();
    if (!f?.terminal) return;
    const sel = f.selection;
    if (!sel || (sel.start.row === sel.end.row && sel.start.col === sel.end.col)) this.highs.delete(f.terminal);
    else this.highs.set(f.terminal, sel);
  }
  // Where text let go at Y (design px from Rift's top) would land: above,
  // below or over a line of a diff, or on the list (a whole change). PLAIN:
  // above or below only (the waiting code moved: marked lines don't count).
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
  // What text let go now would do to row R: "above", "below", "over", or null
  // (the waiting code being moved: "above" or "below").
  landsOn(r) {
    const land = this.chat?.over ? this.chat.land : this.moving?.over ? this.moving.land : null;
    if (!land) return null;
    if (land.where === "over") return this.marks.has(r.id) ? "over" : null;
    return land.id === r.id ? land.where : null;
  }
  // The terminal's rows A..Z, exactly as it has them: selected whole and
  // copied by the terminal itself, then the clipboard put back as it was
  // (text only: what else was there can't be kept). Reading the screen
  // instead can't place a selection: its rows drift.
  async grabRows(c, cx) {
    let saved = null;
    try { saved = cx.read_from_clipboard(); } catch (_) { saved = null; }
    const [a, z] = c.rows;
    try {
      run("terminal.select", { terminal: c.terminal, at: { row: a, col: 0 }, mode: "cell" });
      for (let i = a; i < z; i++) run("terminal.adjust_selection", { terminal: c.terminal, direction: "down" });
      run("terminal.adjust_selection", { terminal: c.terminal, direction: "line_end" });
      run("terminal.copy", {});
    } catch (e) {
      this.error = { code: "exec", message: `can't read that terminal: ${String(e?.message ?? e)}` };
      cx.notify();
      return null;
    }
    await cx.sleep(COPY_MS);
    let text = null;
    try { text = cx.read_from_clipboard(); } catch (_) { text = null; }
    if (typeof saved === "string") cx.write_to_clipboard(saved);
    return typeof text === "string" ? text : null;
  }
  // The card by the pointer while text is dragged over Rift: how much, from
  // whom, and what letting go would do.
  chatCard(width, height, t) {
    const c = this.chat, land = c.land ?? { where: "list" };
    const r = land.id ? this.rows.find(x => x.id === land.id) : null;
    const n = this.lineOf(r ?? { kind: "none" })?.new ?? null;
    const marked = this.markedLines().length;
    const what = land.where === "over" ? `over the ${count(marked, "marked line")}`
      : land.where === "above" ? (n ? `above line ${n}` : "above this line")
      : land.where === "below" ? (n ? `below line ${n}` : "below this line")
      : "as a change, a message or places";
    const head = `${count(c.n, "line")}${c.from ? ` from ${c.from}` : ""}`;
    const w = 190 * U, h = 34 * U;
    const x = clamp(c.x + 14 * U, 4 * U, Math.max(4 * U, width - w - 4 * U));
    const y = clamp(c.y + 12 * U, 4 * U, Math.max(4 * U, height - h - 4 * U));
    return v_flex().id("rift-chat-card").absolute().left(x).top(y).w(w).px(6 * U).py(4 * U).gap(1 * U).rounded(3)
      .bg(t.popover ?? t.raised).border(1).border_color(CYAN).shadow_md()
      .child(div().text_size(11 * U).text_color(t.foreground).truncate().child(head))
      .child(div().text_size(10 * U).text_color(CYAN).truncate().child(`Let go: ${what}`));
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
    if (action.startsWith("saved:")) { this.saved(action.slice(6), cx); return; }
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
        // Something waiting stays on screen until Enter or Esc.
        if ((r?.kind === "file" || r?.kind === "spot" || r?.kind === "space") && this.held(cx)) break;
        if (r?.kind === "file") this.openFile(r.p, r.r, r.f, cx);
        else if (r?.kind === "spot") this.openSpot(r.i, cx);
        else if (r?.kind === "space") { this.toggleFold(r.p.s.id); this.settle(cx); }
        break;
      case "leave": {
        // On a line of the open diff (or of a place): close it, and back to
        // its file's row, as h goes up a folder in Files. Not while code
        // waits on it.
        const owner = this.openRow();
        if ((r?.kind === "file" || r?.kind === "spot") && r.open) { if (!this.held(cx)) this.close(cx); }
        else if (owner && r && (r.kind === "line" || r.kind === "pair" || (r.kind === "hunk" && !r.c) || r.kind === "pline" || r.kind === "pendhead")) {
          if (this.held(cx)) break;
          const id = owner.id;
          this.close(cx);
          this.build();
          const k = this.rows.findIndex(x => x.id === id);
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
      case "all":
        for (const row of this.rows) if (canMark(row) && (row.kind !== "file" || !this.open)) this.marks.add(row.id);
        this.marks = new Set(this.marks);
        break;
      case "invert":
        for (const row of this.rows) {
          if (!canMark(row)) continue;
          if (this.marks.has(row.id)) this.marks.delete(row.id); else this.marks.add(row.id);
        }
        this.marks = new Set(this.marks);
        break;
      // Esc takes one thing off at a time, then gives the keyboard back.
      case "escape":
        if (this.drop(cx)) break;
        if (this.visual) this.visual = null;
        else if (this.chord) this.chord = null;
        else if (this.marks.size) this.marks = new Set();
        else if (this.open) this.close(cx);
        else if (this.spots) { this.spots = null; this.settle(cx); }
        else if (this.find) this.find = null;
        else if (this.filter) { this.filter = ""; this.settle(cx); }
        else this.quit();
        break;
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
      case "why": this.why(cx); break;
      case "seen": this.markSeen(cx); break;
      case "unseen": this.forgetSeen(cx); break;
      case "discard": this.discard(cx); break;
      case "base": {
        if (this.held(cx)) break;
        const now = this.source();
        const next = SOURCES[(SOURCES.indexOf(now.kind) + 1) % SOURCES.length];
        this.setSource({ kind: next, back: 0 }, cx);
        this.say(next === "seen" ? "Since you last looked" : next === "commit" ? "The last commit's own change \u00b7 H older, L newer" : "Everything since the last commit", cx);
        break;
      }
      case "older": case "newer": {
        if (this.held(cx)) break;
        const now = this.source();
        if (now.kind === "worktree") { this.say("H and L step through reviews or commits: b shows them first", cx); break; }
        const back = Math.max(0, now.back + (action === "older" ? 1 : -1));
        if (back === now.back) {
          this.say(now.kind === "commit" ? "That's the last commit: there is none newer" : "That's your last review: there is none newer", cx);
          break;
        }
        // Rounds of review: as many as the record has, in the repository here.
        if (now.kind === "seen") {
          const rounds = Math.max(0, ...this.roots.map(r => Number(r.rounds) || 0));
          if (back >= rounds) {
            this.say(rounds ? "That's your first review: there is none older" : "No review yet: m marks one", cx);
            break;
          }
        }
        this.setSource({ kind: now.kind, back }, cx);
        break;
      }
      case "wrap": setShared(RIFT_WRAP, !this.wrap()); break;
      case "split":
        if (this.view.size.width < SPLIT_FROM && shared(RIFT_SPLIT) !== true) {
          this.say("The column is too narrow for side by side: drag its edge wider", cx);
        }
        setShared(RIFT_SPLIT, shared(RIFT_SPLIT) !== true);
        break;
      case "reload": this.load(cx, "key"); this.loadDiff(cx); this.say("Reading again\u2026", cx); break;
      case "keys": openKeys("rift"); break;
      default: return;
    }
    this.settle(cx);
    cx.notify();
  }

  // The row's space, for h on a file or a diff line.
  toSpace(cx) {
    const r = this.row();
    if (!r) return;
    const id = r.p?.s?.id;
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

  // WIDTH x HEIGHT design px: the top row (what it's comparing, the wrap and
  // side-by-side boxes), the rows, the which-key box after a first key, and
  // the footer (what's here, or what went wrong).
  render(width, height, cx) {
    this.shown = true;
    if (!this.loadedAt && !this.loading) { this.gitSeen = this.gitMark(); this.load(cx, "first"); }
    // What Rift compares changed elsewhere (another copy, a menu): read
    // again. Quietly: a render may change nothing that asks for another.
    else if (this.srcSeen !== JSON.stringify(this.source()) && !this.loading) {
      this.close(null);
      this.load(cx, "source");
    }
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
      .on_mouse_down("right", (e, cx) => { this.claim(); this.menu(cx); })
      // A press anywhere else: a drag from there (a terminal's highlight)
      // may come in.
      .on_mouse_down_out(e => this.pressOut(e))
      // \u2325 decides what a drag carries, so it is watched while the pointer
      // is anywhere in the window (a modifier never arrives as a key here),
      // and so is a terminal's text being dragged in.
      .on_window_mouse_move((e, cx) => { this.watchAlt(e, cx); this.moveMove(e, cx); this.chatMove(e, cx); })
      .on_window_mouse_up("left", (e, cx) => { this.moveUp(e, cx); this.chatUp(e, cx); })
      // Files from Finder: a diff, a patch, or a message.
      .on_drop((e, cx) => this.dropFiles(e?.paths ?? [], cx))
      .child(this.topRow(width, t))
      .child(this.list(listH, width, t))
      .when(Boolean(this.chord), el => el.child(this.whichKey(width, t)))
      .child(this.footer(t))
      .when(Boolean(this.chat?.over), el => el.child(this.chatCard(width, height, t)));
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
    if (String(action).startsWith("saved:")) { this.saved(action.slice(6), cx); return; }
    const go = {
      reload: () => { this.load(cx, "asked"); this.loadDiff(cx); },
      code: () => this.copy("code", cx),
      json: () => this.copy("json", cx),
      msgpath: () => this.copy("msgpath", cx),
      codepath: () => this.copy("codepath", cx),
      path: () => this.copy("path", cx),
      // The menu's below and above are the line right-clicked, whatever is
      // marked ("over" is the marked lines); on the list, a whole change.
      below: () => this.paste("below", cx, true),
      above: () => this.paste("above", cx, true),
      over: () => this.paste("over", cx),
      paste: () => this.paste("below", cx),
      keep: () => this.keep(cx),
      drop: () => this.drop(cx),
      undo: () => this.undo(cx),
      diff: () => { const r = this.row(); if (r?.kind === "file") this.openFile(r.p, r.r, r.f, cx); },
      place: () => { const r = this.row(); if (r?.kind === "spot") this.openSpot(r.i, cx); },
      seen: () => this.markSeen(cx),
      why: () => this.why(cx),
      unseen: () => this.forgetSeen(cx),
      discard: () => this.discard(cx),
      base: () => this.run("base", cx),
      older: () => this.run("older", cx),
      newer: () => this.run("newer", cx),
      find: () => this.startTyping("find", false, cx),
      findback: () => this.startTyping("find", true, cx),
      filter: () => this.startTyping("filter", false, cx),
      nofind: () => { this.find = null; },
      nofilter: () => { this.filter = ""; this.settle(cx); },
      // A question answered (rift-ask): what it was about.
      yes: () => {
        const a = this.asking;
        this.asking = null;
        if (a?.kind === "discard") this.doDiscard(a.items, cx);
      },
      no: () => { this.asking = null; },
      noplaces: () => { if (!this.held(cx)) { this.close(cx); this.spots = null; this.settle(cx); } },
      wrap: () => setShared(RIFT_WRAP, !this.wrap()),
      split: () => setShared(RIFT_SPLIT, shared(RIFT_SPLIT) !== true),
      close: () => { if (!this.held(cx)) this.close(cx); },
      keys: () => openKeys("rift"),
    }[action];
    go?.();
    void arg;
  }

  claim() { this.view.kbClaim?.(); }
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

  topRow(width, t) {
    const files = this.rows.filter(r => r.kind === "file").length;
    const add = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.add ?? 0), 0), 0);
    const del = this.spaces.reduce((n, p) => n + p.roots.reduce((m, r) => m + (r.del ?? 0), 0), 0);
    const wrap = this.wrap(), split = shared(RIFT_SPLIT) === true, wide = this.view.size.width >= SPLIT_FROM;
    const box = (id, label, on, tip, key, act) => hint(div().id(id).size(15 * U).flex_none().flex().items_center().justify_center()
      .rounded(2).border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_size(10 * U).text_color(on ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), id, tip, key, 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); act(cx); cx.notify(); })
      .child(label);
    const said = this.loading && !this.loadedAt ? "Reading\u2026" : `${count(files, "file")}`;
    const src = this.source();
    const label = src.kind === "seen" ? (src.back ? `${src.back} review${src.back > 1 ? "s" : ""} back` : "since you looked")
      : src.kind === "commit" ? (src.back ? `HEAD~${src.back}` : "last commit") : "since commit";
    const long = src.kind === "seen"
      ? (src.back ? `what changed since the review ${src.back} before your last (H older, L newer)` : "what changed since you last looked (marked reviewed with m; H an older review)")
      : src.kind === "commit" ? `${src.back ? `the commit ${src.back} before the last one` : "the last commit"}: its own change (H older, L newer)`
      : "everything changed since the last commit";
    const base = hint(div().id("rift-base").flex_none().h(15 * U).px(4 * U).flex().items_center().rounded(2)
      .border(1).border_color(src.kind === "worktree" ? t.input : CYAN).when(src.kind !== "worktree", el => el.bg(CYAN + "1f"))
      .text_size(10 * U).text_color(src.kind === "worktree" ? t.muted : CYAN).cursor_pointer().hover(st => st.bg(t.hover)),
      "rift-base", `Compared: ${long} \u00b7 Click: the next of since the last commit, since you looked, one commit`, "b", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.run("base", cx); cx.notify(); })
      .child(label);
    return h_flex().id("rift-top").h(TOP_H).flex_none().px(8 * U).gap(6 * U).items_center().border_b(1).border_color(t.border)
      .when(true, el => hint(el, "rift-top",
        `Rift: ${long}, in every space \u00b7 ${said}${add ? `, +${add}` : ""}${del ? ` ${minus(del)}` : ""}`))
      .child(div().flex_none().text_size(10.5 * U).text_color(CYAN).child("RIFT"))
      .child(base)
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.muted).child(said))
      .when(add > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(GREEN).child(`+${add}`)))
      .when(del > 0, el => el.child(div().flex_none().text_size(10.5 * U).text_color(RED).child(minus(del))))
      .child(this.findButton(t))
      .child(box("rift-wrap", "w", wrap, wrap ? "Long lines wrap \u00b7 Click: one row each, scrolling sideways"
        : "Long lines scroll sideways \u00b7 Click: wrap them", "w", () => setShared(RIFT_WRAP, !wrap)))
      .child(box("rift-split", "\u2016", split, wide || split ? (split ? "Side by side \u00b7 Click: one column"
        : "One column \u00b7 Click: side by side") : "Side by side needs a wider column \u00b7 Click: turn it on anyway",
        "|", () => setShared(RIFT_SPLIT, !split)));
  }

  // Find, filter and the saved searches, for the mouse (/ f S for keys): lit
  // while a find or a filter is on.
  findButton(t) {
    const on = Boolean(this.find?.text || this.filter);
    const what = [this.find?.text ? `finding \u201c${this.find.text}\u201d` : "", this.filter ? `filter \u201c${this.filter}\u201d` : ""]
      .filter(Boolean).join(", ");
    return hint(div().id("rift-find").size(15 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER + "1f"))
      .text_color(on ? AMBER : t.muted).cursor_pointer().hover(st => st.bg(t.hover)), "rift-find",
      `Find${what ? ` (${what})` : ""} \u00b7 Click: find, filter the files, or a saved search (TODOs, debug prints\u2026)`, "/", 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); this.findMenu(cx); })
      .child(svg("mods/ram/icons/search.svg").size(10 * U));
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
      const text = this.loading ? "Reading\u2026" : this.error ? this.error.message : "No space with a folder yet";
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
    const kb = this.keyboard();
    box.children(shown.map(({ r, i }) => this.draw(r, i, kb, width, t)));
    // Text dragged in over something that isn't a line goes to the whole
    // list (a diff, a message, file:line places): the list says so.
    if (this.chat?.over && this.chat.land?.where === "list") {
      box.child(div().id("rift-drop-list").absolute().top(0).left(0).right(0).bottom(0).border(2).border_color(CYAN).rounded(2));
    }
    if (shown.length < this.rows.length) {
      const th = Math.max(14 * U, listH * shown.length / this.rows.length);
      const y = (listH - th) * this.top / Math.max(1, this.rows.length - shown.length);
      box.child(div().id("rift-scrollbar").absolute().right(1).top(y).w(3 * U).h(th).rounded(2).bg(t.border));
    }
    return box;
  }

  draw(r, i, kb, width, t) {
    const here = kb && i === this.at;
    const el = r.kind === "spothead" ? this.spotHead(r, t)
      : r.kind === "spot" ? this.spotRow(r, t)
      : r.kind === "pendhead" ? this.pendHead(r, t)
      : r.kind === "pendfile" ? this.pendFile(r, t)
      : r.kind === "pline" ? this.lineRow(r, t, true)
      : r.kind === "space" ? this.spaceRow(r, t)
      : r.kind === "repo" ? this.repoRow(r, t)
      : r.kind === "note" ? this.noteRow(r, t)
      : r.kind === "file" ? this.fileRow(r, t)
      : r.kind === "hunk" ? this.hunkRow(r, t)
      : r.kind === "pair" ? this.pairRow(r, width, t)
      : this.lineRow(r, t);
    // What / found, lit on every row that has it.
    const lit = this.found(r) ? el.relative().child(div().id(`rift-found-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(AMBER)) : el;
    // The row the keyboard is on, outlined over the row itself so nothing
    // shifts as it moves (as Files draws its cursor).
    if (lit !== el) return here ? lit.child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(2).border(1).border_color(CYAN)) : lit;
    return here
      ? el.relative().child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(2).border(1).border_color(CYAN))
      : el;
  }

  spaceRow(r, t) {
    const { p, add, del, files } = r, open = !this.fold.has(p.s.id);
    const sum = this.view.gitInfo?.summary(p.s, panes());
    const marks = sum?.marks ?? [];
    const arrow = div().w(9 * U).flex_none().text_size(9 * U).text_color(t.dim).child(open ? "\u25be" : "\u25b8");
    return hint(h_flex().id(`rift-${r.id}`).h(SPACE_ROW).flex_none().pl(TREE_X - 4 * U).pr(6 * U).gap(5 * U).items_center()
      .cursor_pointer().when(p.s.active, el => el.bg(AMBER + "14")).hover(st => st.bg(t.hover)), `rift-${r.id}`,
      `${p.s.name}${p.machine ? ` @${p.machine}` : ""}: ${count(files, "changed file")}`
      + ` \u00b7 Click: ${open ? "fold it" : "its files"}`)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      // A right-click is about this space (its menu pastes a change into it,
      // or reviews its files), as one on a line or a file is about that.
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); })
      .on_click((_e, cx) => { cx.stop_propagation(); if (!this.held(cx)) { this.toggleFold(p.s.id); this.settle(cx); } cx.notify(); })
      .child(arrow)
      .child(div().flex_none().text_size(10.5 * U).text_color(p.machine ? ROM : CYAN).child(ADDR(p.i)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold()
        .text_color(p.s.active ? AMBER : t.foreground).child(p.s.name))
      .when(add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${add}`)))
      .when(del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(del))))
      .when(!add && !del && marks.length > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(t.dim)
        .child(marks[0].short)));
  }

  // A waiting change's own line: what it is, who it's from, and its ✓ and ✕
  // (Enter and Esc). Code waiting on a line is moved by dragging this line
  // onto another (J and K step it).
  pendHead(r, t) {
    const c = r.c, p = r.p;
    const many = this.roots.filter(x => !x.error && (x.repo || x.ok)).length > 1;
    const repo = c && many ? (this.roots.find(x => x.root === c.root)?.repo?.name ?? baseName(c.root)) : null;
    const what = c
      ? `${count(c.files.length, "file")}${c.from && c.from !== "you" ? ` from ${c.from}` : ""}${repo ? ` in ${repo}` : ""}`
      : `${count(p.lines.length, "line")}${p.from ? ` from ${p.from}` : ""} ${p.lost ? "waiting: what it goes beside isn't in the diff any more"
        : `to ${p.mode === "replace" ? `replace lines ${p.first}\u2013${p.last}` : p.mode === "above" ? `put above line ${p.at}` : `put below line ${p.at}`}`}`;
    const bad = c ? !c.lands : p.lost;
    const movable = Boolean(p) && !p.lost;
    const button = (id, label, tip, key, act, color, off = false) => hint(h_flex().id(id).flex_none().h(14 * U).px(5 * U).items_center()
      .rounded(2).border(1).border_color(off ? t.border : color).text_size(9.5 * U).text_color(off ? t.dim : color)
      .when(!off, el => el.cursor_pointer().hover(st => st.bg(color + "33"))), id, tip, key, 1)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); if (!off) act(cx); cx.notify(); })
      .child(label);
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(AMBER + (this.moving ? "33" : "1f")).border_t(1).border_b(1).border_color(bad ? RED : AMBER)
      .when(movable, el => el.cursor_grab())
      .when(movable, el => el.on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.moving = { over: false, land: null }; cx.notify(); })),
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
  pendFile(r, t) {
    const on = r.c.ticked.has(r.path), f = r.f;
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP).pr(6 * U).gap(6 * U)
      .items_center().cursor_pointer().hover(st => st.bg(t.hover)), `rift-${r.id}`,
      `${f.path}: +${f.add} ${minus(f.del)} \u00b7 Click: ${on ? "leave it out" : "put it back in"}`)
      .on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.tickFile(r.path); cx.notify(); })
      .child(div().size(10 * U).flex_none().flex().items_center().justify_center().rounded(2)
        .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER))
        .text_size(8 * U).text_color("#0a100d").child(on ? "\u2713" : ""))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(on ? t.foreground : t.dim).child(f.path))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del))));
  }

  repoRow(r, t) {
    const repo = r.r.repo;
    return h_flex().id(`rift-${r.id}`).h(NOTE_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).items_center()
      .text_size(10 * U).text_color(t.dim)
      .child(div().min_w(0).truncate().child(`${repo?.name ?? baseName(r.r.root)} \u00b7 ${repo?.branch ?? "detached"}`));
  }

  noteRow(r, t) {
    const el = h_flex().id(`rift-${r.id}`).relative().h(NOTE_ROW).flex_none().pl(TREE_X + TREE_STEP * (r.depth ?? 1)).pr(6 * U)
      .items_center().text_size(10 * U).text_color(r.bad ? RED : r.said ? t.foreground : t.dim)
      // A space's own note ("Nothing changed here"): a right-click is about
      // that space, as on its row.
      .when(Boolean(r.p), e2 => e2.on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); }))
      .child(div().min_w(0).truncate().child(r.text));
    // Words a message or a reply said, set off as a review's comment is: a
    // bar down their left, in the colour of things waiting on you.
    return r.said
      ? el.bg(AMBER + "12").child(div().absolute().top(0).bottom(0).left(TREE_X + TREE_STEP * (r.depth ?? 1) - 5 * U).w(2 * U).bg(AMBER))
      : el;
  }

  // The list of places: how many, from what, and how to put it away.
  spotHead(r, t) {
    const s = r.s, n = s.items.length;
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X).pr(6 * U).gap(6 * U).items_center()
      .bg(CYAN + "14").border_t(1).border_b(1).border_color(CYAN), `rift-${r.id}`,
      `${count(n, "place")} ${s.what} \u00b7 Enter on one shows its lines \u00b7 Esc puts the list away`)
      .child(div().flex_none().px(3 * U).rounded(2).bg(CYAN).text_size(9.5 * U).text_color("#0a100d").child("PLACES"))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.foreground).child(`${count(n, "place")} ${s.what}`))
      .child(div().flex_none().text_size(10 * U).text_color(t.dim).child("Esc closes"));
  }
  // One place: the file and its lines, where it is now if it moved, and the
  // start of its note.
  spotRow(r, t) {
    const q = r.q, [a, b] = q.at ?? q.lines;
    const parts = q.path.split("/"), name = parts.pop(), dir = parts.length ? `${parts.join("/")}/` : "";
    const state = q.state === "moved" ? `moved from ${spanWords(q.lines)}` : q.state === "changed" ? "changed"
      : q.state === "twice" ? "in it twice" : q.state === "missing" ? "no such file" : "";
    const bad = q.state === "changed" || q.state === "twice" || q.state === "missing";
    return hint(h_flex().id(`rift-${r.id}`).h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP).pr(6 * U).gap(6 * U)
      .items_center().cursor_pointer()
      .when(r.open, el => el.bg(t.selected)).when(!r.open, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${q.path} ${spanWords([a, b])}${state ? ` (${state})` : ""}${q.note ? ` \u00b7 ${q.note}` : ""}`
      + ` \u00b7 Click: ${r.open ? "hide its lines" : "show its lines"}`)
      .on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.openSpot(r.i, cx); })
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); })
      .child(h_flex().flex_none().max_w(220 * U).min_w(0).text_size(11 * U)
        .child(div().min_w(0).truncate().text_color(t.dim).child(dir))
        .child(div().flex_none().text_color(r.open ? AMBER : t.foreground).child(name)))
      .child(div().flex_none().text_size(10 * U).text_color(CYAN).child(a === b ? `:${a}` : `:${a}\u2013${b}`))
      .when(Boolean(state), el => el.child(div().flex_none().text_size(10 * U).text_color(bad ? RED : t.dim).child(state)))
      .child(div().flex_1().min_w(0).truncate().text_size(10 * U).text_color(t.muted ?? t.dim).child(q.note ?? ""));
  }

  fileRow(r, t) {
    const { f, depth } = r, marked = this.marks.has(r.id);
    const parts = f.path.split("/"), name = parts.pop(), dir = parts.length ? `${parts.join("/")}/` : "";
    const words = f.binary ? "binary" : `+${f.add} ${minus(f.del)}`;
    // Since the last commit, a file you've reviewed as it is gets a tick;
    // who made its change (when Rift saw it happen) comes last.
    const reviewed = r.r.source?.kind === "worktree" && Boolean(r.r.seen) && Array.isArray(r.r.unseen) && !r.r.unseen.includes(f.path);
    const who = this.whoOf(r.r, f);
    const said = hint(h_flex().id(`rift-${r.id}`).relative().h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP * depth).pr(6 * U)
      .gap(6 * U).items_center().cursor_pointer()
      .when(r.open || marked, el => el.bg(t.selected)).when(!r.open && !marked, el => el.hover(st => st.bg(t.hover))), `rift-${r.id}`,
      `${f.path}: ${f.untracked ? "new file" : words}${f.old_path ? `, was ${f.old_path}` : ""}`
      + `${reviewed ? ", reviewed as it is" : ""}${who ? `, changed by ${who}` : ""}`
      + ` \u00b7 Click: ${r.open ? "close its diff" : "its diff"} \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu`)
      .on_mouse_down("left", (e, cx) => this.press(r, e, cx))
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); })
      .on_click((_e, cx) => { cx.stop_propagation(); })
      .child(div().w(9 * U).flex_none().text_size(10.5 * U).text_color(LETTER[f.status] ?? AMBER).child(f.status))
      .child(h_flex().flex_1().min_w(0).text_size(11 * U)
        .child(div().min_w(0).truncate().text_color(t.dim).child(dir))
        .child(div().flex_none().max_w(200 * U).truncate().text_color(r.open ? AMBER : reviewed ? t.dim : t.foreground).child(name)))
      .when(reviewed, el => el.child(div().id(`rift-seen-${r.id}`).flex_none().text_size(10 * U).text_color(GREEN).child("\u2713")))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del))))
      .when(Boolean(who), el => el.child(div().id(`rift-who-${r.id}`).flex_none().max_w(90 * U).truncate().text_size(9.5 * U)
        .text_color(who === "not an agent" ? t.dim : t.muted).child(who)));
    return this.dragFrom(said, r);
  }

  // A press on a row: ⌘ or shift mark, a plain press opens the file's diff.
  press(r, ev, cx) {
    cx.stop_propagation();
    this.claim();
    const m = ev?.modifiers ?? {};
    const i = this.rows.indexOf(r);
    if (i >= 0) { this.at = i; this.atId = r.id; }
    if (m.platform || m.control) { this.mark(r.id); cx.notify(); return; }
    if (m.shift) {
      const from = this.rows.findIndex(x => this.marks.has(x.id) && x.kind === r.kind);
      this.visual = { mode: "set", from: from < 0 ? i : from };
      this.markRange(this.visual.from, i);
      this.visual = null;
      cx.notify();
      return;
    }
    if (r.kind === "file") this.openFile(r.p, r.r, r.f, cx);
    else cx.notify();
  }

  // One change's header. Inside a change waiting to go in it has a tick box
  // of its own, so one change of a file can be left out while the rest goes
  // in.
  hunkRow(r, t) {
    const h = r.hunk, pend = Boolean(r.c);
    // A file shown as it is: which of its lines these are.
    if (r.show) {
      const last = h.new_start + Math.max(0, h.new_lines - 1);
      return h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
        .items_center().bg(t.raised).text_size(10 * U).text_color(t.dim)
        .child(div().flex_none().child(`lines ${h.new_start}\u2013${last}${r.total ? ` of ${r.total}` : ""}`))
        .child(div().flex_1().min_w(0).truncate().child("as the file is now"));
    }
    if (!pend) {
      return h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
        .items_center().bg(t.raised).text_size(10 * U).text_color(t.dim)
        .child(div().flex_none().child(`@@ ${h.new_start},${h.new_lines}`))
        .child(div().flex_1().min_w(0).truncate().child(h.section ?? ""));
    }
    const on = this.hunkOn(r.path, r.hi);
    return hint(h_flex().id(`rift-${r.id}`).h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U)
      .items_center().bg(t.raised).text_size(10 * U).text_color(t.dim)
      .cursor_pointer().hover(st => st.bg(t.hover)), `rift-${r.id}`,
      `Change ${r.hi + 1} of ${r.path} \u00b7 Click: ${on ? "leave it out" : "put it back in"}`)
      .on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.tickHunk(r.path, r.hi); cx.notify(); })
      .child(div().size(10 * U).flex_none().flex().items_center().justify_center().rounded(2)
        .border(1).border_color(on ? AMBER : t.input).when(on, el => el.bg(AMBER))
        .text_size(8 * U).text_color("#0a100d").child(on ? "\u2713" : ""))
      .child(div().flex_none().child(`@@ ${h.new_start},${h.new_lines}`))
      .child(div().flex_1().min_w(0).truncate().child(h.section ?? ""));
  }

  // One line of a diff, in one column: its number, then its text in pieces.
  lineRow(r, t, waiting = false) {
    const { line } = r, marked = !waiting && this.marks.has(r.id);
    const kind = line.kind;
    const bg = kind === "+" ? ADD_BG : kind === "-" ? DEL_BG : null;
    const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
    const wordBg = kind === "+" ? ADD_WORD : DEL_WORD;
    const number = kind === "-" ? line.old : line.new;
    const text = h_flex().flex_1().min_w(0).when(!this.wrap(), el => el.overflow_hidden())
      .when(this.wrap(), el => el.flex_wrap())
      .children(pieces(line, fg, wordBg, t).map(p => div().flex_none()
        .when(Boolean(p.bg), el => el.bg(p.bg).rounded(1)).text_color(p.color).child(p.text)));
    const el = hint(h_flex().id(`rift-${r.id}`).relative().min_h(DIFF_ROW).flex_none()
      .pl(TREE_X + TREE_STEP * r.depth).pr(6 * U).gap(6 * U).items_start().cursor_pointer()
      .font_family(settings()?.font_family ?? "JetBrains Mono").text_size(DIFF_SIZE)
      .when(Boolean(bg), el2 => el2.bg(bg))
      .when(marked, el2 => el2.bg(t.selected))
      .when(!marked && !waiting, el2 => el2.hover(st => st.bg(kind === " " ? t.hover : (bg ?? t.hover))))
      .when(marked || waiting, el2 => el2.child(div().absolute().left(0).top(0).bottom(0).w(3 * U).bg(waiting ? CYAN : AMBER)))
      .when(this.landsOn(r) === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(this.moving ? AMBER : CYAN)))
      .when(this.landsOn(r) === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(this.moving ? AMBER : CYAN)))
      .when(this.landsOn(r) === "over", el2 => el2.bg(CYAN + "33")),
      `rift-${r.id}`, waiting ? "Waiting to go in \u00b7 Enter keeps it \u00b7 Esc drops it"
        : `${kind === "+" ? "added" : kind === "-" ? "removed" : "unchanged"} line ${number ?? ""}`
      + ` \u00b7 Click: mark it \u00b7 \u2318-click: one more \u00b7 Shift-click: a range`)
      .when(!waiting, el2 => el2.on_mouse_down("left", (e, cx) => this.pressLine(r, e, cx))
        .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); }))
      .when(waiting, el2 => el2.on_mouse_down("left", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); }))
      .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim).child(number === undefined || number === null ? "" : String(number)))
      .child(div().w(6 * U).flex_none().text_color(waiting ? CYAN : kind === "+" ? GREEN : kind === "-" ? RED : t.dim)
        .child(waiting ? "\u00b7" : kind.trim()))
      .child(text);
    return this.dragFrom(el, r);
  }

  // Side by side: the removed line left, the added one right.
  pairRow(r, width, t) {
    const [left, right] = r.pair;
    const half = Math.max(60 * U, (width - (TREE_X + TREE_STEP * r.depth) - 8 * U) / 2);
    const side = (line, which) => {
      const kind = line?.kind ?? " ";
      const bg = !line ? t.canvas : kind === "+" ? ADD_BG : kind === "-" ? DEL_BG : null;
      const fg = kind === "+" ? ADD_FG : kind === "-" ? DEL_FG : t.foreground;
      const number = which === "left" ? line?.old : line?.new;
      return h_flex().id(`rift-${r.id}-${which}`).w(half).flex_none().gap(4 * U).items_start().overflow_hidden()
        .when(Boolean(bg), el => el.bg(bg))
        .child(div().w(NUM_W).flex_none().text_right().text_color(t.dim)
          .child(number === undefined || number === null ? "" : String(number)))
        .child(h_flex().flex_1().min_w(0).overflow_hidden()
          .children(line ? pieces(line, fg, kind === "+" ? ADD_WORD : DEL_WORD, t).map(p =>
            div().flex_none().when(Boolean(p.bg), el => el.bg(p.bg).rounded(1))
              .text_color(p.color).child(p.text)) : []));
    };
    const marked = this.marks.has(r.id);
    const lit = this.landsOn(r), bar = this.moving ? AMBER : CYAN;
    const say = [left?.kind === "-" ? `removed line ${left.old}` : null,
      right ? `${right.kind === "+" ? "added" : "unchanged"} line ${right.new}` : null].filter(Boolean).join(", ")
      || "git's note: no newline at the end";
    const el = hint(h_flex().id(`rift-${r.id}`).relative().min_h(DIFF_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth)
      .gap(4 * U).items_start().cursor_pointer()
      .font_family(settings()?.font_family ?? "JetBrains Mono").text_size(DIFF_SIZE)
      .when(marked, el => el.bg(t.selected))
      .when(lit === "above", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).top(0).h(2 * U).bg(bar)))
      .when(lit === "below", el2 => el2.child(div().id(`rift-land-${r.id}`).absolute().left(0).right(0).bottom(0).h(2 * U).bg(bar)))
      .when(lit === "over", el2 => el2.bg(CYAN + "33")),
      `rift-${r.id}`, `${say} \u00b7 Click: mark it \u00b7 \u2318-click: one more \u00b7 Shift-click: a range`)
      .on_mouse_down("left", (e, cx) => this.pressLine(r, e, cx))
      .on_mouse_down("right", (e, cx) => { this.grab(e, cx); this.goTo(r, cx); this.menu(cx); })
      .child(side(left, "left"))
      .child(side(right, "right"));
    return this.dragFrom(el, r);
  }

  // A row that is part of what's picked drags the file Rift wrote for it: the
  // message, or (with \u2325 held before the press) just the code. A terminal
  // it is dropped on types that path, which is how the chat gets it.
  dragFrom(el, r) {
    const out = this.outShown;
    if (!out?.path) return el;
    const mine = r.kind === "file"
      ? this.markedFiles().some(x => x.id === r.id) || (!this.marks.size && this.row()?.id === r.id)
      : this.marks.has(r.id) || (!this.marks.size && this.row()?.id === r.id);
    if (!mine) return el;
    const path = this.alt && out.codePath ? out.codePath : out.path;
    return el.drag_paths([path], { on: out.machine ?? null });
  }

  // \u2325 is watched on every pointer move in the window, so the rows already
  // carry the code's file by the time the press starts a drag.
  watchAlt(e, cx) {
    const alt = Boolean(e?.modifiers?.alt);
    if (alt !== this.alt) { this.alt = alt; cx.notify(); }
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

  pressLine(r, ev, cx) {
    cx.stop_propagation();
    this.claim();
    const m = ev?.modifiers ?? {}, i = this.rows.indexOf(r);
    if (i >= 0) { this.at = i; this.atId = r.id; }
    if (m.platform || m.control) this.mark(r.id);
    else if (m.shift) {
      const from = this.rows.findIndex(x => this.marks.has(x.id));
      this.visual = { mode: "set", from: from < 0 ? i : from };
      this.markRange(this.visual.from, i);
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
    // A line being typed (find or filter) takes the footer.
    if (this.typing) {
      const label = this.typing.kind === "filter" ? "Filter" : this.typing.back ? "Find \u2191" : "Find";
      return h_flex().id("rift-foot").h(FOOT_H).flex_none().px(8 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
        .child(div().flex_none().text_size(10.5 * U).text_color(AMBER).child(label))
        .child(div().id("rift-line").flex_1().min_w(0).h(16 * U).px(4 * U).flex().items_center().rounded(2)
          .border(1).border_color(AMBER).bg(t.background ?? t.chrome).cursor_text()
          .on_mouse_down("left", stop)
          .child(Input.new(this.typing.state).h_full().text_size(10.5 * U).text_color(t.foreground)));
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
      said = `${text} \u00b7 y copies the code, c j the JSON, c c the file's path \u00b7 Drag: to a terminal`;
    } else if (this.find && !this.open) {
      const n = this.rows.filter(r => this.found(r)).length;
      text = `find \u201c${this.find.text}\u201d: ${count(n, "match", "matches")} \u00b7 n N`;
      color = AMBER;
      said = `${text} \u00b7 Esc stops finding`;
    } else if (this.filter && !this.open) {
      text = `filter \u201c${this.filter}\u201d \u00b7 Esc clears it`;
      color = AMBER;
      said = `Only the changed files whose path has \u201c${this.filter}\u201d \u00b7 f changes it, Esc clears it`;
    } else if (this.spots && !this.open) {
      text = `${count(this.spots.items.length, "place")} \u00b7 Enter shows one`;
      color = CYAN;
      said = `${text} \u00b7 Esc puts the list away`;
    } else if (this.open) {
      text = `${this.open.path}${this.diff?.language ? ` \u00b7 ${this.diff.language}` : ""}`;
      said = `${this.open.path} in ${baseName(this.open.root)}${this.open.machine ? ` on ${this.open.machine}` : ""}`;
    } else if (this.loading) { text = "Reading\u2026"; }
    const row = h_flex().id("rift-foot").h(FOOT_H).flex_none().px(8 * U).gap(8 * U).items_center()
      .border_t(1).border_color(t.border)
      .child(div().id("rift-said").flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(color).child(text));
    if (e) row.on_mouse_down("left", (ev, cx) => { this.grab(ev, cx); this.showError(cx); });
    return said ? hint(row, "rift-foot", said, e ? "" : "") : row;
  }

  // The right-click menu (RiftMenu, a popup at the pointer): what it offers
  // depends on what is picked, and its answer comes back through RIFT_DO.
  menu(cx) {
    cx?.stop_propagation?.();
    const p = this.picks();
    const props2 = { role: "rift-menu", picked: p.kind, lines: p.kind === "lines" ? p.lines.length : 0,
      files: p.kind === "files" ? p.files.length : 0, open: Boolean(this.open), waiting: Boolean(this.pending || this.change),
      bad: Boolean(this.change ? !this.change.lands : this.pending?.lost),
      undos: this.undos.length, marked: this.marks.size, spot: this.row()?.kind === "spot",
      places: Boolean(this.spots), source: this.source().kind, review: this.reviewFiles().length,
      seen: Boolean((this.row()?.r ?? this.openRow()?.r)?.seen) };
    openOverlay({ mod: "ram", kind: "popup", width: 260, height: riftMenuHeight(riftMenuItems(props2)), props: props2 });
  }
  // The top row's find button: find, filter, and the saved searches.
  findMenu(cx) {
    cx?.stop_propagation?.();
    const props2 = { role: "rift-menu", finding: true, find: Boolean(this.find?.text), filter: this.filter || "" };
    openOverlay({ mod: "ram", kind: "popup", width: 300, height: riftMenuHeight(riftMenuItems(props2)), props: props2 });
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
      : this.chord ? `${riftKeyWord(this.chord)}\u2026`
      : this.visual ? (this.visual.mode === "unset" ? "UNMARK" : "VISUAL") : "RIFT",
      keys: riftBarKeys({ chord: this.chord, visual: this.visual?.mode, open: Boolean(this.open),
        waiting: Boolean(this.pending || this.change), files: Boolean(this.change),
        marked: this.marks.size > 0, places: Boolean(this.spots), commit: this.source().kind === "commit",
        typing: this.typing?.kind ?? null }) } : null;
    const now = shared(RIFT_BAR) ?? null;
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    setShared(RIFT_BAR, next);
    void cx;
  }
  dropBar() { if (shared(RIFT_BAR)) setShared(RIFT_BAR, null); }
}

// ---------------------------------------------------------------- helpers

// Rows a mark can go on: a line of the open diff, or a file.
// Is terminal cell C inside selection SEL (in reading order, either way
// round)?
function cellIn(c, sel) {
  const key = x => x.row * 1e7 + x.col;
  const [a, b] = [key(sel.start), key(sel.end)].sort((x, y) => x - y);
  return key(c) >= a && key(c) <= b;
}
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

function canMark(r) {
  return r.kind === "line" || r.kind === "pair" || r.kind === "file";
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

// ---------------------------------------------------------------- the error window

// A whole error (role "rift-error"), as the program wrote it: what it is, in
// words, and where. Copy puts all of it on the clipboard, so it can go
// straight to an agent; Esc or q closes it.
// ---------------------------------------------------------------- why did the agent write this?

// The window W opens (role "rift-why"): the line, when Kiro wrote it and in
// which session, the prompt it was answering and what it said after. y
// copies all of it (to send back with a question), Esc closes.
export class RiftWhy {
  constructor(cx) {
    this.p = { ...(props() ?? {}) };
    this.copied = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }
  text() {
    const p = this.p;
    return [`${p.path}: ${String(p.line ?? "").trim()}`, `Written by Kiro${p.when ? ` at ${p.when}` : ""}${p.title ? ` (session: ${p.title})` : ""}`,
      "", "The prompt:", p.prompt ?? "", "", "What Kiro said:", p.said || "(nothing yet)"].join("\n");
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
    const when = String(p.when ?? "").replace("T", " ").replace(/\.\d+Z$|Z$/, " UTC");
    const block = (id, label, text) => v_flex().id(id).flex_none().gap(3 * U)
      .child(div().text_size(10 * U).text_color(t.dim).child(label))
      .child(div().text_size(11.5 * U).text_color(t.foreground).child(text || "\u2014"));
    const copy = hint(h_flex().id("rift-why-copy").h(24 * U).px(10 * U).gap(6 * U).flex_none().items_center().rounded(3)
      .bg(this.copied ? t.raised : AMBER).text_color(this.copied ? t.foreground : t.accent_foreground ?? "#0a100d")
      .cursor_pointer().hover(st => st.opacity(0.85)), "rift-why-copy",
      "Copy the line, the prompt and what Kiro said \u00b7 Click: onto the clipboard", "y")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.copy(cx); })
      .child(div().text_size(11.5 * U).font_semibold().child(this.copied ? "Copied" : "Copy"));
    return v_flex().id("ram-rift-why").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().id("rift-why-head").h(36 * U).flex_none().px(14 * U).gap(8 * U).items_center()
        .border_b(1).border_color(t.border)
        .child(div().flex_none().text_size(12.5 * U).font_semibold().text_color(CYAN).child("Why Kiro wrote this"))
        .child(div().flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(t.dim)
          .child(`${when}${p.title ? ` \u00b7 ${p.title}` : ""}`))
        .child(copy))
      .child(v_flex().flex_1().min_h(0).p(14 * U).gap(12 * U).overflow_y_scrollbar()
        .child(v_flex().flex_none().gap(3 * U)
          .child(div().text_size(10 * U).text_color(t.dim).child(p.path ?? ""))
          .child(div().px(6 * U).py(3 * U).rounded(2).bg(ADD_BG).text_color(ADD_FG).text_size(DIFF_SIZE)
            .font_family(settings()?.font_family ?? "JetBrains Mono").child(String(p.line ?? ""))))
        .child(block("rift-why-prompt", "Your prompt", p.prompt))
        .child(block("rift-why-said", "What Kiro said after", p.said)))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "copy it all"], ["Esc", "close"]])));
  }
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
// paste, and what to do with a change that's waiting; as Files' menu does,
// only what applies to what was right-clicked (a line, a file, a place, the
// list), with what can't be done just now dimmed. The top row's find button
// opens the same menu with P.finding: find, filter, the saved searches.
// Each item is { id, label, icon, key, keys (what picks it in the menu: one
// key, one item), line, off }.
export function riftMenuItems(p) {
  const it = (id, label, name, key, keys, more = {}) => ({ id, label,
    icon: name.includes("/") ? name : `mods/ram/icons/${name}.svg`, key, keys, ...more });
  if (p.waiting) return [
    it("keep", "Keep it", "frame/settings/check.svg", "\u23ce", [], { off: Boolean(p.bad) }),
    it("drop", "Drop it", "mods/pane/close.svg", "Esc", []),
    it("undo", "Undo the last change", "frame/settings/refresh.svg", "u", ["u"], { line: true, off: !p.undos }),
  ];
  if (p.finding) return [
    it("find", "Find\u2026", "search", "/", ["/"]),
    it("filter", "Filter the files\u2026", "eye", "f", ["f"]),
    ...(p.find ? [it("nofind", "Stop finding", "mods/pane/close.svg", "Esc", [])] : []),
    ...(p.filter ? [it("nofilter", `Clear the filter \u201c${p.filter}\u201d`, "mods/pane/close.svg", "Esc", [])] : []),
    ...RIFT_KEYS.filter(x => x[1].startsWith("saved:")).map(([keys, action, words], i) =>
      it(action, words[0].toUpperCase() + words.slice(1), "search", keys[0], [keys[0].split(" ").pop()], { line: i === 0 })),
  ];
  const lines = p.picked === "lines", files = p.picked === "files", commit = p.source === "commit";
  const paste = `${MENU_ICONS}paste.svg`;
  const items = [];
  if (lines) items.push(
    it("code", "Copy the code", `${MENU_ICONS}copy.svg`, "y", ["y", "cmd-c"]),
    it("json", "Copy the JSON", "file-code", "c j", []),
    it("msgpath", "Copy the JSON's path", "link", "c m", []),
    it("codepath", "Copy the code's path", "link", "c y", []),
    it("path", "Copy the file's path", "link", "c c", ["c"]),
    it("below", "Paste below this line", paste, "p", ["p", "cmd-v"], { line: true }),
    it("above", "Paste above this line", paste, "P", ["P"]),
    it("over", p.marked > 1 ? `Paste over the ${p.marked} marked lines` : "Paste over this line", paste, "", []),
    it("why", "Why Kiro wrote this line", "search", "W", ["W"], { line: true, off: p.lines !== 1 }));
  else if (files) items.push(
    ...(p.files === 1 ? [it("diff", "Open its diff", "external", "l", ["l"])] : []),
    it("json", "Copy the JSON", "file-code", "c j", [], { line: p.files === 1 }),
    it("msgpath", "Copy the JSON's path", "link", "c m", []),
    it("path", p.files > 1 ? "Copy the first file's path" : "Copy the file's path", "link", "c c", ["c"]),
    it("paste", "Paste a change", paste, "p", ["p", "cmd-v"], { line: true }));
  else if (p.spot) items.push(
    it("place", "Show its lines", "external", "l", ["l"]),
    it("path", "Copy the file's path", "link", "c c", ["c"]));
  else items.push(it("paste", "Paste a change (a diff, a message, file:line places)", paste, "p", ["p", "cmd-v"]));
  if (p.places) items.push(it("noplaces", "Put the places away", "mods/pane/close.svg", "Esc", [], { line: !p.spot }));
  if (!commit && (lines || files || p.review)) items.push(
    it("seen", "Reviewed: keep it", "frame/settings/check.svg", "m", ["m"], { line: true, off: !p.review }),
    ...(lines || files ? [it("discard", "Throw the change away\u2026", "trash", "d", ["d"])] : []));
  if (p.seen) items.push(it("unseen", "Forget what was reviewed here", "mods/pane/close.svg", "M", ["M"], { line: commit || !(lines || files || p.review) }));
  items.push(
    it("base", p.source === "worktree" ? "Compare: since you last looked" : p.source === "seen" ? "Compare: one commit's own change" : "Compare: since the last commit",
      "frame/settings/refresh.svg", "b", ["b"], { line: true }),
    ...(p.source !== "worktree" ? [it("older", p.source === "seen" ? "An older review" : "An older commit", "external", "H", ["H"]),
      it("newer", p.source === "seen" ? "A newer review" : "A newer commit", "external", "L", ["L"])] : []),
    it("undo", "Undo the last thing Rift did", "frame/settings/refresh.svg", "u", ["u"], { line: true, off: !p.undos }),
    it("reload", "Read the repositories again", "frame/settings/refresh.svg", "R", ["R"]),
    it("keys", "Every key", "frame/settings/keyboard.svg", "~", ["~"]));
  return items;
}
// A menu's height, as Herdr's are measured: rows of 31, dividers of 9, 10 of padding.
export const riftMenuHeight = items => 10 + items.length * 31 + items.filter((x, i) => i > 0 && x.line).length * 9;

// The menu itself (role "rift-menu"), drawn as RAM's other menus are: ↑↓
// (j k) and Enter, or an item's own key; Esc closes. A pick goes to the side
// column (shared RIFT_DO), which does it.
export class RiftMenu {
  constructor(cx) {
    this.at = Math.max(0, this.items().findIndex(x => !x.off));
    this.handle = cx.focus_handle();
    this.handle.focus();
  }
  items() { return riftMenuItems(props() ?? {}); }
  pick(it) {
    if (!it || it.off) return;
    setShared(RIFT_DO, { at: Date.now(), action: it.id, arg: null });
    closeOverlay(props()?.overlay);
  }
  key(e, list, cx) {
    const k = e.key, ks = e.keystroke ?? k, ch = e.key_char;
    const step = by => {
      for (let n = 1; n <= list.length; n++) {
        const i = (this.at + by * n + list.length * n) % list.length;
        if (!list[i].off) { this.at = i; return; }
      }
    };
    if (k === "escape") closeOverlay(props()?.overlay);
    else if (k === "down" || ks === "j") step(1);
    else if (k === "up" || ks === "k") step(-1);
    else if (k === "enter") this.pick(list[this.at]);
    else {
      const it = list.find(x => x.keys.includes(ks) || (ch && x.keys.includes(ch)));
      if (!it) return;
      this.pick(it);
    }
    cx.stop_propagation();
    cx.notify();
  }
  render() {
    const t = theme(), list = this.items();
    this.at = clamp(this.at, 0, Math.max(0, list.length - 1));
    return v_flex().id("ram-rift-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => this.key(e, list, cx))
      .children(list.map((it, i) => v_flex()
        .when(i > 0 && Boolean(it.line), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`rift-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center()
          .text_color(it.off ? t.dim : t.foreground)
          .when(i === this.at && !it.off, el => el.bg(t.selected))
          .when(!it.off, el => el.cursor_pointer().hover(st => st.bg(t.hover)))
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.pick(it); })
          .child(svg(it.icon).size(14).flex_none().text_color(it.off ? t.dim : t.muted))
          .child(div().flex_1().min_w(0).truncate().child(it.label))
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
// picked file's own extension.
export function extOf(p) {
  const path = p.kind === "lines" ? p.file?.f?.path : p.files?.[0]?.f?.path;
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
