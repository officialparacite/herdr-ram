// Branch and git counts per space, ported from the Traveler layout's spaces mod
// (traveler-spaces). Runs `git status` in every folder a space has a terminal
// in, on that space's machine. It looks again when a new folder appears, when a
// command or an agent's turn ends there, when a local repo's files change
// (watchFolder on its work tree, so a file an editor saves is seen within a
// moment, and on its git folder: watch()), and every minute as a fallback
// while the window is active.
// Each changed file also gets its added/removed line counts (git diff --numstat),
// for the main stick's tree and its changes view. GIT's dialog (gitinit.js) asks
// every copy to look again at a folder it made a repo (shared GIT_AGAIN).
// RAM's copies (the strip, the side column, the sticks) each keep their own
// Git, and share what they find out (Common): one look per place, one
// question to git per batch, whichever copy gets there first.
import { machines, exec, watchFolder, appHome, notify, readTextFile } from "herdr";
import { window, shared, once, framePanes } from "./ui.js";

export const GIT_AGAIN = "ram.git.again";
// How often a folder shown that isn't a repository is looked at for a git
// folder (lookForGit()), while the window is active: Rift's folders (the SP
// view), the BP view's GIT line.
export const PLAIN_MS = 2000;

const FALLBACK = 60000;
// The minute's fallback looks at every place due within this much of it in
// one go (one read of the spaces a round, not one a place).
const ROUND = 10000;
// A look another copy has on its way is waited for, looked at again this
// often, and given up on after LOOK_MAX (its copy closed, or git hangs).
const DEFER_MS = 40, LOOK_MAX = 30000;
// A batch whose paths git is asked about (changed()): its copy's tick comes
// this long after it, so git's answer is in by then (an ask takes a few
// ms; the old 250 ms tick came 125 ms after on average).
const WAIT_MS = 120;
// A copy that doesn't poll takes the looks of the one that does this long
// after one lands, at most (takeAt()): as the timer that ran every 250 ms
// took them.
const TAKE_MS = 250;
// The order things happen in, across every copy (they share this module):
// each draw's place in it (saw()) and each look's (check()). A look begun
// after the draw that showed a change has a higher number: Date.now()'s
// whole ms can't tell a look begun just before a draw from one just after.
let ORDER = 0;
const order = () => ++ORDER;
// Since when a place needs a look: { at (ms), seq (ORDER; 0: any) }; a look
// begun at or after AT, and after SEQ, will do. (A number: AT alone.)
const sinceOf = (s) => typeof s === "number" ? { at: s, seq: 0 } : s ?? { at: Infinity, seq: 0 };
const later = (a, b) => !a ? b : !b ? a : { at: Math.max(a.at, b.at), seq: Math.max(a.seq, b.seq) };
const covers = (x, s) => x.at >= s.at && (!s.seq || (x.seq ?? 0) > s.seq);
// What asks git learned of single paths, kept per work tree: the oldest go
// first past this many (a name made new each time, as a temp file's, once
// filled the list for good).
const LEARNED = 2000;
// A question to git on its way longer than this is given up on (its copy
// closed): its paths are asked again.
const ASK_MAX = 10000;
// A learn (ls-files) begins this long after the first copy asks for it, so
// every copy's request for the same batch (they come within milliseconds)
// is before it, and one run answers them all; less than a batch (Herdr's
// 150 ms), so the next batch already meets the new rules.
const LEARN_WAIT = 50;
// Herdr's own files being written (write-then-rename): `<file>.tmp.<pid>.<n>`
// (its settings, shared.json, layouts' state: persist.rs, storage.rs),
// `.herdr-app-write-<n>` (a mod's writeTextFile: mod_files.rs) and WSL's
// `.herdr-app-write.XXXXXX`, `.herdr-app-original.XXXXXX`. In Herdr's own
// home they're never anything to look at: the file itself comes in the
// same batch or the next, under its own name.
const HERDR_TEMP = /^(?:.+\.tmp\.\d+\.\d+|\.herdr-app-write-\d+|\.herdr-app-(?:write|original)\.[A-Za-z0-9]{6,})$/;
// A local repo whose work tree can't be watched (Linux refuses trees of
// over 4096 folders): looked at this often instead, while the window is
// active, by the copy that owns the polling (polls: the side column's; the
// others keep to the fallback, and to its git folder, watched anyway), and
// the watch is tried again every RETRY (the tree may have shrunk, a folder
// ignored since). A watch that hasn't been refused WATCH_OK after it started
// works: the polling stops.
const POLL = 2000, RETRY = 60000, WATCH_OK = 5000;
// Changed files kept per repo (the changes view lists them all).
const FILES = 500;
// What the watches saw, kept per repo for Rift (log()): this many batches.
const LOG = 200;
// Reads write nothing under .git (no index refresh or lock, no fsmonitor cookie):
// the folder watch would see it, and every refresh would start the next one.
// core.fsmonitor is pinned empty, not false: gits 2.16 to 2.35 read it as a
// hook's path, so "false" ran a program named false on every read (one or
// two more processes each); empty runs nothing there, and from 2.36 it's false.
export const READ = ["--no-optional-locks", "-c", "core.fsmonitor=", "-c", "diff.autoRefreshIndex=false"];
// The oldest git RAM's own reads of a repository work with: READ's
// --no-optional-locks came in 2.15 (before it every read is refused), and
// until 2.16.3 and 2.17.0 `git status --porcelain=v2` wrote a file moved
// and added with -N as its old name alone (rift's line is the same). Below
// it, a machine's git is said once, in plain words (Common.gitAge()).
export const GIT_LEAST = [2, 17];
// Which of the paths after it ($@) git ignores, NUL-separated both ways:
// check-ignore takes -z only with --stdin (given as arguments, git refuses
// -z: "fatal: -z only makes sense with --stdin", exit 128), and Herdr's exec
// gives a program no stdin, so sh hands git the paths, a NUL after each.
const IGNORED_SH = `printf "%s\\0" "$@" | exec git ${READ.join(" ")} check-ignore -z --stdin`;
// What git says of a folder that isn't in a repository for good (until a
// .git there or above changes): none found ("not a git repository (or any
// of the parent directories)", "... (or any parent up to mount point)"),
// or its .git file names a git folder that isn't one (a worktree whose
// repository was deleted): "gitfile does not point to a valid repository:
// <its .git>" from git 2.56 on, the path absolute, "not a git repository:
// <that git folder>" before (Apple's 2.54: "not a git repository: (null)").
// (2.56's words with a relative path are a broken submodule's, met by
// git status in its repository, which is one: unsure.) Anything else git
// refuses with (another user's repository, a .git it can't read) leaves it
// unsure (check(): looked at again by the clock).
const NOT_A_REPO = /not a git repository|gitfile does not point to a valid repository: \//i;
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// Whether PATH is DIR or under it. On macOS one folder has two spellings
// (/var and /private/var): a watch may answer with either.
const bare = (p) => String(p).replace(/^\/private(?=\/(?:var|tmp|etc)\/)/, "");
const under = (path, dir) => { const p = bare(path), d = bare(dir).replace(/(.)\/+$/, "$1"); return p === d || p.startsWith(d === "/" ? "/" : d + "/"); };
const inside = (path, dir) => under(path, dir) ? bare(path).slice(bare(dir).replace(/(.)\/+$/, "$1").length).replace(/^\//, "") : null;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// REL (a path git printed relative to the folder it ran in) as an absolute
// one, from DIR (that folder); REL itself when it's absolute.
function absolute(dir, rel) {
  if (rel.startsWith("/")) return rel;
  const out = [];
  for (const part of `${dir}/${rel}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop(); else out.push(part);
  }
  return `/${out.join("/")}`;
}
// Whether git VERSION ("2.16.6") is older than LEAST ([2, 17]).
const older = (version, least) => {
  const [a, b] = String(version).split(".").map(Number);
  return a < least[0] || (a === least[0] && b < least[1]);
};
// What reading PATH found (lookForGit()): { text } (null: no such file), or
// { said }: what Herdr said instead ("Not a regular file": a folder).
async function readSaid(path) {
  try { return { text: await readTextFile(path) }; }
  catch (e) { const said = String(e?.message ?? e); return /no such file|not found|ENOENT/i.test(said) ? { text: null } : { said }; }
}

// Where a space is now: its first terminal's live folder (the first of its
// tabs with a terminal in a folder, that tab's first one), else where it was
// made. Herdr names a space nobody named after this folder's repo, else the
// folder, so this is the repo a space is named after: its GIT and LANG, and
// what ^b g and ^b / open on. BYTAB: PS by tab (panesByTab()), for a caller
// that asks for every space.
export function place(s, ps, byTab = panesByTab(ps)) {
  for (const t of s.tabs ?? []) {
    const p = (byTab.get(t.id) ?? []).find((x) => x.cwd);
    if (p) return p.cwd;
  }
  return s.folder;
}
// PS by tab, each tab's in their order: once a render for that render's panes
// (ui.js once(): every stick, stack row and Rift asks, for each space), else
// worked out for the call.
function panesByTab(ps) {
  const group = () => {
    const by = new Map();
    for (const p of ps) {
      const list = by.get(p.tab);
      if (list) list.push(p); else by.set(p.tab, [p]);
    }
    return by;
  };
  return ps === framePanes() ? once("panesByTab", group) : group();
}
// Every folder a space has a terminal in (DIRS: its terminals' folders, in
// the order Herdr lists their panes; saw() finds every space's in one pass
// over the panes): its tabs are often different projects. (HERE, KEY: the
// folder the space is named after, place(), and its key, where()'s.)
function keysOf(s, dirs, here = undefined, key = null) {
  const list = dirs?.size ? [...dirs] : s.folder ? [s.folder] : [];
  return list.map((d) => d === here && key !== null ? key : where(s, d));
}
// A place's key: the space's machine and a folder of it (place(): the one it's named after).
const where = (s, d) => JSON.stringify([s.machine ?? null, d]);

// One `git status --porcelain=v2` entry as { xy, state, status, path, fresh }:
// xy is one letter, the working tree's change if there is one, else the
// index's ("?" new, "U" conflict); state is both columns as git prints them,
// the index's then the work tree's ("M." staged, ".M" not, "MM" partly, "??"
// new), so a stage or an unstage elsewhere (a shell, lazygit) reads as a
// change; status is the Changes panel's letter (A for new files).
// Paths with odd characters stay quoted, as git prints them.
function changed(line) {
  const f = line.split(" ");
  if (line.startsWith("? ")) return { xy: "?", state: "??", status: "A", fresh: true, path: line.slice(2) };
  const xy = f[1] ?? "..";
  if (line.startsWith("u ")) return { xy: "U", state: xy, status: "U", path: f.slice(10).join(" ") };
  const pick = xy[1] !== "." ? xy[1] : xy[0];
  const letter = pick === "." ? "M" : pick;
  const status = xy.includes("D") ? "D" : xy.includes("A") ? "A" : "M";
  if (line.startsWith("2 ")) return { xy: "R", state: xy, status, path: f.slice(9).join(" ").split("\t")[0] };
  return { xy: letter, state: xy, status, path: f.slice(8).join(" ") };
}

// `git diff --numstat -z` output as path -> { add, del, binary }.
function numstat(text, into = {}) {
  for (const entry of text.split("\0")) {
    const [a, d, ...parts] = entry.split("\t");
    if (!parts.length) continue;
    const path = parts.join("\t"), old = into[path] ?? { add: 0, del: 0, binary: false };
    into[path] = { add: old.add + (Number(a) || 0), del: old.del + (Number(d) || 0), binary: a === "-" };
  }
  return into;
}

// What git ignores in one work tree, as every copy of RAM learns it: the
// folders (each "a/b/") and files `ls-files` lists, and what asks about
// single paths since said (path -> ignored), at most LEARNED of those.
class Ignores {
  constructor() {
    this.dirs = new Set();
    this.files = new Set();
    this.answers = new Map();
    this.gen = 0;          // the rules learned anew this many times (an answer from before is dropped)
    this.flight = null;    // the question to git on its way: { rels, at, by, gen }
    this.queue = new Set(); // paths for the next question
    this.learning = null;  // the learn asked for: { at (null: not begun yet), by, again }
    this.learnedAt = 0;
  }
  // Whether git ignores REL (from the top): itself, or a folder it's in.
  ignored(rel) {
    if (this.files.has(rel)) return true;
    for (let i = rel.indexOf("/"); ; i = rel.indexOf("/", i + 1)) {
      const part = i < 0 ? rel : rel.slice(0, i);
      // (An ignored path may be a folder: what's under it is ignored too.)
      if (this.dirs.has(`${part}/`) || this.answers.get(part) === true) return true;
      if (i < 0) return false;
    }
  }
  // Whether git said it doesn't ignore REL.
  known(rel) { return this.answers.get(rel) === false; }
  // Whether REL is in a question on its way, or waiting for the next.
  asking(rel) { return Boolean(this.flight?.rels.has(rel)) || this.queue.has(rel); }
  answer(rel, ignored) {
    this.answers.delete(rel);
    this.answers.set(rel, ignored);
    while (this.answers.size > LEARNED) this.answers.delete(this.answers.keys().next().value);
  }
}

// What every copy of RAM shares about the repos. Herdr evaluates a mod's
// code once and its copies share its module scope, so the strip, the side
// column and the sticks (each with its own Git, each handed every batch of
// the same repos' watches) find out each thing once: what git ignores in a
// work tree (one copy asks git about a batch's new paths, the others take
// its answer) and each place's git (one copy looks, the others take what
// it found). Only data is shared, never a promise a copy waits on for
// another (Herdr runs a promise's continuation in the scope that settled
// it). And not as shared state: setShared writes shared.json, a file in
// Herdr's own home, a watched repo too (each write another batch).
export class Common {
  constructor() {
    this.trees = new Map();   // a work tree -> Ignores
    this.looks = new Map();   // a place -> its latest look: { info (null: not a repo), unsure, at (when it began), by (the Git), n }
    this.flying = new Map();  // a place -> a look on its way: { at, by }
    this.n = 0;               // looks published (a copy that saw fewer takes the new ones)
    this.holders = new Map(); // a copy (its Git) -> the work trees it watches (hold())
    this.gits = new Map();    // a machine ("" this computer) -> its git, once its reads said it may be old (gitAge())
    this.pollers = new Set(); // the copies that poll a work tree that can't be watched (Git's polls: the side column's), until they close
  }
  // Whether a copy other than BY polls place K: one that polls, not idle,
  // with K in view (it looks at K every POLL while K's work tree can't be
  // watched and the window is active: Git.due()).
  polled(k, by) {
    for (const p of this.pollers) if (p !== by && !p.idling && p.keys.has(k)) return true;
    return false;
  }
  // What MACHINE's git is, asked when what its reads say of it changes
  // (SIG): "refused" (READ's --no-optional-locks: before 2.15), "old"
  // (rev-parse printed --path-format=absolute back: before 2.31), "new"
  // (neither: 2.31 or newer, so nothing to say). Below GIT_LEAST it's said
  // once per machine, in plain words, while that git stays; whatever it is,
  // git is asked its version only when SIG changes (a newer git there, put
  // in meanwhile, reads otherwise).
  gitAge(machine, sig, cx) {
    const k = machine ?? "", was = this.gits.get(k);
    if (sig === "new") { if (was) this.gits.delete(k); return; }
    if (was?.sig === sig) return;
    const g = { sig, version: null, old: sig === "refused", told: was?.told ?? null };
    this.gits.set(k, g);
    cx.spawn(async () => {
      let r = null;
      try { r = await exec("git", ["--version"], { on: machine ?? null }); } catch { r = null; }
      if (this.gits.get(k) !== g) return;
      const v = /git version (\d+\.\d+(?:\.\d+)?)/.exec(r?.stdout ?? "")?.[1] ?? null;
      g.version = v;
      if (v) g.old = older(v, GIT_LEAST);
      if (!g.old || g.told === (v ?? "")) return;
      g.told = v ?? "";
      notify({ title: `${machine ?? "This computer"}'s git is too old for CATALYST`, body: `${this.gitWords(machine)}. Install a newer git there, or put one ahead of it on PATH.`,
        level: "warning" });
    });
  }
  // MACHINE's git, when it's too old for RAM's reads (gitAge()), else null.
  tooOld(machine) {
    const g = this.gits.get(machine ?? "");
    return g?.old ? g : null;
  }
  // What's said of a git too old, in plain words.
  gitWords(machine) {
    const g = this.gits.get(machine ?? ""), who = machine ?? "This computer", least = GIT_LEAST.join(".");
    return g?.version ? `${who} has git ${g.version}; CATALYST needs git ${least} or newer` : `${who} has a git older than 2.15; CATALYST needs git ${least} or newer`;
  }
  // The work trees copy BY watches now (HELD; none once it's idle or
  // closed). What's known of one no copy watches any more is forgotten, as
  // each copy forgot its own when its places left the repo.
  hold(by, held) {
    const was = this.holders.get(by);
    if (by.closed) this.holders.delete(by); else this.holders.set(by, held);
    if (was && was.size === held.size && [...was].every((top) => held.has(top))) return;
    const need = new Set();
    for (const tops of this.holders.values()) for (const top of tops) need.add(top);
    for (const top of [...this.trees.keys()]) if (!need.has(top)) this.trees.delete(top);
  }
  // BY began watching work tree TOP.
  keep(by, top) {
    const held = this.holders.get(by) ?? new Set();
    held.add(top);
    this.holders.set(by, held);
  }
  // Whether a copy other than BY watches work tree TOP now (one that's
  // idle or closed holds none: hold()).
  heldElsewhere(by, top) {
    for (const [b, tops] of this.holders) if (b !== by && !b.closed && tops.has(top)) return true;
    return false;
  }
  tree(top) {
    let t = this.trees.get(top);
    if (!t) this.trees.set(top, t = new Ignores());
    return t;
  }
  // Whether work on its way (a question, a learn, a look) still counts: its
  // copy hasn't closed, and it isn't older than MAX.
  live(x, max) { return Boolean(x) && !x.by.closed && (x.at === null || Date.now() - x.at < max); }
  // Ask git which of RELS (paths of TOP's work tree) it ignores, unless
  // known or asked already: now, by BY's copy (CX), unless a question is on
  // its way: then with the next, asked as that one lands. Every copy learns
  // the answer; what each does with its batch is its own (Git.settle()).
  ask(top, rels, cx, by) {
    const t = this.tree(top);
    this.revive(t);
    for (const rel of rels) if (!t.ignored(rel) && !t.answers.has(rel) && !t.asking(rel)) t.queue.add(rel);
    if (t.queue.size && !t.flight) this.fly(top, t, cx, by);
  }
  // A question whose copy closed (or that took too long): its paths go
  // back in the queue, for the next one.
  revive(t) {
    if (!t.flight || this.live(t.flight, ASK_MAX)) return;
    for (const rel of t.flight.rels) if (!t.answers.has(rel)) t.queue.add(rel);
    t.flight = null;
  }
  fly(top, t, cx, by) {
    const rels = [...t.queue];
    t.queue.clear();
    const flight = { rels: new Set(rels), at: Date.now(), by, gen: t.gen };
    t.flight = flight;
    cx.spawn(async (cx) => {
      // 0: some of them are ignored (listed), 1: none; anything else, git
      // couldn't say: nothing is learned (each counts, Git.settle()).
      let r = null;
      try { r = await exec("sh", ["-c", IGNORED_SH, "sh", ...rels], { cwd: top, on: null }); } catch { r = null; }
      const ignored = r?.code === 0 ? new Set(r.stdout.split("\0").filter(Boolean)) : r?.code === 1 ? new Set() : null;
      // (Asked under rules learned anew since: not learned.)
      if (ignored && flight.gen === t.gen) for (const rel of rels) t.answer(rel, ignored.has(rel));
      if (t.flight !== flight) return;
      t.flight = null;
      if (t.queue.size && this.trees.get(top) === t) this.fly(top, t, cx, by);
    });
  }
  // What git ignores in TOP's work tree, learned anew (its rules changed:
  // a .gitignore; or a watch of it begins: FRESH, unless learned in the
  // last few seconds). Once for a burst: it begins LEARN_WAIT after the
  // first ask, and a request while it runs has it run once more after.
  learn(top, cx, by, fresh = false) {
    const t = this.tree(top), l = t.learning;
    if (fresh && (this.live(l, LOOK_MAX) || Date.now() - t.learnedAt < 5000)) return;
    if (this.live(l, LOOK_MAX)) { if (l.at !== null) l.again = true; return; }
    const ask = { at: null, by, again: false };
    t.learning = ask;
    cx.timer.after(LEARN_WAIT, (cx) => this.study(top, t, ask, cx));
  }
  study(top, t, ask, cx) {
    // (Forgotten meanwhile: no copy watches it any more.)
    if (this.trees.get(top) !== t || t.learning !== ask || ask.at !== null) return;
    ask.at = Date.now();
    cx.spawn(async (cx) => {
      let r = null;
      try { r = await exec("git", [...READ, "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"], { cwd: top, on: null }); }
      catch { r = null; /* none known: every change counts */ }
      if (t.learning !== ask) return;
      t.learning = null;
      if (r?.code === 0) {
        const all = r.stdout.split("\0").filter(Boolean);
        t.dirs = new Set(all.filter((x) => x.endsWith("/")));
        t.files = new Set(all.filter((x) => !x.endsWith("/")));
        // What was learned of single paths goes with the old rules.
        t.answers.clear();
        t.gen++;
        t.learnedAt = ask.at;
      }
      if (ask.again && this.trees.get(top) === t) this.learn(top, cx, ask.by);
    });
  }
  // Work left by a copy that closed (or that took too long): done by CX's copy.
  pump(cx, by) {
    for (const [top, t] of this.trees) {
      this.revive(t);
      if (t.queue.size && !t.flight) this.fly(top, t, cx, by);
      if (t.learning && !this.live(t.learning, LOOK_MAX)) { t.learning = null; this.learn(top, cx, by); }
    }
  }
  publish(key, info, unsure, at, by, seq = order()) {
    this.looks.set(key, { info, unsure, at, by, seq, n: ++this.n });
  }
}
// The one every copy of RAM shares (main.js gives it to each copy's Git).
export const COMMON = new Common();

export class Git {
  // POLLS: this copy looks at a repo whose work tree can't be watched every
  // POLL (one copy does; the others wait for the fallback). COMMON: what it
  // shares with the other copies (its own when made alone). WAKE(cx, ms):
  // its copy's tick, asked for MS from now (a batch came: main.js).
  constructor({ polls = true, common = new Common(), wake = null } = {}) {
    this.polls = polls;
    this.common = common;
    if (polls) common.pollers.add(this);
    this.wake = wake;
    this.git = {}; // where() -> { name, branch, ahead, behind, dirty, upstream, top, repo }, null: not a repo
    this.checked = {};
    this.unsure = new Set();
    this.pending = new Map();   // places to look at -> since when they need it (a look begun after that does)
    this.looking = new Set();   // places in the look under way
    this.deferred = new Map();  // places another copy is looking at -> since when they need it
    this.herdr = new Map();     // places Herdr's changes need looked at (saw()) -> since when
    this.busy = {};
    this.ready = {};
    this.at = {};
    this.watches = new Map();   // a folder watched -> { repo, top, w (its watchFolder) }
    this.marked = new Map();    // places a watch said changed -> when, for the next tick to look at
    this.waits = new Map();     // repo -> { top, rels }: a batch's paths git is being asked about (settle())
    this.stamp = {};            // repo -> how many times its files changed (Rift reads its diffs again)
    this.unwatchable = new Map(); // work trees a watch was refused for -> when: polled instead, tried again after RETRY
    this.resume = new Set();    // repos whose watches were let go (idle(), prune()): watched again when a place needs them
    this.keys = new Set();      // the places the spaces have now
    this.refreshing = false;
    // When its tick last read the spaces (0: never), and the next time a
    // look falls due by the clock (the fallback, a poll), as of then.
    this.ticked = 0;
    this.nextDue = Infinity;
    // When it last saw the spaces (saw(): a draw, or its tick), for kept().
    this.sawAt = 0;
    this.seen = 0;              // the looks published (Common) it has taken in
    this.closed = false;
    // What each repo's watches saw, batch by batch, for Rift to read again
    // only what changed (log(), since()): repo -> { items: [{ n, at, all,
    // head, paths }] }; N numbers every batch of every repo, so a number
    // Rift kept never names another batch.
    this.log = {};
    this.logN = 0;
  }

  // Whether a tick could find anything to do without the spaces having
  // changed (a copy reads them again after it draws: Herdr draws a copy
  // again when what it read changed): never ticked, Herdr's changes a draw
  // saw, a batch came, paths wait for git's answer, a look waits on another
  // copy's, or one falls due by the clock. (Looks other copies published
  // are taken without reading Herdr: take(). Idle, it waits to be drawn
  // again: shown.)
  wants(now = Date.now()) {
    if (this.idling) return false;
    return !this.ticked || this.herdr.size > 0 || this.marked.size > 0 || this.waits.size > 0 || this.deferred.size > 0 || now >= this.nextDue;
  }

  // A tick. SP and PS: the spaces and panes it read itself (the copy wasn't
  // drawn since its last tick: what Herdr changed meanwhile is seen now,
  // saw()); none when its draws saw them.
  tick(sp, ps, cx) {
    const now = Date.now();
    this.ticked = now;
    this.idling = false;
    if (sp) this.saw(sp, ps ?? []);
    this.settle();
    this.take(cx);
    const due = this.due(now);
    this.prune();
    // A repo whose watch was let go, needed again (shown again, a place back
    // in it): watched again, and looked at for what it missed meanwhile.
    for (const k of this.keys) {
      const g = this.git[k];
      if (g && this.resume.has(g.repo)) { this.resume.delete(g.repo); this.watch(g, cx, true); }
    }
    this.common.pump(cx, this);
    if (due.size) this.refresh(due, cx, this.why);
  }

  // This copy is closing: what it had on its way (looks, questions, learns)
  // is given up, so another copy does it, and the work trees it watched
  // are let go.
  close() {
    this.closed = true;
    for (const [k, f] of [...this.common.flying]) if (f.by === this) this.common.flying.delete(k);
    this.common.hold(this, new Set());
    this.common.pollers.delete(this);
  }

  // What Herdr says changed since this copy last saw the spaces: SP and PS
  // as its draw read them (main.js render(): Herdr draws a copy again when
  // what it read changed, in its timers too, so it sees each change as it
  // draws it), or as its tick reads them while it isn't drawn (tick()). A
  // new place (a new space, a cd), a command or an agent's turn that ended
  // there, the folder GIT's dialog made a repo, a machine back: each such
  // place needs a look begun after this (its since: now, and this draw's
  // place in ORDER), so a look begun before the change, which may have
  // missed it (a commit made right after another command, on a machine
  // with no folder watch), never does for it, and one begun after does,
  // another copy's too: the copies Herdr draws again for a change draw in
  // one frame, before any timer of theirs runs. Worked out first and kept
  // at the end, so a draw Herdr cuts off midway leaves it all to the next.
  saw(sp, ps) {
    const since = { at: Date.now(), seq: order() };
    // (The panes grouped once for every space: by tab, and each space's
    // terminals' folders in one pass over them; a pass over every pane for
    // each space was most of what 400 spaces cost a draw.)
    const byTab = panesByTab(ps), spaceOf = {}, dirsOf = new Map();
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    for (const p of ps) {
      const s = p.cwd ? spaceOf[p.tab] : null;
      if (!s) continue;
      const dirs = dirsOf.get(s);
      if (dirs) dirs.add(p.cwd); else dirsOf.set(s, new Set([p.cwd]));
    }
    const at = {}, dirOf = {};
    for (const s of sp) { const d = dirOf[s.id] = place(s, ps, byTab); at[s.id] = where(s, d); }
    // (The places a space is named after, as where() writes them, in at's
    // order; then each space's other folders. A place that is a folder's
    // own key is that string, not written again.)
    const keys = new Set();
    for (const id of Object.keys(at)) if (dirOf[id]) keys.add(at[id]);
    for (const s of sp) for (const k of keysOf(s, dirsOf.get(s), dirOf[s.id], at[s.id])) keys.add(k);
    const wants = new Set(), fresh = new Set();
    // (A place this copy hasn't read yet: looked at, unless another copy
    // keeps it with nothing on its way there when this copy's tick comes to
    // it: then that copy's look, check() and kept().)
    for (const k of keys) if (!(k in this.git)) fresh.add(k);
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) wants.add(k);
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) {
        for (const k of this.sameRepo(at[spaceOf[p.tab].id], keys)) wants.add(k);
        if (p.cwd) for (const k of this.sameRepo(JSON.stringify([spaceOf[p.tab].machine ?? null, p.cwd]), keys)) wants.add(k);
      }
    }
    // A folder made a repo outside a terminal (GIT's dialog): it and the places under it.
    const again = shared(GIT_AGAIN);
    let againAt = this.againAt;
    if (again?.at && again.at !== this.againAt && again.folder) {
      againAt = again.at;
      const top = String(again.folder).replace(/(.)\/+$/, "$1");
      for (const k of keys) {
        const [on, cwd] = JSON.parse(k);
        if ((on ?? null) === (again.on ?? null) && (cwd === top || cwd.startsWith(top + "/"))) wants.add(k);
      }
    }
    const ready = {};
    for (const m of machines()) {
      ready[m.name] = m.layout === "ready";
      if (ready[m.name] && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) wants.add(k);
    }
    for (const k of wants) this.herdr.set(k, later(this.herdr.get(k), since));
    // (A place it hasn't read and saw no change at: a first sight, which a
    // look another copy keeps may meet (check(), kept()). A place already
    // waiting for a look keeps that need, moved to this draw, as before.)
    const first = { ...since, first: true };
    for (const k of fresh) {
      if (wants.has(k)) continue;
      const was = this.herdr.get(k);
      this.herdr.set(k, was && !was.first ? later(was, first) : first);
    }
    this.at = at;
    this.keys = keys;
    this.busy = busy;
    this.againAt = againAt;
    this.sawAt = since.at;
    Object.assign(this.ready, ready);
  }

  // The places to look at now, each with since when it needs a look, in
  // WHY (a look begun after that will do, another copy's too): what Herdr
  // changed (saw()), what the watches saw since the last tick (one look a
  // place, however many batches came: a look begun after the batch did),
  // the places another copy was looking at (its look is taken, or this
  // copy looks itself), and the repos in view whose fallback is due.
  due(now) {
    const keys = this.keys, due = new Set(), why = this.why = new Map();
    const want = (k, since) => { due.add(k); why.set(k, later(why.get(k), since)); };
    for (const [k, since] of this.herdr) if (keys.has(k)) want(k, since);
    this.herdr.clear();
    for (const [k, at] of this.marked) if (keys.has(k)) want(k, { at, seq: 0 });
    this.marked.clear();
    for (const [k, since] of this.deferred) if (keys.has(k)) want(k, since);
    this.deferred.clear();
    // The fallback (and a tree that can't be watched, polled) while the
    // window is active: a look within its time by any copy will do; the
    // places due within a ROUND of it go with it (not those being looked
    // at). NEXTDUE: when the next one falls due, as of now.
    this.nextDue = Infinity;
    if (window()?.active) {
      const timed = [], busy = (k) => this.looking.has(k) || this.pending.has(k);
      for (const k of keys) {
        if (!(this.git[k] || this.unsure.has(k))) continue;
        const every = this.polls && this.git[k] && this.unwatchable.has(this.git[k].top) ? POLL : FALLBACK;
        timed.push([k, (this.checked[k] ?? 0) + every, every]);
      }
      if (timed.some(([k, when]) => now > when && !busy(k))) {
        for (const [k, when, every] of timed) {
          if (busy(k)) continue;
          // (Due: any copy's look within its time will do. Early, to go
          // with this round: one of this round's.)
          if (now > when) want(k, { at: now - every, seq: 0 });
          else if (every === FALLBACK && now > when - ROUND) want(k, { at: now - ROUND, seq: 0 });
        }
      }
      for (const [k, when, every] of timed) this.nextDue = Math.min(this.nextDue, due.has(k) || busy(k) ? now + every : when + 1);
    }
    return due;
  }
  // When this copy's tick next has something to do by itself (main.js runs
  // it then): soon while Herdr's changes, a batch or paths git is being
  // asked about wait for it, else the fallback or a poll falling due (only
  // while the window is active: due()), else nothing until it's woken (a
  // draw, a batch). A look on its way elsewhere has its own timer (follow()).
  // A copy that doesn't poll also takes what the copy that polls finds
  // (takeAt()).
  nextAt(now = Date.now()) {
    if (this.idling) return Infinity;
    if (this.herdr.size || this.marked.size) return now;
    let at = this.nextDue;
    if (this.waits.size) at = Math.min(at, now + WAIT_MS);
    if (!this.polls) at = Math.min(at, this.takeAt(now));
    return at;
  }
  // When this copy (one that doesn't poll) next takes what another copy's
  // polls find in a work tree in view that can't be watched (the side
  // column's, every POLL while the window is active: Common.polled()):
  // nothing draws this copy for another's look, so its tick comes TAKE_MS
  // after the next poll begins (POLL after the last look there began), and
  // every TAKE_MS while one is on its way or that poll is late, to take it
  // as it lands (as the timer that ran every 250 ms took it). Infinity:
  // nothing to take (no copy polls such a place: the side column not shown
  // since Herdr started, or closed; the window inactive).
  takeAt(now) {
    if (!this.unwatchable.size || !window()?.active) return Infinity;
    const c = this.common;
    let at = Infinity;
    for (const k of this.keys) {
      const g = this.git[k];
      if (!g || !this.unwatchable.has(g.top) || !c.polled(k, this)) continue;
      const fly = c.flying.get(k), next = (c.looks.get(k)?.at ?? now) + POLL + TAKE_MS;
      at = Math.min(at, (fly && fly.by !== this && c.live(fly, LOOK_MAX)) || next <= now ? now + TAKE_MS : next);
    }
    return at;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  // One look at a time, each place once however often it was asked for
  // meanwhile. WHY: place -> since when it needs a look (a look begun after
  // that will do, another copy's too); now, for one not in it.
  refresh(keys, cx, why = null) {
    const now = Date.now();
    for (const k of keys) this.pending.set(k, later(this.pending.get(k), sinceOf(why?.get(k) ?? now)));
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const batch = [...this.pending];
        this.pending.clear();
        for (const [key] of batch) this.looking.add(key);
        for (const [key, since] of batch) { await this.check(key, cx, since); this.looking.delete(key); }
      }
      this.refreshing = false;
      cx.notify();
    });
  }

  // Folders git.js found aren't repositories (LIST: [place key, folder],
  // this computer's), looked at for a git folder: git init there from
  // anywhere but a command ending in that folder's own terminal or GIT's
  // dialog makes one nothing tells git.js about (it watches repositories
  // only). Each folder's .git read as a file, no git run (readSaid()): none,
  // null (Herdr; the tests' stand-in says "no such file"); a worktree's .git
  // file, its text; anything else (a folder: Herdr says "Not a regular
  // file"), what its HEAD says, none until git init writes it (there's no
  // repository without one). A .git that's new (none at the read before),
  // or reads otherwise than when git was last asked, is looked at (a look
  // every copy takes), whether or not its folder still shows by then; one
  // git still says is no repository, once more at the next read (one that
  // landed while git init made it: its HEAD written, its objects not yet),
  // then only a minute (FALLBACK) after the last look there, until it reads
  // otherwise. So a .git git refuses for good (a worktree whose repository
  // was deleted, a broken one, another user's) costs a read or two each
  // PLAIN_MS, no git run and no drawing. One read at a time: asked for while
  // one is on its way, nothing. (Rift's folders, rift.js tick(); the BP
  // view's GIT line, main.js plainJob().)
  lookForGit(list, cx) {
    if (this.plainBusy) return;
    this.plainBusy = true;
    const items = [...list], seen = this.plainSeen ??= new Map();
    cx.spawn(async (cx) => {
      const found = [];
      try {
        for (const [key, folder] of items) {
          const git = `${String(folder).replace(/\/+$/, "")}/.git`, dot = await readSaid(git);
          const head = dot.said === undefined ? null : await readSaid(`${git}/HEAD`);
          // What's there (null: nothing to look at), as git was asked about it last (asked: { sig, n, at }).
          const sig = typeof dot.text === "string" ? `file\0${dot.text}` : !head || head.text === null ? null
            : head.said === undefined ? `head\0${head.text}` : `${dot.said}\0${head.said}`;
          const was = seen.get(key), asked = was?.sig ? was.asked : null, now = Date.now();
          const last = Math.max(asked?.at ?? 0, this.checked[key] ?? 0, this.common.looks.get(key)?.at ?? 0);
          const look = sig !== null && this.found(key) === null
            && (asked?.sig !== sig || asked.n < 2 || now - last >= FALLBACK);
          seen.set(key, { sig, asked: look ? { sig, n: asked?.sig === sig ? asked.n + 1 : 1, at: now } : asked });
          if (look) found.push(key);
        }
      } finally { this.plainBusy = false; }
      if (found.length) this.refresh(found, cx);
    });
  }

  // Whether another copy keeps place K, with nothing on its way there: the
  // latest look of K is that copy's, it has K in view, isn't idle or closed
  // and saw the spaces within LOOK_MAX (so it looks there again as it sees
  // K change), and no look of K is due by it or flying.
  // A copy that hadn't read K when it saw it takes that look (check())
  // instead of looking itself: the sticks shown for the first time, or
  // again after spaces came while they were hidden, looked at every place
  // one after another (at 400 spaces ~28 s of git runs on the PC), and
  // every other copy took each look as it landed, a whole redraw at each
  // of its ticks. (With a look on its way it looks, or waits for that look,
  // as before.)
  kept(k) {
    const c = this.common, by = c.looks.get(k)?.by, fly = c.flying.get(k);
    if (!by || by === this || by.closed || by.idling || !by.keys.has(k) || !(Date.now() - by.sawAt < LOOK_MAX)) return false;
    if (fly && c.live(fly, LOOK_MAX)) return false;
    const repo = by.git[k]?.repo;
    return !(by.herdr.has(k) || by.marked.has(k) || by.pending.has(k) || by.looking.has(k) || by.deferred.has(k) || (repo && by.waits.has(repo)));
  }

  // Looks other copies published since this one last took any: each
  // place's, when newer than this copy's own (a repo it found, this copy
  // watches too, unless it's idle). A place it hasn't read yet too: the
  // side column, hidden while a terminal went into another repo (Herdr
  // doesn't draw it, so it doesn't read the spaces), watches that repo from
  // then on, and sees its changes as they come. Whether it took one.
  take(cx) {
    const c = this.common, seen = this.seen;
    if (seen === c.n) return false;
    this.seen = c.n;
    let any = false;
    for (const [k, look] of c.looks) {
      if (look.n > seen && look.by !== this && look.at > (this.checked[k] ?? -1)) { this.adopt(k, look, cx, !this.idling); any = true; }
    }
    if (any) cx.notify();
    return any;
  }
  // Another copy's LOOK at place KEY, as this copy's own: its stamp and log
  // numbers this copy's (the batches it logged before that look began).
  adopt(key, look, cx, watch = true) {
    const g = look.info;
    const info = g && { ...g, stamp: this.stamp[g.repo] ?? 0, logN: this.loggedAt(g.repo, look.at) };
    this.git[key] = info;
    this.checked[key] = look.at;
    if (look.unsure) this.unsure.add(key); else this.unsure.delete(key);
    if (watch && info && !JSON.parse(key)[0]) this.watch(info, cx);
  }
  // A look another copy has on its way: taken as it lands, looked for
  // again in a moment (and at the next ticks).
  follow(cx) {
    if (this.following) return;
    this.following = true;
    cx.timer.after(DEFER_MS, (cx) => {
      this.following = false;
      // (Idle meanwhile: it looks again when it's shown.)
      if (this.idling) return;
      const c = this.common;
      let any = false;
      for (const [k, since] of [...this.deferred]) {
        const look = c.looks.get(k), fly = c.flying.get(k);
        if (look && look.by !== this && covers(look, since)) { this.deferred.delete(k); this.adopt(k, look, cx); any = true; }
        else if (!(fly && fly.by !== this && covers(fly, since) && c.live(fly, LOOK_MAX))) { this.deferred.delete(k); this.refresh([k], cx, new Map([[k, since]])); }
      }
      if (any) cx.notify();
      if (this.deferred.size) this.follow(cx);
    });
  }

  // One place's git: branch, ahead/behind, uncommitted files, its repo.
  // SINCE ({ at, seq }, sinceOf()): when it came to need a look: a look
  // begun since (another copy's is taken) will do, and one another copy has
  // on its way is waited for (deferred); else this copy looks, and shares
  // what it finds (Common). (Asked without one: a look of its own.)
  async check(key, cx, since = null) {
    const c = this.common, need = sinceOf(since);
    const look = c.looks.get(key), fly = c.flying.get(key);
    // (A look begun since, this copy's own or another's: that's the look; another's, newer, is taken.)
    if (look && covers(look, need)) { if (look.by !== this && look.at > (this.checked[key] ?? -1)) this.adopt(key, look, cx); return; }
    // (A place this copy hadn't read when it saw it, another copy keeping it: its look, kept().)
    if (need.first && look && this.kept(key)) { if (look.at > (this.checked[key] ?? -1)) this.adopt(key, look, cx); return; }
    if (fly && fly.by !== this && covers(fly, need) && c.live(fly, LOOK_MAX)) {
      this.deferred.set(key, later(this.deferred.get(key), need));
      this.follow(cx);
      return;
    }
    const [on, cwd] = JSON.parse(key);
    const at = Date.now(), seq = order();
    this.checked[key] = at;
    this.unsure.delete(key);
    const mine = { at, by: this, seq };
    c.flying.set(key, mine);
    // (A newer look taken from another copy meanwhile wins over this one.)
    const keep = (info, unsure) => {
      if (this.checked[key] !== at) return;
      this.git[key] = info;
      if (!(c.looks.get(key)?.at > at)) c.publish(key, info, unsure, at, this, seq);
    };
    // git refused (STDERR: what it said): not a repository, or unsure (it
    // couldn't say: looked at again by the clock, due()).
    const refused = (stderr) => {
      // (A git older than 2.15 refuses --no-optional-locks: it's said once, not as "not a repo".)
      if (/no-optional-locks/.test(stderr)) c.gitAge(on, "refused", cx);
      const unsure = !NOT_A_REPO.test(stderr);
      if (unsure) this.unsure.add(key);
      keep(null, unsure);
    };
    try {
      // No optional locks or fsmonitor: the status must not write under .git and
      // wake the watch (READ). safe.bareRepository=explicit keeps a bare repo
      // hidden in a clone from running its filters.
      const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=", "-c", "safe.bareRepository=explicit", "status", "--porcelain=v2", "--branch"], { cwd, on });
      if (r.code !== 0) return refused(r.stderr);
      // Its top and its git folder (shared by a worktree's), in one run, the
      // folder as an absolute path. A git older than 2.31 doesn't know
      // --path-format: it prints it back as a line, and the git folder after
      // it relative to where it ran (the top and --show-prefix's part below
      // it), or absolute (a linked worktree's), as it always printed it.
      const where = await exec("git", ["rev-parse", "--show-toplevel", "--show-prefix", "--path-format=absolute", "--git-common-dir"], { cwd, on });
      const [top = "", prefix = "", said = "", rel = ""] = where.stdout.split("\n");
      // (Refused, or no top: the repository went between the two runs, or
      // git can't say where its top is: as a status refused, never the
      // numstat, the watch or the learn run in no folder, Herdr's exec's home.)
      if (where.code !== 0 || !top) return refused(where.stderr ?? "");
      const old = said === "--path-format=absolute", repo = old ? absolute(`${top}/${prefix}`, rel) : said;
      c.gitAge(on, old ? "old" : "new", cx);
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const info = { name, branch: null, oid: null, ahead: 0, behind: 0, dirty: 0, upstream: false, initial: false,
        top, repo: JSON.stringify([on, repo]), files: [] };
      // How often its files changed (watch()): a change git counts the same
      // (a line edited again) still has Rift read its diffs again.
      info.stamp = this.stamp[info.repo] ?? 0;
      // How far its watches' log went when this look began: what this look
      // says is explained by the batches up to there (Rift reads those
      // itself); a look that says something new with no batch since (the
      // fallback, a turn that ended) is a change the watches never saw.
      info.logN = this.loggedAt(info.repo, at);
      for (const line of r.stdout.split("\n")) {
        if (line && !line.startsWith("# ")) {
          info.dirty++;
          if (info.files.length < FILES) info.files.push(changed(line));
        }
        else if (line.startsWith("# branch.upstream ")) info.upstream = true;
        else if (line.startsWith("# branch.oid (initial)")) info.initial = true;
        else if (line.startsWith("# branch.oid ")) info.oid = line.slice(13);
        else if (line.startsWith("# branch.head ")) info.branch = line.slice(14);
        else if (line.startsWith("# branch.ab ")) {
          const [a, b] = line.slice(12).split(" ");
          info.ahead = Math.abs(parseInt(a, 10)) || 0;
          info.behind = Math.abs(parseInt(b, 10)) || 0;
        }
      }
      // Lines added and removed per file. A repo with no commit yet has no HEAD
      // to compare with: its staged and unstaged changes, as the Changes panel does.
      if (info.dirty) {
        const runs = info.initial ? [["diff", "--cached"], ["diff"]] : [["diff", "HEAD"]];
        const stats = {};
        for (const args of runs) {
          const n = await exec("git", [...READ, ...args, "--numstat", "-z", "--no-renames"], { cwd: info.top, on });
          if (n.code === 0) numstat(n.stdout, stats);
        }
        for (const f of info.files) Object.assign(f, stats[f.path] ?? { add: 0, del: 0, binary: false });
      }
      keep(info, false);
      if (!on && this.checked[key] === at) this.watch(info, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    } finally {
      if (c.flying.get(key) === mine) c.flying.delete(key);
    }
  }

  // A local repo's folders watched: its work tree (a file saved there, an
  // editor's included, is seen at once) and its git folder when that's
  // elsewhere (a worktree's; else it's inside the work tree), or when the
  // work tree's watch was refused (then a stage, a commit or a branch
  // switched is still seen at once, and the tree is polled). Each batch of
  // changed paths marks the repo's places for the next tick (one look per
  // burst), but not for what can't change what git says: git's own objects
  // and logs, and what it ignores (node_modules, a build's output; asked of
  // git, Common.learn(), and for paths that list doesn't cover, per batch:
  // changed()). A work tree's file, or the index, also bumps the repo's stamp.
  // RELOAD: a watch started again (resume) looks once, for what it missed,
  // unless another copy watches the work tree already: that copy either
  // watched it all along or came back first, and asked for a look begun
  // after its watch was back (which this copy takes); a second look would
  // learn nothing (a cd out of a repo and back ran git status twice). Its
  // log still says all of it may have changed (Rift reads it all again).
  watch(info, cx, reload = false) {
    const [, common] = JSON.parse(info.repo);
    const refused = this.unwatchable.get(info.top);
    const dirs = [info.top, ...(under(common, info.top) && !refused ? [] : [common])];
    for (const dir of dirs) {
      if (this.watches.has(dir)) continue;
      // Refused lately: polled meanwhile; tried again every RETRY.
      if (refused && dir === info.top && Date.now() - refused < RETRY) continue;
      const entry = { repo: info.repo, top: info.top, git: common, w: null };
      const elsewhere = reload && this.common.heldElsewhere(this, info.top);
      this.watches.set(dir, entry);
      this.common.keep(this, info.top);
      if (dir === info.top) this.common.learn(info.top, cx, this, true);
      if (reload) this.mark(info.repo, true, { all: true }, Date.now(), !elsewhere);
      cx.spawn(async (cx) => {
        while (this.watches.get(dir) === entry) {
          let paths;
          try {
            entry.w = watchFolder(dir);
            // A watch tried again that isn't refused in WATCH_OK works.
            if (refused && dir === info.top) cx.timer.after(WATCH_OK, () => { if (this.watches.get(dir) === entry) this.worked(info); });
            paths = await entry.w;
          }
          catch {
            // Refused (a Linux tree of over 4096 folders): looked at every
            // POLL instead, and its git folder watched anyway. Its next tick
            // works that out (and, in a copy that doesn't poll, when to take
            // the polls): asked for now, as Herdr refuses only after asking
            // git what it ignores and counting the folders, well after the
            // tick that asked for the watch.
            if (this.watches.get(dir) === entry) this.watches.delete(dir);
            if (dir === info.top) { this.unwatchable.set(dir, Date.now()); this.watch(info, cx); this.nextDue = 0; this.wake?.(cx, 0); }
            return;
          }
          if (this.watches.get(dir) !== entry) return;
          if (dir === info.top) this.worked(info);
          // Let go of (to make room for others, or nothing came): started
          // again, and a look, for what changed meanwhile (anything may have).
          if (!paths?.length) { this.mark(entry.repo, true, { all: true }); this.wake?.(cx, 0); await cx.sleep(100); continue; }
          this.changed(dir, entry, paths, cx);
          // (Its copy's next tick looks: soon after a batch that counts; a
          // moment later for paths git is being asked about, so its answer
          // is in by then.)
          if (this.marked.size || this.waits.size) this.wake?.(cx, this.marked.size ? 0 : WAIT_MS);
        }
      });
    }
  }
  // INFO's work tree is watched after all (a watch tried again): its polling
  // stops, and the watch of its git folder inside it (the work tree's covers
  // it) goes.
  worked(info) {
    if (!this.unwatchable.delete(info.top)) return;
    const [, common] = JSON.parse(info.repo);
    const e = this.watches.get(common);
    if (e && under(common, info.top)) { this.watches.delete(common); e.w?.cancel?.(); }
  }

  // What a batch of PATHS changed under DIR means for ENTRY's repo. What it
  // changed is also logged for Rift (log()): ALL (the folder itself: anything
  // may have), HEAD (HEAD, a branch, git's config or anything else of git's
  // own but its index and a fetch's refs: everything may read otherwise) and
  // PATHS (the work tree's, from its top).
  changed(dir, entry, paths, cx) {
    let look = false, files = false, relearn = false;
    const ign = this.common.tree(entry.top), home = this.herdrHome();
    const unknown = [];
    const item = { all: false, head: false, paths: [] };
    for (const p of paths) {
      // The folder itself: anything may have changed.
      if (bare(p) === bare(dir).replace(/(.)\/+$/, "$1")) { look = files = item.all = true; continue; }
      // In git's own folder: its index, HEAD and refs count (a stage, a
      // commit, a branch switched); its objects and logs come with those.
      const inGit = inside(p, entry.git);
      if (inGit !== null) {
        if (/^(objects|logs)(\/|$)/.test(inGit)) continue;
        if (/^info\/exclude(\.lock)?$/.test(inGit)) relearn = true;
        // The index (a worktree's is under worktrees/): a stage or an
        // unstage changes what Rift shows while git's counts can stay the
        // same (another hunk of a file partly staged), so the stamp moves.
        // (Its lock, the write beginning, is the index's too for Rift.)
        if (/^(worktrees\/[^/]+\/)?index$/.test(inGit)) files = true;
        // (The index and its lock, and a fetch's remote branches and
        // FETCH_HEAD: nothing that changes what a diff reads but the files
        // whose entries say so, which the scan finds; anything else of git's
        // own may change every one.)
        if (!/^((worktrees\/[^/]+\/)?index(\.lock)?|FETCH_HEAD|refs\/remotes(\/.*)?)$/.test(inGit)) item.head = true;
        look = true;
        continue;
      }
      const rel = inside(p, entry.top);
      if (rel === null) continue;
      // Herdr's own file being written, in its own home (shared.json's
      // shared.json.tmp.<pid>.<n>, ...): never asked about, never counted;
      // the file itself comes under its own name.
      if (home && HERDR_TEMP.test(base(rel)) && under(p, home)) continue;
      if (/(^|\/)\.gitignore$/.test(rel)) { relearn = true; look = files = true; item.paths.push(rel); continue; }
      // How a file is read (its diff driver, its line endings): every diff.
      if (/(^|\/)\.git(attributes|modules)$/.test(rel)) { look = files = true; item.head = true; continue; }
      // (An ignored folder may come as itself, without its files.)
      if (ign.ignored(rel)) continue;
      if (ign.known(rel)) { look = files = true; item.paths.push(rel); continue; }
      unknown.push(rel);
    }
    if (relearn) this.common.learn(entry.top, cx, this);
    // (Paths the list doesn't cover, in a batch that counts anyway: Rift
    // reads those files again too, whatever git would say of them.)
    if (files) item.paths.push(...unknown);
    if (look) this.mark(entry.repo, files, item);
    // Paths the learned list doesn't cover (made since it was learned: a
    // temp file, a new folder), when the batch doesn't count already: git
    // is asked which of them it ignores (one question for the batch, by
    // whichever copy has it first: Common.ask()), and they wait for the
    // next tick (settle()).
    if (unknown.length && !files) {
      const w = this.waits.get(entry.repo) ?? { top: entry.top, rels: new Set(), at: 0 };
      for (const rel of unknown) w.rels.add(rel);
      w.at = Date.now();
      this.waits.set(entry.repo, w);
      this.common.ask(entry.top, unknown, cx, this);
    }
  }
  // Herdr's own home (appHome()), as git.js compares folders.
  herdrHome() {
    if (this.home === undefined) { try { this.home = appHome() || null; } catch { this.home = null; } }
    return this.home;
  }
  // The paths of batches that waited for git's answer (changed()): each
  // counts now unless git has said by now that it ignores it. So a file
  // that matters is never later than counting it at once would be (marks
  // and the log are read at the tick), and one git ignores, answered in
  // time (an ask takes milliseconds, the tick comes up to 250 ms after),
  // makes no look; one git couldn't say counts, as before.
  settle() {
    for (const [repo, w] of this.waits) {
      // (A work tree no copy watches any more was forgotten meanwhile, this
      // copy hidden: nothing is known of it, so every path counts; it isn't
      // made anew here.)
      const t = this.common.trees.get(w.top), count = [...w.rels].filter((rel) => !t?.ignored(rel));
      // (Marked and logged as of the batch, when this copy saw it.)
      if (count.length) this.mark(repo, true, { paths: count }, w.at);
    }
    this.waits.clear();
  }

  // The places of REPO, for the next tick; FILES: its work tree (or its index) changed too.
  // ITEM: what the batch changed, for Rift (log()).
  // AT: when the batch came (now, unless it waited for git's answer).
  // LOOK: false: logged and stamped only, no look asked for (watch()'s reload).
  mark(repo, files, item = null, at = Date.now(), look = true) {
    const now = at;
    if (look) for (const k of this.keys) if (this.git[k]?.repo === repo) this.marked.set(k, Math.max(this.marked.get(k) ?? 0, now));
    if (files) this.stamp[repo] = (this.stamp[repo] ?? 0) + 1;
    if (item) {
      const log = this.log[repo] ??= { items: [], dropped: 0 };
      log.items.push({ n: ++this.logN, at: now, all: Boolean(item.all), head: Boolean(item.head), paths: [...new Set(item.paths ?? [])] });
      if (log.items.length > LOG) log.dropped = log.items.splice(0, log.items.length - LOG).at(-1).n;
    }
  }
  // The newest batch logged for REPO (0: none yet).
  logged(repo) { return this.log[repo]?.items.at(-1)?.n ?? 0; }
  // The newest batch logged for REPO by time AT, with none before it
  // later (another copy's look began then: what it says is explained by
  // those; a number too low only reads more again).
  loggedAt(repo, at) {
    const log = this.log[repo];
    if (!log) return 0;
    let n = log.dropped;
    for (const x of log.items) { if (x.at > at) break; n = x.n; }
    return n;
  }
  // What REPO's watches saw after batch N, put together: { all, head, paths
  // (a Set), last (the newest batch's number) }; ALL when some of it is no
  // longer kept (more than LOG batches since).
  since(repo, n) {
    const log = this.log[repo];
    const out = { all: false, head: false, paths: new Set(), last: n };
    if (!log) return out;
    if (n < log.dropped) out.all = true;
    for (const x of log.items) {
      if (x.n <= n) continue;
      out.all ||= x.all; out.head ||= x.head;
      for (const p of x.paths) out.paths.add(p);
      out.last = x.n;
    }
    return out;
  }
  // Whether a batch REPO's watches logged after batch N (one kept) said all
  // of it may have changed (the folder itself, a watch started again) or
  // HEAD moved: Rift reads everything for either (rift.js gitPlan()).
  wholeAfter(repo, n) {
    return (this.log[repo]?.items ?? []).some((x) => x.n > n && (x.all || x.head));
  }

  // Watches of repos no place shows any more go (watchFolder's cancel()),
  // and what's known of their work trees unless another copy watches them;
  // so does what lookForGit() read of a folder no space has now.
  prune() {
    const used = new Set([...this.keys].map((k) => this.git[k]?.repo).filter(Boolean));
    for (const [dir, e] of this.watches) if (!used.has(e.repo)) { this.watches.delete(dir); e.w?.cancel?.(); this.resume.add(e.repo); }
    const tops = new Set([...this.keys].map((k) => this.git[k]?.top).filter(Boolean));
    for (const top of [...this.unwatchable.keys()]) if (!tops.has(top)) this.unwatchable.delete(top);
    this.common.hold(this, new Set([...this.watches.values()].map((e) => e.top)));
    // (And what it read of one that's a repository now.)
    for (const k of this.plainSeen?.keys() ?? []) if (!this.keys.has(k) || this.git[k]) this.plainSeen.delete(k);
  }
  // This copy stops looking (the sticks hidden): every watch goes; the next
  // tick that needs them starts them again (resume, which looks at all of
  // it again). Meanwhile it wants no tick (wants()) until it's drawn again,
  // and holds no work tree (Common.hold()).
  idle() {
    this.idling = true;
    for (const [dir, e] of this.watches) { this.watches.delete(dir); e.w?.cancel?.(); this.resume.add(e.repo); }
    this.common.hold(this, new Set());
  }

  // The folders a space's terminals are in: its first terminal's (place())
  // first, then its tabs' in order, else where the space was made.
  folders(s, ps) {
    const byTab = panesByTab(ps), seen = new Set(), mine = [];
    for (const t of s.tabs ?? []) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      for (const p of byTab.get(t.id) ?? []) if (p.cwd) mine.push(p.cwd);
    }
    return [...new Set([place(s, ps, byTab), ...mine].filter(Boolean))];
  }

  // The repo a space is named after (its first terminal's folder's): its git
  // line, GIT, LANG and its tools use it, and only it. undefined while
  // that folder hasn't been looked at yet, null when it isn't in a repo (or
  // the space has no folder). Another tab in another repo doesn't stand in.
  info(s, ps) {
    const d = place(s, ps);
    if (!d) return null;
    return this.found(JSON.stringify([s.machine ?? null, d]));
  }
  // Place K's git as this copy knows it, else as another copy found it (a
  // place this copy hasn't read yet: the side column, hidden while a
  // terminal went into another repo, draws what the strip's copy found).
  found(k) {
    const g = this.git[k];
    return g !== undefined ? g : this.common.looks.get(k)?.info;
  }

  // Every repo a space's terminals are in, its own (info()) first: the main
  // stick lists them all.
  repos(s, ps) {
    const out = new Map();
    for (const d of this.folders(s, ps)) {
      const g = this.found(JSON.stringify([s.machine ?? null, d]));
      if (g && !out.has(g.top)) out.set(g.top, g);
    }
    return [...out.values()];
  }

  // A space's git as short marks, the way push and pull already read (↑2 ↓1):
  //   head   "repo · branch" of its main repo (the repo or branch goes when the
  //          space name already says it, and main/master go)
  //   marks  ↑n commits to push, ↓n to pull, ±n uncommitted files, ⌂ no
  //          remote, or ✓ when none of those, for the space's own repo
  //   tip    the same in words, on one line (for a hint)
  // repo is info(): undefined while checking, null when there's none. OLD:
  // the space's machine has a git too old for RAM's reads (Common.gitAge()).
  summary(s, ps) {
    const g = this.info(s, ps);
    if (!g) {
      const old = g === null && Boolean(this.common.tooOld(s.machine));
      return { repo: g, head: null, marks: [], old, tip: g === undefined ? "Checking git\u2026" : old ? this.common.gitWords(s.machine) : "Not a git repo" };
    }
    const all = [g];
    const same = (a) => a.toLowerCase() === (s.name ?? "").toLowerCase();
    const raw = g.branch ?? "detached";
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = same(g.name) ? "" : g.name;
    const head = { text: [repo, branch].filter(Boolean).join(" \u00b7 "), repo, branch };
    const total = (k) => all.reduce((n, r) => n + (r[k] || 0), 0);
    const ahead = total("ahead"), behind = total("behind"), dirty = total("dirty");
    const local = all.filter((r) => !r.upstream && r.branch !== "(detached)").length;
    const marks = [];
    if (ahead) marks.push({ kind: "push", short: `\u2191${ahead}`, text: `${plural(ahead, "commit", "commits")} to push` });
    if (behind) marks.push({ kind: "pull", short: `\u2193${behind}`, text: `${plural(behind, "commit", "commits")} to pull` });
    if (dirty) marks.push({ kind: "dirty", short: `\u00b1${dirty}`, text: plural(dirty, "uncommitted file", "uncommitted files") });
    if (local) marks.push({ kind: "local", short: local === 1 ? "\u2302" : `\u2302${local}`,
      text: local === 1 ? "no remote" : `${local} repos without a remote` });
    if (!marks.length) marks.push({ kind: "clean", short: "\u2713", text: "clean" });
    return { repo: g, head, marks, ahead, behind, dirty, local,
      tip: `${g.name} \u00b7 ${raw}: ${marks.map((m) => m.text).join(", ")}` };
  }
}
