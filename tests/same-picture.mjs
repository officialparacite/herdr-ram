// The same picture: RAM as it is draws exactly what a copy of it from before
// drew, for the same states (round 17 part 2a: renders made cheaper must draw
// the same). Both copies run one scenario, each in a world of its own
// (world.mjs: the strict Herdr stub, a host that builds new objects for every
// read as Herdr does, 28 spaces, a big diff in Rift, 1000 entries in Files, a
// clock that only moves when the scenario says), each in its own process (no
// module, clock or storage is shared). After every step each copy's element
// tree, the hints it drew and what it did (commands run, shared values
// written, windows opened, notices) must be the same. Apart, on purpose: the
// SP\u25b8 mark's pulse in the sticks (it pulses only for a few seconds now;
// verify.mjs checks when), which is taken out of both trees before they're
// compared.
//   RAM_BEFORE=<copy> node tests/same-picture.mjs              this copy against <copy>
//   RAM_BEFORE=<copy> RAM_HOME=<copy2> node tests/same-picture.mjs
// RAM_BEFORE must name a copy of RAM to compare with (a folder with
// mods/ram/main.js): without it, it says how to run it and fails; verify.mjs
// runs it only when RAM_BEFORE is set, and says it skipped it otherwise.
// It prints how many steps and parts it compared, or the first difference.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeWorld, seedShared, seedGit, fakePrograms, flatten, idOf, withId, T0 } from "./world.mjs";

const me = fileURLToPath(import.meta.url);
const strip = p => p.replace(/\/+$/, "");

// ---------------------------------------------------------------- the parent: both copies, compared

if (process.argv[2] !== "--world") {
  const after = strip(process.env.RAM_HOME ?? fileURLToPath(new URL("../", import.meta.url)));
  if (!process.env.RAM_BEFORE) {
    console.error("same picture: RAM_BEFORE names no copy to compare with (RAM_BEFORE=<a copy of RAM from before> node tests/same-picture.mjs)");
    process.exit(2);
  }
  const before = strip(process.env.RAM_BEFORE);
  if (!existsSync(`${before}/mods/ram/main.js`)) { console.error(`same picture: no copy of RAM at ${before} (RAM_BEFORE): nothing to compare with`); process.exit(1); }
  // Each copy's records go to a file of its own (they're big: every tree whole).
  const dir = mkdtempSync(`${tmpdir()}/ram-same-picture-`);
  const run = (home, name) => new Promise(res => {
    const file = `${dir}/${name}.jsonl`;
    const p = spawn(process.execPath, [me, "--world", home, file], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", d => { err += d; });
    p.on("close", code => res({ code, err, out: code === 0 ? readFileSync(file, "utf8") : "" }));
  });
  const [b, a] = await Promise.all([run(before, "before"), run(after, "after")]);
  rmSync(dir, { recursive: true, force: true });
  for (const [what, r] of [["before", b], ["after", a]]) {
    if (r.code !== 0) { console.error(`same picture: the ${what} copy's run failed (exit ${r.code}):\n${r.err.slice(-4000)}`); process.exit(1); }
  }
  const lines = s => s.split("\n").filter(Boolean).map(l => JSON.parse(l));
  const B = lines(b.out), A = lines(a.out);
  // The first place two serialized trees differ: the ids (or kinds) down to it.
  const where = (x, y, path = []) => {
    if (typeof x !== "object" || typeof y !== "object" || !x || !y) return x === y ? null : { path, x, y };
    const name = x.id ?? x.k;
    for (const f of ["k", "o", "h"]) if (JSON.stringify(x[f]) !== JSON.stringify(y[f])) return { path: [...path, name], field: f, x: x[f], y: y[f] };
    if ((x.c ?? []).length !== (y.c ?? []).length) return { path: [...path, name], field: "children", x: (x.c ?? []).length, y: (y.c ?? []).length };
    for (let i = 0; i < x.c.length; i++) { const d = where(x.c[i], y.c[i], [...path, name]); if (d) return d; }
    return null;
  };
  let parts = 0;
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const x = B[i], y = A[i];
    if (!x || !y || x.step !== y.step || x.copy !== y.copy) {
      console.error(`same picture: the runs went apart at record ${i}: before ${x?.step}/${x?.copy}, after ${y?.step}/${y?.copy}`);
      process.exit(1);
    }
    const said = `step "${x.step}", ${x.copy}`;
    for (const f of ["effects", "hints"]) if (JSON.stringify(x[f]) !== JSON.stringify(y[f])) {
      console.error(`same picture: ${said}: its ${f} differ\n  before ${JSON.stringify(x[f]).slice(0, 1500)}\n  after  ${JSON.stringify(y[f]).slice(0, 1500)}`);
      process.exit(1);
    }
    if (x.tree !== undefined) {
      const d = where(x.tree, y.tree);
      if (d) {
        console.error(`same picture: ${said}: the trees differ at ${d.path.join(" > ")}${d.field ? ` (${d.field})` : ""}\n`
          + `  before ${JSON.stringify(d.x).slice(0, 1500)}\n  after  ${JSON.stringify(d.y).slice(0, 1500)}`);
        process.exit(1);
      }
      parts += x.n;
    }
  }
  const steps = new Set(B.map(r => r.step)).size;
  console.log(`same picture: ${steps} steps, ${B.length} renders, ${parts} parts drawn the same as the copy at ${before}`);
  process.exit(0);
}

// ---------------------------------------------------------------- a child: one copy's run

const home = pathToFileURL(`${strip(process.argv[3])}/`);
// The clock: it moves only when a step moves it.
let clock = T0;
Date.now = () => clock;
const tick = ms => { clock += ms; };

// ui.js's hint() says what it was given (globalThis.__ramHint): one line added, in both copies.
const HINT_FN = 'export function hint(el, id, text, key = "", depth = 0, also = null) {';
const transform = (path, text) => {
  if (path !== "mods/ram/ui.js") return text;
  if (text.split(HINT_FN).length !== 2) throw new Error("ui.js has no hint() of the shape same-picture.mjs reports from");
  return text.replace(HINT_FN, `${HINT_FN}\n  globalThis.__ramHint?.(id, text, key, depth);`);
};
const w = await makeWorld({ home, tag: "same-picture", transform });
const { host, data, cx, view, R, stub } = w;
const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };

// What each render's hint() calls said (ui.js's hint() reports them here: the
// loader adds that one line to it, in both copies).
let hints = [];
globalThis.__ramHint = (id, text, key, depth) => { hints.push([id, text, key, depth]); };
// What the copies did between two records: commands, shared values, windows, notices.
let effects = [];
const set0 = host.shared.set.bind(host.shared);
host.shared.set = (k, v) => { effects.push(["shared", k, JSON.stringify(v ?? null)]); return set0(k, v); };
const onRun0 = host.onRun;
host.onRun = (name, args) => { effects.push(["run", name, JSON.stringify(args ?? null)]); onRun0?.(name, args); };
const notes0 = host.notes.push.bind(host.notes), overlays0 = host.overlays.push.bind(host.overlays);
host.notes.push = n => { effects.push(["notify", JSON.stringify(n)]); return notes0(n); };
host.overlays.push = o => { effects.push(["open", JSON.stringify(o)]); return overlays0(o); };

// A tree as JSON: each part's kind, its ops (a hover style as the ops it
// sets), its handlers' names and its children. The SP\u25b8 mark's pulse in the
// sticks (a ptr- part's opacity loop) is left out, and so is how many
// characters Rift's hidden advance probe (rift-advance: never drawn) holds:
// that's the probe's length, not the picture (which characters it is stays).
const PULSE = ["loop", "opacity", { from: 0.45, to: 1, period: 1000 }];
const isPulse = (n, op) => /^ptr-/.test(idOf(n) ?? "") && JSON.stringify(op) === JSON.stringify(PULSE);
const probeText = (n, k) => idOf(n) === "rift-advance" && typeof k === "string" ? `${[...new Set(k)].join("")}\u2026` : k;
// (Round 17 part 2d2: the screen-scale probe a quarter window px tall,
// rift-scale-fine, beside the half px one: never seen, and a copy of RAM
// from before has none. Left out of both.)
const unseen = k => typeof k === "object" && k !== null && idOf(k) === "rift-scale-fine";
function ser(n) {
  if (typeof n !== "object" || n === null) return n;
  const ops = n.ops.filter(op => !isPulse(n, op)).map(op => op.map(a => {
    if (typeof a !== "function") return a;
    const style = stub.div();
    try { a(style); } catch (e) { return `fn threw ${e?.message}`; }
    return { style: ser(style) };
  }));
  const id = idOf(n);
  return { k: n.kind, ...(id !== undefined ? { id } : {}), o: ops, h: Object.keys(n.handlers).sort(), c: n.kids.filter(k => !unseen(k)).map(k => ser(probeText(n, k))) };
}

const out = [];
let lastTree = new Map();
function record(step, copy, tree) {
  const rec = { step, copy, effects, hints };
  effects = []; hints = [];
  if (tree !== undefined) { rec.tree = ser(tree); rec.n = flatten(tree).length; lastTree.set(copy, tree); }
  out.push(JSON.stringify(rec));
}

// ---- The copies, as the layout has them
seedShared(w, T0);
fakePrograms(w);
host.shared.set("ram.files.where", { "space:s0": { machine: null, dir: "/repo/big" } });
const map = view({}), rams = view({ role: "rams" }), side = view({ role: "side" }), hintCopy = view({ role: "hint" });
for (const c of [map, rams, side]) seedGit(c, w.sc);
map.size = { width: 1800, height: 58 };
rams.size = { width: 1800, height: 380 };
side.size = { width: 390, height: 900 };
hintCopy.size = { width: 1800, height: 26 };
const COPIES = { strip: [map, {}], sticks: [rams, { role: "rams" }], side: [side, { role: "side" }], hint: [hintCopy, { role: "hint" }] };
// One step: ACT, then each of the copies (default: every one) drawn and
// recorded, what they spawned let land, and drawn again.
async function step(name, act = null, copies = Object.keys(COPIES)) {
  tick(1000);
  if (act) await act();
  record(name, "act");
  for (const c of copies) { const [v, role] = COPIES[c]; record(name, c, R(v, role)); }
  await settle();
  for (const c of copies) { const [v, role] = COPIES[c]; record(`${name} (landed)`, c, R(v, role)); }
}
// A handler of part ID in COPY's last tree.
const handler = (copy, id, name) => {
  const n = withId(lastTree.get(copy), id);
  if (!n?.handlers[name]) throw new Error(`no ${name} on ${id} in ${copy}`);
  return n.handlers[name];
};
const key = (k, ch = k, mods = {}) => handler("side", "ram-side", "on_key_down")({ key: k, keystroke: k, key_char: ch, modifiers: mods }, cx);
// Herdr's data changes as it would report them (new objects).
const setAgent = (address, status) => {
  data.agents = data.agents.map(a => a.address === address ? { ...a, status } : a);
  data.raw = data.raw.map(t => t.address === address ? { ...t, status, status_ms: clock } : t);
  data.panes = data.panes.map(p => p.terminal === address ? { ...p, status } : p);
};
const setTab = (tabId, change) => {
  data.spaces = data.spaces.map(s => ({ ...s, tabs: s.tabs.map(t => t.id === tabId ? { ...t, ...change } : t) }));
};
const git = change => { for (const c of [map, rams, side]) change(c.gitInfo.git); };
const agentAt = k => data.agents[k].address;

// ---- The SP view, 28 spaces
await step("SP view: first look");
await step("SP view: the same again");
await step("a tab renamed", () => setTab("tab2-1", { name: "renamed tab", named: true }));
await step("an agent needs you", () => setAgent(agentAt(4), "blocked"));
await step("an agent is done", () => setAgent(agentAt(6), "done"));
await step("an agent works again", () => setAgent(agentAt(4), "working"));
await step("SP moves to another space", () => host.shared.set("ram.sp", { space: "s5", tab: "tab5-2", pane: null }));
await step("SP moves to another tab", () => host.shared.set("ram.sp", { space: "s5", tab: "tab5-0", pane: null }));
await step("a file's counts change", () => git(g => { const k = JSON.stringify([null, "/repo/api"]); g[k] = { ...g[k], files: g[k].files.map((f, i) => i ? f : { ...f, add: f.add + 5 }) }; }));
await step("a space's repo goes dirty", () => git(g => { const k = JSON.stringify([null, "/repo/web"]); g[k] = { ...g[k], dirty: 2,
  files: [{ xy: "M", state: ".M", status: "M", path: "a.ts", add: 1, del: 0, binary: false }, { xy: "?", state: "??", status: "A", fresh: true, path: "b.ts", add: 3, del: 0, binary: false }] }; }));
await step("the window goes inactive", () => { host.active = false; });
await step("the window is active again", () => { host.active = true; });
await step("the sticks narrower", () => { rams.size = { width: 1200, height: 300 }; });
await step("the sticks wider and taller", () => { rams.size = { width: 2400, height: 520 }; });
await step("zoom 1.25", () => { host.zoom = 1.25; });
await step("zoom back", () => { host.zoom = undefined; });
await step("another theme's colors", () => { data.colors = { ...data.colors, border: "#2a4a3a", dim: "#5f7f6e", muted: "#a0c0ac" }; });
await step("the pointer on a tab chip", () => handler("strip", "tabchip-tab0-1", "on_hover")(true, cx));
await step("the pointer off it", () => handler("strip", "tabchip-tab0-1", "on_hover")(false, cx));
await step("the pointer on a frame", () => handler("sticks", "frame-tab1-1", "on_hover")(true, cx));
await step("the pointer off the frame", () => handler("sticks", "frame-tab1-1", "on_hover")(false, cx));
await step("navigate mode on a space", () => host.shared.set("navigate.space", { id: "s3", at: clock }));
await step("navigate mode off", () => host.shared.set("navigate.space", null));
await step("a tab closes", () => { data.spaces = data.spaces.map(s => s.id === "s4" ? { ...s, tabs: s.tabs.slice(0, -1) } : s);
  data.panes = data.panes.filter(p => p.tab !== "tab4-2"); });
await step("a new space", () => { data.spaces = [...data.spaces, { id: "s99", name: "fresh", index: data.spaces.length + 1, machine: null,
  active: false, folder: "/repo/fresh", tabs: [{ id: "tab99-0", name: "1", named: false, index: 1, active: true, settled: false, status: null, panes: 1 }] }]; });
await step("the space shown changes", () => { data.spaces = data.spaces.map(s => ({ ...s, active: s.id === "s2" })); });
await step("the sticks hidden (P)", () => host.shared.set("ram.sticks", false));
await step("the sticks back", () => host.shared.set("ram.sticks", true));
await step("follow on", () => host.shared.set("ram.follow", true));
await step("follow off", () => host.shared.set("ram.follow", false));

// ---- The BP view
await step("BP view", () => host.shared.set("ram.zoom", "space"), ["strip", "side", "hint"]);
await step("BP view: an agent needs you", () => setAgent(agentAt(9), "blocked"), ["strip", "side", "hint"]);
await step("BP view: a tab renamed", () => setTab("tab2-0", { name: "build", named: true }), ["strip", "side", "hint"]);
await step("BP view: the column narrower", () => { side.size = { width: 300, height: 700 }; }, ["strip", "side", "hint"]);
await step("BP view: the column wider", () => { side.size = { width: 420, height: 980 }; }, ["strip", "side", "hint"]);

// ---- Rift, in the SP view, with the big diff
await step("Rift", () => { host.shared.set("ram.zoom", "meta"); host.shared.set("ram.rift.on", { meta: true }); side.size = { width: 390, height: 900 };
  data.spaces = data.spaces.map(s => ({ ...s, active: s.id === "s0" })); host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null }); },
["side", "hint"]);
await step("Rift: its scan landed", null, ["side", "hint"]);
await step("Rift: every file open", () => { for (const r of side.rift.rows.filter(x => x.kind === "file")) side.rift.openFile(r, cx); }, ["side", "hint"]);
await step("Rift: the diffs landed", null, ["side", "hint"]);
await step("Rift: the keyboard", () => side.kbTake(), ["side", "hint"]);
const keys = [["j"], ["j"], ["j"], ["k"], ["G"], ["k"], ["k"], ["g"], ["g"], ["j"], ["ctrl-d", "d", { control: true }], ["j"], ["ctrl-d", "d", { control: true }],
  ["k"], ["space"], ["j"], ["v"], ["j"], ["j"], ["escape"], ["escape"]];
for (const [k, ch, mods] of keys) await step(`Rift: ${k}`, () => key(k, ch ?? k, mods ?? {}), ["side", "hint"]);
for (let i = 0; i < 12; i++) await step(`Rift: j (${i + 1})`, () => key("j"), ["side", "hint"]);
await step("Rift: w (wrap)", () => key("w"), ["side", "hint"]);
for (const k of ["j", "j", "k", "G", "k", "k"]) await step(`Rift wrapped: ${k}`, () => key(k), ["side", "hint"]);
await step("Rift wrapped: the screen's scale and the font's width measured", () => {
  handler("side", "rift-scale", "on_size_change")({ width: 1, height: 0.5 }, cx);
  // (A font 8.2 px a character: the probe's own characters that wide, however many it has.)
  const probe = withId(lastTree.get("side"), "rift-advance"), n = probe.kids.find(k => typeof k === "string").length;
  handler("side", "rift-advance", "on_size_change")({ width: n * 8.2, height: 15 }, cx);
}, ["side", "hint"]);
for (const k of ["j", "k", "k"]) await step(`Rift wrapped, measured: ${k}`, () => key(k), ["side", "hint"]);
await step("Rift wrapped: narrower", () => { side.size = { width: 330, height: 900 }; }, ["side", "hint"]);
await step("Rift wrapped: zoom 1.25", () => { host.zoom = 1.25; }, ["side", "hint"]);
await step("Rift wrapped: zoom back", () => { host.zoom = undefined; }, ["side", "hint"]);
await step("Rift: wider, side by side (|)", () => { side.size = { width: 640, height: 900 }; key("|"); }, ["side", "hint"]);
for (const k of ["j", "k", "j", "j"]) await step(`Rift side by side, wrapped: ${k}`, () => key(k), ["side", "hint"]);
await step("Rift side by side: w (one row each)", () => key("w"), ["side", "hint"]);
for (const k of ["j", "k", "G", "k"]) await step(`Rift side by side: ${k}`, () => key(k), ["side", "hint"]);
await step("Rift: a diff read again (an agent's edit)", () => { host.rift.edit = "    let changed = 1;"; git(g => {
  const k = JSON.stringify([null, "/repo/api"]); g[k] = { ...g[k], stamp: (g[k].stamp ?? 0) + 1 }; }); side.rift.tick(cx); }, ["side", "hint"]);
await step("Rift: read again, landed", null, ["side", "hint"]);
await step("Rift: another theme's colors", () => { data.colors = { ...data.colors, ansi5: "#ff00aa", selected: "#203a2c" }; }, ["side", "hint"]);
await step("Rift: one column again (|)", () => key("|"), ["side", "hint"]);
for (const k of ["k", "k", "l", "h", "j"]) await step(`Rift one column: ${k}`, () => key(k), ["side", "hint"]);
await step("Rift: the files closed (Esc)", () => { key("escape"); key("escape"); }, ["side", "hint"]);

// ---- Files, in the BP view: a folder of 1000 entries
await step("Files", () => { host.shared.set("ram.rift.on", { meta: false }); host.shared.set("ram.zoom", "space"); host.shared.set("ram.files.on", { space: true });
  side.size = { width: 340, height: 900 }; }, ["side", "hint"]);
await step("Files: listed", null, ["side", "hint"]);
await step("Files: the keyboard", () => side.kbTake(), ["side", "hint"]);
for (const k of ["j", "j", "k", "G", "k", "g", "g", "j", "space", "j"]) await step(`Files: ${k}`, () => key(k), ["side", "hint"]);
await step("Files: sorted by size", () => host.shared.set("ram.files.sort", { key: "size", desc: true }), ["side", "hint"]);
await step("Files: hidden files shown", () => host.shared.set("ram.files.hidden", true), ["side", "hint"]);
await step("Files: narrower", () => { side.size = { width: 260, height: 900 }; }, ["side", "hint"]);

if (host.errors.length) { console.error(host.errors.map(e => String(e?.stack ?? e).split("\n").slice(0, 4).join("\n")).join("\n---\n")); process.exit(1); }
writeFileSync(process.argv[4], out.join("\n") + "\n");
process.exit(0);
