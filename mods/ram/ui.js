// RAM's look and small shared helpers, used by every RAM file.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { keys as hostKeys, theme as hostTheme, shared as hostShared, setShared as hostSetShared, props as hostProps,
  window as hostWindow, settings as hostSettings, spaces as hostSpaces, panes as hostPanes, terminals as hostTerminals,
  agents as hostAgents, focused as hostFocused, exec as hostExec, run as hostRun } from "herdr";
import { writeKey, writeKeyWords } from "./keytext.js";

// ---------------------------------------------------------------- one render's reads of Herdr

// Every call of theme(), settings(), keys(), props(), window(), spaces(),
// panes(), terminals(), agents(), focused() and shared() builds its answer
// anew in Herdr (it converts its whole snapshot for each call: src/mods.rs
// read()), and none of them can change while a render runs, so one render
// asks each once: the first call in a render keeps its answer for the rest of
// it (main.js render(): beginFrame(cx) before, endFrame() after; outside a
// render, in a handler or a timer, every call asks Herdr). shared(key) is
// kept until setShared(key) changes it, so every RAM file reads and writes
// shared values through these two, never Herdr's own (verify.mjs checks).
// What they answer is shared by all of that render: never changed in place.
// once(key, work) keeps any other answer worked out from them the same way.
// A render Herdr cuts off (at 50 ms: uncatchable, so its `finally` never
// runs, nor endFrame()) leaves its frame here, and every copy of RAM shares
// this module: another copy's handler would read that render's answers, its
// props too. So a frame is over, whatever endFrame() says, once anything but
// its own render reads: once Herdr's phase isn't "render" (the render's cx
// says the phase of whatever call is running: "event" in a handler or in
// init, "task" in a timer; every render of RAM's begins a frame of its own),
// or once the frame is older than a render can be (FRAME_MS: Herdr cuts
// every render off at 50 ms).
export const FRAME_MS = 50;
let frame = null;
export function beginFrame(cx = null) { frame = { at: Date.now(), cx, kept: new Map() }; }
export function endFrame() { frame = null; }
// (A cx with no phase(): the frame's age alone decides.)
const phaseOf = cx => { try { return cx.phase?.() ?? "render"; } catch (_) { return "none"; } };
// The frame of the render under way, or null.
function live() {
  const f = frame;
  if (!f) return null;
  if (Date.now() - f.at >= FRAME_MS || (f.cx && phaseOf(f.cx) !== "render")) { frame = null; return null; }
  return f;
}
// Whether a render is under way: Herdr stops a render at 50 ms, so work
// that can take longer waits for a timer then.
export const rendering = () => live() !== null;
// The panes this render read (panes()), or undefined: what's worked out from
// a list of panes is kept for the render only when it's that list (git.js).
export const framePanes = () => live()?.kept.get("panes");
export function once(key, work) {
  const f = live();
  if (!f) return work();
  if (f.kept.has(key)) return f.kept.get(key);
  const v = work();
  f.kept.set(key, v);
  return v;
}
// This copy's props, asked of Herdr now, never kept (init: Herdr hands a
// layout's or an overlay's copy no props of its own there, so its role is
// what props() says as it starts).
export const ownProps = () => hostProps();
export const theme = () => once("theme", hostTheme), settings = () => once("settings", hostSettings),
  keys = () => once("keys", hostKeys), props = () => once("props", hostProps), window = () => once("window", hostWindow),
  spaces = () => once("spaces", hostSpaces), panes = () => once("panes", hostPanes), terminals = () => once("terminals", hostTerminals),
  agents = () => once("agents", hostAgents), focused = () => once("focused", hostFocused);
export const shared = k => once(`shared\u0000${k}`, () => hostShared(k));
export function setShared(k, v) {
  frame?.kept.delete(`shared\u0000${k}`);
  return hostSetShared(k, v);
}

// ---------------------------------------------------------------- new tabs at the end

// The owner (Dec 11 2026): "yes I want it at the end when I create". Herdr
// puts a tab it shows right after the one its space shows (v0.1.21
// src/model.rs add_tab; a tab made with focus: false goes last already).
// Every tab made in CATALYST (^b c, the New menu, lazygit, an editor, Files'
// terminals and commands) goes to the end of its space instead, unless RAM's
// settings say "after this tab" (shared NEW_TABS "after"; anything else: at
// the end). Herdr's run() only queues a command, and the New menu is Herdr's
// own, so whoever makes one says first which space it's coming to and the
// tabs that space has (shared NEW_TAB_WAIT: { [space id]: { tabs, at, ms } }),
// and the strip's copy moves the new tab that space shows to its end once
// Herdr has made it (main.js newTabsLast()). mods/prefix writes the same for
// ^b c and ^b C (a mod can't import another's files).
export const NEW_TABS = "ram.newtabs", NEW_TAB_WAIT = "ram.newtab.wait";
// How long a space waits: for a tab made at once, and while the New menu can be open (you may pick nothing).
export const NEW_TAB_MS = 10000, NEW_MENU_MS = 120000;
export const newTabsLast = () => shared(NEW_TABS) !== "after";
// Space SPACE (its id) is about to get one of CATALYST's tabs: said for the
// strip (above), while RAM shows and the setting is "at the end"; whether it
// was said. SELECT (R7, Dec 11 2026): RAM's own makers (all but the New
// menu, Herdr's own) make theirs with focus: false, which Herdr puts last
// without showing it (AGENTS.md "Tabs"), and the strip then shows it
// (tab.select) instead of moving it: it never shows for a frame after the
// tab you're in first.
export function newTabWait(space, ms = NEW_TAB_MS, select = false) {
  if (!space || shared("layout") !== "ram" || !newTabsLast()) return false;
  const s = spaces().find(x => x.id === space), now = shared(NEW_TAB_WAIT);
  if (!s) return false;
  setShared(NEW_TAB_WAIT, { ...(now && typeof now === "object" ? now : {}),
    [space]: { tabs: s.tabs.map(t => t.id), at: Date.now(), ms, ...(select ? { select: true } : {}) } });
  return true;
}
// tab.new with ARGS, at the end of its space (ARGS.space) when the setting
// says so: made there unseen (focus: false), then shown by the strip.
export function newTab(args) {
  if (newTabWait(args?.space, NEW_TAB_MS, true)) hostRun("tab.new", { ...args, focus: false });
  else hostRun("tab.new", args);
}

// ---------------------------------------------------------------- timers that run only for something

// Herdr enters its engine for every timer call, whatever the call finds
// (herdr-shell scheduler.rs resume(): the window updated, a scope entered,
// the script run, its jobs drained), so RAM's jobs run on a timer only when
// they can find something: each copy's one timer (Ticker) is made for the
// next time one of its jobs can. WAKE makes those timers (cx.timer.after);
// the checks put their own in its place to run each job themselves
// (verify.mjs), the idle bench one that names each timer by its job.
export const WAKE = { after: (cx, ms, fn, _name) => cx.timer.after(ms, fn) };
// A job that threw is run again this long after (with its copy's other
// jobs), as the timers that ran every 250 ms before ran again after one.
export const TICK_RETRY = 250;
// A copy's job (NAME), FN(cx): run when woken, it says when it can find
// something next (ms since the epoch; Infinity: only when woken again).
// wake(cx, at): run at AT at the latest (now when left out); a run as soon
// already stays. LAST: when it last ran.
export class Ticker {
  constructor(name, fn) { this.name = name; this.fn = fn; this.at = Infinity; this.task = null; this.last = 0; }
  wake(cx, at = Date.now()) {
    if (!(at < this.at)) return;
    // (The new timer is made first, then kept, then the one before it
    // cancelled: a call that throws, or that Herdr cuts off halfway, leaves
    // the one before running, or both, never neither: run() takes a timer
    // made just before a cut-off as its own while it has none.)
    const task = WAKE.after(cx, Math.max(0, at - Date.now()), cx => this.run(cx, task), this.name);
    const before = this.task;
    this.at = at;
    this.task = task;
    before?.cancel?.();
  }
  run(cx, task) {
    if (this.task !== task && this.task !== null) return;
    this.task = null;
    this.at = Infinity;
    this.last = Date.now();
    // (A job that throws: run again a moment on; never sooner than a moment
    // on either way: a job that can't do what it's due for yet waits.)
    let next = Date.now() + TICK_RETRY;
    try { next = this.fn(cx); }
    finally { if (Number.isFinite(next)) this.wake(cx, Math.max(next, Date.now() + 20)); }
  }
  // Nothing to run until woken again (its copy closing).
  stop() { this.task?.cancel?.(); this.task = null; this.at = Infinity; }
}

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
// About how wide some text is, in px: the fonts are monospace, ~0.6 em a character
// (a character: a code point; only text with a surrogate pair counts them one by one).
const PAIRS = /[\uD800-\uDFFF]/;
export const textW = (text, size) => {
  const s = String(text ?? "");
  return (PAIRS.test(s) ? [...s].length : s.length) * size * 0.6;
};
// No editor set (the owner, Dec 9 2026: "The $EDITOR uses it if it's set.
// Otherwise just error message 'no $EDITOR found'"): no vi in its place.
// Before a tab opens for one, its machine is asked (editorOn()), and with
// none no tab opens: the opener says NO_EDITOR_WORDS where it says what went
// wrong. A tab whose shell finds none all the same (its environment isn't
// its login shell's) says so, and stays until Enter, so it can be read.
export const NO_EDITOR_WORDS = "no $EDITOR found";
export const NO_EDITOR = "printf '%s\\n' 'no $EDITOR found' 'Press Enter to close this tab.' >&2; read -r _; exit 127";
// The editor on a file ($1), for `sh -c`, as git runs it: $VISUAL, else
// $EDITOR; its value is shell words (`code --wait` is code with --wait, a
// quoted path stays one), the file stays one argument, and exec makes
// quitting the editor end its tab. NO_EDITOR when neither is set.
export const EDITOR_SH = '[ -n "${VISUAL:-$EDITOR}" ] || { ' + NO_EDITOR + '; }; eval "exec ${VISUAL:-$EDITOR} \\"\\$1\\""';
// The machine's answer to "which editor?" (editorOn()), asked first of its
// login shell (${SHELL} -l, quick): it runs /bin/sh with the question in
// RAM_ASK (so any shell, fish too, just runs a program), which prints a
// newline, then ${VISUAL:-$EDITOR}: what the shell's own files print before
// it is dropped with everything up to the last newline. A login shell that
// isn't interactive doesn't read every file a tab's shell reads, though
// (zsh -l reads ~/.zprofile, not ~/.zshrc, where many set EDITOR), so when
// it finds none the machine is asked once more as a tab's shell starts
// (EDITOR_ASK_AS). One exec an ask; each at most EDITOR_ASK_MS (an
// interactive zsh with a prompt theme took 2-9 s on a busy Mac).
export const EDITOR_ASK = 'RAM_ASK=\'printf "\\n%s" "${VISUAL:-$EDITOR}"\' exec "${SHELL:-/bin/sh}" -l -c \'/bin/sh -c "$RAM_ASK"\'';
export const EDITOR_ASK_MS = 10000;
// The second ask, in the shell as Herdr starts a tab's (it runs a tab's
// argv in your interactive shell: a login one on a Mac and on other
// machines, a plain interactive one on this computer when it's Linux):
// FLAGS "-l -i" or "-i" (editorFlags()). TERM=dumb (a prompt theme starts
// nothing), no keyboard (stdin /dev/null), and what an interactive shell
// without a terminal says on stderr dropped.
export const EDITOR_ASK_AS = flags => 'RAM_ASK=\'printf "\\n%s" "${VISUAL:-$EDITOR}"\' TERM=dumb exec "${SHELL:-/bin/sh}" '
  + flags + ' -c \'/bin/sh -c "$RAM_ASK"\' < /dev/null 2> /dev/null';
export const editorFlags = machine => machine || window()?.platform !== "linux" ? "-l -i" : "-i";
// The machines whose shell answered in this run (each is asked once a run),
// and the asks under way, by machine ("": this computer): an open meanwhile
// waits for that ask instead of asking again (every copy of RAM shares
// this module).
const editorAnswered = new Set(), editorAsksOn = new Map();
// The editors found, by machine, in shared EDITOR_FOUND ({ machine: editor
// }), so one ask serves every copy, and kept with the shared state, so an
// open after a restart takes the one kept while its machine is asked again
// (this computer as RAM starts: editorEarly(); another machine at its first
// open). An answer of none clears the one kept; a failed ask changes
// nothing. One gone since is the tab's to say (NO_EDITOR). Read and
// written as a Map is.
export const EDITOR_FOUND = "ram.editor.found";
const foundNow = () => { const v = shared(EDITOR_FOUND); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const ownKey = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const editorsFound = {
  get(m) { const v = foundNow(); return ownKey(v, m) && typeof v[m] === "string" && v[m] ? v[m] : undefined; },
  set(m, editor) { setShared(EDITOR_FOUND, { ...foundNow(), [m]: editor }); },
  delete(m) { const v = { ...foundNow() }; if (!ownKey(v, m)) return; delete v[m]; setShared(EDITOR_FOUND, v); },
  clear() { setShared(EDITOR_FOUND, null); editorAnswered.clear(); },
  get size() { return Object.keys(foundNow()).length; },
};
// While an ask has taken EDITOR_SLOW_MS, shared EDITOR_ASKING ({ id,
// machine, at }) says so: the hint bar's words (editorAsking(); one left by
// a copy that closed mid-ask is over once older than both asks could take).
export const EDITOR_ASKING = "ram.editor.asking", EDITOR_SLOW_MS = 300;
export const editorAsking = (v, now = Date.now()) => v && typeof v === "object" && v.id && now - (Number(v.at) || 0) < 2 * EDITOR_ASK_MS
  ? `Asking ${v.machine ? `${v.machine}'s` : "your"} shell for $EDITOR\u2026` : null;
let editorAsks = 0;
// Machine M's shell asked ("": this computer), unless an ask of it is under
// way (then that one's answer): first as a login shell, then, with none, as
// a tab's shell starts. What it finds is kept for every copy; none clears
// the one kept; a failed ask keeps nothing.
function editorAsk(m) {
  const under = editorAsksOn.get(m);
  if (under) return under;
  const ask = async script => {
    const r = await hostExec("sh", ["-c", script], { ...(m ? { on: m } : {}), timeout: EDITOR_ASK_MS });
    if (r?.code !== 0) return { editor: null, why: String(r?.stderr ?? "").trim().split("\n").pop() || `its shell ended with code ${r?.code}` };
    return { editor: String(r.stdout ?? "").split("\n").pop().trim(), why: null };
  };
  const asked = async () => {
    try {
      let got = await ask(EDITOR_ASK);
      if (got.editor === "") got = await ask(EDITOR_ASK_AS(editorFlags(m || null)));
      if (got.editor !== null) editorAnswered.add(m);
      if (got.editor) editorsFound.set(m, got.editor);
      else if (got.editor === "") editorsFound.delete(m);
      return got;
    } catch (e) { return { editor: null, why: errorWords(e) }; }
  };
  // (The exec starts now; the ask is over for others once it answered,
  // which is always after this line, even for an exec that throws at once.)
  const p = asked().finally(() => { if (editorAsksOn.get(m) === p) editorAsksOn.delete(m); });
  editorAsksOn.set(m, p);
  return p;
}
// This computer's editor asked as RAM starts (the strip's copy, once a run:
// one ask for every copy), behind, so the first open needn't wait: one
// meanwhile waits for this ask, or takes the one kept from before.
export function editorEarly() { if (!editorAnswered.has("")) editorAsk(""); }
// Whether a terminal on MACHINE (null: this computer) has an editor, asked
// of that machine before a tab opens for one: { editor } (its words, "":
// neither $VISUAL nor $EDITOR set), or { editor: null, why } when an ask
// itself failed (why in words). One kept answers at once (its machine not
// yet asked in this run: asked again behind). CX (a task's): its timer puts
// the ask on the hint bar once it's slow.
export async function editorOn(machine = null, cx = null) {
  const m = machine ?? "", known = editorsFound.get(m);
  if (known) { if (!editorAnswered.has(m)) editorAsk(m); return { editor: known, why: null }; }
  const id = `${Date.now()}:${++editorAsks}`;
  let done = false, shown = false;
  try {
    cx?.timer?.after?.(EDITOR_SLOW_MS, () => {
      if (done) return;
      shown = true;
      setShared(EDITOR_ASKING, { id, machine: machine ?? null, at: Date.now() });
    });
  } catch (_) { /* no hint: the ask goes on */ }
  try { return await editorAsk(m); }
  finally {
    done = true;
    if (shown && shared(EDITOR_ASKING)?.id === id) setShared(EDITOR_ASKING, null);
  }
}
// What keeps a tab for the editor from opening (GOT: editorOn()'s answer),
// in RAM's words for what went wrong; null when there's an editor.
export const editorTrouble = got => got?.editor ? null : got?.why ? `couldn't ask for $EDITOR: ${got.why}` : NO_EDITOR_WORDS;
// Whether this is a Mac (else RAM writes keys as Linux does).
export const isMac = () => window()?.platform === "macos";
// How RAM writes a key on screen, on this computer (keytext.js: every
// surface writes keys this way): keyText("ctrl-b d") is ^b d, "cmd-c" ⌘C on
// a Mac and Super-C on Linux; keyWords() as the search window writes them
// (Ctrl-O). Text already written comes back as it is. Each key is written
// once (a draw writes the same few keys again and again).
const written = new Map();
function remembered(how, k, mac) {
  const id = `${how}${mac ? "m" : "l"}${k}`;
  let w = written.get(id);
  if (w === undefined) {
    w = how === "w" ? writeKeyWords(k, mac) : writeKey(k, mac);
    if (written.size >= 4096) written.clear();
    written.set(id, w);
  }
  return w;
}
export const keyText = k => k ? remembered("s", String(k), isMac()) : "";
export const keyWords = k => k ? remembered("w", String(k), isMac()) : "";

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

// The key that runs a command, from keys.json, as keys.json spells it: a
// direct key, else the ctrl-b prefix key then its second key ("ctrl-b :"; of
// a second key's spellings the plain one: < over shift-,). Empty when it has
// none. keyText() writes it for the screen.
export const shortcut = command => once(`shortcut\u0000${command}`, () => keyOf(command));
function keyOf(command) {
  const all = keys();
  const direct = all.find(k => k.section === "global" && k.action === command);
  if (direct) return direct.keys;
  const prefix = all.find(k => k.section === "global" && k.action === `mod.open:${BAR}`);
  const second = all.filter(k => k.section === `mod:${BAR}` && k.action === `${BAR}.${command}`).map(k => k.keys);
  if (!prefix || !second.length) return "";
  const plain = second.filter(k => !k.startsWith("shift-")).sort((a, b) => a.length - b.length)[0];
  return `${prefix.keys} ${plain ?? second[0]}`;
}

// The key a terminal command has (keys.json's terminal or global section), as
// RAM writes it (keyText()). Of several, the one to show (shownKey()). "" for
// none.
export function terminalKey(command) {
  const all = keys().filter(k => (k.section === "terminal" || k.section === "global") && k.action === command).map(k => k.keys)
    .sort((a, b) => a.length - b.length);
  const k = shownKey(all, isMac());
  return k ? keyText(k) : "";
}
// Of a command's keys (KS, shortest first), the one to show: on a Mac the
// cmd- one; elsewhere none of the cmd- ones while it has another (Herdr's cmd-
// is the Super key there, which the desktop keeps: Omarchy sends Super+C to a
// terminal as Ctrl+Insert, so cmd-c never comes); then the shortest that ends
// in a letter (ctrl-shift-c over ctrl-insert).
export function shownKey(ks, mac) {
  const pool = mac ? ks : ks.filter(k => !/(^|-)cmd-/.test(k));
  const from = pool.length ? pool : ks;
  return from.find(k => mac && k.startsWith("cmd-")) ?? from.find(k => /-[a-z]$/.test(k)) ?? from[0];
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
// are dropped (a part's leaving may never come: Herdr drops it while the
// pointer is still inside the part's box, as after any key), but for deeper
// ones it came onto in the same motion (entered: those are inside it), and
// so are other places'. FROM is the copy that drew it: after
// each of its renders the list follows what it drew (endHints()), so a part
// that went away under the pointer (it never says it was left) goes, and one
// whose words changed says the new ones. ALSO: the part's own hover handler,
// if it has one (an element has one). KEY: keys.json's spelling (or text
// already written): the bar shows it as keyText() writes it.
export const HINT = "ram.hint";
// The item a menu has lit (under the pointer, or the keys'): its words and
// key, for the window's hint bar, which a menu never covers (menuAt()).
export const MENU_HINT = "ram.menu.hint";
// When the side column last took the keyboard ({ at, n }: when, and a count):
// a RAM dialog or menu open since before that takes it back (main.js keepKeys()).
export const KB_TOOK = "ram.kb.took";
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
// A menu of Herdr's shape (Rift's and Files' menus: rows of an icon, the
// label, a tick for some, the key) as wide as its widest item needs, so no
// label is cut: its text as GPUI measures it (0.6 em a character, rounded up
// to whole px), the frame's border, the menu's padding, the row's padding
// and gaps, and a little over for each length's rounding to the screen's
// pixels. Never narrower than LEAST; a name or filter long enough to need
// more than MENU_MOST is cut there (the hint bar has all its words).
export const MENU_MOST = 560;
export function menuWidth(items, least) {
  const w = (text, size) => Math.ceil([...String(text ?? "")].length * size * 0.6);
  const row = it => 14 + 9 + w(it.label, 12.8) + 9 + w(it.key, 11) + (it.on !== undefined ? 13 + 9 : 0);
  const need = 2 + 2 * 5 + 2 * 8 + Math.max(0, ...items.map(row)) + 8;
  return Math.max(least, Math.min(MENU_MOST, need));
}
// The hints' text size, on the bar and the dialogs' lines; hovered text is muted.
export const HINT_TEXT = 11 * U;
// The parts drawn with a hint in the render going on now, by id: { text, key }.
// DRAWER: which copy draws them (its dialog's overlay, or null; its
// role@overlay, the hint list's FROM), asked once a render, at its first
// hint (every hint of a render is its own copy's); outside one, each time.
let drawing = null, drawer = null;
function whose() {
  if (drawer) return drawer;
  const p = props(), w = { overlay: p?.overlay ?? null, from: `${p?.role ?? ""}@${p?.overlay ?? ""}` };
  if (drawing) drawer = w;
  return w;
}
// The parts the pointer came onto in the motion going on, by id. One motion's
// hover handlers run one after another, a part's before the part around it
// (GPUI's bubble phase runs them in the reverse of the order they were
// painted in, and a part's are painted before its children's: the vendored
// gpui-pre's window.rs dispatch_mouse_event, div.rs paint; a part that moved
// under a still pointer is told from paint, the part around it first), and
// neither a timer nor a draw runs until they're all done: the first of them
// after it ends it (each part come onto asks for a timer; a draw,
// beginHints(); a part come onto with nothing new to show draws nothing).
let entered = new Set();
export function hint(el, id, text, key = "", depth = 0, also = null) {
  const { overlay, from } = whose();
  key = keyText(key);
  drawing?.set(id, { text, key });
  return el.on_hover((on, cx) => {
    also?.(on, cx);
    if (on) { entered.add(id); cx.timer.after(0, () => { entered = new Set(); }); }
    const now = shared(HINT) ?? [], rest = now.filter(x => x.id !== id);
    const next = on ? [...rest.filter(x => (x.depth < depth || (x.depth > depth && entered.has(x.id))) && x.overlay === overlay),
      { id, text, key, depth, overlay, from }] : rest;
    if (JSON.stringify(next) !== JSON.stringify(now)) setShared(HINT, next);
  });
}
// A copy's render: beginHints() before it, endHints(cx) after it.
export function beginHints() { drawing = new Map(); drawer = null; entered = new Set(); }
export function endHints(cx) {
  const drawn = drawing, { from } = whose();
  drawing = null;
  drawer = null;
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
// A key and what it does, as the bars write them: the key (keyText()) in amber.
export const keyPart = (k, what) => h_flex().flex_none().gap(5 * U).items_center()
  .child(div().text_size(HINT_TEXT).font_semibold().text_color(AMBER).child(keyText(k)))
  .child(div().text_size(HINT_TEXT).text_color(theme().dim).child(what));
// A dialog's own hint line, at its bottom: what the part under the pointer
// says, else the dialog's main keys (KEYS: [key, what] pairs, a key as
// keyPart() takes it). EXTRA: parts at its right end (the credits' close
// button).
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

// A count as RAM writes it, its thousands parted by commas: 1,831. (Herdr's
// engine has no locales: its toLocaleString("en-US") writes 1831.)
export const commas = n => String(n).replace(/^-?\d+/, i => i.replace(/\B(?=(\d{3})+$)/g, ","));

// What a failure says, for the person to read (E: what was thrown, or what a
// promise was rejected with). Herdr puts the call's name before every host
// error's own words (exec, readTextFile, writeTextFile, hc...: "`herdr.exec`:
// comet-core took longer than 10 s and was stopped"; v0.1.21
// crates/herdr-shell/src/engine/quickjs/host_modules.rs): only the words.
export const errorWords = e => String(e?.message ?? e).replace(/^`[\w$/.-]+\.[\w$]+`: /, "");

// /private/tmp and /tmp are the same folder on macOS (a program's own
// folder may say the first), and a folder is the same with or without its
// last slash.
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
