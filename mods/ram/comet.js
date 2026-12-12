// Comet, the space monitor, from RAM (comet's contract: what comet-core,
// comet's own mod and RAM share). Comet is a layout of its own, mod and
// layout "comet", and shows one space: the one marked (the owner's choice,
// Dec 10 2026: "let me manually mark a space and when I open it. It opens
// for that space. changing the mark changes in comet too. if nothing is
// selected only plain grid is shown").
//   Shared comet.mark, { space, at } or null: the marked space. Whoever
// moves it runs `comet-core close --space OLD` (unless OLD is watched all
// the time, or a docked pane still shows it) and `comet-core open --space
// NEW` (moveMark()), then writes it; clearing it closes OLD and the panes
// showing it (main.js cometClosePanes()). In RAM: the comet icon on
// the marked space's row (STACK, the main stick, the sticks with room), its
// right-click "Watch in comet" or "Stop watching in comet" (ram-menu's space
// tab). No key marks one (the owner, Dec 10 2026: "remove all the keybinds
// for comet. We'll set proper keybinds, once I'm happy with the design").
//   Shared comet.open, { at, spaces: [{ id, name, unseen }] }: the spaces
// comet-core has open, as it last said (its alerts not yet seen). The strip
// shows comet's icon beside the clipboard's button while comet is installed
// (its layout or its engine: main.js cometInstalled()), dim while nothing of
// comet's is open (no mark, no comet pane, none watched all the time:
// comet-core always), with a red dot while the marked space or one watched
// all the time has alerts not yet seen. A click: the comet layout; a
// right-click: this file's menu (Show, Dock, Clear the mark, then the spaces
// with alerts: a pick marks it); a drag let go outside the strip docks it.
//   Docked, the monitor is a pane of comet's (pane.split with its mod), its
// props { dock: TOKEN }: shared comet.panes, { TOKEN: { pane, space, beside,
// point?, closed? } }, says which pane each is and the pane it was docked
// beside (Herdr gives a mod pane no id of its own: the docker finds it in
// panes()). Since comet's part PS (Dec 10 2026) a pane shows its own space
// (paneShows()), the comet layout the marked one.
//   The menus (this file's popup, role "comet-menu"; ram-menu's space and
// heap tabs) say what was picked through shared COMET_DO, which the
// strip's copy acts on: an exec started in a popup's copy would go with it.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { closeOverlay, openOverlay, exec, home } from "herdr";
import { RED, AMBER, CYAN, U, REF, stop, props, theme, setShared, errorWords, shareMenuHint } from "./ui.js";
import { COMET_CORE, COMET_MS } from "./settings.js";

// Comet's layout and mod; the shared values comet's contract names; what a
// menu picked ({ at, n, action: show | dock | mark | unmark | toggle, space }:
// the strip takes it; N counts the picks, so two in one millisecond are two).
export const MONITOR = "comet";
export const COMET_OPEN = "comet.open", COMET_MARK = "comet.mark", COMET_BACK = "comet.back", COMET_PANES = "comet.panes";
export const COMET_DO = "ram.comet.do";
// Tracking (comet's contract, Dec 10 2026, ~05:45): shared comet.track, {
// space, terminal, label, at } or null, the one terminal whose family comet
// shows in the marked space (the monitor draws its chip and filter). RAM
// writes it when a HEAP row (the side column's, in either view) is let go on
// the strip's comet icon, or on its right-click "Track in comet" (no key
// does), marking its space first when it isn't (main.js cometMark()).
// Clearing the mark, or moving it to another space, clears it. The drag
// crosses RAM's copies as the clipboard's does onto Rift: the side column's
// copy writes shared TRACK_DRAG ({ at, space, terminal, label }) once the
// press has moved, while the button is held; the strip's copy lights its
// icon while the pointer is over it and takes a release there.
export const COMET_TRACK = "comet.track", TRACK_DRAG = "ram.track.drag";
// A drag older than this is one whose release nobody heard: over.
export const TRACK_DRAG_MS = 120000;
// What's tracked (V: comet.track's value, or TRACK_DRAG's): { space,
// terminal, label, at }, or null (another shape never breaks the strip).
export function trackOf(v) {
  if (!v || typeof v !== "object" || typeof v.space !== "string" || !v.space || typeof v.terminal !== "string" || !v.terminal) return null;
  return { space: v.space, terminal: v.terminal, label: typeof v.label === "string" && v.label ? v.label : v.terminal, at: Number(v.at) || 0 };
}
// A HEAP drag on its way (V: TRACK_DRAG's value), or null.
export function trackDragOf(v) {
  const d = trackOf(v);
  return d && Date.now() - d.at < TRACK_DRAG_MS ? d : null;
}
// A HEAP row's words for the monitor's chip (and the hint bar): its tab's
// &n, then a command's command line (procs.js keeps it: A.cmd), "&4 cargo
// test", or an agent's name (Herdr's name for its program), "&4 Kiro"; cut
// near TRACK_WORDS characters, with "…".
export const TRACK_WORDS = 40;
export function trackLabel(a) {
  const what = String((a?.proc && a?.cmd) || a?.program?.name || a?.title || "terminal").replace(/\s+/g, " ").trim() || "terminal";
  const chars = [...what];
  return `${REF(a?.tab_index, false)} ${chars.length > TRACK_WORDS ? chars.slice(0, TRACK_WORDS - 1).join("").trimEnd() + "\u2026" : what}`;
}
export const COMET_ICON = "mods/ram/comet.svg";
// While a space is marked or one is watched all the time (main.js
// cometShows()) and the window is in front, comet-core is asked which
// spaces are open (their alerts) this often, one ask at a time; and which
// are watched all the time once as the strip starts, then again only when
// shared COMET_ALWAYS_AT (settings.js) changes (comet's contract, Dec 10 2026, ~05:30: ms
// of the last change to them, written by whoever changes them: the
// monitor's W, comet's settings window, RAM's settings window), while the
// window is in front (whatever the icon shows: the answer also says whether
// comet-core is there, main.js cometInstalled()).
export const COMET_POLL_MS = 2000;
// Docking (comet's contract, ~20:00: Herdr's run() only queues a command, so
// the split hasn't happened when it returns) gives the keyboard back at once,
// a pane.focus queued right after the split (Herdr runs them in order, so no
// key reaches the new pane), then waits for the new pane to record it:
// panes() is looked at every COMET_DOCK_STEP ms, COMET_DOCK_TRIES times (2
// s), as the monitor's own | does (comet's nav.js dock() and docked()).
export const COMET_DOCK_STEP = 50, COMET_DOCK_TRIES = 40;
// The red dot (over the icon, and beside each space in the popup): alerts not yet seen.
export const COMET_DOT = 6 * U;
// The menu's items have no keys of their own (the owner, Dec 10 2026:
// comet's keys wait for the design; its ↵ | Q went on Dec 11): a click
// picks one, and ↑↓, j k, Enter and Esc are the menu's own, as in every
// RAM menu.

// The mark (V: shared comet.mark's value): { space, at } while SPACE is a
// space's id, else null (another shape never breaks the strip).
export function markOf(v) {
  return v && typeof v === "object" && typeof v.space === "string" && v.space ? { space: v.space, at: Number(v.at) || 0 } : null;
}

// The monitors shared comet.open lists (V: its value), each { id, name,
// unseen }: a space's id and name as strings, its alerts not yet seen a whole
// number (anything else counts as none); anything that isn't such an entry is
// left out, so another comet's shape never breaks the strip.
export function openSpaces(v) {
  const list = Array.isArray(v?.spaces) ? v.spaces : [];
  const out = [];
  for (const s of list) {
    if (!s || typeof s.id !== "string" || !s.id) continue;
    const n = Number(s.unseen);
    out.push({ id: s.id, name: typeof s.name === "string" && s.name ? s.name : s.id, unseen: Number.isInteger(n) && n > 0 ? n : 0 });
  }
  return out;
}
// The same list as one string: whether what comet-core said changed it.
export const openKey = list => JSON.stringify(list.map(s => [s.id, s.name, s.unseen]));

// The docked panes shared comet.panes records (V: its value), { token: {
// pane, space, beside, point?, closed? } }, only entries naming a pane (which
// of them Herdr still has: main.js cometPanes()), each with every field it
// has (comet's @ point, its Q's closed: an entry RAM writes back keeps them).
// SPACE is where it was docked, or null.
export function dockedPanes(v) {
  const out = {};
  for (const [token, e] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (!e || typeof e.pane !== "string") continue;
    out[token] = { ...e, space: typeof e.space === "string" ? e.space : null, beside: typeof e.beside === "string" ? e.beside : null };
  }
  return out;
}
// The space a docked pane with record R shows (comet's part PS, its nav.js
// paneShows()): the one comet's @ pointed it at (R.point), else the one it
// sits in (its tab's, by LIVE: Herdr's panes() by id, and LIST: Herdr's
// spaces()), else where it was docked (R.space); none once R says closed (a
// Q or a Clear closed its space while it was alone in its space's only tab).
export function paneShows(r, live, list) {
  if (!r || typeof r !== "object" || r.closed === true) return null;
  if (typeof r.point === "string" && r.point) return r.point;
  const tab = live?.get(r.pane)?.tab;
  const s = tab ? (list ?? []).find(x => (x.tabs ?? []).some(t => t.id === tab)) : null;
  return s?.id ?? (typeof r.space === "string" && r.space ? r.space : null);
}
// A docked pane's token: new each time (comet's contract), never one another docker made.
let docks = 0;
export const dockToken = () => `ram-${Date.now().toString(36)}-${(++docks).toString(36)}`;

// comet-core's answer to ARGS (open, open --space ID, close --space ID: each
// answers {"comet":1,"kind":"open","spaces":[{"id","name","since","unseen"}]},
// every open space after the change; always: {"comet":1,"kind":"always",
// "spaces":[ID, ...]}): { spaces (as openSpaces() keeps them), since (each
// one's opening time, by id) }, { always (a Set of the ids) }, { execs (an
// execs answer as execsOf() keeps it) }, {
// missing } (it isn't there: Herdr couldn't start it, no such file, or a link
// to nothing), or { error, code, ran } (what went wrong in words, the home
// written ~; CODE comet-core's, e.g. no_engine: its engine isn't running;
// RAN: comet-core ran and said it, else Herdr's words for why it couldn't
// run it), as the Monitor section reads `always` (settings.js).
export async function cometCore(args, opts = {}) {
  const bin = `${home()}${COMET_CORE}`, h = `${home()}/`;
  const plain = text => String(text).split(h).join("~/");
  let r = null;
  try { r = await exec(bin, args, { timeout: opts.timeout ?? COMET_MS }); }
  catch (e) {
    const why = errorWords(e);
    if (/\(os error 2\)|No such file/i.test(why)) return { missing: true };
    return { error: plain(why.replace(`cannot run ${bin}: `, "comet-core couldn't run: ").replaceAll(bin, "comet-core")), code: null, ran: false };
  }
  let out = null;
  try { out = JSON.parse(String(r.stdout ?? "").trim().split("\n")[0] || "null"); } catch (_) { out = null; }
  if (out?.comet === 1 && out.kind === "open" && Array.isArray(out.spaces))
    return { spaces: openSpaces(out), since: new Map(out.spaces.filter(s => typeof s?.id === "string").map(s => [s.id, Number(s.since) || 0])) };
  if (out?.comet === 1 && out.kind === "always" && Array.isArray(out.spaces))
    return { always: new Set(out.spaces.filter(id => typeof id === "string" && id)) };
  if (out?.comet === 1 && out.kind === "execs" && typeof out.watching === "boolean" && Number.isInteger(out.seq) && out.seq >= 0 && Array.isArray(out.execs))
    return { execs: execsOf(out) };
  if (out?.kind === "error")
    return { error: plain(`${out.message || out.code || "it said no more"}${out.help ? ` (${out.help})` : ""}`), code: out.code ?? null, ran: true };
  // (No answer: what it wrote on stderr, as a Rust program's panic says it, without its "note:" lines.)
  const err = String(r.stderr ?? "").split("\n").map(l => l.trim()).filter(l => l && !/^note: /.test(l)).join(" ").slice(0, 300);
  return { error: out ? "it answered in a way CATALYST doesn't read" : plain(err) || `it ended with code ${r.code} and said nothing`, code: null, ran: true };
}

// What went wrong asking comet-core (GOT: cometCore()'s answer), in words for
// the hint bar; null when nothing did.
export function cometTrouble(got) {
  if (!got || got.spaces) return null;
  if (got.missing) return `comet-core isn't installed (there's no program at ~${COMET_CORE})`;
  if (got.code === "no_engine") return `comet's engine isn't running, so nothing is watched now: ${got.error}`;
  return got.ran ? `comet-core couldn't say which spaces are open: ${got.error}` : got.error;
}

// What went wrong running comet-core (GOT: cometCore()'s answer), in words
// for a note; null when nothing did.
export function coreWords(got) {
  if (!got || got.spaces || got.always) return null;
  if (got.missing) return `comet-core isn't installed (there's no program at ~${COMET_CORE})`;
  if (got.code === "no_engine") return `comet's engine isn't running: ${got.error}`;
  return got.error || "comet-core said no more";
}

// HEAP's commands as comet saw them start (R4h; procs.js atPrompt(), main.js
// execsJob()): `comet-core execs [--after SEQ [--run RUN]] --wait EXECS_WAIT`,
// one call at a time while comet's watcher runs (its answer's `watching`),
// the first without --after, each next one --after the last answer's seq and
// --run its run, only once an answer carried one (comet-core before its run
// ids, cd6dce3, has none and refuses --run: bad_args). Its answer: { comet:
// 1, kind: "execs", seq: the newest exec's number, run (serve's start, µs),
// at, watching, why, execs: [{ seq, at, pid, ppid, name, argv, argc,
// terminal, space, ended }], skipped } (comet's README). Herdr's exec waits
// EXECS_MS for it (the wait and some). A call is made at least EXECS_GAP after
// the last one ended (a busy build's answers come one after another); while
// the watcher isn't running, or comet-core can't say, again only when
// comet.mark or comet.always.at change, or every EXECS_AGAIN_MS.
export const EXECS_WAIT = 20, EXECS_MS = (EXECS_WAIT + 10) * 1000, EXECS_GAP = 250, EXECS_AGAIN_MS = 5000;
// A command comet saw start shows this long past its last sign of life (its
// start, or a program it started) while Herdr still has its shell at the
// prompt (Herdr names a typed command 150-300 ms after it starts, then tells
// RAM); a second child of the shell within EXECS_PIPE_MS of the first is the
// same command line (a pipe): the first stays. A terminal's shell runs its
// setup's programs itself as it starts (evals of brew, mise, zoxide; a
// prompt's daemon): its children in its first EXECS_START_MS are Herdr's way.
export const EXECS_HOLD_MS = 1500, EXECS_PIPE_MS = 100, EXECS_START_MS = 2000;
// The arguments for the next call, from CURSOR ({ seq, run } of the last
// answer, run null when it had none; null: none yet, or ask afresh).
export function execsArgs(cursor) {
  const after = cursor && Number.isInteger(cursor.seq) && cursor.seq >= 0 ? ["--after", String(cursor.seq)] : [];
  const run = after.length && Number.isInteger(cursor.run) && cursor.run >= 0 ? ["--run", String(cursor.run)] : [];
  return ["execs", ...after, ...run, "--wait", String(EXECS_WAIT)];
}
// An execs answer (OUT: comet-core's line) as RAM keeps it: { watching, why,
// seq, run (null: none), skipped, list (each exec with a terminal, a pid, a
// name and its time; ppid and ended numbers or null, argv words) }.
export function execsOf(out) {
  const int = v => Number.isInteger(v) ? v : null, num = v => typeof v === "number" && Number.isFinite(v) ? v : null;
  const list = [];
  for (const e of out.execs) {
    if (!e || typeof e.terminal !== "string" || !e.terminal || !Number.isInteger(e.pid) || num(e.at) === null) continue;
    const argv = Array.isArray(e.argv) ? e.argv.map(String) : [];
    const name = typeof e.name === "string" && e.name ? e.name : String(argv[0] ?? "").split("/").pop();
    if (!name) continue;
    list.push({ seq: int(e.seq), at: e.at, pid: e.pid, ppid: int(e.ppid), name, argv, argc: int(e.argc) ?? argv.length,
      terminal: e.terminal, space: typeof e.space === "string" ? e.space : null, ended: num(e.ended) });
  }
  return { watching: out.watching, why: typeof out.why === "string" ? out.why : null, seq: out.seq,
    run: Number.isInteger(out.run) && out.run >= 0 ? out.run : null, skipped: int(out.skipped) ?? 0, list };
}

// The mark moved from space FROM (the one marked now, or null) to space TO
// (null: cleared), as comet's monitor moves it (its nav.js markSpace() and
// close(), comet's contract): FROM closed with `comet-core close --space
// FROM`, unless the mark moves on and FROM is to stay open (ALWAYS, a Set:
// the spaces watched all the time, whose record goes on, and those a docked
// pane shows, main.js cometKeep(); clearing the mark closes it all the same,
// and the panes showing it), then `comet-core open --space TO`, then the mark. A close
// answered no_space (Herdr no longer has FROM), no_engine (nothing is
// watched) or bad_args (a comet-core from before close) is a close, and so is
// no comet-core at all (nothing records anything: comet's layout without its
// engine, as on Linux, where comet-core doesn't run yet). A move
// goes on whatever the close and the open answer (the monitor shows why and
// opens it again); a clear another refusal stops changes nothing. RUN is
// cometCore(). It comes to { mark: what comet.mark becomes ({ space, at },
// null, or undefined: as it is), spaces: the last open list comet-core
// answered (null: none came), gone: FROM when it's closed as no_space and no
// list came, closeError, openError: what went wrong in words, or null }.
export async function moveMark(from, to, always, run = cometCore) {
  const none = { mark: undefined, spaces: null, gone: null, closeError: null, openError: null };
  if (from === to) return none;
  let spaces = null, gone = null, closeError = null;
  if (from && (!to || !always?.has(from))) {
    const got = await run(["close", "--space", from]);
    if (got?.spaces) spaces = got.spaces;
    else if (got?.code === "no_space") gone = from;
    else if (got?.code === "no_engine" || got?.code === "bad_args" || got?.missing) gone = null;
    else if (!to) return { ...none, closeError: coreWords(got) };
    else closeError = coreWords(got);
  }
  if (!to) return { ...none, mark: null, spaces, gone };
  const got = await run(["open", "--space", to]);
  if (got?.spaces) return { mark: { space: to, at: Date.now() }, spaces: got.spaces, gone: null, closeError, openError: null };
  return { mark: { space: to, at: Date.now() }, spaces, gone, closeError, openError: coreWords(got) };
}

// "3 new alerts", "1 new alert", "" for none.
export const alertsWord = n => n > 0 ? `${n} new alert${n === 1 ? "" : "s"}` : "";

// ---------------------------------------------------------------- the popup: the list and the menu

// The menu's rows (P: its props: MARK, the marked space { id, name, unseen,
// gone } or null; ALERTS, the other spaces with alerts not yet seen, each {
// id, name, unseen }): { id (what a pick does: show, dock, unmark, mark;
// head: the mark's name, never picked), space, label, dot (alerts not yet
// seen), key (as the menu writes it), keys (what picks it), off (can't be
// picked now), head, line (a parting line above it), tip (all its words, for
// the hint bar) }. The head, then Show (the comet layout), Dock (beside the
// terminal you're in), Clear the mark (nothing to clear without one), then
// the spaces with alerts, each marked by Enter or a click, then, after a
// parting line, Close every comet (the
// owner's "Will come in handy when CPU or mem goes too high"; main.js
// cometCloseAll()), off while nothing of comet's is open (P.EVERY: { panes,
// the comet panes open; spaces, those comet-core records that it stops
// recording; always, those watched all the time, which stay; mark, track:
// whether a space is marked, a terminal tracked }, as main.js cometEvery()
// counts them; none: nothing open).
const said = s => `${s.name}${s.unseen ? ` (${alertsWord(s.unseen)})` : ""}${s.gone ? ", no longer in Herdr" : ""}`;
export function cometItems(p) {
  const m = p?.mark && typeof p.mark.id === "string" ? p.mark : null;
  const alerts = (Array.isArray(p?.alerts) ? p.alerts : []).filter(s => s && typeof s.id === "string" && s.id !== m?.id);
  return [
    { id: "head", space: m?.id ?? null, label: m ? `${m.name}${m.gone ? " (no longer in Herdr)" : ""}` : "No space marked", dot: (m?.unseen ?? 0) > 0,
      off: true, head: true, key: "", keys: [], tip: m ? `Comet shows ${said(m)}, the space marked` : "No space is marked: comet shows the plain grid" },
    { id: "show", space: m?.id ?? null, label: "Show", key: "", keys: [],
      tip: m ? `Show comet's layout: ${m.name}, as you left it` : "Show comet's layout: the plain grid, no space marked" },
    { id: "dock", space: m?.id ?? null, label: "Dock beside the terminal", key: "", keys: [],
      tip: "Dock comet beside the terminal you're in, as a pane: it shows the space it sits in (Herdr's pane dots then move it within its tab)" },
    { id: "unmark", space: m?.id ?? null, label: "Clear the mark", key: "", keys: [], off: !m,
      tip: m ? `Clear the mark: comet stops watching ${m.name} (unless it's watched all the time), its panes close, and it shows the plain grid` : "No space is marked" },
    ...alerts.map((s, i) => ({ id: "mark", space: s.id, label: s.name, dot: s.unseen > 0, key: "", keys: [], line: i === 0,
      tip: `${said(s)} · Enter or a click: mark it (comet shows it)` })),
    everyItem(p?.every),
  ];
}
// N things, as the tip counts them: "1 pane", "3 spaces".
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
// The last item (cometItems()): Close every comet, its tip what it does now (E: P.EVERY).
function everyItem(e) {
  const n = k => Number.isInteger(e?.[k]) && e[k] > 0 ? e[k] : 0, panes = n("panes"), recorded = n("spaces"), stay = n("always");
  const what = [panes ? `${count(panes, "pane")} close${panes === 1 ? "s" : ""}` : "",
    e?.mark || e?.track ? `the ${e?.mark && e?.track ? "mark and the tracking" : e?.mark ? "mark" : "tracking"} clear${e?.mark && e?.track ? "" : "s"}` : "",
    recorded ? `comet-core stops recording ${count(recorded, "space")}` : ""].filter(Boolean);
  const kept = stay ? ` \u00b7 ${count(stay, "space")} watched all the time stay${stay === 1 ? "s" : ""} (Settings \u203a Monitor)` : "";
  return { id: "closeall", space: null, label: "Close every comet", key: "", keys: [], line: true, off: !what.length,
    tip: what.length ? `Close every comet: ${what.join(", ")}${kept}` : `Nothing of comet's is open${kept}` };
}
// The popup's size: rows 31 px, a parting line 9, its padding 5 a side (as
// Files' menu: files.js menuHeight()); as wide as its longest row (ui.js
// menuWidth()'s measure, a dot counted), at least LEAST.
export const COMET_ROW = 31;
export const cometMenuHeight = items => 10 + items.length * COMET_ROW + items.filter((x, i) => i > 0 && x.line).length * 9;
export function cometMenuWidth(items, least = 220) {
  const w = (text, size) => Math.ceil([...String(text ?? "")].length * size * 0.6);
  const row = it => 14 + 9 + w(it.label, 12.8) + (it.dot ? 9 + COMET_DOT : 0);
  return Math.max(least, Math.min(560, 2 + 2 * 5 + 2 * 8 + Math.max(0, ...items.map(row)) + 8));
}

// Opened by the strip's copy: MARK, ALERTS and EVERY as cometItems() takes them,
// PLACE as ui.js menuAt() worked it out ({ height, at, props }: AT where it
// opens, window px; a height that never covers the hint bar, the props
// saying it scrolls when it's taller than that), or null (as tall as it is;
// Herdr keeps a popup inside the window).
export function openCometMenu(mark, alerts, place = null, every = null) {
  const items = cometItems({ mark, alerts, every });
  openOverlay({ mod: "ram", kind: "popup", width: cometMenuWidth(items), height: place?.height ?? cometMenuHeight(items),
    ...(place?.at ? { at: place.at } : {}), props: { role: "comet-menu", mark, alerts, every, ...(place?.props ?? {}) } });
}

// How many picks there were (every copy shares this module).
let picks = 0;
export const nextPick = () => ++picks;

export class CometMenu {
  constructor(cx) {
    this.at = Math.max(0, this.items().findIndex(x => !x.off));
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();
  }
  items() { return cometItems(props() ?? {}); }
  pick(it) {
    if (!it || it.off) return;
    setShared(COMET_DO, { at: Date.now(), n: nextPick(), action: it.id, space: it.space });
    shareMenuHint(null);
    closeOverlay(props()?.overlay);
  }
  // ↑↓ or j k move (past the rows that can't be picked), Enter picks the lit
  // row, Esc closes (Herdr's: close() runs); any other key is no pick.
  key(e, list, cx) {
    const k = e.key, ks = e.keystroke ?? k;
    const step = by => {
      for (let n = 1; n <= list.length; n++) {
        const i = (((this.at + by * n) % list.length) + list.length) % list.length;
        if (!list[i].off) { this.at = i; return; }
      }
    };
    if (k === "escape") { shareMenuHint(null); closeOverlay(props()?.overlay); }
    else if (k === "down" || ks === "j") step(1);
    else if (k === "up" || ks === "k") step(-1);
    else if (k === "enter") this.pick(list[this.at]);
    else return;
    try { this.scroll.scroll_to_item(this.at); } catch (_) { /* not laid out yet */ }
    cx.stop_propagation();
    cx.notify();
  }
  close() { shareMenuHint(null); }
  // The lit row's words show in the window's hint bar (a menu never covers it).
  render() {
    const t = theme(), list = this.items(), p = props() ?? {};
    this.at = Math.max(0, Math.min(this.at, list.length - 1));
    if (list[this.at]?.off) this.at = Math.max(0, list.findIndex(x => !x.off));
    shareMenuHint(list[this.at] && !list[this.at].off ? list[this.at] : null);
    return v_flex().id("ram-comet-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(Boolean(p.scroll), el => el.h(p.menuH).overflow_y_scroll().track_scroll(this.scroll))
      .on_key_down((e, cx) => this.key(e, list, cx))
      .children(list.map((it, i) => v_flex().flex_none()
        .when(i > 0 && Boolean(it.line), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`comet-mi-${i}`).h(COMET_ROW).px(8).gap(9).rounded(7).items_center()
          .text_color(it.head ? t.muted : it.off ? t.dim : t.foreground)
          .when(it.head, el => el.font_semibold())
          .when(i === this.at && !it.off, el => el.bg(t.selected))
          .when(!it.off, el => el.cursor_pointer())
          .on_hover((on, cx) => { if (on && !it.off && this.at !== i) { this.at = i; cx.notify(); } })
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.pick(it); })
          .child(svg(COMET_ICON).size(14).flex_none().text_color(it.off && !it.head ? t.dim : t.muted))
          .child(div().flex_1().min_w(0).truncate().child(it.label))
          .when(Boolean(it.dot), el => el.child(div().flex_none().size(COMET_DOT).rounded(COMET_DOT).bg(RED))))));
  }
}

// The docking compass (R7, Dec 11 2026; the owner's approved example 12):
// comet's icon dragged off the strip and let go over the terminals opens it
// at the pointer (main.js cometCompass()), a round popup with four arrows
// round comet's icon. Pointing at an arrow lights it and the hint bar names
// its side; a click docks comet on that side of the terminal you're on
// (shared COMET_DO { action: "dock", side }, which the strip takes as it
// takes the menu's Dock: main.js cometDock()). Esc, or a click outside it
// (Herdr's own for a popup) or on it off the arrows, closes it, docking
// nothing. Herdr gives mods no pane's place, so its props say whether the
// tab has one pane (ONE) and, when it has and the drag was let go over the
// terminals block, that block (AREA, design px: main.js terminalsBox()): the
// popup then covers the block, see-through, the round at MID, and the lit
// arrow's half of the block lights (the one pane fills it; comet's pane
// takes that half). With several panes only the arrow lights, and the hint
// bar says so. Mouse only: comet's keys are on hold (the owner, Dec 10 2026).
// [side, arrow, x, y]: where each arrow sits from the middle (a unit step).
export const COMPASS_SIDES = [["up", "\u2191", 0, -1], ["right", "\u2192", 1, 0], ["down", "\u2193", 0, 1], ["left", "\u2190", -1, 0]];
// Its size (design px): the round, each arrow's circle, an arrow's distance from the middle.
export const COMPASS_D = 152, COMPASS_ARROW = 42, COMPASS_REACH = 48;
// Where comet goes for each side, in the hint bar's words.
export const COMPASS_WHERE = { up: "above", down: "below", left: "left of", right: "right of" };
export const compassSide = v => typeof v === "string" && Object.prototype.hasOwnProperty.call(COMPASS_WHERE, v) ? v : null;
// The terminals block the compass covers ({ width, height }, design px), or
// null: none given, or too small for the round.
export const compassArea = a => a && Number.isFinite(a.width) && Number.isFinite(a.height) && a.width >= COMPASS_D && a.height >= COMPASS_D
  ? { width: a.width, height: a.height } : null;
// The round's middle in AREA: MID kept a radius inside its edges (its middle when not given).
export function compassMid(mid, area) {
  const r = COMPASS_D / 2, at = (v, n) => Math.min(n - r, Math.max(r, Number.isFinite(v) ? v : n / 2));
  return { x: at(mid?.x, area.width), y: at(mid?.y, area.height) };
}
// SIDE's half of AREA (where comet's pane goes), { x, y, width, height }.
export function compassHalf(side, area) {
  const w = area.width, h = area.height;
  return { left: { x: 0, y: 0, width: w / 2, height: h }, right: { x: w / 2, y: 0, width: w / 2, height: h },
    up: { x: 0, y: 0, width: w, height: h / 2 }, down: { x: 0, y: h / 2, width: w, height: h / 2 } }[side] ?? null;
}
// The lit half's fill: amber, see-through.
export const COMPASS_HALF_BG = `${AMBER}1f`;
// The hint bar's words: SIDE lit (or none yet), ONE: whether the tab has one pane.
export function compassWords(side, one) {
  const many = one ? "" : " \u00b7 This tab has several panes: only the arrow lights (Herdr tells mods no pane's place)";
  if (!compassSide(side)) return `Docking comet: point at a side of the terminal you're on, click to dock it there \u00b7 Esc or a click outside: nothing${many}`;
  return `Click: dock comet ${COMPASS_WHERE[side]} the terminal you're on${many}`;
}
export class CometCompass {
  constructor() { this.lit = null; }
  pick(side) {
    if (!compassSide(side)) return;
    setShared(COMET_DO, { at: Date.now(), n: nextPick(), action: "dock", side });
    shareMenuHint(null);
    closeOverlay(props()?.overlay);
  }
  // Closed (Esc, a click outside, a pick): its words leave the hint bar.
  close() { shareMenuHint(null); }
  render() {
    const t = theme(), p = props() ?? {}, one = p.one === true, mid = COMPASS_D / 2, a = COMPASS_ARROW;
    const area = compassArea(p.area), m = area ? compassMid(p.mid, area) : { x: mid, y: mid };
    const half = area && compassSide(this.lit) ? compassHalf(this.lit, area) : null;
    shareMenuHint({ tip: compassWords(this.lit, one), key: "" });
    const round = div().id("ram-compass-round").absolute().left(m.x - mid).top(m.y - mid).size(COMPASS_D).rounded(COMPASS_D)
      .bg(t.popover).border(1).border_color(t.border)
      .children(COMPASS_SIDES.map(([side, arrow, x, y]) => {
        const on = this.lit === side;
        return div().id(`ram-compass-${side}`).absolute().left(mid + x * COMPASS_REACH - a / 2).top(mid + y * COMPASS_REACH - a / 2)
          .size(a).rounded(a).flex().items_center().justify_center().cursor_pointer().text_size(18)
          .bg(on ? t.hover : t.raised).border(1).border_color(on ? AMBER : t.border).text_color(on ? AMBER : t.muted)
          .on_hover((h, cx) => {
            const next = h ? side : this.lit === side ? null : this.lit;
            if (next !== this.lit) { this.lit = next; cx.notify(); }
          })
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.pick(side); })
          .child(arrow);
      }))
      .child(div().absolute().left(mid - 9).top(mid - 9).size(18).flex().items_center().justify_center()
        .child(svg(COMET_ICON).size(18).flex_none().text_color(CYAN)));
    // (The block, or the round alone; off the arrows a click docks nothing
    // and closes it. The lit half under the round.)
    return div().id("ram-comet-compass").relative().w(area?.width ?? COMPASS_D).h(area?.height ?? COMPASS_D)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); shareMenuHint(null); closeOverlay(p.overlay); })
      .when(Boolean(half), el => el.child(div().id("ram-compass-half").absolute().left(half.x).top(half.y).w(half.width).h(half.height)
        .rounded(2).border(2).border_color(AMBER).bg(COMPASS_HALF_BG)))
      .child(round);
  }
}
