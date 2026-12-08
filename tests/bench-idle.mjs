// What RAM's copies do while nothing happens (round 17 part 2c, I): every
// periodic piece of work (cx.timer.every, the loops on cx.sleep, timer.after
// chains), per copy, per idle second: how often it runs, the Herdr reads it
// makes (each one builds its answer anew in Herdr: world.mjs counts them),
// the programs it runs (exec, hc), the clipboard reads, the shared values it
// changes (each re-renders every copy) and the redraws it asks for, and the
// JS time it takes here; and each copy's wake-ups (round 17 part 2d2): every
// timer call, which costs Herdr's engine its entry whatever it finds. For any
// copy of RAM:
//   RAM_HOME=<copy> node tests/bench-idle.mjs        (RAM_SECS: the idle seconds simulated, 120)
//   RAM_HOME=<copy> node --jitless tests/bench-idle.mjs
// The 28-space world of world.mjs, every space's folder a clean git
// repository, RAM's layout as Herdr keeps it (layouts/ram.json, the copies'
// resizes and shows landing in it); the clock is the bench's own (Date.now),
// stepped 10 ms at a time, so the timers fire as they would in that many
// seconds. The copies: the strip, the side column, the sticks and the hint
// bar (the peek strip went in round 17 part 3a1). States: the SP view (the
// side column's stack, the sticks), the SP view with Rift, the BP view; each
// with the window active and inactive. RAM_PLAIN=1: api's folder (the space
// SP is on, and the one you work in) isn't a repository (round 17 part
// 3fix: Rift and the BP view's GIT line look there for a git folder).
// RAM_SPACES: how many spaces the world has (28: world.mjs scene28()).
import { pathToFileURL } from "node:url";
import { makeWorld, seedShared, fakePrograms, T0 } from "./world.mjs";

const home = process.env.RAM_HOME ? pathToFileURL(process.env.RAM_HOME.replace(/\/?$/, "/")) : new URL("../", import.meta.url);
const SECS = Number(process.env.RAM_SECS ?? 120), STEP = 10, PLAIN = process.env.RAM_PLAIN === "1";
let now = T0;
Date.now = () => now;

const w = await makeWorld({ home, tag: "idle", n: Number(process.env.RAM_SPACES ?? 28) });
const { host, view, R, sc } = w;
seedShared(w, now);
fakePrograms(w);
// Herdr's layout (the copy's layouts/ram.json): the copies' resizes, shows
// and hides land in it, as Herdr's do (the stub's own run() changes only
// the copy layout() handed out).
w.data.layout = JSON.parse(await w.read("layouts/ram.json"));
{
  const find = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => find(c, id)).find(Boolean) ?? null;
  host.onRun = (name, args) => {
    const n = ["layout.resize", "layout.show", "layout.hide", "layout.toggle"].includes(name) ? find(w.data.layout, args?.id) : null;
    if (n && name === "layout.resize") n.size = args.px !== undefined ? { px: args.px } : { weight: args.weight };
    else if (n) n.hidden = name === "layout.hide" || (name === "layout.toggle" && n.hidden !== true);
  };
}
// Every local space's folder (and web-tools) a clean repository, as git answers.
host.repoOut = {};
for (const s of sc.spaces.filter(x => !x.machine)) host.repoOut[s.folder] = { top: s.folder, common: `${s.folder}/.git`, numstat: "",
  status: "# branch.oid 1234567890abcdef\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +0 -0\n", ignored: "" };
host.repoOut["/repo/web-tools"] = { top: "/repo/web-tools", common: "/repo/web-tools/.git", numstat: "",
  status: "# branch.oid 1234567890abcdef\n# branch.head main\n", ignored: "" };
if (PLAIN) delete host.repoOut["/repo/api"];
host.clipboard = "copied text";

// What each call costs, by job: the job's counters while it (and what it set off) runs.
let job = null;
const tally = new Map(), wakes = new Map();
const bump = (k, n = 1) => { if (!job) return; const t = tally.get(job) ?? {}; t[k] = (t[k] ?? 0) + n; tally.set(job, t); };
for (const k of Object.keys(host.reads)) {
  const was = host.reads[k];
  let n = was;
  Object.defineProperty(host.reads, k, { get: () => n, set: v => { bump(`read ${k}`, v - n); n = v; }, enumerable: true });
}
// readTextFile (the stub keeps each one in host.reads, as a list): a Herdr
// read too (no file here: Herdr's null, the stub's "no such file").
Object.defineProperty(host.reads, "push", { value: () => bump("read file"), enumerable: false });
// window() (host.active), machines (none here) and setShared (a changed value re-renders every copy).
let active = true;
Object.defineProperty(host, "active", { get() { bump("read window"); return active; }, set(v) { active = v; } });
const sharedSet = host.shared.set.bind(host.shared), sharedGet = Map.prototype.get.bind(host.shared);
let redrawAll = false;
host.shared.set = (k, v) => {
  const was = JSON.stringify(sharedGet(k) ?? null), next = JSON.stringify(v ?? null);
  if (was !== next) { bump(`setShared ${k}`); redrawAll = true; }
  return sharedSet(k, v);
};
const execsWas = host.execs.push.bind(host.execs), hcsWas = host.hcs.push.bind(host.hcs);
host.execs.push = e => { bump(`run ${e.command}${e.command === "git" ? " " + (e.args.find(a => !a.startsWith("-") && !["-c"].includes(a) && !a.includes("=")) ?? "") : e.command === "sh" ? (String(e.args[1]).includes("check-ignore") ? " check-ignore" : "") : ""}`); return execsWas(e); };
host.hcs.push = a => { bump(`hc ${a[0]}`); return hcsWas(a); };

// The copies' own cx: its timers (scheduled on the bench's clock), redraws asked for.
// A timer's name: the job it does (LABEL: RAM's own jobs say theirs, ui.js
// Ticker), else the job that made it, else its copy and its time.
const timers = [];
const redraw = new Set();
function cxFor(copy) {
  const named = (label, ms, kind) => label ? `${copy} ${label}` : job ?? `${copy} ${kind} (${ms} ms)`;
  const c = {
    timer: {
      every: (ms, fn, _opts, label) => { const t = { copy, ms, fn, next: now + ms, every: true, id: timers.length, name: named(label, ms, "every") }; timers.push(t);
        return { cancel() { t.dead = true; }, is_done: () => Boolean(t.dead) }; },
      after: (ms, fn, _opts, label) => { const t = { copy, ms, fn, next: now + ms, every: false, id: timers.length, name: named(label, ms, "after") }; timers.push(t);
        return { cancel() { t.dead = true; }, is_done: () => Boolean(t.dead) }; },
    },
    notify() { if (host.phase === "render") throw new Error("notify in render"); bump("notify"); redraw.add(copy); },
    sleep: ms => new Promise(r => { const t = { copy, ms, fn: () => r(), next: now + (ms ?? 0), every: false, id: timers.length, name: named(null, ms ?? 0, "sleep") }; timers.push(t); }),
    spawn: fn => { const me = job; Promise.resolve().then(() => { const was = job; job = me; try { const p = fn(c); if (p?.then) p.catch(e => host.errors.push(e)); } finally { job = was; } }); return { cancel() {} }; },
    stop_propagation() {},
    bind_keys() { return 0; },
    write_to_clipboard(t) { bump("clipboard write"); host.clipboard = t; },
    read_from_clipboard() { bump("clipboard read"); return host.clipboard; },
    open_url() {},
    focus_handle: () => ({ focus() {}, is_focused: () => false, release: () => true }),
  };
  return c;
}
// A copy made with its own cx: its timers are its own, named by where they're set.
// (A copy of RAM whose jobs make their timers through ui.js's WAKE names
// each one by its job.)
const UI = await import(await w.load("mods/ram/ui.js"));
if (UI.WAKE) UI.WAKE.after = (cx, ms, fn, label) => cx.timer.after(ms, fn, undefined, label);
const copies = [];
function make(name, role) {
  host.props = role;
  const v = new w.Ram();
  const cx = cxFor(name);
  const before = timers.length;
  v.init({}, cx);
  timers.slice(before).forEach((t, i) => { t.name = `${name} timer ${i + 1} (${t.ms} ms)`; });
  copies.push({ name, v, role, cx });
  return v;
}
// A render as Herdr makes one (a redraw asked for, or a shared value changed: every copy).
const draw = (c, as = null) => { const was = job; job = as; try { host.props = c.role; c.v.render(c.cx); } finally { job = was; } };
// What async work a step set off, run to its end (the stub's programs answer at once).
const drain = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

const map = make("strip", {}), side = make("side", { role: "side" }), rams = make("sticks", { role: "rams" }), hintCopy = make("hint bar", { role: "hint" });
map.size = { width: 1800, height: 58 }; rams.size = { width: 1800, height: 380 }; side.size = { width: 390, height: 900 }; hintCopy.size = { width: 1800, height: 26 };
// Steps the clock by MS: every timer due runs (as its job), then what it set off, then the redraws.
async function run(ms, measure) {
  const end = now + ms;
  while (now < end) {
    now += STEP;
    // (Timers run and cancelled leave the list now and then: it stays short.)
    if (timers.length > 400 && timers.filter(t => t.dead).length > timers.length / 2) {
      const live = timers.filter(t => !t.dead);
      timers.length = 0; timers.push(...live);
    }
    for (const t of timers.filter(x => !x.dead && x.next <= now).sort((a, b) => a.next - b.next)) {
      if (t.dead || t.next > now) continue;
      if (t.every) t.next += t.ms; else t.dead = true;
      const c = copies.find(x => x.name === t.copy);
      // Each timer call is a wake-up of the copy's (Herdr enters its engine
      // for it, whatever it finds).
      if (measure) wakes.set(t.copy, (wakes.get(t.copy) ?? 0) + 1);
      const was = job;
      job = measure ? t.name : null;
      const t0 = performance.now();
      try { await t.fn(c.cx); } catch (e) { host.errors.push(e); }
      await drain();
      const dt = performance.now() - t0;
      if (job) { bump("calls"); bump("ms", dt); }
      job = was;
      // Its redraws (and every copy's, for a shared value changed), as Herdr makes them.
      const again = redrawAll ? copies : copies.filter(x => redraw.has(x.name));
      redraw.clear(); redrawAll = false;
      for (const x of again) {
        const r0 = performance.now(), as = measure ? t.name : null;
        draw(x, as);
        if (as) { job = as; bump(`renders (${x.name})`); bump("ms", performance.now() - r0); job = was; }
      }
      await drain();
    }
  }
}
const STATES = [
  ["the SP view (stack, sticks)", () => { host.shared.set("ram.zoom", "meta"); host.shared.set("ram.rift.on", { meta: false }); host.shared.set("ram.sticks", true); }],
  ["the SP view with Rift", () => { host.shared.set("ram.zoom", "meta"); host.shared.set("ram.rift.on", { meta: true }); host.shared.set("ram.sticks", true); }],
  ["the BP view", () => { host.shared.set("ram.zoom", "space"); host.shared.set("ram.rift.on", { meta: false }); }],
];
const out = [];
for (const [state, set] of STATES) {
  for (const on of [true, false]) {
    set(); active = on;
    // Settle: a minute and a half of ticks (every repository looked at, every watch on), every copy drawn.
    for (const c of copies) draw(c);
    await run(90000, false);
    for (const c of copies) draw(c);
    tally.clear(); wakes.clear();
    await run(SECS * 1000, true);
    const rows = [...tally.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    out.push(`\n## ${state}, window ${on ? "active" : "inactive"} (${SECS} s; per idle second)`);
    const tot = {};
    for (const [name, t] of rows) {
      const per = Object.entries(t).filter(([k]) => k !== "calls" && k !== "ms").map(([k, n]) => `${k} ${(n / SECS).toFixed(2)}`).join(", ");
      out.push(`- ${name}: ${((t.calls ?? 0) / SECS).toFixed(2)} runs/s, ${((t.ms ?? 0) / SECS).toFixed(3)} ms/s; ${per}`);
      const copy = name.split(" ")[0] === "sticks" ? "sticks" : name.startsWith("hint") ? "hint bar" : name.split(" ")[0];
      const x = tot[copy] ??= { ms: 0, reads: 0, runs: 0, clip: 0, shared: 0, renders: 0 };
      x.ms += (t.ms ?? 0) / SECS;
      for (const [k, n] of Object.entries(t)) {
        if (k.startsWith("read ")) x.reads += n / SECS;
        if (k.startsWith("run ") || k.startsWith("hc ")) x.runs += n / SECS;
        if (k === "clipboard read") x.clip += n / SECS;
        if (k.startsWith("setShared")) x.shared += n / SECS;
        if (k.startsWith("renders")) x.renders += n / SECS;
      }
    }
    for (const c of copies) tot[c.name] ??= { ms: 0, reads: 0, runs: 0, clip: 0, shared: 0, renders: 0 };
    // The timers each copy has waiting at the end (what will wake it next).
    const pending = c => timers.filter(t => !t.dead && t.copy === c).map(t => `${Math.round((t.next - now) / 100) / 10} s`);
    out.push(`- per copy: ${Object.entries(tot).map(([c, x]) => `${c}: ${x.ms.toFixed(3)} ms, ${x.reads.toFixed(1)} Herdr reads, ${x.runs.toFixed(2)} programs, ${((wakes.get(c) ?? 0) / SECS).toFixed(2)} wake-ups, ${x.clip.toFixed(2)} clipboard reads, ${x.shared.toFixed(2)} shared changes, ${x.renders.toFixed(2)} redraws`).join("; ")}`);
    out.push(`- timers waiting at the end: ${copies.map(c => `${c.name} ${pending(c.name).length}${pending(c.name).length ? ` (in ${pending(c.name).slice(0, 6).join(", ")})` : ""}`).join("; ")}`);
  }
}
console.log(`# Idle work per copy (${home.pathname}; ${process.execArgv.includes("--jitless") ? "node --jitless" : "node"}${PLAIN ? "; api's folder isn't a repository" : ""})`);
console.log(out.join("\n"));
if (host.errors.length) { console.log(`\n(errors: ${host.errors.length}: ${String(host.errors[0]?.stack ?? host.errors[0]).split("\n").slice(0, 3).join(" | ")})`); }
process.exit(0);
