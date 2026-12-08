// How long RAM's renders take, in the strict Herdr stub verify.mjs uses
// (stub.mjs), for the states world.mjs makes (28 spaces, a big diff in Rift,
// 1000 entries in Files). For any copy of RAM:
//   RAM_HOME=<copy> node tests/bench-render.mjs
//   RAM_HOME=<copy> node --jitless tests/bench-render.mjs   (no JIT: closer to QuickJS, Herdr's interpreter)
// Each case is rendered RUNS times (after WARM untimed ones): its median and
// worst render in ms, the elements it draws, and how many times one render
// asked Herdr for something (spaces(), panes(), terminals(), keys(), theme(),
// props(), shared()...: in Herdr each such call builds its objects anew, as
// this host does). "Same" renders the state again unchanged (as every copy is
// whenever any shared value changes, a hint on hover included); "changed"
// first changes an agent's state (what the sticks and the main stick show);
// Rift's j and k press the key first. RAM_RUNS, RAM_WARM: the counts;
// RAM_ONLY: only the cases whose name has those words; RAM_SPACES: how many
// spaces the world has (28; world.mjs scene28(): each 3-6 tabs, a third of
// their terminals agents).
import { pathToFileURL } from "node:url";
import { makeWorld, seedShared, seedGit, fakePrograms, flatten } from "./world.mjs";

const home = process.env.RAM_HOME ? pathToFileURL(process.env.RAM_HOME.replace(/\/?$/, "/")) : new URL("../", import.meta.url);
const RUNS = Number(process.env.RAM_RUNS ?? 200), WARM = Number(process.env.RAM_WARM ?? 20), ONLY = process.env.RAM_ONLY ?? "";
const SPACES = Number(process.env.RAM_SPACES ?? 28);

const w = await makeWorld({ home, tag: "bench", n: SPACES });
const { host, data, cx, view, R, settle } = w;
seedShared(w, Date.now());
fakePrograms(w);
host.shared.set("ram.files.where", { "space:s0": { machine: null, dir: "/repo/big" } });

const map = view({}), rams = view({ role: "rams" }), side = view({ role: "side" }), hintCopy = view({ role: "hint" });
for (const c of [map, rams, side]) seedGit(c, w.sc);
map.size = { width: 1800, height: 58 };
rams.size = { width: 1800, height: 380 };
hintCopy.size = { width: 1800, height: 26 };
const roles = new Map([[map, {}], [rams, { role: "rams" }], [side, { role: "side" }], [hintCopy, { role: "hint" }]]);
const draw = v => R(v, roles.get(v));
// Two renders and a settle, so what the first render asked for has landed.
const ready = async v => { draw(v); await settle(); draw(v); await settle(); draw(v); };

// An agent's state flips (working <-> idle), as Herdr reports it. (jk: how many j/k presses so far.)
let flips = 0, jk = 0;
function changeAgent() {
  const a = data.agents[flips % data.agents.length], next = a.status === "working" ? "idle" : a.status === "idle" ? "working" : a.status;
  flips++;
  const agents = data.agents.map(x => x === a ? { ...x, status: next } : x);
  data.agents = agents;
  data.raw = data.raw.map(t => t.address === a.address ? { ...t, status: next, status_ms: Date.now() } : t);
  data.panes = data.panes.map(p => p.terminal === a.address ? { ...p, status: next } : p);
}

// Whether any case of a section is wanted (RAM_ONLY): a section not wanted isn't set up either.
const wanted = (...names) => !ONLY || names.some(name => ONLY.split(",").some(o => name.includes(o.trim())));
const ms = t => Number(t) / 1e6;
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const rows = [];
async function bench(name, v, { before = null, after = null } = {}) {
  if (ONLY && !ONLY.split(",").some(o => name.includes(o.trim()))) return;
  const times = [];
  let tree = null, reads = null;
  for (let i = 0; i < WARM + RUNS; i++) {
    before?.();
    const r0 = { ...host.reads };
    const t0 = process.hrtime.bigint();
    tree = draw(v);
    const t1 = process.hrtime.bigint();
    if (i === WARM) reads = Object.fromEntries(Object.entries(host.reads).map(([k, n]) => [k, n - r0[k]]));
    if (i >= WARM) times.push(ms(t1 - t0));
    after?.();
    // What the render spawned lands now and then (a reply, a timer), as in the app.
    if (i % 25 === 0) await settle(2);
  }
  const elements = flatten(tree).length;
  const total = Object.values(reads).reduce((a, b) => a + b, 0);
  rows.push({ name, median: median(times), worst: Math.max(...times), elements, reads: total,
    detail: Object.entries(reads).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") });
}

// ---- The SP view, 28 spaces: every copy that draws in it
if (wanted("SP view: the strip, same", "SP view: the strip, changed", "SP view: the sticks, same", "SP view: the sticks, changed",
  "SP view: side column (main stick), same", "SP view: side column (main stick), changed", "SP view: hint bar, same")) {
host.shared.set("ram.zoom", "meta");
side.size = { width: 390, height: 900 };
for (const v of [map, rams, side, hintCopy]) await ready(v);
await bench("SP view: the strip, same", map);
await bench("SP view: the strip, changed", map, { before: changeAgent });
await bench("SP view: the sticks, same", rams);
await bench("SP view: the sticks, changed", rams, { before: changeAgent });
await bench("SP view: side column (main stick), same", side);
await bench("SP view: side column (main stick), changed", side, { before: changeAgent });
await bench("SP view: hint bar, same", hintCopy);
}

// ---- The BP view's side column, 28 spaces
if (wanted("BP view: side column, same", "BP view: side column, changed")) {
host.shared.set("ram.zoom", "space");
side.size = { width: 340, height: 900 };
await ready(map); await ready(side);
await bench("BP view: side column, same", side);
await bench("BP view: side column, changed", side, { before: changeAgent });
}

// ---- Rift with the big diff (five files, ~2000 lines), every file open
if (wanted(...["one column", "one column, wrapped", "side by side", "side by side, wrapped"].flatMap(m =>
  [`Rift (1996 lines open): ${m}, same`, `Rift (1996 lines open): ${m}, after j or k`]))) {
host.shared.set("ram.zoom", "meta");
host.shared.set("ram.rift.on", { meta: true });
side.size = { width: 390, height: 900 };
await ready(map); await ready(side);
const rift = side.rift;
for (let i = 0; i < 40 && !rift.rows.some(r => r.kind === "file"); i++) { draw(side); await settle(); }
for (const r of rift.rows.filter(x => x.kind === "file")) rift.openFile(r, cx);
for (let i = 0; i < 40 && [...rift.opened.values()].some(e => !e.diff); i++) { await settle(); draw(side); }
const lines = rift.rows.filter(r => r.kind === "line").length;
// The cursor on a line in the middle of the first file's diff, mid-screen.
const placeCursor = () => {
  draw(side);
  const i = rift.rows.findIndex((r, k) => r.kind === "line" || r.kind === "pair" ? k > 200 : false);
  rift.at = i; rift.atId = rift.rows[i].id; rift.top = Math.max(0, i - 15);
  draw(side);
};
side.kbTake();
const key = k => { const tree = draw(side); flatten(tree).find(n => n.ops.some(o => o[0] === "id" && o[1] === "ram-side"))
  .handlers.on_key_down({ key: k, keystroke: k, key_char: k, modifiers: {} }, cx); };
const jThenK = () => key(jk++ % 2 ? "k" : "j");
const modes = [["one column", false, false, 390], ["one column, wrapped", true, false, 390],
  ["side by side", false, true, 640], ["side by side, wrapped", true, true, 640]];
for (const [label, wrap, split, width] of modes) {
  host.shared.set("ram.rift.wrap", wrap);
  host.shared.set("ram.rift.split", split);
  side.size = { width, height: 900 };
  placeCursor();
  await bench(`Rift (${lines} lines open): ${label}, same`, side);
  await bench(`Rift (${lines} lines open): ${label}, after j or k`, side, { before: jThenK });
}
host.shared.set("ram.rift.wrap", false);
host.shared.set("ram.rift.split", false);
}

// ---- Files: a folder of 1000 entries
if (wanted("Files (1000 entries), same", "Files (1000 entries), after j or k")) {
host.shared.set("ram.rift.on", { meta: false });
host.shared.set("ram.zoom", "space");
host.shared.set("ram.files.on", { space: true });
side.size = { width: 340, height: 900 };
await ready(map); await ready(side);
for (let i = 0; i < 40 && side.files.entries.length < 1000; i++) { await settle(); draw(side); }
await bench(`Files (${side.files.entries.length} entries), same`, side);
await bench(`Files (${side.files.entries.length} entries), after j or k`, side, { before: () => {
  const tree = draw(side); flatten(tree).find(n => n.ops.some(o => o[0] === "id" && o[1] === "ram-side"))
    .handlers.on_key_down({ key: jk % 2 ? "k" : "j", keystroke: jk % 2 ? "k" : "j", key_char: jk++ % 2 ? "k" : "j", modifiers: {} }, cx); } });
}

if (host.errors.length) { console.error("tasks failed:", host.errors.map(e => String(e?.stack ?? e).split("\n").slice(0, 3).join(" | "))); process.exitCode = 1; }
const pad = (s, n) => String(s).padEnd(n), num = x => x.toFixed(2).padStart(8);
console.log(`RAM at ${home.pathname} \u00b7 node ${process.version}${process.execArgv.includes("--jitless") ? " --jitless" : ""} \u00b7 ${RUNS} runs \u00b7 ${SPACES} spaces`);
console.log(`${pad("case", 58)}  median ms  worst ms  elements  host reads`);
for (const r of rows) console.log(`${pad(r.name, 58)}${num(r.median)}  ${num(r.worst)}  ${String(r.elements).padStart(8)}  ${String(r.reads).padStart(6)}  (${r.detail})`);
process.exit(process.exitCode ?? 0);
