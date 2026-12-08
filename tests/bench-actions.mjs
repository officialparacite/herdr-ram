// How long Rift's actions take to show, with the real rift program over a
// real repository (rift-e2e.mjs's setup): for m, d (after its question), u,
// p and b, the time from the key to the first render that shows what it does
// (shown), to the first render after the program answered the action itself
// (answered: its stage, discard, undo, apply or patch; b has none), and to the
// render where it's read back and confirmed (the panel idle: nothing running,
// nothing read), and how many runs of the program each makes. Renders come as
// GPUI's do: after a notify, at the next turn.
//   node tests/bench-actions.mjs                                   with the rift program on PATH
//   RIFT_BIN=/path/to/rift node tests/bench-actions.mjs            another rift program
//   RAM_HOME=/path/to/other/copy node tests/bench-actions.mjs      another copy of RAM
//   BENCH_RUNS=9 ...                                               more rounds (default 7)
//   BENCH_TRACE=1 ...                                              each run's start and end, per action
// Prints one line per action (median, fastest, slowest, runs) and a JSON line
// at the end (BENCH {...}) for tables. Everything it writes is under one
// ram-bench-actions.* folder in $TMPDIR, removed at the end.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync, statSync, lstatSync, readlinkSync, chmodSync, renameSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

const HOME = (process.env.RAM_HOME ?? fileURLToPath(new URL("..", import.meta.url))).replace(/\/+$/, "");
const TMP = realpathSync((process.env.TMPDIR ?? "/tmp").replace(/\/+$/, ""));
const RIFT = process.env.RIFT_BIN || "rift";
const RUNS = Number(process.env.BENCH_RUNS) || 7;
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ADD_BG = "#0d2e18", DEL_BG = "#3a1016", ADD_BG_OK = "#0a1c11", DEL_BG_OK = "#210c10";
// No rift program there: say so now, rather than as a check failing later.
if (spawnSync(RIFT, ["version"], { stdio: "ignore" }).status !== 0) {
  console.error(`bench-actions: no rift program at ${RIFT}: put rift on PATH, or name one with RIFT_BIN=/path/to/rift`);
  process.exit(1);
}

const root = mkdtempSync(join(TMP, "ram-bench-actions."));
// (Removed at the end, and when anything fails before the rounds' finally.)
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
mkdirSync(join(root, "tmp"));
process.env.TMPDIR = join(root, "tmp");
process.env._ZO_DATA_DIR = join(root, "tmp", ".zoxide");

// ---- Herdr's calls: exec for real, each counted -------------------------------------
// Herdr starts a program off the panel's thread: exec returns at once and the
// panel goes on (its render comes next). Node's spawn blocks until the
// program has started (2-15 ms here for sh), so it waits for the next turn,
// as Herdr's would, instead of counting in the key's time.
let inflight = 0;
const host = globalThis.__rift = {
  props: {}, shared: new Map(), overlays: [], spaces: [], execs: [], clipboard: null,
  exec(command, args = [], opts = {}) {
    const rec = { command, args, at: performance.now(), end: null };
    host.execs.push(rec);
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
      GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "t@t" };
    if (!env._ZO_DATA_DIR?.startsWith(`${TMP}/ram-bench-actions.`)) throw new Error(`${command} would run with your own zoxide list`);
    inflight++;
    let done = false;
    const over = () => { if (!done) { done = true; inflight--; } };
    return new Promise((resolve, reject) => setImmediate(() => {
      const p = spawn(command, args, { cwd: opts.cwd || process.env.HOME, env, stdio: ["ignore", "pipe", "pipe"] });
      const out = [], err = [];
      p.stdout.on("data", d => out.push(d));
      p.stderr.on("data", d => err.push(d));
      p.on("error", e => { over(); reject(new Error(`cannot run ${command}: ${e.message}`)); });
      p.on("close", code => { over(); rec.end = performance.now(); resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8") }); });
    }));
  },
  // As Herdr's (src/mod_files.rs), the same as rift-e2e.mjs's: Rift writes
  // this computer's files with writeTextFile (UTF-8, at most 1 MiB; EXPECTED
  // null: a new file, never over one there; else only while the file reads
  // as EXPECTED, swapped in whole, through its links), after reading its own
  // folder (a folder: "Not a regular file"; null once it's gone). Other reads
  // find nothing. On a thread of its own in Herdr: here a turn later.
  readTextFile(path) {
    if (!/\/rift-out(-\d+)?$/.test(String(path))) return Promise.resolve(null);
    inflight++;
    return new Promise((resolve, reject) => setImmediate(() => {
      try {
        let st;
        try { st = statSync(path); } catch (e) { if (e.code === "ENOENT") { resolve(null); return; } throw e; }
        if (!st.isFile()) throw new Error("`herdr.readTextFile`: Not a regular file");
        const b = readFileSync(path);
        if (b.length > 1 << 20) throw new Error("`herdr.readTextFile`: Text file exceeds 1 MiB");
        resolve(b.toString("utf8"));
      } catch (e) { reject(e); } finally { inflight--; }
    }));
  },
  writeTextFile(path, text, expected) {
    inflight++;
    return new Promise((resolve, reject) => setImmediate(() => {
      try {
        const read = p => {
          let st;
          try { st = statSync(p); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
          if (!st.isFile()) throw new Error("Not a regular file");
          const b = readFileSync(p);
          if (b.length > 1 << 20) throw new Error("Text file exceeds 1 MiB");
          return b.toString("utf8");
        };
        if (Buffer.byteLength(text) > 1 << 20) throw new Error("Text file exceeds 1 MiB");
        if (read(path) !== expected) throw new Error("The file changed outside Herdr. Reload before saving; your draft is still here.");
        mkdirSync(dirname(path), { recursive: true });
        if (expected === null) writeFileSync(path, text, { flag: "wx" });
        else {
          let target = path;
          for (let i = 0; i < 40 && lstatSync(target).isSymbolicLink(); i++) {
            const l = readlinkSync(target);
            target = l.startsWith("/") ? l : join(dirname(target), l);
          }
          const temp = join(dirname(target), `.herdr-app-write-${process.hrtime.bigint()}`);
          try {
            writeFileSync(temp, text, { flag: "wx" });
            chmodSync(temp, statSync(target).mode & 0o7777);
            if (read(target) !== expected) throw new Error("The file changed while saving. Reload before saving.");
            renameSync(temp, target);
          } finally { rmSync(temp, { force: true }); }
        }
        resolve(null);
      } catch (e) { reject(e); } finally { inflight--; }
    }));
  },
};
const themeFile = JSON.parse(readFileSync(`${HOME}/themes/ram.json`, "utf8"));
host.colors = { background: themeFile.background, foreground: themeFile.foreground, ...themeFile.colors,
  ...Object.fromEntries(themeFile.ansi.map((c, i) => [`ansi${i}`, c])) };
const stub = url(`
  const host = globalThis.__rift;
  function node(kind) {
    const o = { kind, kids: [], ops: [], handlers: {} };
    const p = new Proxy(o, { get(o, key) {
      if (key in o) return o[key];
      if (key === "then") return undefined;
      return (...args) => {
        if (key === "child") o.kids.push(args[0]);
        else if (key === "children") o.kids.push(...args[0]);
        else if (key === "when") { if (args[0]) args[1](p); }
        else if (key.startsWith("on_")) o.handlers[key + (typeof args[0] === "string" ? ":" + args[0] : "")] = args.at(-1);
        else o.ops.push([key, ...args]);
        return p;
      };
    }}); return p;
  }
  export const div = () => node("div"), svg = x => node("svg").child(x), h_flex = () => node("h_flex"), v_flex = () => node("v_flex");
  export const v_virtual_list = (id, count, sizes, key, render) => { const n = node("v_flex"); n.kids.push(...render({ start: 0, end: count }, null)); return n; };
  export const VirtualListScrollHandle = { new: () => ({ scroll_to_item() {}, release: () => true }) };
  export const ScrollHandle = { new: () => ({ scroll_to_item() {}, release: () => true }) };
  export const InputState = { new: (opts = {}) => { const s = { opts, text: opts.value ?? "", handlers: {},
    on(ev, fn) { s.handlers[ev] = fn; return true; }, value: () => s.text, set_value(v) { s.text = String(v); },
    focus() {}, blur() {}, release: () => true }; return s; } };
  export const Input = { new: () => node("input") }, Editor = { new: () => node("editor") };
  export const EditorState = { new: opts => ({ opts, release: () => true }) };
  export const exec = (c, a, o) => host.exec(c, a, o), readTextFile = p => host.readTextFile(p), writeTextFile = (p, t, e) => host.writeTextFile(p, t, e);
  export const watchFolder = () => Object.assign(new Promise(() => {}), { cancel() {} });
  export const props = () => host.props, theme = () => host.colors, settings = () => ({ zoom: 1, font_family: "JetBrains Mono" });
  export const shared = k => host.shared.get(k), setShared = (k, v) => { host.shared.set(k, v); return null; };
  export const run = () => null;
  export const closeOverlay = () => null, openOverlay = spec => { host.overlays.push(spec); return "o1"; }, notify = () => "n1";
  export const home = () => process.env.HOME, keys = () => [], panes = () => [], focused = () => null, spaces = () => host.spaces;
  export const appHome = () => "/nonexistent/herdr-app";
  export const terminals = () => [], agents = () => [];
  export const window = () => ({ active: true, platform: process.platform === "darwin" ? "macos" : "linux", buttons: false });
  export const openKeys = () => null, machines = () => [];
`);
const swap = s => s.replaceAll('"gpui-kit"', JSON.stringify(stub)).replaceAll('"gpui-base"', JSON.stringify(stub)).replaceAll('"herdr"', JSON.stringify(stub));
const loaded = new Map();
function load(name) {
  if (loaded.has(name)) return loaded.get(name);
  let src = swap(readFileSync(`${HOME}/mods/ram/${name}`, "utf8"));
  for (const [, rel] of [...src.matchAll(/from "\.\/([a-z]+\.js)"/g)]) src = src.replaceAll(`"./${rel}"`, JSON.stringify(load(rel)));
  const u = url(src);
  loaded.set(name, u);
  return u;
}
const R = await import(load("rift.js"));

// The tests' cx: a notify asks for a render at the next turn (as GPUI draws
// after one), and timers wait for real.
let dirty = false;
const errors = [];
const report = e => errors.push(e);
const cx = { notify() { dirty = true; }, spawn: fn => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } return { cancel() {} }; },
  stop_propagation() {}, write_to_clipboard(t) { host.clipboard = t; }, read_from_clipboard: () => host.clipboard,
  sleep: ms => new Promise(r => setTimeout(r, ms ?? 0)),
  timer: { after: (ms, fn) => { const h = setTimeout(() => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } }, ms ?? 0); return { cancel: () => clearTimeout(h) }; }, every: () => ({ cancel() {} }) },
  focus_handle: () => ({ focus() {}, is_focused: () => false }) };
const flatten = tree => typeof tree === "object" && tree ? [tree, ...tree.kids.flatMap(flatten)] : [];
const idOf = n => n?.ops?.find(([key]) => key === "id")?.[1];
const withId = (tree, id) => flatten(tree).find(n => idOf(n) === id);
const op = (n, key) => n?.ops.find(([k]) => k === key)?.slice(1);
const textOf = tree => flatten(tree).flatMap(n => n.kids.filter(k => typeof k === "string"));
const gitRun = async (cwd, ...args) => { const r = await host.exec("git", args, { cwd }); assert.equal(r.code, 0, `git ${args.join(" ")}: ${r.stderr}`); return r.stdout; };
const quiet = async () => { let calm = 0; for (let i = 0; i < 5000 && calm < 8; i++) { await sleep(2); calm = inflight ? 0 : calm + 1; } };

// ---- A repository with several diffs open ------------------------------------------
const api = join(root, "api");
mkdirSync(api);
const git = (...args) => gitRun(api, ...args);
const FILES = ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts"];
const base = name => Array.from({ length: 200 }, (_, i) => `const ${name.replace(".", "_")}_${i + 1} = ${i + 1};`);
// Three changes in each: a line changed at 20, two lines added after 100, a line changed at 180.
const changedText = name => { const b = base(name); return [...b.slice(0, 19), `${b[19]} // changed`, ...b.slice(20, 100),
  `// one more`, `// and another`, ...b.slice(100, 179), `${b[179]} // changed too`, ...b.slice(180)]; };
const text = lines => `${lines.join("\n")}\n`;
await git("init", "-q", "-b", "main", ".");
for (const f of FILES) writeFileSync(join(api, f), text(base(f)));
writeFileSync(join(api, "f.md"), "# notes\n\nold\n");
await git("add", "-A");
await git("commit", "-qm", "first");
for (const f of FILES) writeFileSync(join(api, f), text(changedText(f)));
writeFileSync(join(api, "f.md"), "# notes\n\nnew\n");
await git("add", "f.md");   // all of it staged: in diff's list, not in todo's

host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: api, tabs: [{ id: "t-api", active: true }] }];
host.shared.set("ram.sp", { space: "s0", tab: "t-api", pane: null });
const view = { size: { width: 420, height: 3000 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
  gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
const rift = new R.Rift(view, { level: () => "meta" });
rift.bins[""] = RIFT;
const draw = () => rift.render(view.size.width, view.size.height, cx);
const top = realpathSync(api);
const keyOf = path => `rf:s0\u0000${top}\u0000${path}`;
const ids = t => flatten(withId(t, "rift-list")).map(idOf).filter(id => id?.startsWith("rift-r"));
const press = k => {
  const one = [...k].length === 1, up = one && k !== k.toLowerCase();
  assert(rift.key({ key: one ? k.toLowerCase() : k, key_char: one ? k : null, modifiers: up ? { shift: true } : {} }, cx), `${k} is Rift's`);
};
const idle = () => !inflight && !rift.busy && !rift.loading && [...rift.opened.values()].every(e => !e.loading)
  && !(rift.acts?.length);
const riftRuns = from => host.execs.filter(e => e.command === RIFT && e.at >= from && e.args[0] !== "version").map(e => e.args[0]);
const settled = async () => { await quiet(); for (let i = 0; i < 50 && (dirty || !idle()); i++) { dirty = false; draw(); await quiet(); } draw(); };
const rowAt = id => { rift.build(); const i = rift.rows.findIndex(r => r.id === id); assert(i >= 0, `no row ${id}`); rift.moveTo(i, cx); };
const lineIds = (path, hi) => { const e = rift.opened.get(keyOf(path)); assert(e?.diff, `${path} open`);
  return e.diff.hunks[hi].lines.map((l, li) => [l, `rl:${e.n}:${hi}:${li}`]).filter(([l]) => l.kind === "+" || l.kind === "-"); };
const bgOf = (t, id) => op(withId(t, `rift-${id}`), "bg")?.[0] ?? null;
const struck = (t, id) => flatten(withId(t, `rift-${id}`)).some(n => n.ops.some(([k]) => k === "line_through"));

// One measurement: ACT at t0, then each render (after a notify) is checked:
// SHOWN(tree) the first time, CONFIRMED(tree) with the panel idle.
async function measure(name, act, shown, confirmed) {
  draw(); await settled();
  dirty = false;
  const trace = [];
  const t0 = performance.now();
  await act();
  if (process.env.BENCH_TRACE) trace.push(`key ${(performance.now() - t0).toFixed(1)}`);
  dirty = true;
  let tShown = null, tDone = null;
  const draws = [];
  while (performance.now() - t0 < 20000) {
    if (dirty) {
      dirty = false;
      const d0 = performance.now() - t0;
      const t = draw(), now = performance.now() - t0;
      draws.push(now);
      if (process.env.BENCH_TRACE && draws.length <= 3) trace.push(`draw ${d0.toFixed(1)}-${now.toFixed(1)}`);
      if (tShown === null && shown(t)) tShown = now;
      if (tShown !== null && idle() && confirmed(t)) { tDone = now; break; }
    }
    await new Promise(r => setImmediate(r));
    if (!dirty && idle() && tShown !== null) { dirty = true; }
  }
  if (tShown === null || tDone === null) {
    const t = draw();
    console.error(`${name}: shown ${tShown}, idle ${idle()} (inflight ${inflight}, busy ${rift.busy}, loading ${rift.loading}, acts ${rift.acts?.length})`,
      ids(t).slice(0, 12), rift.error, rift.note);
  }
  assert(tShown !== null && tDone !== null, `${name}: never ${tShown === null ? "shown" : "confirmed"}`);
  await sleep(300); await settled();
  const runs = riftRuns(t0);
  // The program's answer to the action itself, and the first render after it.
  const own = host.execs.find(e => e.command === RIFT && e.at >= t0 && ["stage", "discard", "undo", "apply", "patch"].includes(e.args[0]));
  const answered = own?.end == null ? null : draws.find(x => x >= own.end - t0) ?? tDone;
  // BENCH_TRACE=1: each run of the program, from the key (ms), and the two renders.
  if (process.env.BENCH_TRACE) console.log(`${name}: shown ${tShown.toFixed(1)} confirmed ${tDone.toFixed(1)} | `
    + host.execs.filter(e => e.at >= t0 && e.args[0] !== "version").map(e => `${e.command === RIFT ? "rift " : `${e.command} `}${e.args[0]} ${(e.at - t0).toFixed(1)}-${e.end === null ? "?" : (e.end - t0).toFixed(1)}`).join(", ") + ` | ${trace.join(", ")}`);
  if (errors.length) throw errors[0];
  return { shown: tShown, answered, done: tDone, runs: runs.length, what: runs };
}

const results = {};
const add = (name, r) => { (results[name] ??= []).push(r); };
try {
  draw(); await settled();
  for (const f of FILES) { rowAt(keyOf(f)); press("l"); await settled(); }
  assert.equal(rift.opened.size, 5, "five diffs open");
  // todo, staged and show visited once each (todo and staged with diffs open),
  // so b has a view to come back to.
  press("b"); await settled();
  assert.equal(rift.source().kind, "todo");
  for (const f of ["a.ts", "b.ts"]) { rowAt(keyOf(f)); press("l"); await settled(); }
  press("b"); await settled();
  assert.equal(rift.source().kind, "staged");
  rowAt(keyOf("f.md")); press("l"); await settled();
  press("b"); await settled();
  assert.equal(rift.source().kind, "show");
  press("b"); await settled();
  assert.equal(rift.source().kind, "diff");
  for (let k = 0; k < RUNS; k++) {
    // m on a.ts's first change, then m again (the review back), then m and u.
    const mLines = () => lineIds("a.ts", 0);
    rowAt(mLines()[0][1]);
    const other = () => mLines()[1][1];
    const reviewed = t => [ADD_BG_OK, DEL_BG_OK].includes(bgOf(t, other()));
    const plain = t => [ADD_BG, DEL_BG].includes(bgOf(t, other()));
    add("m: review a change", await measure("m", () => press("m"), reviewed, reviewed));
    assert.match(await git("diff", "--cached", "--", "a.ts"), /\/\/ changed/, "staged");
    add("m: take the review back", await measure("m again", () => press("m"), plain, plain));
    assert.equal(await git("diff", "--cached", "--", "a.ts"), "", "unstaged");
    await measure("m (for u)", () => press("m"), reviewed, reviewed);
    add("u: after m", await measure("u", () => press("u"), plain, plain));
    assert.equal(await git("diff", "--cached", "--", "a.ts"), "", "undone");
    // d on b.ts's second change (two added lines), yes; then u.
    const dIds = lineIds("b.ts", 1).map(x => x[1]);
    rowAt(dIds[0]);
    press("d");
    assert.equal(host.overlays.at(-1)?.props?.role, "rift-ask", "d asks");
    const hunksOf = path => rift.opened.get(keyOf(path))?.diff?.hunks?.length ?? 0;
    const anyStruck = t => flatten(withId(t, "rift-list")).some(n => n.ops.some(([k2]) => k2 === "line_through"));
    const gone = t => dIds.every(id => struck(t, id)) || hunksOf("b.ts") === 2;
    const reallyGone = t => hunksOf("b.ts") === 2 && !anyStruck(t) && !readFileSync(join(api, "b.ts"), "utf8").includes("// one more");
    add("d: after yes", await measure("d", () => host.shared.set("ram.rift.do", { at: Math.max(Date.now(), rift.lastReq + 1), action: "yes", arg: null }),
      gone, reallyGone));
    const back = t => hunksOf("b.ts") === 3 && !anyStruck(t) && dIds.every(id => withId(t, `rift-${id}`));
    add("u: after d", await measure("u", () => press("u"), back, back));
    assert(readFileSync(join(api, "b.ts"), "utf8").includes("// one more"), "put back");
    // p: code on a line of c.ts (it waits), then Enter; then u.
    const cIds = lineIds("c.ts", 0);
    rowAt(cIds[cIds.length - 1][1]);
    host.clipboard = `bench_${k}();`;
    add("p: code on a line (waits)", await measure("p", () => press("p"), t => Boolean(withId(t, "rift-rk:head")), t => Boolean(withId(t, "rift-rk:head"))));
    const rowsWith = (t, re, code) => flatten(withId(t, "rift-list")).some(n => re.test(idOf(n) ?? "") && textOf(n).join("").includes(code));
    const inFile = t => rowsWith(t, /^rift-r[lk]:/, `bench_${k}();`) && !textOf(withId(t, "rift-rk:head") ?? { kids: [], ops: [] }).includes("WAITING");
    const landed = t => !withId(t, "rift-rk:head") && rowsWith(t, /^rift-rl:/, `bench_${k}();`);
    add("p: Enter (it goes in)", await measure("enter", () => press("enter"), inFile, landed));
    const out = t => !rowsWith(t, /^rift-r[lk]:/, `bench_${k}();`);
    add("u: after p, Enter", await measure("u (after p)", () => press("u"), out, out));
    // p: a diff pasted on the list (a line added to d.ts), then Esc.
    rowAt("rs:s0");
    host.clipboard = "--- a/d.ts\n+++ b/d.ts\n@@ -1,1 +1,2 @@\n const d_ts_1 = 1;\n+// pasted\n";
    const head = t => Boolean(withId(t, "rift-rx:head") || withId(t, "rift-ri:head"));
    const change = t => Boolean(withId(t, "rift-rx:head")) && flatten(withId(t, "rift-list")).some(n => /^rift-rx:d\.ts$/.test(idOf(n) ?? ""));
    add("p: a diff on the list", await measure("p diff", () => press("p"), head, change));
    press("escape"); await settled();
    // b round: diff -> todo -> staged -> show -> diff, each with what it kept.
    const viewIs = (kind, has) => t => rift.source().kind === kind && has(ids(t));
    const openIn = (l, path) => l.some(id => id.startsWith(`rift-rl:${rift.opened.get(keyOf(path))?.n}:`));
    const todoView = l => !l.includes(`rift-${keyOf("f.md")}`) && l.includes(`rift-${keyOf("a.ts")}`) && openIn(l, "a.ts");
    // (staged: only f.md is, all of it; its diff open again.)
    const stagedView = l => l.includes(`rift-${keyOf("f.md")}`) && FILES.every(f => !l.includes(`rift-${keyOf(f)}`)) && openIn(l, "f.md");
    const showView = l => l.includes(`rift-${keyOf("f.md")}`) && l.some(id => id.startsWith("rift-rk:s0:"));
    const diffView = l => l.includes(`rift-${keyOf("f.md")}`) && !l.some(id => id.startsWith("rift-rk:s0:")) && FILES.every(f => l.includes(`rift-${keyOf(f)}`))
      && openIn(l, "e.ts");
    rowAt("rs:s0");
    add("b: to todo", await measure("b todo", () => press("b"), viewIs("todo", todoView), viewIs("todo", todoView)));
    add("b: to staged", await measure("b staged", () => press("b"), viewIs("staged", stagedView), viewIs("staged", stagedView)));
    add("b: to show", await measure("b show", () => press("b"), viewIs("show", showView), viewIs("show", showView)));
    add("b: to diff", await measure("b diff", () => press("b"), viewIs("diff", diffView), viewIs("diff", diffView)));
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const out = {};
console.log(`RAM ${HOME}, rift ${RIFT}, ${RUNS} rounds (ms: median, fastest-slowest; runs of rift from the key until all is quiet)`);
const span = xs => `${med(xs).toFixed(1).padStart(6)} (${Math.min(...xs).toFixed(1)}-${Math.max(...xs).toFixed(1)})`;
for (const [name, rs] of Object.entries(results)) {
  const s = rs.map(r => r.shown), a = rs.map(r => r.answered).filter(x => x !== null), d = rs.map(r => r.done), n = rs.map(r => r.runs);
  out[name] = { shown: med(s), answered: a.length ? med(a) : null, done: med(d), runs: med(n), what: rs[0].what };
  console.log(`${name.padEnd(28)} shown ${span(s)}  answered ${a.length ? span(a) : "     -".padEnd(19)}`
    + `  confirmed ${span(d)}  runs ${med(n)} [${rs[0].what.join(" ")}]`);
}
console.log(`BENCH ${JSON.stringify(out)}`);
