// Comet, the space monitor, from RAM (comet's contract: what comet-core,
// comet's own mod and RAM share). Comet is a layout of its own, mod and
// layout "comet", and shows one space: the one marked (the owner's choice,
// Dec 10 2026: "let me manually mark a space and when I open it. It opens
// for that space. changing the mark changes in comet too. if nothing is
// selected only plain grid is shown").
//   Shared comet.mark, { space, at } or null: the marked space. Whoever
// moves it runs `comet-core close --space OLD` (unless OLD is watched all
// the time, or a docked pane still shows it) and `comet-core open --space
// NEW` (moveMark()), then writes it; clearing it closes OLD, and the panes
// showing it stay, showing nothing (main.js cometEmptyPanes(); a docked pane
// closes only by its own x: comet's part DOCK-2C), and ((comet's part
// TRACK-2Cb) as comet's Q) what narrowed the views of OLD (its search, pick
// and kind chips) is forgotten (calmPlaces()). In RAM: the comet icon on
// the marked space's row (STACK, the main stick, the sticks with room), its
// right-click "Watch in comet" or "Stop watching in comet" (ram-menu's space
// tab). No key marks one (the owner, Dec 10 2026: "remove all the keybinds
// for comet. We'll set proper keybinds, once I'm happy with the design").
//   Shared comet.open, { at, spaces: [{ id, name }] }: the spaces
// comet-core has open, as it last said. The strip
// shows comet's icon beside the clipboard's button while comet is installed
// (its layout or its engine: main.js cometInstalled()), dim while nothing of
// comet's is open (no mark, no comet pane showing a space, none watched all
// the time: comet-core always). (Comet's part ALERT-2C, the owner, Dec 14:
// "it's ok if there is no sign") No sign for alerts not yet seen: no red dot
// over the icon or beside a space in its menu, no "N new alerts", no menu rows
// for the spaces with them (comet-core still counts them and takes "seen"
// from comet; nothing shows them). A click: the comet layout; a
// right-click: this file's menu (Show, Dock, Clear the mark, Close every
// comet); a drag let go outside the strip docks it.
//   Docked, the monitor is a pane of comet's (pane.split with its mod), its
// props { dock: TOKEN }: shared comet.panes, { TOKEN: { pane, beside, point?
// } }, says which pane each is and the pane it was docked beside (Herdr gives
// a mod pane no id of its own: the docker finds it in panes()). Since comet's
// part DOCK-2C (Dec 13 2026) a pane shows the space picked in its own @ list
// (its point: paneShows()), else nothing (the owner: "I don't want it to show
// any space. I should explicitly choose what space I want to see"); the comet
// layout the marked one.
//   The menus (this file's popup, role "comet-menu"; ram-menu's space and
// heap tabs) say what was picked through shared COMET_DO, which the
// strip's copy acts on: an exec started in a popup's copy would go with it.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { closeOverlay, openOverlay, exec, home } from "herdr";
import { AMBER, CYAN, REF, stop, props, theme, shared, setShared, errorWords, shareMenuHint } from "./ui.js";
import { COMET_CORE, COMET_MS } from "./settings.js";

// Comet's layout and mod; the shared values comet's contract names; what a
// menu picked ({ at, n, action: show | dock | mark | unmark | toggle, space }:
// the strip takes it; N counts the picks, so two in one millisecond are two).
export const MONITOR = "comet";
export const COMET_OPEN = "comet.open", COMET_MARK = "comet.mark", COMET_BACK = "comet.back", COMET_PANES = "comet.panes";
// (Comet's part DOCK-2C3) Init, comet-core's own space (comet's tabs.js
// MAC): never one of Herdr's spaces, so a pane pointed at it is never one
// whose space Herdr closed.
export const COMET_INIT = "mac", COMET_INIT_NAME = "Init";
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
// spaces are open this often, one ask at a time; and which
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
// ((Comet's part CAP-2Cc; the lead's call on CAP-2Cb's open item 1) The
// dock's own pane is looked for up to COMET_DOCK_PANE_TRIES times (10 s),
// as comet's nav.js DOCK_PANE_TRIES: Herdr busy can make it after a 2 s
// wait, and such a pane had no record, showed nothing and, first seen
// last, was the one comet's watch kept, closing the working pane. A late
// one is the dock's: recorded, then the old pane closes; none in 10 s:
// nothing closes, and a note says the dock didn't happen. A new space's
// terminal is looked for COMET_DOCK_TRIES times, as before.)
export const COMET_DOCK_PANE_TRIES = 200;
// ((Comet's part CAP-2Cc, REV-CAP-2C's issue 2) A dock asked and not
// recorded yet, in shared comet.pending { TOKEN: { tab, beside, before
// (the pane ids Herdr listed), at, tabs? ((CAP-2Cd) a new tab's: the tab
// ids Herdr listed, main.js cometTabs()) } }, comet's nav.js PENDING:
// written as the split (or tab.new) is asked, so a comet copy can record
// the pane Herdr makes for it when RAM's copy ends before its record (its
// layout left, a reload), for 10 s; dropped with the record or the
// give-up. (comet's tests/mod/cap2c.mjs checks the key, comet.letgo's and
// the 10 s agree.)
export const COMET_PENDING = "comet.pending";
// ((Comet's part CAP-2Cc, REV-CAP-2C's issue 4) The spaces the comet
// panes a cap closed or emptied showed, in shared comet.letgo { PANE: {
// space, at } }, comet's nav.js LETGO: each pane's own copy lets its
// space go and drops its entry; for one whose copy never ran, a comet
// copy's watch does, once Herdr no longer lists the pane.)
export const COMET_LETGO = "comet.letgo";
// ((Comet's part CAP-2Cf; CAP-2Ce's open item 2, the lead's call) The
// comet panes RAM or comet asked Herdr to close, in shared comet.closing {
// PANE: at }, comet's nav.js CLOSINGS: cometCap and Close every comet write
// each pane as they ask its close (main.js cometClosing()), so comet's
// watch counts it as closing while Herdr still lists it, as it counts its
// own closes. A pane RAM closed that Herdr listed a moment longer counted
// again there: aged by its first sighting, the newest when no comet copy
// had seen it before, and the watch closed the new pane instead. An entry
// counts for COMET_CLOSING_MS from the ask (Herdr keeps shared values
// across a restart); RAM's writes and comet's watch drop the ones past it
// or whose pane Herdr no longer lists. (comet's tests/mod/cap2c.mjs checks
// the key and the time agree.) ((Comet's part CAP-2Cg) RAM reads it too
// (main.js cometClosingNow()): its cap, Dock's words and Close every comet
// leave a pane either mod is closing alone, as a second pane.close of a pane
// Herdr took out shows Herdr's red toast.)
export const COMET_CLOSING = "comet.closing";
export const COMET_CLOSING_MS = 60_000;
// (Comet's part CAP-2C; the owner, Dec 15 2026: "yes go ahead with your
// suggestions") At most this many comet panes in Herdr at a time (comet's
// own layout isn't one): a Dock where a comet pane sits elsewhere moves it,
// the new pane made and recorded, and only then the old one closed (main.js
// cometCap()). comet's nav.js PANE_CAP holds the same number (comet's
// tests/mod/cap2c.mjs checks that the two agree). The limit goes when
// comet's work moves into its Rust engine.
export const COMET_PANE_CAP = 1;
// The menu's items have no keys of their own (the owner, Dec 10 2026:
// comet's keys wait for the design; its ↵ | Q went on Dec 11): a click
// picks one, and ↑↓, j k, Enter and Esc are the menu's own, as in every
// RAM menu.

// The mark (V: shared comet.mark's value): { space, at } while SPACE is a
// space's id, else null (another shape never breaks the strip).
export function markOf(v) {
  return v && typeof v === "object" && typeof v.space === "string" && v.space ? { space: v.space, at: Number(v.at) || 0 } : null;
}

// The monitors shared comet.open lists (V: its value), each { id, name }: a
// space's id and name as strings (comet-core's `unseen` count isn't kept:
// nothing shows alerts not yet seen); anything that isn't such an entry is
// left out, so another comet's shape never breaks the strip. ((Comet's part
// TRACK-2Cf) And `always: true` where comet-core says the space is watched
// all the time, as comet writes it (nav.js share): comet reads it there
// (its tabs, and whether a close spares Init's terminals: nav.js
// macAlways), so RAM's writes of comet.open keep it.)
export function openSpaces(v) {
  const list = Array.isArray(v?.spaces) ? v.spaces : [];
  const out = [];
  for (const s of list) {
    if (!s || typeof s.id !== "string" || !s.id) continue;
    out.push({ id: s.id, name: typeof s.name === "string" && s.name ? s.name : s.id, ...(s.always === true ? { always: true } : {}) });
  }
  return out;
}
// The same list as one string: whether what comet-core said changed it.
export const openKey = list => JSON.stringify(list.map(s => [s.id, s.name, s.always === true]));

// The docked panes shared comet.panes records (V: its value), { token: {
// pane, beside, point? } }, only entries naming a pane (which of them Herdr
// still has: main.js cometPanes()), each with every field it has (comet's @
// point: an entry RAM writes back keeps it).
export function dockedPanes(v) {
  const out = {};
  for (const [token, e] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (!e || typeof e.pane !== "string") continue;
    out[token] = { ...e, beside: typeof e.beside === "string" ? e.beside : null };
  }
  return out;
}
// The space a docked pane with record R shows (comet's part DOCK-2C, its
// nav.js paneShows()): the one picked in its @ list (R.point), else none:
// nothing picks it by itself (not the space it sits in, not the mark; an
// older dock's `space` is no pick). (Comet's part DOCK-2C2) Nor the point of
// an older record left `closed` (a Clear or Close every comet before
// DOCK-2C kept the point beside it): it shows nothing.
export function paneShows(r) {
  return r && typeof r === "object" && r.closed !== true && typeof r.point === "string" && r.point ? r.point : null;
}
// ((Comet's part CAP-2Ci, the lead's call 1) Whether record R's pane came
// back: Herdr didn't carry out a close of it, so its own comet copy drew it
// again and marked its record (`back`, comet's nav.js cameBack). The caps
// leave such a pane alone until he acts on it (a space picked in it, its
// own move or its ✕, Close every comet): RAM's (main.js cometCapPlan())
// neither closes it nor empties it nor names it, whatever docks where, so a
// Herdr that keeps refusing isn't asked again and again (its red toast and
// a blank pane each time). It shows no space meanwhile: it costs nothing.
// ((Comet's part CAP-2Cj, the lead's call 2 on CAP-2Ci) A space picked in
// it makes it the one kept: comet's pick (nav.js point) drops the mark from
// every record naming it, stamps it the newest (`at`) and closes the other
// comet pane at once, writing comet.closing; RAM's cap and Dock's words then
// count it as any comet pane and leave the closing one, as comet's do.)
// ((Comet's part CAP-2Ck, REV-CAP-2Ch's Nit 3) comet's tests/mod/cap2c.mjs
// checks that this reads the mark as comet's cameBack does, on the records
// comet writes: renamed on one side alone, RAM's Dock would close a pane
// that came back again and again.)
export function cameBack(r) {
  return Boolean(r && typeof r === "object" && Number(r.back) > 0);
}
// Record R showing nothing: its point dropped.
export function unpointed(r) {
  const n = { ...r };
  delete n.point;
  return n;
}

// ((Comet's part TRACK-2C, Dec 16 2026; the owner: "also I close a tab and
// open it again, it does not resume from whichever process I was previously
// watching. That's just bad design. That kinda of behavior is not there
// anywhere. Why would anyone assume it does that.", which the lead read, with
// his first report, as: resuming is the bad design) Closing ends what comet
// watched, quitting Herdr
// too, and Herdr's next start is told by the window's VM (one a window,
// kept through a hot reload, new at each start): whichever of comet's and
// RAM's modules loads first in it stamps COMET_VM { at } (comet's nav.js
// VM_KEY, the same key), as here. RAM's first copy of the VM (no RAM_FRESH
// on globalThis yet) forgets the mark and the track written before the VM
// began (cometFresh()), so STACK's and HEAP's comet icons never show what
// was watched before a quit; comet's own first copy forgets them by the
// same rule under its own key (nav.js freshForget), with the rest (the
// panes' picks, comet.joined, what narrows each view, the spaces
// comet-core still records): whichever comes first, the other finds them
// gone or new.
export const COMET_VM = "comet.vm", RAM_FRESH = "ram.comet.fresh";
globalThis[COMET_VM] ??= { at: Date.now() };
// When this window's VM began (COMET_VM's stamp, ms; none: now).
export function vmAt() {
  const v = Number(globalThis[COMET_VM]?.at);
  return Number.isFinite(v) ? v : Date.now();
}
// Whether shared value V ({ at, ... }) was written before the VM began: no
// `at`, or an older one.
export const fromBefore = v => Boolean(v) && typeof v === "object" && !(Number(v.at) >= vmAt());
// A RAM copy starting (main.js init): the first of the VM forgets a mark
// and a track written before it. True when it was the first.
export function cometFresh() {
  if (globalThis[RAM_FRESH]) return false;
  globalThis[RAM_FRESH] = { at: Date.now() };
  if (fromBefore(shared(COMET_MARK))) setShared(COMET_MARK, null);
  if (fromBefore(shared(COMET_TRACK))) setShared(COMET_TRACK, null);
  return true;
}
// ((Comet's part TRACK-2Cb; the lead's call, Dec 16 2026: a close also
// clears what narrows the view, the search, the pick and the kind chips)
// What narrows a space's comet view is kept in its place, shared
// comet.place.<id> (comet's nav.js NARROWS): its pick (sel), search (find),
// kind chips (kinds) and comet count (count). RAM's Clear and Close every
// comet forget them as comet's own closes do (nav.js calmPlace), the rest
// of each place as it was: a view opened after it starts with none.
export const cometPlaceKey = id => `comet.place.${id}`, COMET_NARROWS = Object.freeze(["sel", "find", "kinds", "count"]);
// ((Comet's part FIX-2Cx4, item 2; the lead's call: comet's layout comes back
// as he left it whether he cleared a comet pane by hand or not) Each place
// RAM's Clear and Close every comet calm is stamped (calmed: the time),
// whatever it held: comet drops the narrowing its layout kept for the space
// (comet's nav.js layoutVoid, leftVoid) only from a place so stamped, while
// his own clear in a comet pane leaves a place just as plain, unstamped (a
// view's own write of its place drops the stamp). A place that held nothing
// is stamped too: a pane he had cleared by hand left it plain, and the
// narrowing comet's layout kept came back across the Clear at the next end of
// a comet pane on that space.
export const COMET_CALMED = "calmed";
// ((Comet's part FIX-2Cx5, item 2; the lead's rule: the Clear leaves the
// space plain, its track included) MAKE: a place none was written for (a
// comet view that drew the space without narrowing anything writes none) is
// made, stamped, as the Clear's own space's is: comet's living layout, when
// it never drew the Clear (RAM's next mark in the same turn), tells it by
// that stamp and keeps nothing it drew there; with no place to stamp, the
// layout following the mark back tracked a terminal from before the Clear
// (comet's track2c 38y5).
export function calmPlaces(ids, make = false) {
  const at = Date.now();
  for (const id of new Set(ids)) {
    if (typeof id !== "string" || !id) continue;
    const k = cometPlaceKey(id), p = shared(k);
    if (make && (!p || typeof p !== "object" || Array.isArray(p))) { setShared(k, { sel: null, [COMET_CALMED]: at }); continue; }
    if (!p || typeof p !== "object" || Array.isArray(p)) continue;
    const c = { ...p };
    for (const n of COMET_NARROWS) delete c[n];
    c.sel = null;
    c[COMET_CALMED] = at;
    setShared(k, c);
  }
}
// ((Comet's part FIX-2Cx2; the lead's call) comet's layout keeps, for each
// space it followed the mark away from, what narrowed its view there and the
// track it drew (shared comet.left {at, spaces: {<id>: {narrows, track,
// at}}}: comet's nav.js layoutWent), and puts that track back into
// comet.track when it follows the mark back there. His untrack in RAM ends
// the track everywhere, as the chip's ✕ on a comet copy does (nav.js
// leftUntrack): the kept record's track of space ID goes too, its narrowing
// kept. Before, after comet's own @-list move (which keeps comet.track while
// a comet pane shows the old space), the layout coming back put back a track
// he had stopped in RAM. ((Comet's part FIX-2Cx3, item 1) Whatever terminal
// that kept track names: a comet pane on the space may have tracked another
// since, and matching the terminal he stopped (9e870ff5's TERMINAL) left the
// layout's own, which it then tracked again.) ((Comet's part FIX-2Cx3, item 6;
// REV-FIX-2Cx's Nit 7) comet.left's stamp kept as it was: comet's fresh
// start drops comet.left when it's older than the VM (nav.js freshForget),
// and stamped now by RAM before comet's first copy of a new start, an old
// session's records looked current to it.)
export const COMET_LEFT = "comet.left";
export function leftUntrack(id) {
  const v = shared(COMET_LEFT), all = v && typeof v === "object" && !Array.isArray(v) && v.spaces && typeof v.spaces === "object" && !Array.isArray(v.spaces) ? v.spaces : null, r = all?.[id];
  if (!r || typeof r !== "object" || !r.track) return;
  setShared(COMET_LEFT, { ...v, spaces: { ...all, [id]: { ...r, track: null } } });
}
// ((Comet's part FIX-2Cx3, item 4; REV-FIX-2Cx's issue 4) His Clear in RAM,
// and Close every comet, end every track comet's layout kept in comet.left,
// each record's narrowing kept, as comet's own close of its layout does
// (nav.js leftClosed). comet drops them itself as its layout's copy ends and
// as the living layout follows a cleared mark, but it can't see a Clear the
// living layout never drew: RAM's next move of the mark (to rift, say) made
// before it drew again, and the layout following the mark there tracked a
// terminal from before his Clear (comet's track2c 38rq). Its stamp kept
// (comet's fresh start reads it).
export function leftCleared() {
  const v = shared(COMET_LEFT), all = v && typeof v === "object" && !Array.isArray(v) && v.spaces && typeof v.spaces === "object" && !Array.isArray(v.spaces) ? v.spaces : null;
  if (!all || !Object.values(all).some(r => r && typeof r === "object" && r.track)) return;
  setShared(COMET_LEFT, { ...v, spaces: Object.fromEntries(Object.entries(all).map(([k, r]) => [k, r && typeof r === "object" ? { ...r, track: null } : r])) });
}
// ((Comet's part TRACK-2Cc; the owner: "closing init does not forget the
// last terminal I was monitoring so it opens automatically the last tab I
// was watching on init even after closing and reopening it", Init being
// comet's Whole Mac) The terminals Init records are comet-core's (track
// --space mac, kept in its track.json), so closing Init's space left them
// and Init opened again recorded the last one at once. RAM's closes of Init
// (Close every comet, its Clear of the mark on Init, the mark moved off Init
// while no docked pane shows it) have comet-core stop recording each of
// them, as comet's own closes do (nav.js macForget): Init's list asked
// (track --space mac), each one on it turned off (track --space mac
// --terminal T off: comet-core has no "all off"). RUN is cometCore(). The
// terminals it listed, or null when it listed none (no comet-core, its
// engine not running, one without Init): nothing to stop, nothing said.
// ((Comet's part TRACK-2Cf) Never asked for an Init watched all the time:
// it keeps its terminals through every close, main.js initAlways().)
export async function initForget(run = cometCore) {
  let got = null;
  try { got = await run(["track", "--space", COMET_INIT]); } catch (_) { return null; }
  const list = Array.isArray(got?.terminals) ? got.terminals : null;
  for (const t of list ?? []) {
    try { await run(["track", "--space", COMET_INIT, "--terminal", t, "off"]); } catch (_) { /* the next one */ }
  }
  return list;
}
// A docked pane's token: new each time (comet's contract), never one another docker made.
let docks = 0;
export const dockToken = () => `ram-${Date.now().toString(36)}-${(++docks).toString(36)}`;

// comet-core's answer to ARGS (open, open --space ID, close --space ID: each
// answers {"comet":1,"kind":"open","spaces":[{"id","name","since","unseen"}]},
// every open space after the change; always: {"comet":1,"kind":"always",
// "spaces":[ID, ...]}): { spaces (as openSpaces() keeps them), since (each
// one's opening time, by id) }, { always (a Set of the ids) }, { execs (an
// execs answer as execsOf() keeps it) }, { terminals (track's: the ones
// Init records, comet's part TRACK-2Cc) }, {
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
  // ((Comet's part TRACK-2Cc) track --space mac [--terminal T on|off]: Init's
  // terminals after the change, {"comet":1,"kind":"track","space":"mac",
  // "terminals":[T, ...]}: { terminals }.)
  if (out?.comet === 1 && out.kind === "track" && Array.isArray(out.terminals))
    return { terminals: out.terminals.filter(t => typeof t === "string" && t) };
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

// ---------------------------------------------------------------- the popup: the list and the menu

// The menu's rows (P: its props: MARK, the marked space { id, name,
// gone } or null): { id (what a pick does: show, dock, unmark, closeall;
// head: the mark's name, never picked), space, label, key (as the menu
// writes it), keys (what picks it), off (can't be
// picked now), head, line (a parting line above it), tip (all its words, for
// the hint bar) }. The head, then Show (the comet layout), Dock (beside the
// terminal you're in; P.DOCK says where it docks now: dockWords()), Clear
// the mark (nothing to clear without one), then ((comet's part ALERT-2C) no
// rows for the spaces with alerts not yet seen, no red dots), after a
// parting line, Close every comet (the
// owner's "Will come in handy when CPU or mem goes too high"; main.js
// cometCloseAll()), off while nothing of comet's is open (P.EVERY: { panes,
// the comet panes it closes (DOCK-2C: every one, showing a space or not, but
// one alone in its space's only tab); spaces, those comet-core records that it stops
// recording; always, those watched all the time, which stay; mark, track:
// whether a space is marked, a terminal tracked }, as main.js cometEvery()
// counts them; none: nothing open).
const said = s => `${s.name}${s.gone ? ", no longer in Herdr" : ""}`;
// ((Comet's part TRACK-2Cf; the lead's call on TRACK-2Cc's choice 1) Where a
// close spares comet's Init, watched all the time (P.EVERY.INIT, main.js
// cometEvery()): it goes on recording the terminals dropped on it, said as
// comet says it (nav.js MAC_KEPT). ((Comet's part TRACK-2Ch, REV-TRACK-2Cc's
// Medium) With the one thing that stops it: comet's pin, by its menu path.
// Settings › Monitor lists Herdr's spaces alone (settings.js), and Init isn't
// one.) ((Comet's part FIX-2Ce, item 7; REV-TRACK-2Ci's issue 1) The route
// first, right after "Init is watched all the time", and each tip puts these
// words right after its own first words: the hint bar cuts a tip from its end
// (truncate()), and by RAM's own measure (0.6 em at 13.75 px) the route that
// ended the words was cut below ~1,900 px, all of it at 1,512. The rest
// shorter, after them.)
const INIT_KEPT = `${COMET_INIT_NAME} is watched all the time (comet's \u2026 \u203a Watched all the time on ${COMET_INIT_NAME} stops that)`;
export function cometItems(p) {
  const m = p?.mark && typeof p.mark.id === "string" ? p.mark : null, initKept = m?.id === COMET_INIT && p?.every?.init === true;
  return [
    { id: "head", space: m?.id ?? null, label: m ? `${m.name}${m.gone ? " (no longer in Herdr)" : ""}` : "No space marked",
      off: true, head: true, key: "", keys: [], tip: m ? `Comet shows ${said(m)}, the space marked` : "No space is marked: comet shows the plain grid" },
    { id: "show", space: m?.id ?? null, label: "Show", key: "", keys: [],
      tip: m ? `Show comet's layout: ${m.name}, as you left it` : "Show comet's layout: the plain grid, no space marked" },
    { id: "dock", space: m?.id ?? null, key: "", keys: [], ...dockWords(p?.dock) },
    { id: "unmark", space: m?.id ?? null, label: "Clear the mark", key: "", keys: [], off: !m,
      tip: initKept ? `Clear the mark \u00b7 ${INIT_KEPT}: it goes on recording its terminals; comet shows the plain grid, and the panes showing ${COMET_INIT_NAME} stay, showing nothing`
        : m ? `Clear the mark: comet stops watching ${m.name} (unless it's watched all the time) and shows the plain grid; the panes showing it stay, showing nothing` : "No space is marked" },
    everyItem(p?.every),
  ];
}
// (Comet's part DOCK-2C2, the review of DOCK-2C's finding 4) The Dock
// item's label and tip by where it docks now (D: P.DOCK, main.js
// cometDockPlace(): { kind, name, shows }): beside the terminal you're in; a
// comet already in that tab or, with no pane focused, in the space shown
// (it gets the keyboard; DOCK-2C3, the review of DOCK-2C2's issue 6: "Go to
// this tab's comet", the label saying what the click does); a new tab in
// the space shown; a new space.
//   (Comet's part CAP-2C) With a comet pane elsewhere (D.MOVES: where, as
// "space › tab"), Dock moves comet (COMET_PANE_CAP): the label says the
// move, the tip that the old pane closes. ((CAP-2Cb) D.EMPTIES: one alone in
// its space's only tab, which stays, showing nothing.)
// ((Comet's part CAP-2Cc, REV-CAP-2C's issue 3) The end of a move's words, for Dock's tip, the compass and the icon's drag
// hint (D: where Dock goes now, main.js cometDockWords(), with MOVES and EMPTIES; "there" moves nothing): the comet pane
// that closes, the one that stays showing nothing; "" when none.)
export function moveTail(d) {
  const one = "comet keeps one pane for now";
  const shut = typeof d?.moves === "string" && d.moves ? d.moves : "", kept = typeof d?.empties === "string" && d.empties ? d.empties : "";
  return d?.kind === "there" || !(shut || kept) ? ""
    : shut && kept ? `; the comet pane in ${shut} closes, the one in ${kept} stays, showing nothing (alone in its space): ${one}`
    : shut ? `; the comet pane in ${shut} closes (${one})` : `; the comet pane in ${kept} stays, showing nothing: it's alone in its space (${one})`;
}
function dockWords(d) {
  const empty = "it shows no space until you pick one at its top", moves = moveTail(d);
  if (moves && d?.kind === "tab") return { label: "Move comet to a new tab", tip: `No pane is focused: move comet to a new tab in ${d.name}, as a pane: ${empty}${moves}` };
  if (moves && d?.kind === "space") return { label: "Move comet to a new space", tip: `Herdr has no space: move comet to a new space, beside its terminal: ${empty}${moves}` };
  if (moves) return { label: "Move comet here", tip: `Move comet beside the terminal you're in, as a pane: ${empty}${moves}` };
  if (d?.kind === "tab") return { label: "Dock in a new tab", tip: `No pane is focused: dock comet in a new tab in ${d.name}, as a pane: ${empty}` };
  if (d?.kind === "space") return { label: "Dock in a new space", tip: `Herdr has no space: dock comet in a new space, beside its terminal: ${empty}` };
  if (d?.kind === "there") return { label: d.name ? `Go to ${d.name}'s comet` : "Go to this tab's comet",
    tip: `${d.name ? `${d.name} has` : "This tab has"} a comet already, showing ${d.shows ?? "no space"} (one comet a tab): Dock gives it the keyboard` };
  return { label: "Dock beside the terminal", tip: `Dock comet beside the terminal you're in, as a pane: ${empty} (Herdr's pane dots then move it within its tab)` };
}
// N things, as the tip counts them: "1 pane", "3 spaces".
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
// The last item (cometItems()): Close every comet, its tip what it does now (E: P.EVERY).
function everyItem(e) {
  const n = k => Number.isInteger(e?.[k]) && e[k] > 0 ? e[k] : 0, panes = n("panes"), recorded = n("spaces"), stay = n("always");
  const what = [panes ? `${count(panes, "pane")} close${panes === 1 ? "s" : ""}` : "",
    e?.mark || e?.track ? `the ${e?.mark && e?.track ? "mark and the tracking" : e?.mark ? "mark" : "tracking"} clear${e?.mark && e?.track ? "" : "s"}` : "",
    recorded ? `comet-core stops recording ${count(recorded, "space")}` : ""].filter(Boolean);
  // ((Comet's part FIX-2Ce, item 7) Init's words (INIT_KEPT) right after the tip's first words, the rest after them.)
  const kept = stay ? ` \u00b7 ${count(stay, "space")} watched all the time stay${stay === 1 ? "s" : ""} (Settings \u203a Monitor)` : "",
    init = e?.init === true ? ` \u00b7 ${INIT_KEPT}` : "";
  return { id: "closeall", space: null, label: "Close every comet", key: "", keys: [], line: true, off: !what.length,
    tip: what.length ? (init ? `Close every comet${init} \u00b7 ${what.join(", ")}${kept}` : `Close every comet: ${what.join(", ")}${kept}`) : `Nothing of comet's is open${init}${kept}` };
}
// The popup's size: rows 31 px, a parting line 9, its padding 5 a side (as
// Files' menu: files.js menuHeight()); as wide as its longest row (ui.js
// menuWidth()'s measure), at least LEAST.
export const COMET_ROW = 31;
export const cometMenuHeight = items => 10 + items.length * COMET_ROW + items.filter((x, i) => i > 0 && x.line).length * 9;
export function cometMenuWidth(items, least = 220) {
  const w = (text, size) => Math.ceil([...String(text ?? "")].length * size * 0.6);
  const row = it => 14 + 9 + w(it.label, 12.8);
  return Math.max(least, Math.min(560, 2 + 2 * 5 + 2 * 8 + Math.max(0, ...items.map(row)) + 8));
}

// Opened by the strip's copy: MARK and EVERY as cometItems() takes them,
// PLACE as ui.js menuAt() worked it out ({ height, at, props }: AT where it
// opens, window px; a height that never covers the hint bar, the props
// saying it scrolls when it's taller than that), or null (as tall as it is;
// Herdr keeps a popup inside the window).
export function openCometMenu(mark, place = null, every = null, dock = null) {
  const items = cometItems({ mark, every, dock });
  openOverlay({ mod: "ram", kind: "popup", width: cometMenuWidth(items), height: place?.height ?? cometMenuHeight(items),
    ...(place?.at ? { at: place.at } : {}), props: { role: "comet-menu", mark, every, dock, ...(place?.props ?? {}) } });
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
  close() {
    shareMenuHint(null);
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.scroll?.release?.(); } catch (_) { /* gone */ }
  }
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
          .child(div().flex_1().min_w(0).truncate().child(it.label)))));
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
// ((Comet's part CAP-2Cc, REV-CAP-2C's issue 3) DOCK, with a comet pane elsewhere (main.js cometCompass()): the words say
// the move, ending as Dock's tip does (moveTail()).)
export function compassWords(side, one, dock = null) {
  const many = one ? "" : " \u00b7 This tab has several panes: only the arrow lights (Herdr tells mods no pane's place)";
  const tail = moveTail(dock), verb = tail ? "move" : "dock";
  if (!compassSide(side)) return `${tail ? "Moving" : "Docking"} comet: point at a side of the terminal you're on, click to ${verb} it there${tail} \u00b7 Esc or a click outside: nothing${many}`;
  return `Click: ${verb} comet ${COMPASS_WHERE[side]} the terminal you're on${tail}${many}`;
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
  close() {
    shareMenuHint(null);
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.scroll?.release?.(); } catch (_) { /* gone */ }
  }
  render() {
    const t = theme(), p = props() ?? {}, one = p.one === true, mid = COMPASS_D / 2, a = COMPASS_ARROW;
    const area = compassArea(p.area), m = area ? compassMid(p.mid, area) : { x: mid, y: mid };
    const half = area && compassSide(this.lit) ? compassHalf(this.lit, area) : null;
    shareMenuHint({ tip: compassWords(this.lit, one, p.dock ?? null), key: "" });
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
