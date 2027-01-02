// RAM's file manager: the side column's Files (its top switch, or ctrl-b F,
// flips Stack | Files; each view keeps its own). It shows one folder on one
// machine: in the BP view the shown space's (its repo, else its folder, to
// start), in the SP view your own (home to start); each goes back to where
// you left it (shared "ram.files.where").
//   Keys: yazi's (filekeys.js), once the side column has the keyboard
//   (ctrl-b h, as for its stack; ctrl-b l goes back, and so does q). j k move,
//   h l out and in, Space marks, v marks as you move, y copy, x cut, p paste,
//   d to the Trash, D delete for good, a new, r rename, u undo, / find, z and
//   Z jump (fzf, zoxide), c and g and , and t start two-key commands (the box
//   at the bottom lists the second keys), ~ every key. Finder's ⌘C ⌘X ⌘V ⌘A
//   ⌘Z and ⌘⌫ work too. While the column has the keyboard the window's hint
//   bar says FILES and shows these keys.
//   Guard rails (the user's ask): d and D ask first (role "file-ask"), nothing
//   is ever overwritten unless you say so (a taken name gets _1, as yazi names
//   it; P pastes over, after asking), and u undoes the last 20 actions, which
//   works because every script says where each thing went (fileops.js).
//   Mouse: a click picks (⌘-click adds, shift-click a range), a click on a
//   folder goes in, a double-click renames a file, right-click is the menu
//   (role "file-menu"), a drag onto a folder or a part of the path moves there.
//   The ↗ on a picked file opens it.
// Opening: text files (file --mime-type) in $EDITOR in a new tab of a space on
// that machine; the rest with their app (open, xdg-open; from another machine,
// a copy fetched here first). Space previews: text in RAM's own window (role
// "file-preview"), the rest in Quick Look.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, EditorState, Editor, ScrollHandle } from "gpui-base";
import { exec, readTextFile, watchFolder, home, run, notify, openOverlay, closeOverlay } from "herdr";
import { AMBER, CYAN, GREEN, RED, ROM, U, stop, textW, commas, hint, hintLine, sameDir, menuAt, menuWidth, shareMenuHint, theme,
  settings, shared, setShared, props, spaces, window, rendering, keyText, errorWords, NO_EDITOR, editorOn, editorTrouble, newTab } from "./ui.js";
import { openSearch } from "./search.js";
import { LIST, TRASH, PUT, NAMES, LINK, CREATE, RENAME, BACK, CLIP_FILES, BYTES, lines, parseList, sortEntries, SORTS, bytes, dateText, fullDate,
  icon, iconOf, q, join, clean, parentOf, baseName, stemOf, shownPath, relPath, crumbParts, typedPath, matcher, splitMatches,
  isText } from "./fileops.js";
import { CHORDS, spell, entryOf, chordKeys, barKeys } from "./filekeys.js";
import { openKeys } from "./keys.js";

// Shared: whether each view shows Files ({ meta, space }), where each place
// is ({ meta, "space:<id>": { machine, dir } }), what a menu, the preview or
// a jump window picked, hidden files, and the sort ({ key, desc }).
export const FILES_ON = "ram.files.on", FILES_WHERE = "ram.files.where", FILES_DO = "ram.files.do",
  FILES_HIDDEN = "ram.files.hidden", FILES_SORT = "ram.files.sort", FILES_BAR = "ram.files.bar",
  FILES_DRAG = "ram.files.drag";
const MATRIX_DRAG = "ram.matrix.drag";
const COMET_TERM_ACTIVE = "comet.term.active";
export const filesOn = lvl => shared(FILES_ON)?.[lvl] === true;
export function setFilesOn(lvl, on) { setShared(FILES_ON, { ...(shared(FILES_ON) ?? {}), [lvl]: on }); }

// Sizes (design px, U times): the top row, the path, the column headers, a
// row, the footer, the which-key box's own row, the size and date columns,
// the icons. LIMIT: rows shown.
export const TOP_H = 30 * U, CRUMB_H = 24 * U, HEAD_H = 20 * U, ROW_H = 22 * U, FOOT_H = 44 * U, PROG_H = 34 * U, WHICH_ROW = 16 * U;
const TRANSFER_TIMEOUT_MS = 7200000, PROBE_DELAY_MS = 250, PROBE_EVERY_MS = 600, NOTIFY_AFTER_MS = 800, MAX_JOBS = 32;
// The which-key box's rows at most (the list keeps the rest of the column).
const WHICH_MAX = 4;
const SIZE_W = 48 * U, DATE_W = 60 * U, ICON_W = 15 * U, MARK_W = 3 * U, LIMIT = 5000;
// A row, left to right, ROW_GAP apart: the mark bar, the icon, then the name,
// which starts NAME_X in (where a menu a key opens for the row goes).
const ROW_GAP = 6 * U, NAME_X = MARK_W + ROW_GAP + ICON_W + ROW_GAP;
// The size column shows from this column width, the date from the next.
const SIZE_FROM = 250, DATE_FROM = 300;
const MENU_ICONS = "mods/ram-menu/";
const UNDOS = 20, PREVIEW_MAX = 400000, JUMP_MAX = 20000;

// $EDITOR (or $VISUAL) on the file, its words as git reads them (ui.js
// EDITOR_SH: `code --wait` works, the file stays one argument); its tab closes
// when the editor does. Neither set: ui.js NO_EDITOR, never vi.
const EDIT = '[ -n "${VISUAL:-$EDITOR}" ] || { ' + NO_EDITOR + '; }; eval "exec ${VISUAL:-$EDITOR} \\"\\$1\\""';
// The preview's language by extension, as Herdr's Files has it.
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", toml: "yaml", jsonc: "json", svelte: "html", vue: "html" };
const count = (n, one, many = `${one}s`) => `${commas(n)} ${n === 1 ? one : many}`;
const fmtDuration = secs => {
  const s = Math.max(0, Math.floor(secs));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60), rem = s % 60;
  if (m < 60) return `${m}m ${String(rem).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, "0")}m`;
};
const lastLine = s => String(s ?? "").trim().split("\n").pop() ?? "";
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const machineLabel = m => m ?? (window()?.platform === "macos" ? "This Mac" : "This computer");
const finderName = () => window()?.platform === "macos" ? "Show in Finder" : "Open the folder";
const trashName = () => window()?.platform === "macos" ? "Trash" : "trash";
// The folders g goes to (yazi's), each under the machine's home.
const GO = { home: "", config: ".config", downloads: "Downloads" };
// Where the Trash is on each kind of machine (g t): macOS' own, else the standard one.
const TRASH_DIR = 'if [ "$(uname)" = Darwin ]; then printf \'%s\' "$HOME/.Trash"; else printf \'%s\' "${XDG_DATA_HOME:-$HOME/.local/share}/Trash/files"; fi';
// fzf's list: every file and folder under the folder (fd, else find), folders
// marked with a / as fd marks them. It goes to a file of its own (exec has no
// stdin, so fzf reads that file to rank what you type), whose path comes
// first, then the lines.
const FD_SH = [
  'd=$1',
  'f=$(mktemp "${TMPDIR:-/tmp}/ram-jump.XXXXXX") || exit 1',
  'printf \'%s\\n\' "$f"',
  'if command -v fd >/dev/null 2>&1; then fd --hidden --follow --exclude .git --color never . "$d"',
  'else find -H "$d" -name .git -prune -o -mindepth 1 -print; fi | head -n 20000 > "$f"',
  'cat "$f"',
].join("\n");
const ZOXIDE_SH = [
  'command -v zoxide >/dev/null 2>&1 || { echo "zoxide is not installed here" >&2; exit 127; }',
  'f=$(mktemp "${TMPDIR:-/tmp}/ram-jump.XXXXXX") || exit 1',
  'printf \'%s\\n\' "$f"',
  'zoxide query --list | head -n 20000 > "$f"',
  'cat "$f"',
].join("\n");
// What you type, ranked by fzf itself (exit 97: no fzf there, so the window
// filters the lines itself).
const FZF_SH = 'command -v fzf >/dev/null 2>&1 || exit 97; exec fzf --filter="$1" --no-sort < "$2"';

// ---------------------------------------------------------------- the menus

// The right-click menu's items for props P (Files.menu()): for what's marked
// ("items"), for the folder itself ("folder", a click on empty space), or the
// machines ("machines"). Each: { id, label, icon, key, keys (what picks it in
// the menu), line (a divider before it), off, danger, on (✓), arg }.
export function menuItems(p) {
  const it = (id, label, name, key, keys, more = {}) => ({ id, label, icon: name.includes("/") ? name : icon(name), key: keyText(key), keys, ...more });
  // (On Linux ^c, ^x and ^v too, as in Files itself, with ^Insert and ⇧Insert: filekeys.js ON.)
  const linux = window()?.platform !== "macos", also = keys => linux ? keys : [];
  const paste = it("paste", p.clip ? `Paste ${p.clip === 1 ? "1 item" : `${p.clip} items`}` : "Paste", `${MENU_ICONS}paste.svg`,
    "p", ["p", "cmd-v", ...also(["ctrl-v", "shift-insert"])], { off: !p.clip });
  const places = [
    it("copypath", p.count > 1 ? "Copy paths" : "Copy path", "link", "c c", ["c"], { line: true }),
    it("reveal", finderName(), "folder-open", "", [], { off: !p.local }),
    it("terminal", "Open a terminal here", "terminal", "t t", ["t"]),
    it("space", "Open as a space", "space", "t s", ["s"]),
    it("searchtext", "Search here", "search", "S", ["S"]),
  ];
  if (p.mode === "machines") return [
    it("machine", machineLabel(null), "monitor", "", [], { arg: { machine: null }, on: !p.machine }),
    ...(p.machines ?? []).map(m => it("machine", m.name, "monitor", m.state === "connected" ? "" : String(m.state ?? "asleep").replace(/_/g, " "),
      [], { arg: { machine: m.name }, on: p.machine === m.name, off: m.state !== "connected", rom: true })),
  ];
  if (p.mode === "folder") return [
    it("create", "New file or folder", "file-plus", "a", ["a"]),
    paste,
    ...places,
    it("hidden", "Show hidden files", "eye", ".", ["."], { line: true, on: Boolean(p.hidden) }),
  ];
  const file = p.files > 0;
  return [
    it("open", "Open", "external", "enter", ["enter"]),
    ...(file ? [it("openwith", "Open with\u2026", "external", "O", ["O"]), it("preview", "Preview", "eye", "tab", ["tab"])] : []),
    ...(p.count === 1 ? [it("rename", "Rename", "pencil", "r", ["r"], { line: true })] : []),
    it("yank", "Copy", `${MENU_ICONS}copy.svg`, "y", ["y", "cmd-c", ...also(["ctrl-c", "ctrl-insert"])], { line: p.count !== 1 }),
    it("cut", "Cut", "cut", "x", ["x", "cmd-x", ...also(["ctrl-x"])]),
    paste,
    ...places,
    it("trash", p.count > 1 ? `Move ${p.count} items to the ${trashName()}` : `Move to the ${trashName()}`, "trash", "d", ["d"], { line: true }),
    it("delete", p.count > 1 ? `Delete ${p.count} items for good` : "Delete for good", "trash", "D", ["D"], { danger: true }),
  ];
}
// A menu's height: Herdr's menu rows (31 px), dividers (9) and padding (10).
export const menuHeight = items => 10 + items.length * 31 + items.filter((x, i) => i > 0 && x.line).length * 9;
// What O (open with…) offers: with its app, Quick Look (a Mac), Finder, $EDITOR.
export function openWithItems(p) {
  const mac = p.mac !== false;
  return [
    { id: "app", label: "Its usual app", icon: icon("external"), key: "o", keys: ["o"] },
    ...(mac ? [{ id: "quicklook", label: "Quick Look", icon: icon("eye"), key: keyText("tab"), keys: ["tab", "l"] }] : []),
    { id: "editor", label: "$EDITOR, in a new tab", icon: icon("file-text"), key: "e", keys: ["e"] },
    ...(p.local ? [{ id: "reveal", label: finderName(), icon: icon("folder-open"), key: "f", keys: ["f"] }] : []),
  ];
}

// ---------------------------------------------------------------- the file manager

// Kept on the side column's copy (VIEW: main.js's view, for its size, its
// machines, its keyboard and its drags). H: main.js's level().
export class Files {
  constructor(view, h) {
    this.view = view;
    this.level = h.level;
    this.key0 = null;
    this.loc = null;
    this.entries = [];
    this.sorted = null;       // the entries in the order shown: { entries, sort, list } (resort())
    this.error = null;
    this.loading = false;
    this.loadedAt = 0;
    this.seq = 0;
    // Marked names; the row the keyboard is on (by name, and where it was);
    // visual mode's start; the first row shown; the wheel's leftover.
    this.marks = new Set();
    this.at = null;
    this.atIndex = 0;
    this.visual = null;       // { mode: "set" | "unset", from, was } while v or V is on
    this.top = 0;
    this.wheel = 0;
    this.fits = 10;
    this.chord = null;        // the first key of a two-key command
    this.renaming = null;
    this.typing = null;       // a line to type: { kind, state, value, at, title }
    this.clip = null;         // { mode: "copy" | "cut", machine, dir, names, folders }
    this.ran = null;          // what ran: { cmd, machine, err }
    this.job = null;          // primary running job (first of this.jobs, or set directly by tests)
    this.jobs = [];           // all active jobs (bounded to MAX_JOBS)
    this.nextJobId = 1;
    this.flash = null;        // a short notice: { text, until }
    this.undos = [];          // the last UNDOS actions: { what, moves, made, trashed }
    this.filter = "";         // f: only names that match show
    this.found = "";          // / and ?: the last thing looked for
    this.find = null;         // while a find is on: { text, back }, its matches lit
    this.homes = { "": home() };
    this.watching = null;
    this.dirty = false;
    this.shown = false;
    this.started = {};
    this.lastDirs = {};
    this.history = [];        // folders you came from (H), and those you left (L)
    this.ahead = [];
    this.selectAfter = null;
    this.pendingRename = null;
    this.press = null;
    this.downName = null;
    this.clipNext = null;     // the Mac's clipboard script (clipFiles()): the copy waiting
    this.clipBusy = false;    // and whether one runs
    this.lastReq = Number(shared(FILES_DO)?.at) || 0;
  }

  // The place shown (KEY: "meta" or "space:<id>") and where it is: where you
  // left it, else its start (the space's folder, or home).
  where() {
    const lvl = this.level(), s = lvl === "space" ? spaces().find(x => x.active) : null;
    const key = lvl === "space" && s ? `space:${s.id}` : lvl === "space" ? "space:" : "meta";
    const saved = shared(FILES_WHERE)?.[key];
    if (saved && typeof saved.dir === "string") return { key, loc: { machine: saved.machine ?? null, dir: clean(saved.dir) } };
    this.started[key] ??= { machine: s?.machine ?? null, dir: clean(s ? this.view.spaceFolder?.(s) ?? "" : "") };
    return { key, loc: this.started[key] };
  }
  // The folder shown, its machine's home for "" (once known).
  dirNow() { return this.loc ? this.loc.dir || this.homes[this.loc.machine ?? ""] || "" : ""; }
  homeOf(machine) { return this.homes[machine ?? ""] ?? ""; }
  remote() { return Boolean(this.loc?.machine); }
  sameLoc(a, b) { return Boolean(a && b) && (a.machine ?? null) === (b.machine ?? null) && a.dir === b.dir; }
  // Whether Files has the keyboard (the column does, and this is what it
  // shows; a line being typed in it has it too).
  keyboard() { return Boolean(this.typing) || Boolean(this.view.kbOn?.()); }

  // Show LOC (fresh: nothing marked, at the top); SELECT: names to mark once listed.
  show(loc, cx, select = null) {
    this.endTyping(false, cx, true);
    this.unwatch();
    this.loc = { machine: loc.machine ?? null, dir: clean(loc.dir) };
    this.setEntries([]);
    this.error = null;
    this.loadedAt = 0;
    this.cache = null;
    this.marks = new Set();
    this.visual = null;
    this.chord = null;
    this.filter = "";
    this.find = null;
    this.at = null;
    this.atIndex = 0;
    this.top = 0;
    this.downName = null;
    this.selectAfter = select;
    this.load(cx);
  }
  // The column shows something else: stop watching; shown again, it reloads.
  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.key0 = null;
    this.unwatch();
    this.dropBar();
    this.dropTyping();
    for (const s of this.toRelease?.splice(0) ?? []) try { s.release(); } catch (_) { /* gone */ }
  }
  unwatch() {
    this.watching?.pending?.cancel?.();
    this.watching = null;
  }

  // Read the folder (LIST), keeping what's marked that's still there.
  load(cx) {
    const loc = this.loc;
    if (!loc) return;
    const dir = this.dirNow();
    if (!dir) { this.fetchHome(loc.machine, cx); return; }
    const seq = ++this.seq;
    this.loading = true;
    cx.spawn(async cx => {
      let r = null, err = null;
      try { r = await exec("sh", ["-c", LIST, "sh", dir], { on: loc.machine, timeout: 20000 }); }
      catch (e) { err = errorWords(e); }
      if (seq !== this.seq) return;
      this.loading = false;
      this.loadedAt = Date.now();
      const out = r?.stdout ?? "";
      // Sorted here, as it arrives (setEntries()): never in a render.
      if (r && (out.startsWith("bsd\n") || out.startsWith("gnu\0"))) { this.setEntries(parseList(out)); this.error = null; }
      else { this.setEntries([]); this.error = err || lastLine(r?.stderr) || "Can't list this folder"; }
      this.cache = null;
      this.settle(cx);
      this.watch(cx);
      cx.notify();
    });
  }

  // Another machine's home (where "" starts there), then the folder.
  fetchHome(machine, cx) {
    if (this.homing === (machine ?? "")) return;
    this.homing = machine ?? "";
    this.loading = true;
    cx.spawn(async cx => {
      let dir = "", err = null;
      try {
        const r = await exec("sh", ["-c", 'printf "%s" "$HOME"'], { on: machine, timeout: 20000 });
        dir = r.code === 0 ? clean(r.stdout.trim()) : "";
        if (!dir) err = lastLine(r.stderr) || `No home folder on ${machineLabel(machine)}`;
      } catch (e) { err = errorWords(e); }
      this.homing = null;
      if ((this.loc?.machine ?? null) !== (machine ?? null)) return;
      if (dir) { this.homes[machine ?? ""] = dir; this.load(cx); }
      else { this.loading = false; this.loadedAt = Date.now(); this.error = err; }
      cx.notify();
    });
  }

  // This computer's folders are watched (a change in the folder itself or one
  // of its entries reloads it); other machines' are read every 3 s (tick()).
  watch(cx) {
    const dir = this.dirNow();
    if (this.remote() || !dir || !this.shown || this.error || this.watching?.dir === dir) return;
    this.unwatch();
    const w = { dir, pending: null };
    this.watching = w;
    cx.spawn(async cx => {
      try {
        while (this.watching === w) {
          w.pending = watchFolder(dir);
          const paths = await w.pending;
          if (this.watching !== w) break;
          if (paths.some(p => sameDir(p, dir) || sameDir(parentOf(p), dir))) { this.dirty = true; cx.notify(); }
        }
      } catch (_) { if (this.watching === w) this.watching = null; }
    });
  }

  // The side column's timer (main.js tick()) runs this as it draws and when
  // this says: a change seen reloads (at most every 300 ms), another
  // machine's folder every 3 s while the window is active, the job's
  // seconds count, a notice goes after its 3 s, and while its keys are on
  // the hint bar it looks every 250 ms whether the keyboard left (a click
  // in a terminal takes it without drawing this column again). When next.
  tick(cx) {
    for (const s of this.toRelease?.splice(0) ?? []) try { s.release(); } catch (_) { /* gone */ }
    if (!this.shown || !this.loc) return Infinity;
    const now = Date.now();
    let next = Infinity;
    if (this.dirty) {
      if (!this.loading && now - this.loadedAt > 300) { this.dirty = false; this.load(cx); }
      else if (!this.loading) next = this.loadedAt + 301;
    } else if (!this.loading && this.remote() && window()?.active) {
      if (now - this.loadedAt > 3000) this.load(cx); else next = this.loadedAt + 3001;
    }
    if (this.flash) { if (now > this.flash.until) { this.flash = null; cx.notify(); } else next = Math.min(next, this.flash.until + 1); }
    if (shared(FILES_BAR)) { if (!this.keyboard()) this.dropBar(); else next = Math.min(next, now + 250); }
    const active = this.activeJobs();
    const headJob = active[0] ?? null;
    const secs = headJob ? Math.floor((now - headJob.started) / 1000) : -1;
    if (secs !== (this.jobSecs ?? -1)) { this.jobSecs = secs; cx.notify(); }
    if (headJob) next = Math.min(next, headJob.started + (secs + 1) * 1000);
    return next;
  }

  activeJobs() {
    if (this.jobs.length) return this.jobs;
    return this.job ? [this.job] : [];
  }

  // After a listing: the cursor on what was asked for (a new name, what was
  // pasted, the folder you came up from), as yazi puts it there: nothing is
  // marked by it, so a d right after acts on that row and nothing else. Marks
  // of things that went go; a rename asked for starts.
  settle(cx) {
    const list = this.list(), names = new Set(list.map(e => e.name));
    if (this.selectAfter) {
      const want = this.selectAfter.filter(n => names.has(n));
      this.selectAfter = null;
      if (want.length) { this.at = want[0]; this.atIndex = list.findIndex(e => e.name === want[0]); }
    }
    for (const n of [...this.marks]) if (!names.has(n)) this.marks.delete(n);
    const i = this.cursorIndex(list);
    if (i >= 0) this.scrollTo(i);
    const r = this.pendingRename;
    this.pendingRename = null;
    if (r && names.has(r)) this.startRename(cx, r);
  }

  // The folder's entries as read (ENTRIES), and all of them in the order
  // Files shows (sorted, resort()): sorted as a listing arrives (in the task
  // that read it) and once when the order changes (in the key's handler, or
  // a timer once a render sees another copy changed it), never in a render:
  // Herdr stops a render at 50 ms, and a thousand names took longer.
  setEntries(list) {
    this.entries = list;
    this.resort();
  }
  resort(sort = this.sortNow()) {
    this.sorted = { entries: this.entries, sort: JSON.stringify(sort), list: sortEntries(this.entries, sort) };
  }
  // Whether the entries are sorted the way Files shows them now (an empty
  // folder always is).
  sortedNow() {
    const s = this.sorted;
    return !this.entries.length || (s?.entries === this.entries && s.sort === JSON.stringify(this.sortNow()));
  }
  // A render that finds them in another order than wanted (another copy
  // changed it: one view's Files sorted, the other's draws) shows them as
  // they are, and a timer sorts them, once, and draws again.
  keepSorted(cx) {
    if (this.sortedNow()) { this.sortAsked = false; return; }
    if (this.sortAsked) return;
    this.sortAsked = true;
    cx.timer.after(0, cx => {
      this.sortAsked = false;
      if (this.sortedNow()) return;
      this.resort();
      cx.notify();
    });
  }
  // The rows: hidden files only when asked for, the filter (f) if any, in
  // the sorted entries' order, at most LIMIT. Only filtered here; sorted
  // here too when the order has changed and this isn't a render (a key, a
  // task), else by keepSorted()'s timer.
  list() {
    if (!rendering() && !this.sortedNow()) this.resort();
    const hidden = shared(FILES_HIDDEN) === true, s = this.sorted, c = this.cache;
    const all = s?.entries === this.entries ? s.list : this.entries;
    const key = `${hidden}\u0000${this.filter}`;
    if (c && c.all === all && c.key === key) return c.out;
    let shown = hidden ? all : all.filter(e => !e.name.startsWith("."));
    if (this.filter) { const m = matcher(this.filter); shown = shown.filter(e => m(e.name)); }
    const out = shown.slice(0, LIMIT);
    this.cache = { all, key, out, total: shown.length };
    return out;
  }
  sortNow() {
    const s = shared(FILES_SORT);
    return s && (SORTS[s.key] || s.key === "name") ? { key: s.key === "name" ? "natural" : s.key, desc: s.desc === true } : { key: "natural", desc: false };
  }
  byName(name) { return this.list().find(e => e.name === name) ?? null; }

  // The row the keyboard is on (-1: none): by name, else where it was.
  cursorIndex(list = this.list()) {
    if (!list.length) return -1;
    let i = this.at == null ? -1 : list.findIndex(e => e.name === this.at);
    if (i < 0) i = clamp(this.atIndex, 0, list.length - 1);
    this.atIndex = i;
    return i;
  }
  cursorEntry(list = this.list()) { const i = this.cursorIndex(list); return i < 0 ? null : list[i]; }
  // What an action acts on: what's marked, else the row the keyboard is on
  // (while the column has it). ONE: only that row (a rename, a preview).
  picked(one = false) {
    const list = this.list();
    if (!one) { const marked = list.filter(e => this.marks.has(e.name)); if (marked.length) return marked; }
    else if (this.marks.size === 1) { const only = list.find(e => this.marks.has(e.name)); if (only) return [only]; }
    if (!this.keyboard()) return [];
    const e = this.cursorEntry(list);
    return e ? [e] : [];
  }
  // Move the keyboard's row to I; in visual mode the rows it passes are marked
  // (v) or unmarked (V), as yazi does.
  moveTo(i, list = this.list()) {
    if (!list.length) return;
    i = clamp(i, 0, list.length - 1);
    const was = this.cursorIndex(list);
    this.at = list[i].name;
    this.atIndex = i;
    if (this.visual) {
      const [lo, hi] = was <= i ? [was, i] : [i, was];
      for (let k = lo; k <= hi; k++) {
        if (this.visual.mode === "unset") this.marks.delete(list[k].name); else this.marks.add(list[k].name);
      }
      this.marks = new Set(this.marks);
    }
    this.scrollTo(i);
  }
  scrollTo(i) {
    const fits = Math.max(1, this.fits);
    if (i < this.top) this.top = i;
    else if (i >= this.top + fits) this.top = i - fits + 1;
  }

  // ---------------------------------------------------------------- running commands

  // Run ARGV where the files are (O.local: here; O.on: that machine), with
  // the footer saying WHAT while it runs and SAID ($ SAID) after, or what
  // went wrong. Then the folder reloads, marking O.select (O.rename: and
  // renaming it). Answers { ok, out } (out: the script's lines).
  async probeBytes(paths, on) {
    if (!paths?.length) return 0;
    try {
      const r = await exec("sh", ["-c", BYTES, "sh", ...paths], { on, timeout: 15000 });
      if (r?.code === 0) {
        const n = Number(String(r.stdout ?? "").trim());
        return Number.isFinite(n) && n >= 0 ? n : 0;
      }
    } catch (_) { /* best-effort progress probe */ }
    return 0;
  }

  startProgressProbe(job, prog, on, cx) {
    if (!prog?.srcs?.length || !prog?.destPaths?.length || !cx?.spawn || !cx?.timer?.after) return;
    const sleep = (c, ms) => new Promise(res => c.timer.after(ms, res));
    cx.spawn(async c => {
      // Measure source bytes immediately so fast cross-filesystem `mv` does not
      // unlink files before `totalBytes` is captured.
      const total = await this.probeBytes(prog.srcs, prog.srcOn !== undefined ? prog.srcOn : on);
      if (job.done || total <= 0) return;
      job.totalBytes = total;
      const elapsed0 = Date.now() - job.started;
      if (elapsed0 < PROBE_DELAY_MS) await sleep(c, PROBE_DELAY_MS - elapsed0);
      if (job.done) return;
      let prevBytes = 0, prevAt = job.started, emaBps = 0;
      while (!job.done) {
        const done = await this.probeBytes(prog.destPaths, on);
        if (job.done) break;
        const now = Date.now();
        const clamped = Math.min(total, done);
        const dt = Math.max(0.05, (now - prevAt) / 1000);
        const delta = clamped - prevBytes;
        if (delta > 0) {
          const inst = delta / dt;
          emaBps = emaBps > 0 ? (0.35 * inst + 0.65 * emaBps) : inst;
        } else if (clamped > 0 && now > job.started) {
          emaBps = clamped / Math.max(0.2, (now - job.started) / 1000);
        }
        prevBytes = clamped;
        prevAt = now;
        job.doneBytes = clamped;
        job.pct = Math.min(99, Math.floor((clamped / total) * 100));
        job.bps = emaBps;
        job.eta = emaBps > 0 && total > clamped ? Math.ceil((total - clamped) / emaBps) : 0;
        c.notify();
        await sleep(c, PROBE_EVERY_MS);
      }
    });
  }

  async runCmd(said, argv, o, cx) {
    const on = o.local ? null : o.on !== undefined ? o.on : this.loc?.machine ?? null;
    const job = {
      id: this.nextJobId++,
      what: o.what,
      started: Date.now(),
      done: false,
      totalBytes: 0,
      doneBytes: 0,
      pct: null,
      bps: 0,
      eta: 0,
    };
    if (this.jobs.length >= MAX_JOBS) this.jobs.shift();
    this.jobs.push(job);
    this.job = this.jobs[0];
    cx.notify();
    if (o.progress) this.startProgressProbe(job, o.progress, on, cx);
    let r = null, err = null;
    try { r = await exec(argv[0], argv.slice(1), { cwd: o.cwd ?? (on === (this.loc?.machine ?? null) ? this.dirNow() : undefined), on, timeout: o.timeout ?? 600000 }); }
    catch (e) { err = errorWords(e); }
    finally {
      job.done = true;
      const idx = this.jobs.indexOf(job);
      if (idx >= 0) this.jobs.splice(idx, 1);
      this.job = this.jobs[0] ?? null;
    }
    const ok = r?.code === 0;
    const errText = ok ? null : err || lastLine(r?.stderr) || `exit ${r?.code}`;
    this.saidRan(said, on, errText);
    if (ok && o.select) this.selectAfter = o.select;
    if (ok && o.rename) this.pendingRename = o.rename;
    if (o.notifyDone || (o.notifyFail && !ok)) {
      const elapsedMs = Date.now() - job.started;
      const big = job.totalBytes >= 5 * 1024 * 1024;
      const label = o.doneTitle ?? (o.what?.startsWith("Moving") ? "Move" : "Copy");
      const where = o.dest ? this.tilde(o.dest, on) : "";
      if (!ok) {
        notify({ title: `${label} failed`, body: `${o.what}${where ? ` → ${where}` : ""}: ${errText}`, level: "error", timeout: 8000 });
      } else if (o.notifyDone && (elapsedMs >= NOTIFY_AFTER_MS || big || o.alwaysNotify)) {
        const sz = job.totalBytes > 0 ? bytes(job.totalBytes) : "";
        const dur = elapsedMs < 1000 ? `${Math.max(0.1, elapsedMs / 1000).toFixed(1)}s` : fmtDuration(elapsedMs / 1000);
        const detail = [sz, dur].filter(Boolean).join(" in ");
        const items = o.what.replace(/^(Copying|Moving) /, "");
        const body = `${items}${detail ? ` (${detail})` : ""}${where ? ` \u2192 ${where}` : ""}`;
        notify({ title: `${label} complete`, body, level: "info", timeout: 5000 });
        this.say(`${label} complete${detail ? ` \u00b7 ${detail}` : ""}`, cx);
      }
    }
    if (o.reload !== false) this.load(cx);
    cx.notify();
    return { ok, out: ok ? lines(r.stdout) : [] };
  }
  // A short notice in the footer, for 3 s.
  say(text, cx) {
    this.flash = { text, until: Date.now() + 3000 };
    cx?.notify?.();
  }
  // What ran (or didn't), for the footer: it takes the place of a notice.
  saidRan(cmd, machine, err = null) {
    this.flash = null;
    this.ran = { cmd, machine: machine ?? null, err };
  }
  // An action that can be undone (u): WHAT it was, the MOVES it made
  // ([from, to], undone by moving back), what it MADE (undone by trashing it)
  // and what it TRASHED (undone by moving back). ON: the machine it ran on.
  remember(what, { on = this.loc?.machine ?? null, moves = [], made = [], dir = this.dirNow() } = {}) {
    if (!moves.length && !made.length) return;
    this.undos.push({ what, on, moves, made, dir, at: Date.now() });
    if (this.undos.length > UNDOS) this.undos.shift();
  }
  // A script's "put" and "old" lines, as undo must walk them: backwards, so
  // each thing moves out of the way before what it replaced comes back (a
  // rename over a file writes "old" then "put"; undoing in that order would
  // find the renamed file still sitting there).
  undoFrom(out) {
    return out.filter(l => l[0] === "put" || l[0] === "old").reverse().map(l => [l[2], l[1]]);
  }
  // The space a new tab on MACHINE goes in: the shown one when it's there, else its first.
  spaceOn(machine) {
    const all = spaces(), m = machine ?? null;
    return all.find(s => s.active && (s.machine ?? null) === m) ?? all.find(s => (s.machine ?? null) === m) ?? null;
  }
  // How ssh (scp) reaches MACHINE: its Herdr record's target, host or name.
  sshTarget(machine) {
    const m = (this.view.machines ?? []).find(x => x.name === machine);
    return m?.target ?? m?.host ?? machine;
  }
  scpPath(machine, path) { return machine ? `${this.sshTarget(machine)}:${path}` : path; }
  // As the footer writes a path: ~ for its machine's home.
  tilde(path, machine) { return shownPath(path, null, this.homeOf(machine)); }
  // PATH as you'd type it in a shell there: quoted, ~ for the home; SCP:
  // with the machine's target in front (target:path) when it's another one.
  typed(path, machine, scp = false) {
    const t = this.tilde(path, machine), w = t === "~" ? "~" : t.startsWith("~/") ? `~/${q(t.slice(2))}` : q(t);
    return scp && machine ? `${this.sshTarget(machine)}:${w}` : w;
  }
  // PATH as typed from the folder shown: its bare name when it's in it.
  rel(path, machine) {
    return (machine ?? null) === (this.loc?.machine ?? null) && sameDir(parentOf(path), this.dirNow()) ? q(baseName(path)) : this.typed(path, machine);
  }

  // ---------------------------------------------------------------- opening

  // Enter (o): one folder goes in; files open (text in $EDITOR, the rest with
  // their app). T: { loc, entries } when a menu or the preview asked for its file.
  openPicked(cx, t = null) {
    const list = t?.entries ?? this.picked(), loc = t?.loc ?? { machine: this.loc?.machine ?? null, dir: this.dirNow() };
    if (!list.length) return;
    if (!t && list.length === 1 && list[0].dir) { this.go(join(loc.dir, list[0].name), cx); return; }
    const files = list.filter(e => !e.dir);
    if (!files.length) { this.say("Enter goes into one folder at a time", cx); return; }
    cx.spawn(async cx => this.openFiles(files.map(e => join(loc.dir, e.name)), loc.machine, cx));
  }
  async openFiles(paths, machine, cx) {
    let kinds = [];
    try {
      const r = await exec("file", ["-L", "-b", "--mime-type", "--", ...paths], { on: machine, timeout: 20000 });
      kinds = r.stdout.split("\n");
    } catch (_) { /* no file(1): their apps */ }
    const text = paths.filter((_, k) => isText(kinds[k])), other = paths.filter((_, k) => !isText(kinds[k]));
    const trouble = text.length ? await this.editTabs(text, machine, cx) : null;
    if (other.length) await this.openApp(other, machine, cx);
    // (No editor: said last, so it's what the line says.)
    if (trouble || !other.length) this.saidRan(`$EDITOR ${text.map(p => this.rel(p, machine)).join(" ")}`, machine, trouble);
    cx.notify();
  }
  // PATHS in the editor, each in a tab (editTab()), once MACHINE says it has
  // one (ui.js editorOn()); none: no tab. What kept them from opening, in
  // words (ui.js editorTrouble()), or null. CX: the task's (a slow ask says so on the hint bar).
  async editTabs(paths, machine, cx = null) {
    const trouble = editorTrouble(await editorOn(machine ?? null, cx));
    if (!trouble) for (const p of paths) this.editTab(p, machine);
    return trouble;
  }
  // $EDITOR on PATH, in a new tab of a space on MACHINE (a new space there when it has none).
  editTab(path, machine) {
    const s = this.spaceOn(machine), argv = ["exec", "sh", "-c", EDIT, "sh", path];
    const at = { folder: parentOf(path), name: baseName(path), argv };
    if (s) newTab({ space: s.id, ...at });
    else run("space.new", { ...(machine ? { machine } : {}), ...at });
  }
  // With their apps, here: open (a Mac), else xdg-open. From another machine,
  // a copy is fetched first (fetch()).
  async openApp(paths, machine, cx) {
    const local = machine ? await this.fetch(paths, machine, cx) : paths;
    if (!local?.length) return;
    const said = p => machine ? this.typed(p, null) : this.rel(p, null);
    if (window()?.platform === "macos")
      await this.runCmd(`open ${local.map(said).join(" ")}`, ["open", "--", ...local], { what: "Opening", local: true, reload: false }, cx);
    else for (const p of local)
      await this.runCmd(`xdg-open ${said(p)}`, ["xdg-open", p], { what: "Opening", local: true, reload: false }, cx);
  }
  // Copies of PATHS (on MACHINE) here, in $TMPDIR/ram-files/<machine>/: their paths, or null.
  async fetch(paths, machine, cx) {
    let into = "";
    try {
      const r = await exec("sh", ["-c", 'd="${TMPDIR:-/tmp}"; d="${d%/}/ram-files/$1"; mkdir -p "$d" && printf "%s" "$d"', "sh", machine]);
      into = r.code === 0 ? r.stdout.trim() : "";
    } catch (_) { into = ""; }
    if (!into) { this.saidRan("mkdir -p $TMPDIR/ram-files", null, "Can't make a folder for the copies"); cx.notify(); return null; }
    const src = paths.map(p => this.scpPath(machine, p));
    const { ok } = await this.runCmd(`scp -r ${paths.map(p => this.typed(p, machine, true)).join(" ")} ${this.typed(into, null)}/`,
      ["scp", "-r", "-o", "BatchMode=yes", "--", ...src, `${into}/`],
      { what: `Fetching ${count(paths.length, "file")} from ${machine}`, local: true, reload: false }, cx);
    return ok ? paths.map(p => join(into, baseName(p))) : null;
  }

  // Tab: a text file in RAM's preview window; anything else in Quick Look
  // (a Mac) or its app, fetched first from another machine.
  preview(cx, t = null) {
    const e = (t?.entries ?? this.picked(true)).find(x => !x.dir), loc = t?.loc ?? { machine: this.loc?.machine ?? null, dir: this.dirNow() };
    if (!e) { this.say("Preview shows files: put the cursor on one", cx); return; }
    const path = join(loc.dir, e.name), machine = loc.machine;
    cx.spawn(async cx => {
      let mime = "";
      try { mime = (await exec("file", ["-L", "-b", "--mime-type", "--", path], { on: machine, timeout: 20000 })).stdout; } catch (_) { mime = ""; }
      if (isText(mime)) {
        openOverlay({ mod: "ram", kind: "dialog", width: 0.8, height: 0.8,
          props: { role: "file-preview", path, name: e.name, machine, dir: loc.dir, size: e.size, mtime: e.mtime } });
        return;
      }
      await this.quickLook(path, machine, cx);
    });
  }
  async quickLook(path, machine, cx) {
    const local = machine ? await this.fetch([path], machine, cx) : [path];
    if (!local?.length) return;
    if (window()?.platform === "macos")
      await this.runCmd(`qlmanage -p ${this.typed(local[0], null)}`, ["sh", "-c", 'qlmanage -p "$1" </dev/null >/dev/null 2>&1 &', "sh", local[0]],
        { what: "Opening Quick Look", local: true, reload: false }, cx);
    else await this.runCmd(`xdg-open ${this.typed(local[0], null)}`, ["xdg-open", local[0]], { what: "Opening", local: true, reload: false }, cx);
  }
  // O: the ways to open the file the cursor is on (its app, Quick Look,
  // $EDITOR, Finder), as a menu. BYKEY: O opened it, so it opens under the
  // cursor's row (cursorAnchor()); from the right-click menu it opens at the
  // pointer, where that menu was.
  openWith(cx, byKey = false) {
    const e = this.picked(true)[0];
    if (!e || e.dir) { this.say("Open with\u2026 is for files", cx); return; }
    const p = { role: "file-menu", mode: "openwith", name: e.name, local: !this.remote(), mac: window()?.platform === "macos" };
    // Placed as every menu is, never over the hint bar.
    this.openMenu(p, openWithItems(p), byKey ? this.cursorAnchor() : null);
  }
  // o from that menu: with its app, never $EDITOR.
  appPicked(cx, t = null) {
    const list = (t?.entries ?? this.picked()).filter(e => !e.dir), loc = t?.loc ?? { machine: this.loc?.machine ?? null, dir: this.dirNow() };
    if (!list.length) { this.say("That opens files with their apps", cx); return; }
    cx.spawn(async cx => this.openApp(list.map(e => join(loc.dir, e.name)), loc.machine, cx));
  }

  // ---------------------------------------------------------------- typing a line

  // One line to type, in the footer: a rename (r), a new name (a), a path
  // (g Space), a filter (f), what to find (/ or ?), or a command (; and :).
  // ENTER runs it, Esc drops it.
  startTyping(kind, cx, { value = "", title = "", name = null, at = null, back = false } = {}) {
    this.endTyping(false, cx, true);
    const state = InputState.new({ value });
    const cur = this.cursorEntry();
    const row = { kind, state, name, title, back, done: false, origin: { name: cur?.name ?? null, index: this.atIndex } };
    this.typing = row;
    state.on("submit", (_e, cx) => this.endTyping(true, cx));
    // A blur ends the line (a rename or a new name is kept, as Finder keeps
    // it) only when it lasts with the window in front: the window going to
    // the back blurs it too, and focuses it again when it comes back.
    state.on("focus", () => { row.focused = true; });
    state.on("blur", (_e, cx) => {
      row.focused = false;
      cx.spawn(async cx => {
        await cx.sleep(80);
        if (row.done || row.focused || window()?.active === false) return;
        // (The keyboard went somewhere else: it stays there.)
        this.endTyping(kind === "rename" || kind === "create", cx, true);
        cx.notify();
      });
    });
    // Find and filter work as you type, as yazi's do: the rows filter, or the
    // cursor goes to the first name that matches and every match is lit.
    if (kind === "find" || kind === "filter")
      state.on("change", (_e, cx) => { if (this.typing === row) { this.liveLine(row); cx.notify(); } });
    state.focus();
    if (at !== null) state.set_selected_range({ start: at, end: at });
    cx?.notify?.();
  }
  // QUIET: it ends because the folder or the column changed (the keyboard stays put).
  endTyping(commit, cx = null, quiet = false, row = this.typing) {
    if (!row || row.done) return;
    row.done = true;
    if (this.typing === row) this.typing = null;
    let text = "";
    try { text = row.state.value(); } catch (_) { text = ""; }
    this.retire(row.state, cx);
    if (!quiet) this.view.kbTake?.();
    if (commit && cx) this.tookLine(row, text, cx);
    cx?.notify?.();
  }
  // An input let go of after this call, never during it (it may be the one
  // sending the event, or this may be a render, where Herdr refuses state
  // changes): at a task's first await, else at the next tick.
  retire(state, cx = null) {
    if (cx) cx.timer.after(0, () => { try { state.release(); } catch (_) { /* gone */ } });
    else (this.toRelease ??= []).push(state);
  }
  // The line being typed stops without a word (the folder or the column
  // changed during a render): nothing it would have done happens.
  dropTyping() {
    const row = this.typing;
    if (!row) return;
    row.done = true;
    this.typing = null;
    this.retire(row.state);
  }
  // What's typed so far, for a find or a filter (each change).
  liveLine(row) {
    let text = "";
    try { text = row.state.value().trim(); } catch (_) { return; }
    if (row.kind === "filter") {
      if (text === this.filter) return;
      this.filter = text;
      this.cache = null;
      const list = this.list();
      if (!list.some(e => e.name === this.at)) this.moveTo(0, list);
      this.top = clamp(this.top, 0, Math.max(0, list.length - this.fits));
      return;
    }
    this.found = text;
    this.find = text ? { text, back: row.back } : null;
    this.findFrom(row.origin, row.back);
  }
  // From where the find started (ORIGIN: the row the cursor was on), the first
  // name that matches, going down (up for ?), round the end; nothing matching
  // puts the cursor back. Whether one matched.
  findFrom(origin, back) {
    const list = this.list();
    if (!list.length) return false;
    const by = origin?.name != null ? list.findIndex(e => e.name === origin.name) : -1;
    const start = by >= 0 ? by : clamp(origin?.index ?? 0, 0, list.length - 1);
    if (this.find?.text) {
      const m = matcher(this.find.text), step = back ? -1 : 1;
      for (let k = 0; k < list.length; k++) {
        const at = ((start + step * k) % list.length + list.length) % list.length;
        if (m(list[at].name)) { this.moveTo(at, list); return true; }
      }
    }
    this.moveTo(start, list);
    return false;
  }

  // A typed line, once Enter was pressed.
  tookLine(row, text, cx) {
    const t = text.trim();
    if (row.kind === "rename") {
      const to = text.trim();
      if (!to || to === row.name) return;
      if (to.includes("/")) { this.saidRan(`mv ${q(row.name)} ${q(to)}`, this.loc?.machine, "A name can't have a /"); return; }
      this.doRename(row.name, to, false, cx);
      return;
    }
    if (row.kind === "create") {
      if (!t) return;
      cx.spawn(async cx => {
        const { ok, out } = await this.runCmd(`${t.endsWith("/") ? "mkdir -p" : "touch"} ${q(t)}`, ["sh", "-c", CREATE, "sh", this.dirNow(), t],
          { what: t.endsWith("/") ? "Making a folder" : "Making a file", select: [t.replace(/\/.*$/, "")] }, cx);
        if (ok) this.remember(`new ${t}`, { made: out.map(l => l[0]) });
      });
      return;
    }
    if (row.kind === "goto") {
      const dir = typedPath(t, this.dirNow(), this.homeOf(this.loc?.machine));
      if (dir) this.go(dir, cx);
      return;
    }
    if (row.kind === "filter") { this.liveLine(row); return; }
    if (row.kind === "find") {
      this.found = t;
      this.find = t ? { text: t, back: row.back } : null;
      if (t && !this.findFrom(row.origin, row.back)) this.say(`Nothing matches ${t}`, cx);
      return;
    }
    if (row.kind === "shell" || row.kind === "shelltab") {
      if (!t) return;
      this.runShell(t, row.kind === "shelltab", cx);
    }
  }
  // ; a command here (its output in the footer), : the same in a new tab.
  runShell(text, inTab, cx) {
    const dir = this.dirNow(), m = this.loc?.machine ?? null;
    if (inTab) {
      const s = this.spaceOn(m), argv = ["sh", "-c", text];
      if (s) newTab({ space: s.id, folder: dir, name: text.split(/\s+/)[0] || "sh", argv });
      else run("space.new", { ...(m ? { machine: m } : {}), folder: dir, argv });
      this.saidRan(text, m);
      cx.notify();
      return;
    }
    cx.spawn(async cx => {
      const { ok } = await this.runCmd(text, ["sh", "-c", text], { what: "Running" }, cx);
      if (ok) this.say(`Ran ${text}`, cx);
    });
  }
  // n and N: the next (or previous) row whose name matches what you looked
  // for, round the end, as yazi's find does (the find lit again).
  findNext(back, cx) {
    const list = this.list();
    if (!this.found) { this.say("Nothing to find yet: / starts a find", cx); return; }
    if (!list.length) return;
    this.find = { text: this.found, back };
    const m = matcher(this.found), i = this.cursorIndex(list), step = back ? -1 : 1;
    for (let k = 1; k <= list.length; k++) {
      const at = (i + step * k + list.length * (k + 1)) % list.length;
      if (m(list[at].name)) { this.moveTo(at, list); cx?.notify?.(); return; }
    }
    this.say(`Nothing matches ${this.found}`, cx);
  }

  // ---------------------------------------------------------------- the actions

  // r: the name in the footer's line, the cursor before the extension (yazi's).
  startRename(cx, name = null) {
    const list = this.picked(true), e = name ? this.byName(name) : list[0] ?? null;
    if (!e) { this.say("Put the cursor on something to rename", cx); return; }
    this.startTyping("rename", cx, { value: e.name, name: e.name, title: "Rename", at: stemOf(e.name, e.dir && !e.link).length });
  }
  doRename(from, to, force, cx) {
    const dir = this.dirNow();
    cx.spawn(async cx => {
      const { ok, out } = await this.runCmd(`mv ${q(from)} ${q(to)}`, ["sh", "-c", RENAME, "sh", join(dir, from), join(dir, to), force ? "1" : "0"],
        { what: "Renaming", select: [to] }, cx);
      if (ok) this.remember(`rename to ${to}`, { moves: this.undoFrom(out) });
      else if (this.ranTaken()) this.ask({ kind: "rename", from, to, text: `${to} is there already. Replace it?`,
        note: `The old ${to} goes to the ${trashName()}.`, items: [to] }, cx);
    });
  }
  // Whether the last command stopped because a name was taken (exit 4).
  ranTaken() { return Boolean(this.ran?.err && /there already/.test(this.ran.err)); }
  // a: a name to type (ending with / for a folder), as yazi's create does.
  create(cx) {
    if (!this.loc || this.error) return;
    this.startTyping("create", cx, { title: "New file (end with / for a folder)" });
  }
  // y, x (⌘C, ⌘X): what's marked, to paste somewhere (p), on this machine or
  // another; their paths go on the clipboard too, and on a Mac the files
  // themselves, as Finder copies them (⌘V in Slack attaches them).
  yank(mode, cx) {
    const list = this.picked();
    if (!list.length || !this.loc) { this.say(`Put the cursor on something to ${mode === "cut" ? "cut" : "copy"}`, cx); return; }
    const dir = this.dirNow();
    // Which of them are folders, as the list shows them: a paste onto another
    // machine tells its NAMES script (scp()), so a taken folder name gets
    // name_1 there too (the folder isn't listed here by then).
    this.clip = { mode, machine: this.loc.machine ?? null, dir, names: list.map(e => e.name),
      folders: list.filter(e => e.dir && !e.link).map(e => e.name) };
    const paths = list.map(e => join(dir, e.name)), text = paths.map(q).join(" ");
    cx.write_to_clipboard?.(text);
    // The files too (CLIP_FILES), with the same words; if osascript can't,
    // the words stay. Only this Mac's files: another machine's would need a
    // copy fetched here, and a terminal there would then get the copy's path
    // instead of the file's own.
    if (!this.remote() && window()?.platform === "macos") this.clipFiles(text, paths, cx);
    const what = list.length === 1 ? list[0].name : count(list.length, "item");
    this.say(`${mode === "cut" ? "Cut" : "Copied"} ${what}: p pastes ${list.length === 1 ? "it" : "them"} where you go`, cx);
  }
  // One clipboard script at a time, the newest copy last (two at once could
  // finish out of order and leave the older files on it): a copy made while
  // one runs waits for it, and of those that waited only the newest goes.
  clipFiles(text, paths, cx) {
    this.clipNext = { text, paths };
    if (this.clipBusy) return;
    this.clipBusy = true;
    cx.spawn(async () => {
      try {
        while (this.clipNext) {
          const c = this.clipNext;
          this.clipNext = null;
          try { await exec("osascript", ["-l", "JavaScript", "-e", CLIP_FILES, "", c.text, ...c.paths], { timeout: 10000 }); }
          catch (_) { /* the words are on it */ }
        }
      } finally { this.clipBusy = false; }
    });
  }
  unyank(cx) {
    if (!this.clip) return;
    this.clip = null;
    this.say("Forgotten: nothing to paste", cx);
  }
  // p (⌘V): into the folder shown, as cp -R (mv for a cut) would, but never
  // over anything: a taken name gets _1, and so does a copy pasted into its
  // own folder. P (FORCE) pastes over, after asking. Between machines it's
  // scp, run here (-3 when neither is this one); a cut's originals go to the
  // Trash once the copy worked.
  paste(force, cx) {
    const c = this.clip, dest = this.dirNow();
    if (!c) { this.say("Nothing to paste: copy (y) or cut (x) something first", cx); return; }
    if (!this.loc || !dest || this.error) return;
    if (force) {
      this.ask({ kind: "pasteover", text: `Paste ${count(c.names.length, "item")} over what's there?`,
        note: `Anything with the same name goes to the ${trashName()}.`, items: c.names }, cx);
      return;
    }
    this.doPaste(false, cx);
  }
  predictDestPaths(dest, names, folders, srcDir, force) {
    const existing = sameDir(dest, this.dirNow()) ? new Set(this.entries.map(e => e.name)) : new Set();
    const isSame = sameDir(srcDir, dest);
    const dirSet = new Set(folders ?? []);
    return names.map(name => {
      if (force || (!isSame && !existing.has(name))) return join(dest, name);
      const isDir = dirSet.has(name);
      const dot = isDir ? -1 : name.lastIndexOf(".");
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : "";
      let k = 1;
      while (existing.has(`${base}_${k}${ext}`)) k++;
      const chosen = `${base}_${k}${ext}`;
      existing.add(chosen);
      return join(dest, chosen);
    });
  }

  doPaste(force, cx) {
    const c = this.clip, dest = this.dirNow();
    if (!c || !dest) return;
    const on = this.loc.machine ?? null, same = (c.machine ?? null) === on, n = c.names.length;
    const srcs = c.names.map(x => join(c.dir, x));
    const what = `${c.mode === "cut" ? "Moving" : "Copying"} ${count(n, "item")}`;
    cx.spawn(async cx => {
      let ok = false;
      if (same) {
        const mv = c.mode === "cut";
        const destPaths = this.predictDestPaths(dest, c.names, c.folders, c.dir, force);
        const r = await this.runCmd(`${mv ? "mv" : "cp -R"} ${srcs.map(p => this.typed(p, on)).join(" ")} .`,
          ["sh", "-c", PUT, "sh", mv ? "mv" : "cp", force ? "1" : "0", dest, ...srcs],
          {
            what,
            reload: false,
            timeout: TRANSFER_TIMEOUT_MS,
            notifyDone: true,
            doneTitle: mv ? "Move" : "Copy",
            dest,
            progress: { srcs, destPaths },
          }, cx);
        ok = r.ok;
        if (ok) {
          const made = r.out.filter(l => l[0] === "put").map(l => l[2]);
          this.selectAfter = made.map(baseName);
          // A copy: its new files go (the Trash), then what they replaced
          // comes back. A move: every move the other way round.
          this.remember(what.toLowerCase(), { moves: mv ? this.undoFrom(r.out) : r.out.filter(l => l[0] === "old").reverse().map(l => [l[2], l[1]]),
            made: mv ? [] : made });
        }
        this.load(cx);
      } else ok = await this.scp(c, srcs, on, dest, what, force, cx);
      if (ok && c.mode === "cut" && this.clip === c) this.clip = null;
    });
  }

  // Clip C's files (SRCS) onto machine ON, by scp from here. The names they
  // get are worked out there first (NAMES, so nothing is overwritten), then
  // each file is copied to its own name; a cut's originals go to the Trash
  // once every one arrived.
  async scp(c, srcs, on, dest, what, force, cx) {
    const kinds = c.names.flatMap(n => [c.folders?.includes(n) ? "d" : "f", n]);
    const named = await this.runCmd("", ["sh", "-c", NAMES, "sh", force ? "1" : "0", dest, ...kinds],
      { what: `${what} to ${machineLabel(on)}`, on, cwd: dest, reload: false }, cx);
    if (!named.ok) return false;
    const olds = named.out.filter(l => l[0] === "old").reverse().map(l => [l[2], l[1]]);
    const targets = named.out.filter(l => l[0] === "to").map(l => l[1]);
    if (targets.length !== srcs.length) return false;
    const three = c.machine && on ? ["-3"] : [];
    const argv = ["scp", ...three, "-r", "-o", "BatchMode=yes", "--"];
    const said = `scp ${three.length ? "-3 " : ""}-r ${srcs.map(p => this.typed(p, c.machine, true)).join(" ")} `
      + (on ? `${this.typed(dest, on, true)}/` : ".");
    // One scp per file, so each lands under the name it was given.
    const pairs = srcs.map((p, k) => [this.scpPath(c.machine, p), this.scpPath(on, targets[k])]);
    const doneTargets = [];
    let ok = true;
    for (let k = 0; k < pairs.length; k++) {
      const [from, to] = pairs[k];
      const r = await this.runCmd(said, [...argv, from, to], {
        what: `${what} to ${machineLabel(on)}`,
        local: true,
        reload: false,
        timeout: TRANSFER_TIMEOUT_MS,
        notifyDone: k === pairs.length - 1,
        notifyFail: true,
        doneTitle: c.mode === "cut" ? "Move" : "Copy",
        dest,
      }, cx);
      if (!r.ok) { ok = false; break; }
      doneTargets.push(targets[k]);
    }
    this.selectAfter = (doneTargets.length ? doneTargets : targets).map(baseName);
    this.load(cx);
    if (!ok) {
      if (olds.length || doneTargets.length) {
        this.remember(`${what.toLowerCase()} to ${machineLabel(on)}`, { on, dir: dest, moves: olds, made: doneTargets });
      }
      return false;
    }
    this.remember(`${what.toLowerCase()} to ${machineLabel(on)}`, { on, dir: dest, moves: olds, made: targets });
    if (c.mode !== "cut") return true;
    // A cut between machines: the originals to the Trash there (never rm).
    const r = await this.runCmd(`trash ${srcs.map(p => this.typed(p, c.machine)).join(" ")}`, ["sh", "-c", TRASH, "sh", ...srcs],
      { what: `Moving the originals on ${machineLabel(c.machine)} to the ${trashName()}`, on: c.machine, cwd: c.dir, reload: false }, cx);
    if (r.ok) this.remember(`${what.toLowerCase()}: the originals to the ${trashName()}`, { on: c.machine, dir: c.dir, moves: r.out.map(l => [l[1], l[0]]) });
    this.load(cx);
    return r.ok;
  }
  // A drag onto a folder (or a part of the path): mv into it, nothing overwritten.
  moveInto(names, to, cx) {
    const from = this.dirNow();
    if (!names.length || !to || sameDir(from, to)) return;
    const srcs = names.map(n => join(from, n));
    const on = this.loc?.machine ?? null;
    const entryMap = new Map(this.entries.map(e => [e.name, e]));
    cx.spawn(async cx => {
      let destPaths = names.map(n => join(to, n));
      try {
        const pairArgs = names.flatMap(n => [entryMap.get(n)?.dir ? "d" : "f", n]);
        const nr = await exec("sh", ["-c", NAMES, "sh", "0", to, ...pairArgs], { on, timeout: 5000 });
        if (nr?.code === 0) {
          const resolved = lines(nr.stdout).filter(l => l[0] === "to" && l[1]).map(l => l[1]);
          if (resolved.length === names.length) destPaths = resolved;
        }
      } catch (_) { /* best-effort collision prediction */ }
      const r = await this.runCmd(`mv ${names.map(q).join(" ")} ${q(shownPath(to, from, this.homeOf(this.loc?.machine)))}/`,
        ["sh", "-c", PUT, "sh", "mv", "0", to, ...srcs],
        {
          what: `Moving ${count(names.length, "item")}`,
          timeout: TRANSFER_TIMEOUT_MS,
          notifyDone: true,
          doneTitle: "Move",
          dest: to,
          progress: { srcs, destPaths },
        }, cx);
      if (r.ok) this.remember(`move ${count(names.length, "item")}`, { moves: this.undoFrom(r.out) });
    });
  }
  // - and _: a link here to each of the copied files (absolute, or relative).
  link(relative, cx) {
    const c = this.clip, dest = this.dirNow();
    if (!c) { this.say("Copy something first (y), then - links to it here", cx); return; }
    if ((c.machine ?? null) !== (this.loc?.machine ?? null)) { this.say("A link can only point at this machine's files", cx); return; }
    const pairs = c.names.flatMap(n => [relative ? relPath(dest, join(c.dir, n)) : join(c.dir, n), n]);
    cx.spawn(async cx => {
      const r = await this.runCmd(`ln -s ${c.names.map((n, k) => q(pairs[k * 2])).join(" ")} .`, ["sh", "-c", LINK, "sh", dest, ...pairs],
        { what: `Linking ${count(c.names.length, "item")}` }, cx);
      if (r.ok) {
        this.selectAfter = r.out.map(l => baseName(l[2]));
        this.remember(`link ${count(c.names.length, "item")}`, { made: r.out.map(l => l[2]) });
      }
    });
  }

  // d: to the Trash, D: gone for good. Both ask first (the user's ask), and
  // say which it is; only d can be undone.
  remove(forGood, cx) {
    const list = this.picked();
    if (!list.length) { this.say("Put the cursor on something to delete", cx); return; }
    const names = list.map(e => e.name);
    this.ask({ kind: forGood ? "delete" : "trash", names, items: names,
      text: forGood ? `Delete ${count(names.length, "item")} for good?` : `Move ${count(names.length, "item")} to the ${trashName()}?`,
      note: forGood ? "This cannot be undone." : `u puts ${names.length === 1 ? "it" : "them"} back.`, danger: forGood }, cx);
  }
  doRemove(forGood, names, cx) {
    const dir = this.dirNow(), srcs = names.map(n => join(dir, n));
    const locMachine = this.loc?.machine ?? null;
    const deep = names.some(n => { const e = this.entries.find(x => x.name === n); return e?.dir && !e.link; });
    const pruneClip = () => {
      if (this.clip && (this.clip.machine ?? null) === locMachine && sameDir(this.clip.dir, dir)) {
        this.clip.names = this.clip.names.filter(n => !names.includes(n));
        if (!this.clip.names.length) this.clip = null;
      }
    };
    cx.spawn(async cx => {
      if (forGood) {
        const r = await this.runCmd(`rm ${deep ? "-r " : ""}${names.map(q).join(" ")}`, ["rm", ...(deep ? ["-r"] : []), "--", ...srcs],
          { what: `Deleting ${count(names.length, "item")}` }, cx);
        if (r.ok) pruneClip();
        return;
      }
      const r = await this.runCmd(`trash ${names.map(q).join(" ")}`, ["sh", "-c", TRASH, "sh", ...srcs],
        { what: `Moving ${count(names.length, "item")} to the ${trashName()}` }, cx);
      if (r.ok) {
        pruneClip();
        this.remember(`${trashName()} ${count(names.length, "item")}`, { moves: r.out.map(l => [l[1], l[0]]) });
      }
    });
  }
  // u (⌘Z): the last action back, on the machine it happened on. What the
  // action made goes to the Trash first, so what it replaced can come back
  // to a name that's free again.
  undo(cx) {
    const step = this.undos.pop();
    if (!step) { this.say("Nothing to undo", cx); return; }
    cx.spawn(async cx => {
      let ok = true;
      if (step.made.length) {
        const r = await this.runCmd(`trash ${step.made.map(p => q(this.tilde(p, step.on))).join(" ")}`, ["sh", "-c", TRASH, "sh", ...step.made],
          { what: `Undoing: ${step.what}`, on: step.on, cwd: step.dir, reload: false }, cx);
        ok = r.ok;
      }
      if (ok && step.moves.length) {
        const pairs = step.moves.flatMap(([from, to]) => [from, to]);
        const r = await this.runCmd(`mv ${step.moves.map(([f, t]) => `${q(this.tilde(f, step.on))} ${q(this.tilde(t, step.on))}`).join(" ")}`,
          ["sh", "-c", BACK, "sh", ...pairs], { what: `Undoing: ${step.what}`, on: step.on, cwd: step.dir, reload: false }, cx);
        ok = r.ok;
      }
      if (!ok) this.undos.push(step);
      else this.say(`Undone: ${step.what}`, cx);
      this.load(cx);
    });
  }
  // c c, c d, c f, c n: a path or a name on the clipboard.
  copyText(kind, cx) {
    const list = this.picked(), dir = this.dirNow();
    if (!dir) return;
    if (kind === "copydir") { cx.write_to_clipboard?.(q(dir)); this.say(`Copied ${this.tilde(dir, this.loc?.machine)}`, cx); return; }
    const parts = list.length ? list.map(e => kind === "copypath" ? q(join(dir, e.name)) : kind === "copyname" ? e.name
      : stemOf(e.name, e.dir && !e.link)) : [q(dir)];
    cx.write_to_clipboard?.(parts.join(" "));
    this.say(parts.length === 1 ? `Copied ${kind === "copypath" ? this.tilde(join(dir, list[0]?.name ?? ""), this.loc?.machine) : parts[0]}`
      : `Copied ${parts.length} ${kind === "copypath" ? "paths" : "names"}`, cx);
  }
  // Finder (open -R) with what's marked shown, else the folder; elsewhere the
  // folder with xdg-open. This machine only.
  reveal(cx) {
    const dir = this.dirNow();
    if (this.remote()) { this.say(`${finderName()} works on ${machineLabel(null)} only`, cx); return; }
    if (!dir) return;
    const list = this.picked(), mac = window()?.platform === "macos";
    const argv = !mac ? ["xdg-open", dir] : list.length ? ["open", "-R", "--", ...list.map(e => join(dir, e.name))] : ["open", "--", dir];
    const said = !mac ? `xdg-open ${this.typed(dir, null)}` : list.length ? `open -R ${list.map(e => q(e.name)).join(" ")}` : "open .";
    cx.spawn(async cx => this.runCmd(said, argv, { what: "Opening", reload: false }, cx));
  }

  // ---------------------------------------------------------------- places

  // The folder an action means: the one folder the cursor is on, else the one shown.
  here() {
    const list = this.picked(), dir = this.dirNow();
    return list.length === 1 && list[0].dir ? join(dir, list[0].name) : dir;
  }
  // t t: a terminal there, in a new tab of a space on its machine (else a new space).
  terminalHere() {
    const dir = this.here(), m = this.loc?.machine ?? null, s = this.spaceOn(m);
    if (!dir) return;
    if (s) newTab({ space: s.id, folder: dir });
    else run("space.new", { ...(m ? { machine: m } : {}), folder: dir });
  }
  // t s: a new space there, named after the folder.
  asSpace() {
    const dir = this.here(), m = this.loc?.machine ?? null;
    if (dir) run("space.new", { name: baseName(dir), folder: dir, ...(m ? { machine: m } : {}) });
  }
  // s and S: RAM's search window (search.js) on that folder, by name or by contents.
  searchHere(names, cx) {
    const dir = this.here(), m = this.loc?.machine ?? null;
    if (!dir) return;
    const s = this.spaceOn(m) ?? { id: null, name: baseName(dir), machine: m, folder: dir };
    cx.spawn(async () => openSearch(s, null, dir, names ? "filename" : "content"));
  }
  toggleHidden() { setShared(FILES_HIDDEN, shared(FILES_HIDDEN) !== true); }
  // , then a letter (or a column's header): sort by it. A capital, or the
  // column again, turns it round.
  sortBy(key, desc = null) {
    const now = this.sortNow();
    setShared(FILES_SORT, { key, desc: desc === null ? (now.key === key ? !now.desc : key !== "natural" && key !== "alpha") : desc });
    // Sorted now, in the key's own handler: the render after it only draws.
    if (!rendering()) this.resort();
  }
  // Ctrl-a: every row; Ctrl-r: the marks the other way round.
  markAll(invert) {
    const list = this.list();
    this.marks = new Set(invert ? list.filter(e => !this.marks.has(e.name)).map(e => e.name) : list.map(e => e.name));
  }
  // g f: where the link under the cursor points (its folder, with it marked).
  follow(cx) {
    const e = this.picked(true)[0];
    if (!e?.link) { this.say("g f follows a link", cx); return; }
    const path = join(this.dirNow(), e.name);
    cx.spawn(async cx => {
      let to = "";
      try {
        const r = await exec("sh", ["-c", 'cd -P -- "$(dirname "$1")" 2>/dev/null && printf "%s" "$(pwd -P)/$(basename "$1")"', "sh", path],
          { on: this.loc?.machine ?? null, timeout: 20000 });
        to = r.code === 0 ? r.stdout.trim() : "";
      } catch (_) { to = ""; }
      if (!to) { this.saidRan(`readlink ${q(e.name)}`, this.loc?.machine, "Can't follow this link"); cx.notify(); return; }
      if (e.dir) this.go(to, cx);
      else this.go(parentOf(to), cx, this.loc?.machine ?? null, [baseName(to)]);
    });
  }

  // To folder DIR on MACHINE (kept as this place's), marking SELECT there.
  // The folder you were in is remembered (H goes back, L forward again).
  go(dir, cx, machine = this.loc?.machine ?? null, select = null, keepAhead = false) {
    const loc = { machine: machine ?? null, dir: dir ? clean(dir) : "" };
    const was = this.loc ? { machine: this.loc.machine ?? null, dir: this.dirNow() } : null;
    if (was?.dir && !this.sameLoc(was, loc)) {
      this.history.push(was);
      if (this.history.length > 64) this.history.shift();
      if (!keepAhead) this.ahead = [];
      this.lastDirs[was.machine ?? ""] = was.dir;
    }
    this.keep(loc);
    this.show(loc, cx, select);
    this.learn(loc, cx);
  }
  // zoxide learns the folders you open in Files too (the user's ask).
  learn(loc, cx) {
    if (!loc.dir) return;
    cx.spawn(async () => {
      try { await exec("sh", ["-c", 'command -v zoxide >/dev/null 2>&1 && exec zoxide add -- "$1"', "sh", loc.dir],
        { on: loc.machine ?? null, timeout: 20000 }); } catch (_) { /* no zoxide there: nothing to learn */ }
    });
  }
  // H and L: back to the folder you came from, and forward again.
  goBack(forward, cx) {
    const from = forward ? this.ahead : this.history, to = forward ? this.history : this.ahead;
    const next = from.pop();
    if (!next) { this.say(forward ? "Nowhere forward" : "Nowhere back", cx); return; }
    const was = { machine: this.loc?.machine ?? null, dir: this.dirNow() };
    if (was.dir) to.push(was);
    this.keep(next);
    this.show(next, cx, [baseName(this.dirNow())].filter(() => sameDir(parentOf(was.dir), next.dir)));
  }
  up(cx) {
    const dir = this.dirNow();
    if (!dir || dir === "/") return;
    this.go(parentOf(dir), cx, this.loc?.machine ?? null, [baseName(dir)]);
  }
  // g h, g c, g d: that folder under the machine's home.
  goHome(which, cx) {
    const h = this.homeOf(this.loc?.machine);
    this.go(GO[which] ? join(h, GO[which]) : h || "", cx);
  }
  // g s and the top row's space button: back to the space's folder, where
  // Files starts in it (its repo, else where its first terminal is, else its
  // own folder; none: its machine's home), on the space's machine. With no
  // space open, this computer's home. DIR "" stands for that home.
  spaceRoot() {
    const s = spaces().find(x => x.active) ?? null;
    if (!s) return { space: null, machine: null, dir: "" };
    return { space: s, machine: s.machine ?? null, dir: clean(this.view.spaceFolder?.(s) ?? s.folder ?? "") };
  }
  // Whether Files shows that place now (a home it hasn't learned isn't; a
  // home it went to as "" is).
  atSpaceRoot(r = this.spaceRoot()) {
    const dir = r.dir || this.homeOf(r.machine);
    return Boolean(dir && this.loc) && this.sameLoc({ machine: r.machine, dir }, { machine: this.loc.machine, dir: this.dirNow() });
  }
  goSpace(cx) {
    const r = this.spaceRoot();
    if (this.atSpaceRoot(r)) { this.say(r.space ? "This is the space's folder" : "This is home (no space is open)", cx); return; }
    this.go(r.dir, cx, r.machine);
  }
  spaceButton() {
    const r = this.spaceRoot(), here = this.atSpaceRoot(r), m = r.machine;
    const place = r.dir ? this.tilde(r.dir, m) : this.tilde(this.homeOf(m) || "~", m);
    const on = m ? ` on ${machineLabel(m)}` : "";
    const text = !r.space ? (here ? `No space open: this is home (${place})` : `No space open \u00b7 Click: home (${place})`)
      : here ? `${r.space.name}'s folder: you're here (${place}${on})` : `Back to ${r.space.name}'s folder: ${place}${on}`;
    return this.button("files-space", "space", text, "g s", cx => this.goSpace(cx), here);
  }
  // g t: the machine's Trash folder (macOS' own, else the standard one).
  goTrash(cx) {
    cx.spawn(async cx => {
      let dir = "";
      try {
        const r = await exec("sh", ["-c", TRASH_DIR], { on: this.loc?.machine ?? null, timeout: 20000 });
        dir = r.code === 0 ? r.stdout.trim() : "";
      } catch (_) { dir = ""; }
      if (dir) this.go(dir, cx);
      else { this.saidRan("cd ~/.Trash", this.loc?.machine, "Can't find the Trash here"); cx.notify(); }
    });
  }
  // The machine menu's pick: where you last were there, else its home.
  goMachine(machine, cx) {
    if ((machine ?? null) === (this.loc?.machine ?? null)) return;
    this.go(this.lastDirs[machine ?? ""] ?? this.homeOf(machine) ?? "", cx, machine ?? null);
  }
  // Where this place is now, kept (the closed spaces' places go).
  keep(loc) {
    const all = { ...(shared(FILES_WHERE) ?? {}) }, live = new Set(spaces().map(s => `space:${s.id}`));
    for (const k of Object.keys(all)) if (k.startsWith("space:") && !live.has(k)) delete all[k];
    if (this.key0) all[this.key0] = loc;
    setShared(FILES_WHERE, all);
  }

  // ---------------------------------------------------------------- menus and asking

  // The right-click menu (FileMenu, a popup at the pointer): MODE "items" for
  // what's marked, "folder" for the folder shown.
  menu(mode, cx) {
    cx?.stop_propagation?.();
    if (!this.loc) return;
    const list = mode === "items" ? this.picked() : [];
    if (mode === "items" && !list.length) mode = "folder";
    const p = { role: "file-menu", mode, count: list.length, files: list.filter(e => !e.dir).length,
      clip: this.clip?.names.length ?? 0, local: !this.remote(), hidden: shared(FILES_HIDDEN) === true };
    this.openMenu(p);
  }
  // A menu at the pointer (or AT, window px), kept off the window's hint
  // bar: it opens above Files' bottom edge, and scrolls when it's taller
  // than the room there.
  openMenu(p, items = menuItems(p), at = null) {
    const m = menuAt(menuHeight(items), at ?? this.pointer, this.bottom);
    // As wide as its longest item, at least 250 (ui.js menuWidth()).
    openOverlay({ mod: "ram", kind: "popup", width: menuWidth(items, 250), height: m.height, ...(m.at ? { at: m.at } : {}),
      props: { ...p, ...m.props } });
  }
  // Where the pointer is in the window, Files' own bottom edge, and where
  // Files is in the window (its top left: a menu a key opens goes under the
  // cursor's row), window px, from every move over the window (its root's).
  notePointer(e) {
    if (!e?.position) return;
    this.pointer = { x: e.position.x, y: e.position.y };
    const l = e.local_position, b = e.bounds;
    if (l && b && Number.isFinite(b.height)) this.bottom = e.position.y - l.y + b.height;
    if (l && Number.isFinite(l.x) && Number.isFinite(l.y)) this.origin = { x: e.position.x - l.x, y: e.position.y - l.y };
  }
  // Where a menu a key opened goes (window px): under the cursor's row, at
  // its name (NAME_X: the sizes the row is laid out with), as Rift's @ opens
  // under its button (rift.js linkAnchor()); null before Files' place is
  // known, or with the cursor's row off screen.
  cursorAnchor() {
    const o = this.origin, list = this.list(), i = this.cursorIndex(list);
    if (!o || i < this.top || i >= this.top + this.fits) return null;
    const z = Number(settings()?.zoom) || 1;
    const y = TOP_H + CRUMB_H + HEAD_H + (i - this.top + 1) * ROW_H;
    return { x: o.x + NAME_X * z, y: o.y + y * z };
  }
  // Under the machine button (the top row's first part, 6*U in), for @.
  machineAnchor() {
    const o = this.origin;
    if (!o) return null;
    const z = Number(settings()?.zoom) || 1;
    return { x: o.x + 6 * U * z, y: o.y + ((TOP_H - 1 - 22 * U) / 2 + 22 * U) * z };
  }
  // The machine button's menu: this computer and every machine Herdr knows.
  // BYKEY: @ opened it: under the button, not wherever the pointer is.
  machineMenu(cx, byKey = false) {
    cx?.stop_propagation?.();
    const machines = (this.view.machines ?? []).map(m => ({ name: m.name, state: m.state ?? null }));
    const p = { role: "file-menu", mode: "machines", machine: this.loc?.machine ?? null, machines };
    this.openMenu(p, menuItems(p), byKey ? this.machineAnchor() : null);
  }
  // A question before something that can't be taken back easily (role
  // "file-ask"): a dialog with what it will do, the things it names, and Yes
  // or No. Its answer comes back through FILES_DO.
  ask(a, cx) {
    this.asking = a;
    openOverlay({ mod: "ram", kind: "dialog", width: 0.44,
      props: { role: "file-ask", kind: a.kind, text: a.text, note: a.note ?? "", items: (a.items ?? []).slice(0, 40),
        more: Math.max(0, (a.items ?? []).length - 40), danger: a.danger === true } });
    cx?.notify?.();
  }
  // z and Z: the jump windows (FileJump), for this folder or zoxide's list.
  jump(kind, cx) {
    const dir = this.dirNow();
    if (!dir) return;
    openOverlay({ mod: "ram", kind: "dialog", width: 0.7, height: 0.6,
      props: { role: "file-jump", kind, dir, machine: this.loc?.machine ?? null, home: this.homeOf(this.loc?.machine) } });
    cx?.notify?.();
  }

  // A menu's, a question's, the preview's or a jump window's answer (shared
  // FILES_DO), once. Render calls this, and render may change nothing (Herdr
  // refuses cx.notify() there), so the answer is acted on just after, from a
  // timer: a task that awaits from render (cx.spawn, then await) was
  // stranded when the answering dialog closed in the same frame, and its
  // command never finished (the d question's "Moving 1 item…" stayed).
  take(cx) {
    const r = shared(FILES_DO);
    if (!r || !(Number(r.at) > this.lastReq)) return;
    this.lastReq = Number(r.at);
    cx.timer.after(0, cx => { this.act(r.action, cx, r.arg ?? null); cx.notify(); });
  }
  // What a menu item, a key or a button does. ARG: a preview's file, the
  // machine picked, a question's yes, or a jump's folder.
  act(action, cx, arg = null) {
    const t = arg?.names ? { loc: { machine: arg.machine ?? null, dir: arg.dir },
      entries: arg.names.map(n => ({ name: n, dir: false, link: false, size: 0, mtime: 0 })) } : null;
    const a = this.asking;
    const go = {
      open: () => this.openPicked(cx, t), openwith: () => this.openWith(cx), app: () => this.appPicked(cx, t),
      editor: () => {
        const e = this.picked(true)[0], m = this.loc?.machine ?? null, path = e ? join(this.dirNow(), e.name) : null;
        if (path) cx.spawn(async cx => {
          const trouble = await this.editTabs([path], m, cx);
          if (trouble) { this.saidRan(`$EDITOR ${this.rel(path, m)}`, m, trouble); cx.notify(); }
        });
      },
      quicklook: () => { const e = this.picked(true)[0]; if (e) cx.spawn(async cx => this.quickLook(join(this.dirNow(), e.name), this.loc?.machine ?? null, cx)); },
      preview: () => this.preview(cx, t),
      rename: () => this.startRename(cx), create: () => this.create(cx),
      yank: () => this.yank("copy", cx), cut: () => this.yank("cut", cx), unyank: () => this.unyank(cx),
      paste: () => this.paste(false, cx), pasteover: () => this.paste(true, cx),
      link: () => this.link(false, cx), linkrel: () => this.link(true, cx),
      copypath: () => this.copyText("copypath", cx), copydir: () => this.copyText("copydir", cx),
      copyname: () => this.copyText("copyname", cx), copystem: () => this.copyText("copystem", cx),
      reveal: () => this.reveal(cx), terminal: () => this.terminalHere(), space: () => this.asSpace(),
      searchnames: () => this.searchHere(true, cx), searchtext: () => this.searchHere(false, cx),
      trash: () => this.remove(false, cx), delete: () => this.remove(true, cx), undo: () => this.undo(cx),
      hidden: () => this.toggleHidden(), machine: () => this.goMachine(arg?.machine ?? null, cx),
      jumpto: () => { if (arg?.dir) this.go(arg.dir, cx, arg.machine ?? null, arg.name ? [arg.name] : null); },
      // A question answered yes: what it was about.
      yes: () => {
        this.asking = null;
        if (!a) return;
        if (a.kind === "trash" || a.kind === "delete") this.doRemove(a.kind === "delete", a.names, cx);
        else if (a.kind === "pasteover") this.doPaste(true, cx);
        else if (a.kind === "rename") this.doRename(a.from, a.to, true, cx);
      },
      no: () => { this.asking = null; },
    }[action];
    go?.();
  }

  // ---------------------------------------------------------------- keys

  // A key while the column has the keyboard (main.js kbKey()): whether it was
  // one of Files'. A line being typed takes its own keys (Esc and Enter are
  // the box's); after a first key (g, c, , or t) only its second keys count.
  key(e, cx) {
    if (!this.loc) return false;
    if (this.typing) {
      if (e.key === "escape") { this.endTyping(false, cx); return true; }
      return false;
    }
    const k = spell(e);
    if (this.chord) {
      const first = this.chord;
      this.chord = null;
      if (k === "escape") { cx.notify(); return true; }
      const entry = entryOf(`${first} ${k}`);
      if (!entry) { this.say(`${keyText(first)} ${keyText(k)} does nothing`, cx); return true; }
      this.run(entry[1], cx);
      return true;
    }
    if (CHORDS[k] && !entryOf(k)) { this.chord = k; cx.notify(); return true; }
    const entry = entryOf(k);
    if (!entry) return false;
    this.run(entry[1], cx);
    return true;
  }

  // What an action does (filekeys.js names them).
  run(action, cx) {
    const list = this.list(), i = this.cursorIndex(list), page = Math.max(1, this.fits - 1), half = Math.max(1, Math.floor(this.fits / 2));
    const e = list[i] ?? null;
    const moves = {
      next: i + 1, prev: i - 1, top: 0, bottom: list.length - 1,
      halfup: i - half, halfdown: i + half, pageup: i - page, pagedown: i + page,
    };
    if (action in moves) { this.moveTo(moves[action], list); cx.notify(); return; }
    switch (action) {
      case "leave": this.up(cx); break;
      case "enter": if (e?.dir) this.go(join(this.dirNow(), e.name), cx); else this.openPicked(cx); break;
      case "back": this.goBack(false, cx); break;
      case "forward": this.goBack(true, cx); break;
      case "toggle":
        if (e) { if (this.marks.has(e.name)) this.marks.delete(e.name); else this.marks.add(e.name); this.marks = new Set(this.marks); }
        this.moveTo(i + 1, list);
        break;
      case "visual": case "unset": {
        const mode = action === "unset" ? "unset" : "set";
        if (this.visual?.mode === mode) this.visual = null;
        else { this.visual = { mode, from: i }; if (e) { if (mode === "unset") this.marks.delete(e.name); else this.marks.add(e.name); this.marks = new Set(this.marks); } }
        break;
      }
      case "all": this.markAll(false); break;
      case "invert": this.markAll(true); break;
      // Esc: stop what you're in the middle of, else unmark, else back to the
      // terminal (the user's ask: it takes one thing off at a time). A find's
      // lit names go first, as yazi's Esc does.
      case "escape":
        if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
        if (this.find) this.find = null;
        else if (this.visual) this.visual = null;
        else if (this.chord) this.chord = null;
        else if (this.filter) { this.filter = ""; this.cache = null; }
        else if (this.marks.size) this.marks = new Set();
        else if (this.clip) this.clip = null;
        else this.quit();
        break;
      case "quit": this.quit(); break;
      case "open": this.openPicked(cx); break;
      case "openwith": this.openWith(cx, true); break;
      case "preview": this.preview(cx); break;
      case "yank": this.yank("copy", cx); break;
      case "cut": this.yank("cut", cx); break;
      case "unyank": this.unyank(cx); break;
      case "paste": this.paste(false, cx); break;
      case "pasteover": this.paste(true, cx); break;
      case "link": this.link(false, cx); break;
      case "linkrel": this.link(true, cx); break;
      case "copypath": case "copydir": case "copyname": case "copystem": this.copyText(action, cx); break;
      case "create": this.create(cx); break;
      case "rename": this.startRename(cx); break;
      case "trash": this.remove(false, cx); break;
      case "delete": this.remove(true, cx); break;
      case "undo": this.undo(cx); break;
      case "shell": this.startTyping("shell", cx, { title: "Run here" }); break;
      case "shelltab": this.startTyping("shelltab", cx, { title: "Run here, in a new tab" }); break;
      case "hidden": this.toggleHidden(); break;
      case "find": case "findback": this.startTyping("find", cx, { title: action === "find" ? "Find" : "Find backwards",
        back: action === "findback" }); break;
      case "findnext": this.findNext(false, cx); break;
      case "findprev": this.findNext(true, cx); break;
      case "filter": this.startTyping("filter", cx, { title: "Filter", value: this.filter }); break;
      case "searchnames": this.searchHere(true, cx); break;
      case "searchtext": this.searchHere(false, cx); break;
      case "fzf": this.jump("fzf", cx); break;
      case "zoxide": this.jump("zoxide", cx); break;
      case "goto": this.startTyping("goto", cx, { title: "Go to", value: "" }); break;
      case "follow": this.follow(cx); break;
      case "machines": this.machineMenu(cx, true); break;
      case "terminal": this.terminalHere(); break;
      case "space": this.asSpace(); break;
      case "keys": openKeys("files", "files"); break;
      default:
        if (action.startsWith("go:")) {
          const which = action.slice(3);
          if (which === "trash") this.goTrash(cx); else if (which === "space") this.goSpace(cx); else this.goHome(which, cx);
        }
        else if (action.startsWith("sort:")) { const [, key, desc] = action.split(":"); this.sortBy(key, desc === "desc"); }
        else return;
    }
    cx.notify();
  }
  // q (and Esc with nothing to take off): the keyboard back to the terminal.
  quit() {
    this.visual = null;
    this.chord = null;
    this.dropBar();
    this.view.kbLeave?.();
  }

  // ---------------------------------------------------------------- drawing

  // The file manager, WIDTH x HEIGHT design px: the top row (machine, up,
  // home, new, hidden files), the path, the column headers, the rows, the
  // which-key box after a first key, and the footer (what's here, then what
  // ran or the line you're typing).
  render(width, height, cx) {
    const { key, loc } = this.where();
    this.shown = true;
    if (key !== this.key0 || !this.sameLoc(loc, this.loc)) { this.key0 = key; this.dropTyping(); this.show(loc, cx); }
    else if (!this.watching && !this.loading && !this.remote()) this.watch(cx);
    this.keepSorted(cx);
    const t = theme(), list = this.list(), kb = this.keyboard();
    this.shareBar(cx);
    const active = this.activeJobs();
    const progH = active.length ? PROG_H : 0;
    const whichH = this.chord ? 1 + 4 * U + this.whichRows(width).rows.length * WHICH_ROW : 0;
    const listH = Math.max(ROW_H, height - TOP_H - CRUMB_H - HEAD_H - FOOT_H - progH - whichH - 3);
    this.fits = Math.max(1, Math.floor(listH / ROW_H));
    this.top = clamp(this.top, 0, Math.max(0, list.length - this.fits));
    const cols = { size: width >= SIZE_FROM, date: width >= DATE_FROM };
    const mDrag = shared(MATRIX_DRAG);
    if (!mDrag && this.matrixDropOver) this.matrixDropOver = false;
    const hasDrag = Boolean(this.view.drag?.kind === "files" || mDrag || this.matrixDropOver || shared(FILES_DRAG));
    return v_flex().id("ram-files").w_full().h(height).flex_none().overflow_hidden()
      .when(Boolean(this.matrixDropOver), el => el.border(1).border_color(GREEN))
      // A press in Files that no part kept (the footer, the which-key box).
      .on_mouse_down("left", () => this.claim())
      .on_mouse_down("right", () => this.claim())
      // A drag of Files' own ends wherever the button goes up, over a
      // terminal too (dragAway(), dragEnd()).
      .on_window_mouse_move((e, cx) => {
        this.notePointer(e);
        if (hasDrag || this.view.drag?.kind === "files" || this.matrixDropOver) {
          this.dragAway(e, cx);
          this.onMatrixDragMove(e, cx);
        }
      })
      .on_window_mouse_up("left", (e, cx) => {
        if (this.view.drag?.kind === "files") cx.timer.after(0, cx => this.dragEnd(cx));
        this.onMatrixDragUp(e, cx);
        const dragAt = shared(FILES_DRAG)?.at;
        if (dragAt) cx.timer.after(60, () => { if (shared(FILES_DRAG)?.at === dragAt) setShared(FILES_DRAG, null); });
      })
      .child(this.topRow(t))
      .child(this.crumbs(width, t))
      .child(this.headers(cols, t))
      .child(this.rows(list, listH, cols, kb, t))
      .when(Boolean(this.chord), el => el.child(this.whichKey(width, t)))
      .when(active.length > 0, el => el.child(this.progressBar(active, width, t)))
      .child(this.footer(list, t));
  }

  // An icon button: ID, its icon, its hint and key; OFF: dim, no click.
  button(id, name, text, key, act, off = false) {
    const t = theme();
    return hint(div().id(id).size(22 * U).flex_none().flex().items_center().justify_center().rounded(3)
      .text_color(off ? t.dim : t.muted).when(!off, el => el.cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER))), id, text, key)
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); if (!off) { act(cx); cx.notify(); } })
      .child(svg(icon(name)).size(14 * U));
  }

  topRow(t) {
    const m = this.loc?.machine ?? null, dir = this.dirNow(), top = !dir || dir === "/", hidden = shared(FILES_HIDDEN) === true;
    const where = h_flex().id("files-machine").h(22 * U).flex_1().min_w(0).px(6 * U).gap(6 * U).items_center().rounded(3)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, "files-machine", `${machineLabel(m)}${m ? " (another machine)" : ""} \u00b7 Click: pick a machine, to see its files`, "@"))
      .on_mouse_down("left", (e, cx) => this.grab(e, cx))
      .on_click((_e, cx) => this.machineMenu(cx))
      .child(svg(icon("monitor")).size(14 * U).flex_none().text_color(m ? ROM : t.muted))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold().text_color(m ? ROM : t.foreground).child(machineLabel(m)))
      .child(svg(icon("chevron-down")).size(11 * U).flex_none().text_color(t.dim));
    return h_flex().id("files-top").h(TOP_H).flex_none().px(6 * U).gap(2 * U).items_center().border_b(1).border_color(t.border)
      .child(where)
      .child(this.button("files-up", "up", top ? "Up: this is the top" : `Up: ${this.tilde(parentOf(dir), m)}`, "h", cx => this.up(cx), top))
      .child(this.button("files-home", "home", `Home: ${this.tilde(this.homeOf(m) || "~", m)}`, "g h", cx => this.goHome("home", cx)))
      .child(this.spaceButton())
      .child(div().w(1).h(14 * U).mx(3 * U).flex_none().bg(t.border))
      .child(this.button("files-new", "file-plus", "New file or folder: type a name (end with / for a folder)", "a",
        cx => this.create(cx), Boolean(this.error)))
      .child(this.button("files-hidden", hidden ? "eye" : "eye-off", `Hidden files: ${hidden ? "shown \u00b7 Click: hide them" : "hidden \u00b7 Click: show them"}`, ".",
        () => this.toggleHidden()))
      .child(hint(div().id("files-keys").size(22 * U).flex_none().flex().items_center().justify_center().rounded(3)
        .text_size(12 * U).text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "files-keys",
        "Files' keys \u00b7 Click: the list (^b ? has every key)", "~")
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); openKeys("files", "files"); })
        .child("?"));
  }

  // Where you are: ~ › projects › api, each part a click (and a drop) away.
  // When they don't all fit, the ones after the first give way to "…".
  crumbs(width, t) {
    const m = this.loc?.machine ?? null, dir = this.dirNow(), parts = dir ? crumbParts(dir, this.homeOf(m)) : [];
    const size = 11 * U, sep = textW("\u203a", size) + 2 * U, room = width - 10 * U;
    const w = x => textW(x.label, size) + 6 * U;
    // DROP: how many parts after the first are left out (the "…" goes to the last of them).
    const build = drop => drop ? [{ ...parts[0], i: 0 }, { label: "\u2026", path: parts[drop].path, i: -1 },
      ...parts.slice(drop + 1).map((x, k) => ({ ...x, i: drop + 1 + k }))] : parts.map((x, i) => ({ ...x, i }));
    const total = list => list.reduce((n, x) => n + w(x), 0) + Math.max(0, list.length - 1) * sep;
    let drop = 0;
    while (drop < parts.length - 2 && total(build(drop)) > room) drop++;
    const shown = build(drop);
    const d = this.view.drag, mine = d?.kind === "files" && sameDir(d.dir, dir);
    const part = (x, k) => {
      const id = x.i === -1 ? "files-crumb-more" : `files-crumb-${x.i}`, last = k === shown.length - 1, over = mine && d.over === id;
      const el = h_flex().id(id).h(18 * U).px(3 * U).items_center().rounded(2).text_size(size)
        .when(!last, e => e.flex_none()).when(last, e => e.min_w(0))
        .text_color(last ? t.foreground : t.muted).when(last, e => e.font_semibold())
        .when(over, e => e.bg(AMBER + "33").text_color(AMBER))
        .when(!last, e => e.cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)))
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); if (!last) this.go(x.path, cx); })
        .on_mouse_move((_e, cx) => {
          const dd = this.view.drag;
          if (dd?.kind !== "files" || !sameDir(dd.dir, dir) || last) return;
          if (dd.over !== id) { dd.over = id; cx.notify(); }
        })
        .on_mouse_up("left", (_e, cx) => {
          const dd = this.view.drag;
          if (dd?.kind !== "files" || dd.over !== id) return;
          this.view.drag = null;
          this.press = null;
          if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
          this.moveInto(dd.names, x.path, cx);
          cx.notify();
        })
        .child(div().min_w(0).truncate().child(x.label));
      const said = last ? `${this.tilde(dir, m)} (you're here)` : `${this.tilde(x.path, m)} \u00b7 Click: go there \u00b7 Drop: move it there`;
      return hint(el, id, said, "", 1);
    };
    const row = h_flex().id("files-crumbs").h(CRUMB_H).flex_none().px(5 * U).gap(0).items_center().overflow_hidden();
    shown.forEach((x, k) => {
      if (k) row.child(div().flex_none().px(1 * U).text_size(size).text_color(t.dim).child("\u203a"));
      row.child(part(x, k));
    });
    return row;
  }

  // Name · Size · Modified: a click sorts by it (again: the other way); the
  // sorted one has its arrow.
  headers(cols, t) {
    const sort = this.sortNow();
    const head = (key, label, keys) => {
      const on = sort.key === key, id = `files-sort-${key}`;
      const order = key === "natural" ? (sort.desc ? "Z to A" : "A to Z") : key === "size" ? (sort.desc ? "biggest first" : "smallest first")
        : sort.desc ? "newest first" : "oldest first";
      return hint(h_flex().id(id).h_full().gap(3 * U).items_center().cursor_pointer()
        .when(key === "natural", el => el.flex_1().min_w(0)).when(key === "size", el => el.w(SIZE_W).flex_none().justify_end())
        .when(key === "date", el => el.w(DATE_W).flex_none().justify_end())
        .text_size(10 * U).text_color(on ? t.muted : t.dim).hover(st => st.text_color(t.foreground)), id,
        on ? `Sorted by ${label.toLowerCase()}, ${order} \u00b7 Click: the other way` : `Sort by ${label.toLowerCase()} \u00b7 Click: sort`, keys)
        .on_mouse_down("left", (e, cx) => this.grab(e, cx))
        .on_click((_e, cx) => { cx.stop_propagation(); this.sortBy(key); cx.notify(); })
        .child(div().flex_none().when(on, el => el.font_semibold()).child(label))
        .when(on, el => el.child(div().flex_none().text_size(9 * U).text_color(AMBER).child(sort.desc ? "\u25be" : "\u25b4")));
    };
    // "Name" sits over the rows' names (NAME_X in: past the mark, the icon and the gaps).
    return h_flex().id("files-head").h(HEAD_H).flex_none().pl(NAME_X).pr(8 * U).gap(6 * U).items_center()
      .border_b(1).border_color(t.border)
      .child(head("natural", "Name", ", n"))
      .when(cols.size, el => el.child(head("size", "Size", ", s")))
      .when(cols.date, el => el.child(head("date", "Modified", ", m")));
  }

  // The rows that fit, from this.top; the wheel scrolls them. A click on
  // empty space unmarks; a right-click there is the folder's menu.
  rows(list, listH, cols, kb, t) {
    const box = v_flex().id("files-list").relative().flex_1().min_h(0).overflow_hidden()
      .on_mouse_down("left", (_e, cx) => { this.marks = new Set(); this.visual = null; cx.notify(); })
      .on_mouse_down("right", (_e, cx) => { this.marks = new Set(); this.menu("folder", cx); this.claim(); })
      .on_mouse_up("left", () => {
        this.press = null;
        if (!this.view.drag && shared(FILES_DRAG)) setShared(FILES_DRAG, null);
      })
      .on_mouse_move((_e, cx) => { const d = this.view.drag; if (d?.kind === "files" && d.over) { d.over = null; cx.notify(); } })
      .on_scroll_wheel((e, cx) => {
        const z = Number(settings()?.zoom) || 1, dy = e?.delta_lines ? e.delta_lines.y : (e?.delta?.y ?? 0) / (ROW_H * z);
        this.wheel -= dy;
        const by = Math.trunc(this.wheel);
        if (!by) return;
        this.wheel -= by;
        const top = clamp(this.top + by, 0, Math.max(0, list.length - this.fits));
        if (top !== this.top) { this.top = top; cx.notify(); }
      });
    if (!list.length) {
      const hiddenN = this.entries.filter(e => e.name.startsWith(".")).length;
      const text = this.error ?? (!this.loadedAt ? "Loading\u2026" : this.filter ? `Nothing matches ${this.filter} (Esc clears the filter)`
        : hiddenN && shared(FILES_HIDDEN) !== true ? `Only hidden files (${hiddenN}): . shows them` : "Empty folder");
      return box.child(div().id("files-empty").px(12 * U).py(10 * U).text_size(11.5 * U).text_color(this.error ? RED : t.dim).child(text));
    }
    const dir = this.dirNow();
    const ctx = { t, cols, kb, cursor: kb ? this.cursorIndex(list) : -1, dir, clip: this.clipHere(),
      marked: list.filter(x => this.marks.has(x.name)).map(x => join(dir, x.name)), on: this.loc?.machine || null };
    const shown = list.slice(this.top, this.top + this.fits);
    box.children(shown.map((e, k) => this.row(e, this.top + k, list, ctx)));
    if (list.length > this.fits) {
      const th = Math.max(14 * U, listH * this.fits / list.length), y = (listH - th) * this.top / Math.max(1, list.length - this.fits);
      box.child(div().id("files-scrollbar").absolute().right(1).top(y).w(3 * U).h(th).rounded(2).bg(t.border));
    }
    return box;
  }
  // What's copied or cut here: { mode, names } (green for a copy, red for a cut).
  clipHere() {
    const c = this.clip;
    return c && (c.machine ?? null) === (this.loc?.machine ?? null) && sameDir(c.dir, this.dirNow())
      ? { mode: c.mode, names: new Set(c.names) } : null;
  }

  // One entry: its mark bar, icon, name (a dim @ for a link), size and date.
  // Marked: the theme's selection and an amber bar at the left (green or red
  // while it's copied or cut); the keyboard's row has a cyan outline; a folder
  // you can drop on is amber; a cut row is dimmed.
  row(e, i, list, ctx) {
    const { t, cols, kb } = ctx, name = e.name, id = `file:${name}`, d = this.view.drag;
    const marked = this.marks.has(name), here = i === ctx.cursor;
    const clipped = ctx.clip?.names.has(name) ? ctx.clip.mode : null;
    const dragged = d?.kind === "files" && sameDir(d.dir, ctx.dir) && d.names.includes(name);
    const over = d?.kind === "files" && d.over === id, renaming = this.typing?.kind === "rename" && this.typing.name === name;
    const when = e.mtime ? ` \u00b7 ${fullDate(e.mtime)}` : "";
    const state = marked ? "marked" : clipped === "cut" ? "cut" : clipped ? "copied" : "";
    const said = e.dir ? `${name}${e.link ? " (a link)" : ""} \u00b7 folder${state ? `, ${state}` : ""}${when}`
      + " \u00b7 Click: go in \u00b7 Drag: onto a folder moves it, onto a terminal types its path \u00b7 Right-click: its menu"
      : `${name}${e.link ? " (a link)" : ""} \u00b7 ${bytes(e.size)}${state ? `, ${state}` : ""}${when}`
      + " \u00b7 Click: pick \u00b7 Double-click: rename \u00b7 Drag: onto a folder moves it, onto a terminal types its path"
      + " \u00b7 Right-click: its menu";
    // What a drag carries for Herdr (drag_paths): this row's path, or every
    // marked one's when this row is one of several marked, as Finder drags
    // them. A terminal it's dropped on types them; Files' own folders and
    // path parts move them (down(), moved(), dropOn()).
    const paths = marked && ctx.marked.length > 1 ? ctx.marked : [join(ctx.dir, name)];
    const el = hint(h_flex().id(id).relative().h(ROW_H).flex_none().pr(8 * U).gap(ROW_GAP).items_center().cursor_pointer()
      .when(marked || here, x => x.bg(t.selected)).when(!marked && !here, x => x.hover(st => st.bg(t.hover)))
      .when(over, x => x.bg(AMBER + "26").border(1).border_color(AMBER))
      .when(dragged || clipped === "cut", x => x.opacity(0.45)), id, said)
      .on_mouse_down("left", (ev, cx) => this.down(e, i, list, ev, cx))
      .on_mouse_down("right", (_ev, cx) => {
        if (!this.marks.has(name)) this.marks = new Set([name]);
        this.at = name;
        this.menu("items", cx);
        this.claim();
      })
      .on_click((ev, cx) => {
        const m = ev?.modifiers ?? {};
        if (!e.dir || m.platform || m.shift || m.control || (ev?.click_count ?? 1) > 1 || this.dragMoved) return;
        cx.stop_propagation();
        this.press = null;
        if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
        this.go(join(ctx.dir, name), cx);
      })
      .on_mouse_move((ev, cx) => this.moved(e, ev, cx))
      .on_mouse_up("left", (ev, cx) => this.dropOn(e, ctx.dir, cx, ev))
      .when(!renaming, x => x.drag_paths(paths, { on: ctx.on }))
      // The mark bar: amber when marked, green copied, red cut.
      .child(div().w(MARK_W).h_full().flex_none()
        .bg(clipped === "cut" ? RED : clipped ? GREEN : marked ? AMBER : "#00000000"))
      .child(svg(iconOf(name, e.dir)).size(ICON_W).flex_none().text_color(e.dir ? CYAN : marked || here ? t.foreground : t.muted))
      .child(renaming ? this.lineBox(t, 12 * U) : this.nameText(name, t))
      .when(e.link && !renaming, x => x.child(div().flex_none().text_size(11 * U).text_color(t.dim).child("@")))
      .when((marked || here) && !e.dir && !renaming, x => x.child(this.openButton(e, ctx.dir, t)))
      .when(cols.size, x => x.child(div().w(SIZE_W).flex_none().text_right().text_size(10.5 * U).text_color(t.dim)
        .child(e.dir ? "" : bytes(e.size))))
      .when(cols.date, x => x.child(div().w(DATE_W).flex_none().text_right().text_size(10.5 * U).text_color(t.dim)
        .child(dateText(e.mtime))));
    return kb && here ? el.child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(2).border(1).border_color(CYAN)) : el;
  }

  // A row's name. While a find is on, what matches in it is lit (amber), as
  // yazi lights it; the part after the last match truncates.
  nameText(name, t) {
    const parts = this.find?.text ? splitMatches(name, this.find.text) : null;
    const plain = div().flex_1().min_w(0).truncate().text_size(12 * U).text_color(t.foreground);
    if (!parts?.some(([, lit]) => lit)) return plain.child(name);
    return h_flex().id(`file-name:${name}`).flex_1().min_w(0).overflow_hidden().text_size(12 * U).text_color(t.foreground)
      .children(parts.map(([text, lit], k) => div().id(`file-part:${name}:${k}`)
        .when(k < parts.length - 1, el => el.flex_none()).when(k === parts.length - 1, el => el.min_w(0).truncate())
        .when(lit, el => el.text_color(AMBER).bg(AMBER + "30").rounded(2)).child(text)));
  }

  // A press anywhere in Files gives it the keyboard, as ctrl-b h does
  // (main.js kbClaim()); a line being typed already has it. Parts that keep
  // their press to themselves (grab()) ask for it too; the rest of Files
  // reaches the root's own press.
  claim() { if (!this.typing) this.view.kbClaim?.(); }
  grab(_e, cx) { cx.stop_propagation(); this.claim(); }

  // A press on a row: marks it (⌘ adds or takes away, shift marks the range),
  // and may start a drag. It gives Files the keyboard (claim()), as ctrl-b h
  // does: the user's ask, once ⌘C after picking a file with the mouse went to
  // the terminal. A double-click on a file renames it.
  down(e, i, list, ev, cx) {
    cx.stop_propagation();
    this.claim();
    const m = ev?.modifiers ?? {}, name = e.name, again = (ev?.click_count ?? 1) >= 2 && this.downName === name;
    this.downName = name;
    this.dragMoved = false;
    this.visual = null;
    if (m.platform || m.control) {
      if (this.marks.has(name)) this.marks.delete(name); else this.marks.add(name);
      this.marks = new Set(this.marks);
    } else if (m.shift) {
      const a = Math.max(0, this.cursorIndex(list));
      const [lo, hi] = a <= i ? [a, i] : [i, a];
      this.marks = new Set(list.slice(lo, hi + 1).map(x => x.name));
    } else {
      if (!this.marks.has(name)) this.marks = new Set([name]);
      const px = ev?.position?.x ?? 0, py = ev?.position?.y ?? 0;
      this.press = { name, x: px, y: py };
      if (again && !e.dir) {
        this.press = null;
        if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
        this.startRename(cx, name);
      } else if (!this.remote()) {
        const mOpen = shared("matrix.open");
        const curTab = spaces().find(s => s.active)?.tabs?.find(t => t.active)?.id ?? null;
        const matrixHere = Boolean(mOpen && typeof mOpen === "object" && (!mOpen.tab || !curTab || mOpen.tab === curTab));
        if (shared(COMET_TERM_ACTIVE) === true || matrixHere) {
          const dir = this.dirNow();
          const names = (this.marks.has(name) && this.marks.size > 1)
            ? list.filter(x => this.marks.has(x.name)).map(x => x.name)
            : [name];
          setShared(FILES_DRAG, { paths: names.map(n => join(dir, n)), at: Date.now(), fromX: px, fromY: py });
        }
      }
    }
    this.at = name;
    this.atIndex = i;
    cx.notify();
  }
  // The pointer moving over a row: far enough from a press, the marked rows
  // start to drag; during a drag, a folder that isn't being dragged is where
  // they'd land.
  moved(e, ev, cx) {
    const d = this.view.drag, p = this.press;
    if (p && !d) {
      // A drag needs the button still down: a press whose release went
      // somewhere else (over the terminal, say) must not start one later.
      if (ev?.pressed_button !== "left") { this.press = null; return; }
      const dx = (ev?.position?.x ?? 0) - p.x, dy = (ev?.position?.y ?? 0) - p.y;
      if (dx * dx + dy * dy < 25) return;
      const names = this.marks.has(p.name) ? this.list().filter(x => this.marks.has(x.name)).map(x => x.name) : [p.name];
      this.view.drag = { kind: "files", names, over: null, machine: this.loc?.machine ?? null, dir: this.dirNow() };
      this.press = null;
      this.dragMoved = true;
      cx.notify();
      return;
    }
    if (d?.kind !== "files") return;
    cx.stop_propagation();
    const over = e.dir && !d.names.includes(e.name) ? `file:${e.name}` : null;
    if (d.over !== over) { d.over = over; cx.notify(); }
  }
  // The button let go over a row: dropped on a folder, the dragged ones move
  // into it. Let go on the row it was pressed on (under Files' own 5 px of
  // drag) without ⌘, ⌃ or ⇧, it's a click: a folder goes in (Herdr's file
  // drag starts after 2 px and then no click comes; when the click does come,
  // it goes in and this never runs), and a file that was one of several
  // marked is picked alone, as Finder does (the press kept the others marked
  // so a drag could take them all).
  dropOn(e, dir, cx, ev = null) {
    const d = this.view.drag, p = this.press;
    this.press = null;
    if (shared(FILES_DRAG)) setShared(FILES_DRAG, null);
    if (d?.kind !== "files") {
      const m = ev?.modifiers ?? {};
      if (p?.name !== e.name || m.platform || m.shift || m.control || (ev?.click_count ?? 1) !== 1) return;
      const dx = (ev?.position?.x ?? p.x) - p.x, dy = (ev?.position?.y ?? p.y) - p.y;
      if (dx * dx + dy * dy >= 25) return;
      if (e.dir) { cx.stop_propagation(); this.go(join(dir, e.name), cx); return; }
      if (this.marks.size > 1 && this.marks.has(e.name)) { this.marks = new Set([e.name]); cx.notify(); }
      return;
    }
    this.view.drag = null;
    if (d.over === `file:${e.name}` && e.dir) this.moveInto(d.names, join(dir, e.name), cx);
    cx.notify();
  }
  // Herdr's file drag (drag_paths) starts first, and while it lasts every
  // part reads the pointer as gone, so leaving the column ends nothing: a
  // drag of Files' own ends when the button goes up anywhere in the window
  // (dragEnd() just after, once the part let go on has acted), or, let go
  // outside the window, on the next move without it. Out of Files, nothing
  // in it is where it would land.
  dragAway(e, cx) {
    const d = this.view.drag;
    if (e?.pressed_button !== "left" && shared(FILES_DRAG)) setShared(FILES_DRAG, null);
    if (d?.kind !== "files") return;
    if (e?.pressed_button !== "left") { this.dragEnd(cx); return; }
    const l = e?.local_position, b = e?.bounds;
    if (d.over && l && b && (l.x < 0 || l.y < 0 || l.x >= b.width || l.y >= b.height)) { d.over = null; cx.notify(); }
  }
  dragEnd(cx) {
    if (this.view.drag?.kind !== "files") return;
    this.view.drag = null;
    cx.notify();
  }

  onMatrixDragMove(e, cx) {
    const md = shared(MATRIX_DRAG);
    const stale = Boolean(md?.at && Date.now() - Number(md.at) > 30000);
    const hasPayload = Boolean(md && (md.path || typeof md.body === "string"));
    if (!hasPayload || stale || this.remote()) {
      if (stale) { try { setShared(MATRIX_DRAG, null); } catch (_) {} }
      if (this.matrixDropOver) { this.matrixDropOver = false; cx.notify(); }
      return;
    }
    if (e?.pressed_button !== "left") {
      if (md.at && Date.now() - Number(md.at) > 300) {
        try { setShared(MATRIX_DRAG, null); } catch (_) {}
      }
      if (this.matrixDropOver) { this.matrixDropOver = false; cx.notify(); }
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const moved = Math.hypot(px - (Number(md.fromX) || 0), py - (Number(md.fromY) || 0)) >= 6;
    const l = e?.local_position, b = e?.bounds;
    const over = Boolean(moved && l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (over !== this.matrixDropOver) {
      this.matrixDropOver = over;
      cx.notify();
    }
  }

  onMatrixDragUp(e, cx) {
    const md = shared(MATRIX_DRAG);
    const wasOver = Boolean(this.matrixDropOver);
    this.matrixDropOver = false;
    const stale = Boolean(md?.at && Date.now() - Number(md.at) > 30000);
    const hasPayload = Boolean(md && (md.path || typeof md.body === "string"));
    if (!hasPayload || stale || this.remote() || (e?.button && e.button !== "left")) {
      if (stale) { try { setShared(MATRIX_DRAG, null); } catch (_) {} }
      if (wasOver) cx.notify();
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const moved = Math.hypot(px - (Number(md.fromX) || 0), py - (Number(md.fromY) || 0)) >= 6;
    const l = e?.local_position, b = e?.bounds;
    const hasCoords = Boolean(l && b && Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(b.width) && Number.isFinite(b.height));
    const inside = hasCoords && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height;
    if (!(hasCoords ? (moved && inside) : wasOver)) {
      if (wasOver) cx.notify();
      return;
    }
    try { setShared(MATRIX_DRAG, null); } catch (_) {}
    const destDir = this.dirNow();
    if (!destDir) return;
    const rawName = String(md.name || "matrix-script.sh").replace(/[^A-Za-z0-9._-]/g, "-");
    const baseNameSafe = rawName && !rawName.startsWith(".") ? (rawName.endsWith(".sh") ? rawName : `${rawName}.sh`) : "matrix-script.sh";
    const inlineBody = typeof md.body === "string" ? md.body : null;
    const srcPath = inlineBody === null ? String(md.path) : "";
    cx.spawn(async c => {
      let r = null, errMsg = "";
      try {
        if (inlineBody !== null) {
          const sh = 'umask 077; body="$1"; dir="$2"; name="$3"; stem="${name%.sh}"; dst="$dir/$name"; n=2; while [ -e "$dst" ] || [ -L "$dst" ]; do dst="$dir/${stem}-${n}.sh"; n=$((n+1)); done; printf "%s" "$body" > "$dst" && chmod 0700 "$dst" && printf "%s" "$(basename "$dst")"';
          r = await exec("bash", ["-c", sh, "_", inlineBody, destDir, baseNameSafe], { timeout: 4000 });
        } else {
          const sh = 'umask 077; src="$1"; dir="$2"; name="$3"; stem="${name%.sh}"; dst="$dir/$name"; n=2; while [ -e "$dst" ] || [ -L "$dst" ]; do dst="$dir/${stem}-${n}.sh"; n=$((n+1)); done; cp -- "$src" "$dst" && chmod 0700 "$dst" && printf "%s" "$(basename "$dst")"';
          r = await exec("bash", ["-c", sh, "_", srcPath, destDir, baseNameSafe], { timeout: 4000 });
        }
      } catch (err) {
        errMsg = errorWords(err);
      }
      if (r?.code === 0) {
        const saved = (r.stdout || baseNameSafe).trim();
        this.saidRan(inlineBody !== null ? `save ${baseNameSafe}` : `cp ${baseNameSafe}`, null);
        this.say(`Saved ${saved}`, c);
        this.load(c);
      } else {
        errMsg = errMsg || (r?.stderr || "").trim() || "save failed";
        this.saidRan(inlineBody !== null ? `save ${baseNameSafe}` : `cp ${baseNameSafe}`, null, errMsg);
        c.notify();
      }
    });
  }

  // The line being typed, in a row (a rename) or in the footer.
  lineBox(t, size = 11.5 * U) {
    return div().id("files-line").flex_1().min_w(0).h(18 * U).px(4 * U).flex().items_center().rounded(2)
      .border(1).border_color(AMBER).bg(t.background ?? t.chrome).cursor_text()
      .on_mouse_down("left", stop)
      .child(Input.new(this.typing.state).h_full().text_size(size).text_color(t.foreground));
  }
  // ↗ on the row the keyboard is on (or a marked one): open it (Enter).
  openButton(e, dir, t) {
    const id = `file-open:${e.name}`;
    return hint(div().id(id).size(16 * U).flex_none().flex().items_center().justify_center().rounded(2).text_color(t.muted)
      .cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), id,
      `Open ${e.name} \u00b7 Click: text in $EDITOR (a new tab), anything else with its app`, "enter", 1)
      .on_mouse_down("left", (ev, cx) => this.grab(ev, cx))
      .on_click((_ev, cx) => {
        cx.stop_propagation();
        cx.spawn(async cx => this.openFiles([join(dir, e.name)], this.loc?.machine ?? null, cx));
      })
      .child(svg(icon("external")).size(11 * U));
  }

  // After a first key (g, c, , or t): its second keys and what they do, on as
  // many rows as they need (yazi's which-key), at most WHICH_MAX of them so
  // the list keeps its room; the rest end in "…" (~ has them all).
  whichRows(width) {
    const items = chordKeys(this.chord), size = 10 * U, room = width - 16 * U - textW(`${keyText(this.chord)}\u2026`, size) - 10 * U;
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
    return h_flex().id("files-which").flex_none().px(8 * U).py(2 * U).gap(10 * U).items_start()
      .border_t(1).border_color(AMBER)
      .child(div().flex_none().h(WHICH_ROW).flex().items_center().text_size(size).font_semibold().text_color(AMBER)
        .child(`${keyText(this.chord)}\u2026`))
      .child(v_flex().flex_1().min_w(0)
        .children(rows.map((row, k) => h_flex().id(`files-which-${k}`).h(WHICH_ROW).flex_none().gap(10 * U).items_center().overflow_hidden()
          .children(row.map(([key, what]) => h_flex().flex_none().gap(4 * U).items_center()
            .child(div().text_size(size).font_semibold().text_color(CYAN).child(keyText(key)))
            .child(div().text_size(size).text_color(t.muted).child(what))))
          .when(left > 0 && k === rows.length - 1, el => el.child(div().flex_none().text_size(size).text_color(t.dim)
            .child(`+${left} more (~)`))))));
  }

  // The footer: how many there are, marked and their size (what's hidden,
  // what's waiting to be pasted, the filter, VISUAL while v is on); under it
  // the line you're typing, or what ran ($ rm notes.md), what went wrong
  // (red), or what's running (amber, with its seconds).
  footer(list, t) {
    const marked = list.filter(e => this.marks.has(e.name)), total = this.cache?.total ?? list.length;
    const files = (marked.length ? marked : list).filter(e => !e.dir), size = files.reduce((n, e) => n + (e.size || 0), 0);
    const hiddenN = shared(FILES_HIDDEN) === true ? 0 : this.entries.filter(e => e.name.startsWith(".")).length;
    const parts = [...(this.find ? [`find ${this.find.text}: ${count(list.filter(e => matcher(this.find.text)(e.name)).length, "match", "matches")}`] : []),
      ...(this.filter ? [`filter ${this.filter}`] : []),
      total > list.length ? `${count(list.length, "item")} of ${commas(total)}` : count(list.length, "item"),
      ...(marked.length ? [`${commas(marked.length)} marked`] : []), ...(files.length ? [bytes(size)] : []),
      ...(hiddenN ? [`${commas(hiddenN)} hidden`] : [])];
    const c = this.clip, from = c ? `${c.machine ? `${c.machine}:` : ""}${this.tilde(c.dir, c.machine)}` : "";
    const status = h_flex().id("files-status").h(16 * U).flex_none().gap(8 * U).items_center()
      .when(true, el => hint(el, "files-status", `${this.tilde(this.dirNow(), this.loc?.machine ?? null)} on ${machineLabel(this.loc?.machine ?? null)}: ${parts.join(", ")}`))
      .when(Boolean(this.visual), el => el.child(div().flex_none().px(3 * U).rounded(2).bg(AMBER).text_size(9.5 * U)
        .text_color(t.accent_foreground ?? "#0a100d").child(this.visual.mode === "unset" ? "UNMARK" : "VISUAL")))
      .child(div().flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(t.dim).child(parts.join(" \u00b7 ")))
      .when(Boolean(c), el => el.child(hint(div().id("files-clip").flex_none().text_size(10.5 * U)
        .text_color(c.mode === "cut" ? RED : GREEN)
        .child(`${commas(c.names.length)} to paste`), "files-clip",
        `${c.mode === "cut" ? "Cut" : "Copied"} from ${from}: ${c.names.join(", ")} \u00b7 p pastes ${c.names.length === 1 ? "it" : "them"} here`, "p", 1)));
    const second = this.typing && this.typing.kind !== "rename"
      ? h_flex().id("files-typing").h(20 * U).flex_none().gap(6 * U).items_center()
        .child(div().flex_none().text_size(10.5 * U).text_color(AMBER).child(`${this.typing.title}:`))
        .child(this.lineBox(t))
      : this.ranLine(t);
    return v_flex().id("files-foot").h(FOOT_H).flex_none().px(8 * U).py(4 * U).gap(2 * U).border_t(1).border_color(t.border)
      .child(status).child(second);
  }

  progressBar(active, width, t) {
    const j = active[0];
    const now = Date.now();
    const elapsed = Math.max(0, (now - j.started) / 1000);
    const hasPct = typeof j.pct === "number" && j.totalBytes > 0;
    const stats = hasPct
      ? `${j.pct}% \u00b7 ${bytes(j.doneBytes)} / ${bytes(j.totalBytes)}${j.bps > 0 ? ` \u00b7 ${bytes(j.bps)}/s` : ""}`
      : fmtDuration(elapsed);
    const trackW = Math.max(40, Math.round(width - 16 * U));
    let fillEl;
    if (hasPct) {
      const w = Math.max(4 * U, Math.min(trackW, Math.round((trackW * j.pct) / 100)));
      fillEl = div().id("files-progress-fill").absolute().left(0).top(0).w(w).h(5 * U).rounded_full().bg(AMBER);
    } else {
      const w = Math.max(16 * U, Math.round(trackW * 0.28));
      const phase = ((now - j.started) / 900) * Math.PI;
      const x = Math.round(((Math.sin(phase) + 1) / 2) * Math.max(0, trackW - w));
      fillEl = div().id("files-progress-fill").absolute().left(x).top(0).w(w).h(5 * U).rounded_full().bg(AMBER);
    }
    const extra = active.length > 1 ? ` (+${active.length - 1} more)` : "";
    const etaText = hasPct && j.eta > 0 ? ` \u00b7 ~${fmtDuration(j.eta)} left` : "";
    const tip = `${j.what}${extra}: ${stats}${etaText}`;
    const box = v_flex().id("files-progress").h(PROG_H).flex_none().px(8 * U).py(4 * U).gap(4 * U)
      .border_t(1).border_color(t.border)
      .child(
        h_flex().h(14 * U).flex_none().gap(6 * U).items_center()
          .child(div().size(6 * U).flex_none().rounded_full().bg(AMBER))
          .child(div().flex_1().min_w(0).truncate().text_size(10 * U).font_weight(600).text_color(AMBER).child(j.what))
          .when(active.length > 1, el => el.child(div().flex_none().px(4 * U).rounded(3).bg(t.border).text_size(9 * U).text_color(CYAN).child(`+${active.length - 1}`)))
          .child(div().flex_none().text_size(9.5 * U).text_color(t.muted).whitespace_nowrap().child(stats))
      )
      .child(
        div().id("files-progress-track").relative().w(trackW).h(5 * U).rounded_full().bg(t.border).overflow_hidden()
          .child(fillEl)
      );
    return hint(box, "files-progress", tip);
  }

  ranLine(t) {
    const active = this.activeJobs();
    const j = active[0] ?? null, f = this.flash, r = this.ran;
    const at = m => m ? `${m} $ ` : "$ ";
    let text = "", color = t.dim, said = "";
    if (j) {
      const secs = Math.floor((Date.now() - j.started) / 1000);
      const more = active.length > 1 ? ` (+${active.length - 1})` : "";
      text = typeof j.pct === "number" && j.totalBytes > 0
        ? `${j.what}${more} \u00b7 ${j.pct}% \u00b7 ${fmtDuration(secs)}`
        : `${j.what}${more}\u2026 ${secs} s`;
      color = AMBER;
      said = `${j.what}${more}: running`;
    }
    else if (f) { text = f.text; color = t.muted; said = f.text; }
    else if (r?.err) { text = r.err; color = RED; said = `${at(r.machine)}${r.cmd} \u00b7 ${r.err}`; }
    else if (r) { text = `${at(r.machine)}${r.cmd}`; said = `Ran ${r.machine ? `on ${r.machine}` : "here"}: ${r.cmd}`; }
    const el = div().id("files-ran").h(16 * U).flex_none().min_w(0).truncate().text_size(10.5 * U).text_color(color)
      .font_family(settings()?.font_family ?? "JetBrains Mono").child(text);
    return said ? hint(el, "files-ran", said) : el;
  }

  // The window's hint bar while the column has the keyboard (main.js
  // hintBar()): FILES, then these keys. It's another copy that draws it, so
  // it goes through the shared state, written only when it changes (a write
  // re-renders every mod).
  shareBar(cx) {
    const next = this.keyboard() ? { badge: this.typing ? this.typing.title.toUpperCase() : this.chord ? `${keyText(this.chord)}\u2026`
      : this.visual ? (this.visual.mode === "unset" ? "UNMARK" : "VISUAL") : "FILES",
      keys: barKeys({ typing: this.typing?.kind ?? null, chord: this.chord, visual: this.visual?.mode, find: Boolean(this.find) }) } : null;
    const now = shared(FILES_BAR) ?? null;
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    setShared(FILES_BAR, next);
    void cx;
  }
  // Its row goes when the column shows something else, or loses the keyboard.
  dropBar() { if (shared(FILES_BAR)) setShared(FILES_BAR, null); }
}

// ---------------------------------------------------------------- the menu window

// The right-click menu (role "file-menu"), drawn as RAM's terminal menu is
// (Herdr's look): ↑↓ (j k) and Enter, or an item's own key; Esc closes. A
// pick goes to the side column (shared FILES_DO), which does it.
export class FileMenu {
  constructor(cx) {
    this.at = Math.max(0, this.items().findIndex(x => !x.off));
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();
  }
  close() {
    try { this.scroll?.release?.(); } catch (_) { /* gone */ }
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
  }
  items() { const p = props() ?? {}; return p.mode === "openwith" ? openWithItems(p) : menuItems(p); }
  pick(it) {
    if (!it || it.off) return;
    setShared(FILES_DO, { at: Date.now(), action: it.id, arg: it.arg ?? null });
    shareMenuHint(null);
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
    if (k === "escape") { shareMenuHint(null); closeOverlay(props()?.overlay); }
    else if (k === "down" || ks === "j") step(1);
    else if (k === "up" || ks === "k") step(-1);
    else if (k === "enter") this.pick(list[this.at]);
    else {
      const it = list.find(x => x.keys.includes(ks) || (ch && x.keys.includes(ch)));
      if (!it) return;
      this.pick(it);
    }
    try { this.scroll.scroll_to_item(this.at); } catch (_) { /* not laid out yet */ }
    cx.stop_propagation();
    cx.notify();
  }
  // The pointer's item and the keys' are the same one, and all its words
  // show in the window's hint bar; a menu taller than the room above the bar
  // scrolls (Files.openMenu()).
  render() {
    const t = theme(), list = this.items(), p = props() ?? {};
    this.at = clamp(this.at, 0, Math.max(0, list.length - 1));
    shareMenuHint(list[this.at]);
    return v_flex().id("ram-file-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(Boolean(p.scroll), el => el.h(p.menuH).overflow_y_scroll().track_scroll(this.scroll))
      .on_key_down((e, cx) => this.key(e, list, cx))
      .children(list.map((it, i) => v_flex().flex_none()
        .when(i > 0 && Boolean(it.line), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`file-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center()
          .text_color(it.off ? t.dim : it.danger ? RED : it.rom ? ROM : t.foreground)
          .when(i === this.at && !it.off, el => el.bg(t.selected))
          .when(!it.off, el => el.cursor_pointer())
          .on_hover((on, cx) => { if (on && !it.off && this.at !== i) { this.at = i; cx.notify(); } })
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.pick(it); })
          .child(svg(it.icon).size(14).flex_none().text_color(it.off ? t.dim : it.danger ? RED : it.rom ? ROM : t.muted))
          .child(div().flex_1().min_w(0).truncate().child(it.label))
          .when(Boolean(it.on), el => el.child(svg(icon("check")).size(13).flex_none().text_color(AMBER)))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(it.key)))));
  }
}

// ---------------------------------------------------------------- the question

// Before something that can't easily be taken back (role "file-ask"): what it
// will do, the things it names, and Yes or No. y or Enter says yes, n or Esc
// no; the answer goes to the side column (FILES_DO).
export class FileAsk {
  constructor(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.answered = false;
  }
  answer(yes) {
    if (this.answered) return;
    this.answered = true;
    setShared(FILES_DO, { at: Date.now(), action: yes ? "yes" : "no", arg: null });
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  // Esc is Herdr's (it closes the dialog), and so is a click outside it: both say no.
  close() {
    if (!this.answered) { this.answered = true; setShared(FILES_DO, { at: Date.now(), action: "no", arg: null }); }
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
    const t = theme(), p = props() ?? {}, danger = p.danger === true, items = p.items ?? [];
    const button = (id, label, key, yes, lit) => hint(h_flex().id(id).h(26 * U).px(12 * U).gap(6 * U).flex_none().items_center().rounded(3)
      .bg(lit ? (danger ? RED : AMBER) : t.raised).text_color(lit ? (danger ? "#2a0f14" : t.accent_foreground ?? "#0a100d") : t.foreground)
      .cursor_pointer().hover(st => st.opacity(0.85)), id, `${label} \u00b7 Click: ${yes ? "do it" : "leave it"}`, key)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.answer(yes); })
      .child(div().text_size(12 * U).font_semibold().child(label))
      .child(div().text_size(10.5 * U).opacity(0.75).child(key));
    return v_flex().id("ram-file-ask").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(v_flex().flex_1().min_h(0).p(16 * U).gap(8 * U)
        .child(h_flex().flex_none().gap(8 * U).items_center()
          .child(svg(icon("trash")).size(16 * U).flex_none().text_color(danger ? RED : AMBER))
          .child(div().flex_1().min_w(0).text_size(13.5 * U).font_semibold().text_color(t.foreground).child(p.text ?? "")))
        .when(Boolean(p.note), el => el.child(div().flex_none().text_size(11 * U).text_color(danger ? RED : t.dim).child(p.note)))
        .child(v_flex().id("file-ask-items").flex_1().min_h(0).overflow_y_scrollbar().gap(1 * U)
          .children(items.map((n, i) => div().id(`file-ask-item-${i}`).flex_none().min_w(0).truncate().text_size(11 * U)
            .font_family(settings()?.font_family ?? "JetBrains Mono").text_color(t.muted).child(n)))
          .when(p.more > 0, el => el.child(div().flex_none().text_size(11 * U).text_color(t.dim).child(`+${p.more} more`))))
        .child(h_flex().flex_none().gap(8 * U).items_center()
          .child(button("file-ask-yes", danger ? "Delete" : "Yes", "y", true, true))
          .child(button("file-ask-no", "No", "n", false, false))))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "yes"], ["n", "no"], ["escape", "leave it"]])));
  }
}

// ---------------------------------------------------------------- the preview window

// A text file, read-only, in Herdr's code view (role "file-preview", a
// dialog): its name, where it is, its size and date on top; Enter opens it
// in $EDITOR, o with its app (through the side column, FILES_DO); Esc or Tab
// closes it. Past 400 KB it shows the start.
export class FilePreview {
  constructor(cx) {
    this.p = { ...(props() ?? {}) };
    this.code = null;
    this.note = null;
    this.cut = false;
    this.closed = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
    // Tab closes it (yazi's spot): bound, as Tab never comes as a key.
    try { cx.bind_keys?.([{ keystroke: "tab", action: "ram_preview.tab", context: "RamFilePreview" }]); } catch (_) { /* Esc still closes it */ }
    cx.spawn(async cx => { await this.read(cx); cx.notify(); });
  }
  async read(cx) {
    const { path, machine } = this.p;
    let text = null;
    try { text = await readTextFile(path, { on: machine ?? null }); }
    catch (_) {
      try {
        const r = await exec("head", ["-c", String(PREVIEW_MAX), "--", path], { on: machine ?? null, timeout: 20000 });
        if (r.code === 0) { text = r.stdout; this.cut = true; }
        else this.note = lastLine(r.stderr) || "Can't read this file";
      } catch (e) { this.note = errorWords(e); }
    }
    if (this.closed || this.note) return;
    if (text === null) { this.note = "This file isn't there any more"; return; }
    if (text.includes("\0")) { this.note = "A binary file: no text to show (o opens it with its app)"; return; }
    if (text.length > PREVIEW_MAX) { text = text.slice(0, PREVIEW_MAX); this.cut = true; }
    const t = theme(), name = baseName(path), dot = name.lastIndexOf("."), ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "txt";
    this.code = EditorState.new({ language: LANG[ext] ?? ext, readonly: true, value: text,
      syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
  }
  // Enter, o: the side column opens it; the window closes.
  askFor(action) {
    const p = this.p;
    setShared(FILES_DO, { at: Date.now(), action, arg: { machine: p.machine ?? null, dir: p.dir, names: [p.name] } });
    this.leave();
  }
  leave() {
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  close() {
    this.closed = true;
    try { this.code?.release(); } catch (_) { /* gone */ }
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    this.code = null;
  }
  key(e, cx) {
    if (this.handle.is_focused?.() === false) return;
    const k = e.key;
    if (k === "enter") this.askFor("open");
    else if (k === "o" && !e.modifiers?.platform && !e.modifiers?.control) this.askFor("app");
    else if (k === "tab" || k === "escape" || k === "q") this.leave();
    else return;
    cx.stop_propagation();
  }
  render() {
    const t = theme(), p = this.p, font = settings() ?? {}, m = p.machine ?? null;
    const where = `${m ? `${m}: ` : ""}${shownPath(parentOf(p.path), null, m ? null : home())}`;
    const facts = [p.size != null && Number.isFinite(p.size) ? bytes(p.size) : "", fullDate(p.mtime)].filter(Boolean).join(" \u00b7 ");
    const close = hint(div().id("file-preview-close").size(24 * U).flex_none().flex().items_center().justify_center().rounded(3)
      .text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "file-preview-close", "Close the preview", "escape")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.leave(); })
      .child(svg("mods/pane/close.svg").size(14 * U));
    const head = h_flex().id("file-preview-head").h(44 * U).flex_none().px(14 * U).gap(10 * U).items_center().border_b(1).border_color(t.border)
      .child(svg(iconOf(p.name, false)).size(18 * U).flex_none().text_color(t.muted))
      .child(v_flex().flex_1().min_w(0).gap(2 * U)
        .child(div().min_w(0).truncate().text_size(13 * U).font_semibold().text_color(t.foreground).child(p.name ?? ""))
        .child(div().min_w(0).truncate().text_size(10.5 * U).text_color(m ? ROM : t.dim).child(where)))
      .child(div().flex_none().text_size(10.5 * U).text_color(t.dim).child(facts))
      .child(close);
    const body = this.code
      ? Editor.new(this.code).font_family(font.font_family ?? "JetBrains Mono").text_size(Number(font.font_size) || 13).flex_1().min_h(0)
      : div().id("file-preview-note").flex_1().min_h(0).p(16 * U).text_size(12 * U).text_color(this.note ? t.muted : t.dim)
        .child(this.note ?? "Loading\u2026");
    return v_flex().id("ram-file-preview").size_full().bg(t.popover).key_context("RamFilePreview").track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .on_action("ram_preview.tab", (_e, cx) => { cx.stop_propagation(); this.leave(); })
      .child(head)
      .child(body)
      .when(this.cut, el => el.child(div().id("file-preview-cut").flex_none().px(14 * U).py(3 * U).text_size(10.5 * U).text_color(AMBER)
        .child("Showing the first 400 KB: \u23ce opens all of it")))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["enter", "open"], ["o", "open with its app"], ["escape", "close"]])));
  }
}

// ---------------------------------------------------------------- the jump windows

// z and Z (role "file-jump"), drawn in Herdr's own UI, not an fzf in a
// terminal: z lists everything under the folder (fd, else find) and Z the
// folders zoxide knows, most used first. Typing filters them (fzf itself
// ranks what it's given, so it stays the one deciding what "matches"), ↑↓
// (or Ctrl-j, Ctrl-k) move, Enter goes there, Esc closes.
export class FileJump {
  constructor(cx) {
    this.p = { ...(props() ?? {}) };
    this.all = [];            // every line, as the tool gave them
    this.rows = [];           // what's shown (fzf's order)
    this.cursor = 0;
    this.top = 0;
    this.fits = 20;
    this.wheel = 0;
    this.note = null;
    this.loading = true;
    this.closed = false;
    this.file = null;
    this.seq = 0;
    this.input = InputState.new({ placeholder: this.p.kind === "zoxide" ? "a folder you use\u2026" : "a file or folder here\u2026" });
    // Each change ranks the list again, in a task of its own: the change's own
    // cx is gone once fzf has answered (Herdr: "cx is no longer valid"), and
    // the list then never redrew.
    this.input.on("change", (_e, cx) => { if (!this.closed) cx.spawn(async cx => this.filter(cx)); });
    this.input.focus();
    this.handle = cx.focus_handle();
    cx.spawn(async cx => { await this.read(cx); if (!this.closed) cx.notify(); });
  }
  // The keyboard back (main.js keepKeys()): to the field.
  takeKeys() { if (!this.closed) this.input.focus(); }
  async read(cx) {
    const { kind, dir, machine } = this.p;
    const script = kind === "zoxide" ? ZOXIDE_SH : FD_SH;
    let r = null, err = null;
    try { r = await exec("sh", ["-c", script, "sh", dir], { on: machine ?? null, timeout: 60000 }); }
    catch (e) { err = errorWords(e); }
    if (this.closed) {
      if (r?.code === 0) {
        const f = r.stdout.split("\n").shift() ?? null;
        if (f) exec("rm", ["-f", "--", f], { on: machine ?? null, timeout: 20000 }).catch(() => null);
      }
      return;
    }
    if (r?.code === 0) {
      const out = r.stdout.split("\n");
      this.file = out.shift() ?? null;    // the list's own file, for fzf
      this.all = out.filter(Boolean).slice(0, JUMP_MAX);
      if (!this.all.length) this.note = kind === "zoxide" ? "zoxide knows no folders yet" : "Nothing here";
    } else this.note = err || lastLine(r?.stderr) || `${kind} isn't installed here`;
    this.loading = false;
    this.rows = this.all;
    await this.filter(cx);
  }
  // fzf --filter: it ranks the lines for the text typed (so the order is
  // fzf's own, out of the list's file). Without fzf, the lines that contain it.
  async filter(cx) {
    if (this.closed) return;
    let text = "";
    try { text = this.input.value(); } catch (_) { return; }
    const seq = ++this.seq;
    if (!text) { this.rows = this.all; this.cursor = 0; this.top = 0; cx.notify(); return; }
    let rows = null;
    if (this.file) {
      try {
        const r = await exec("sh", ["-c", FZF_SH, "sh", text, this.file], { on: this.p.machine ?? null, timeout: 20000 });
        if (r.code === 0) rows = r.stdout.split("\n").filter(Boolean);
        else if (r.code === 1) rows = [];
      } catch (_) { rows = null; }
    }
    if (this.closed || seq !== this.seq) return;
    if (rows === null) { const m = matcher(text); rows = this.all.filter(x => m(x)); }
    this.rows = rows;
    this.cursor = 0;
    this.top = 0;
    cx.notify();
  }
  // Enter: that folder in Files (a file: its folder, with it marked).
  pick(cx) {
    const row = this.rows[this.cursor];
    if (!row) return;
    const path = clean(row.replace(/\/$/, ""));
    const folder = row.endsWith("/") || this.p.kind === "zoxide";
    setShared(FILES_DO, { at: Date.now(), action: "jumpto",
      arg: { machine: this.p.machine ?? null, dir: folder ? path : parentOf(path), name: folder ? null : baseName(path) } });
    this.leave();
    void cx;
  }
  leave() {
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  // Its list's file goes with it.
  close() {
    this.closed = true;
    try { this.input?.release(); } catch (_) { /* gone */ }
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    const f = this.file;
    this.file = null;
    if (f) exec("rm", ["-f", "--", f], { on: this.p.machine ?? null, timeout: 20000 }).catch(() => null);
  }
  move(by) { this.cursor = clamp(this.cursor + by, 0, Math.max(0, this.rows.length - 1)); this.scroll(); }
  scroll() {
    if (this.cursor < this.top) this.top = this.cursor;
    else if (this.cursor >= this.top + this.fits) this.top = this.cursor - this.fits + 1;
  }
  key(e, cx) {
    const k = e.key, ks = e.keystroke ?? k;
    if (k === "escape") this.leave();
    else if (k === "enter") this.pick(cx);
    else if (k === "down" || ks === "ctrl-j" || ks === "ctrl-n") this.move(1);
    else if (k === "up" || ks === "ctrl-k" || ks === "ctrl-p") this.move(-1);
    else if (k === "pagedown") this.move(this.fits - 1);
    else if (k === "pageup") this.move(-(this.fits - 1));
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  render() {
    const t = theme(), p = this.p, zox = p.kind === "zoxide";
    const rowH = 20 * U;
    const title = zox ? "Jump to a folder you use" : `Jump to a file or folder in ${shownPath(p.dir, null, p.home)}`;
    const head = h_flex().id("file-jump-head").h(40 * U).flex_none().px(14 * U).gap(10 * U).items_center().border_b(1).border_color(t.border)
      .child(svg(icon(zox ? "home" : "search")).size(15 * U).flex_none().text_color(AMBER))
      .child(div().flex_none().text_size(12.5 * U).font_semibold().text_color(t.foreground).child(title))
      .child(div().id("file-jump-field").flex_1().min_w(0).h(24 * U).px(8 * U).flex().items_center().rounded(3)
        .border(1).border_color(AMBER).bg(t.background ?? t.chrome).cursor_text()
        .child(Input.new(this.input).h_full().text_size(12 * U).text_color(t.foreground)))
      .child(div().flex_none().text_size(10.5 * U).text_color(t.dim).child(`${commas(this.rows.length)} of ${commas(this.all.length)}`));
    const list = v_flex().id("file-jump-list").flex_1().min_h(0).overflow_hidden().py(2 * U)
      .on_size_change((size, cx) => {
        const n = Math.max(1, Math.floor((size.height / (Number(settings()?.zoom) || 1)) / rowH));
        if (n !== this.fits) { this.fits = n; this.scroll(); cx.notify(); }
      })
      .on_scroll_wheel((e, cx) => {
        const z = Number(settings()?.zoom) || 1, dy = e?.delta_lines ? e.delta_lines.y : (e?.delta?.y ?? 0) / (rowH * z);
        this.wheel -= dy;
        const by = Math.trunc(this.wheel);
        if (!by) return;
        this.wheel -= by;
        this.top = clamp(this.top + by, 0, Math.max(0, this.rows.length - this.fits));
        cx.notify();
      });
    if (!this.rows.length) list.child(div().id("file-jump-empty").px(14 * U).py(8 * U).text_size(11.5 * U)
      .text_color(this.note ? RED : t.dim).child(this.note ?? (this.loading ? "Loading\u2026" : "Nothing matches")));
    else list.children(this.rows.slice(this.top, this.top + this.fits).map((row, k) => {
      const i = this.top + k, here = i === this.cursor, folder = row.endsWith("/") || zox;
      const shown = shownPath(clean(row.replace(/\/$/, "")), zox ? null : p.dir, p.home);
      return h_flex().id(`file-jump-${i}`).h(rowH).flex_none().px(14 * U).gap(7 * U).items_center().cursor_pointer()
        .when(here, el => el.bg(t.selected)).when(!here, el => el.hover(st => st.bg(t.hover)))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.cursor = i; this.pick(cx); })
        .child(svg(folder ? icon("folder") : iconOf(baseName(row), false)).size(13 * U).flex_none().text_color(folder ? CYAN : t.muted))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_family(settings()?.font_family ?? "JetBrains Mono")
          .text_color(here ? t.foreground : t.muted).child(shown || row));
    }));
    return v_flex().id("ram-file-jump").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(head)
      .child(list)
      .child(div().flex_none().px(12 * U).pb(6 * U)
        .child(hintLine([["up down", "move"], ["enter", "go there"], ["escape", "close"]])));
  }
}
