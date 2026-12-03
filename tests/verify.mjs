// RAM layout checks. Static fixtures only: reads the RAM files, starts no
// Herdr, core, network or browser, and writes nothing.
//   node tests/verify.mjs                                   this package's files
//   RAM_HOME=~/.config/herdr-app node tests/verify.mjs      an installed copy whose
//                                                           keys.json is this one's
// (the hints they check come from keys.json: a home with direct keys of its own,
// e.g. Herdr's default ctrl-, for Settings, shows those instead).
// Besides RAM it checks the ^b key bar (mods/prefix), ^b w's navigate mode and
// the ⌘+/⌘- mods (text-bigger, text-smaller). Where the home also has the
// Traveler or Night City layout, it checks their navigate marks too.
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const home = process.env.RAM_HOME ? new URL(`file://${process.env.RAM_HOME.replace(/\/$/, "")}/`) : new URL("../", import.meta.url);
const read = path => readFile(new URL(path, home), "utf8");
const has = path => access(new URL(path, home)).then(() => true, () => false);
// The key bar and the text-size mods are prefix, text-bigger and text-smaller in the
// owner's own setup (the private branch), and ram-prefix, ram-text-bigger and
// ram-text-smaller in the package others install (main), so they can't clash with
// another layout's mods.
const BAR = (await has("mods/ram-prefix/main.js")) ? "ram-prefix" : "prefix";
const [BIG, SMALL] = BAR === "ram-prefix" ? ["ram-text-bigger", "ram-text-smaller"] : ["text-bigger", "text-smaller"];
// The package itself (it has a RECIPE.md), not a Herdr home it was installed in.
const PACKAGE = await has("RECIPE.md");
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const walk = n => [n, ...(n.children ?? []).flatMap(walk)];

// ---- Layout -----------------------------------------------------------------
const layout = JSON.parse(await read("layouts/ram.json"));
const nodes = walk(layout), byId = id => nodes.find(n => n.id === id);
assert.equal(new Set(nodes.map(n => n.id)).size, nodes.length, "ids are unique");
assert.deepEqual(nodes.map(n => n.id), ["ram-root", "ram-map", "ram-work", "sidebar", "ram-main", "ram-terminals", "ram-rams", "ram-peek", "ram-hint"]);
// The hint bar: a thin block along the bottom, under everything else.
assert.deepEqual([layout.children.at(-1).id, byId("ram-hint").content, byId("ram-hint").size, byId("ram-hint").hidden],
  ["ram-hint", { mod: "ram", props: { role: "hint" } }, { px: 26 }, undefined]);
assert.equal(layout.theme, "ram");
assert.equal(layout.titlebar, "none");
assert.equal(layout.preview, "layouts/ram.svg");
assert((await read("layouts/ram.svg")).includes("<svg"));
assert.deepEqual([byId("ram-map").content, byId("ram-map").size, byId("ram-map").window_drag], [{ mod: "ram" }, { px: 74 }, true]);
assert.deepEqual([byId("sidebar").content, byId("sidebar").size], [{ mod: "ram", props: { role: "side" } }, { px: 340 }]);
// The side column's edge drags (the ram-work row's gap is the handle), down to 240 px;
// nothing else does.
assert.deepEqual([byId("ram-work").resizable, byId("sidebar").min], [true, 240]);
assert(byId("ram-root").resizable === false && byId("ram-main").resizable === false, "only the side column's edge drags");
const prefixKeys = JSON.parse(await read("keys.json"))[`mod:${BAR}`];
assert.equal(prefixKeys.b, `${BAR}.layout.toggle:sidebar`, "ctrl-b b toggles the node RAM calls sidebar");
// The bar's name, its folder, RAM's name for it and its keys agree.
assert((await read(`mods/${BAR}/main.js`)).includes(`const NAME = "${BAR}";`), "the bar knows its own name");
assert((await read("mods/ram/ui.js")).includes(`export const BAR = "${BAR}";`), "RAM looks up the bar's keys by that name");
assert(Object.values(prefixKeys).every(a => a.startsWith(`${BAR}.`)), "every second key is one of the bar's");
if (PACKAGE && BAR === "ram-prefix") assert.deepEqual(Object.keys(JSON.parse(await read("keys.json"))).sort(), ["global", `mod:${BAR}`],
  "the package's keys are only the ones RAM needs: no terminal keys of the owner's");
assert.deepEqual([byId("ram-peek").content, byId("ram-peek").size, byId("ram-peek").hidden], [{ mod: "ram", props: { role: "peek" } }, { px: 180 }, true]);
// meta: the space sticks under the terminal, which keeps 2/3 of the column. At
// its least the block still holds a stick's least height and the padding around it.
assert.deepEqual([byId("ram-rams").content, byId("ram-rams").size, byId("ram-rams").hidden], [{ mod: "ram", props: { role: "rams" } }, { weight: 1 }, true]);
assert(byId("ram-rams").min >= (110 + 24) * 1.25, `ram-rams min ${byId("ram-rams").min}`);
assert.deepEqual(byId("ram-terminals").size, { weight: 2 });
assert.equal(byId("ram-terminals").content.tab, "active");
assert.equal(byId("ram-terminals").content.pane.header, undefined, "no pane header bar");
const themeFile = JSON.parse(await read("themes/ram.json"));
assert.equal(byId("ram-terminals").content.pane.border.color, themeFile.colors.border);
assert.equal(byId("ram-terminals").content.pane.focus.color, themeFile.colors.accent);
if (await has("layouts/night-city.json")) {
  const city = JSON.parse(await read("layouts/night-city.json"));
  assert(walk(city).filter(n => n.content?.mod).every(n => n.content.mod === "night-city"));
}
console.log("PASS: layout: strip, side column, terminals over a hidden block of space sticks and a hidden peek strip, the hint bar along the bottom; Night City untouched");

// ---- Fixtures -----------------------------------------------------------------
const modelURL = url(await read("mods/ram/model.js"));
const { scene } = await import(modelURL);
const now = Date.now();
const program = { name: "Claude", icon: null, tint: true, color: "#f1cf83" };
const spaces = ["api", "web", "ops", "docs"].map((name, i) => ({ id: `s${i}`, name, index: i + 1,
  machine: i === 2 ? "remote" : null, active: i === 0, folder: "",
  tabs: [0, 1].map(j => ({ id: `tab${i}-${j}`, name: String(j + 1), named: false, index: j + 1,
    active: j === 0, settled: false, status: null })) }));
const states = ["working", "blocked", "done", "idle", "working", "blocked", "idle", "working", "idle", "working"];
const agentList = states.map((status, i) => {
  const space = spaces[i % spaces.length], tab = space.tabs[i === 1 ? 1 : 0];
  return { address: `${space.machine ? "remote/" : ""}t${i + 1}`, pane: `p${i}`, space: space.id,
    space_name: space.name, tab: tab.id, tab_name: tab.name, tab_index: tab.index,
    status, title: `demo task ${i + 1}`, program, focused: i === 0 };
});
Object.assign(agentList[1], { space: "s0", space_name: "api", tab: "tab0-1", tab_name: "2", tab_index: 2 });
const panes = agentList.map(a => ({ pane: a.pane, terminal: a.address, tab: a.tab, title: a.title,
  status: a.status, program: a.program, focused: true, cwd: null }));
panes.push({ pane: "shell-pane", terminal: "shell", tab: "tab0-0", title: "zsh", status: null, focused: false, program: { name: "zsh" } });
const raw = agentList.map((a, i) => ({ address: a.address, status: a.status, state: "live", status_ms: now - i * 1000, created_ms: 1000 + i, labels: {} }));
raw.push({ address: "child", parent: "t1", state: "live", status: "error", title: "review", status_ms: now, created_ms: 5000, program, labels: {} },
  { address: "shell", state: "live", created_ms: 1, labels: {} });
const data = scene(spaces, panes, agentList, raw);
assert.equal(data.blockers.length, 3);

// ---- Element recorder -----------------------------------------------------------
const keysFile = JSON.parse(await read("keys.json"));
const keyList = Object.entries(keysFile).flatMap(([section, m]) =>
  typeof m === "object" && m ? Object.entries(m).map(([keys, action]) => ({ section, keys, action: String(action) })) : []);
const colors = { background: themeFile.background, foreground: themeFile.foreground, ...themeFile.colors,
  ...Object.fromEntries(themeFile.ansi.map((c, i) => [`ansi${i}`, c])) };
const host = globalThis.__ramFixture = { props: {}, spaces, panes, agents: agentList, raw, colors, keys: keyList,
  shared: new Map(), calls: [], overlays: [], execs: [], hcs: [], notes: [], active: true, platform: "macos",
  buttons: false, timers: [], storage: new Map() };
globalThis.localStorage = { getItem: k => host.storage.get(k) ?? null, setItem: (k, v) => host.storage.set(k, v) };
const stub = url(`
  const host = globalThis.__ramFixture;
  export class View {}
  // A handler's own cx: good for that call only, as Herdr's (host.scoped()).
  const wrap = fn => (...a) => host.call("event", fn, a);
  function node(kind) {
    const o = { kind, kids: [], ops: [], handlers: {} };
    const p = new Proxy(o, { get(o, key) {
      if (key in o) return o[key];
      return (...args) => {
        if (key === "hover") (host.hovered ??= []).push(o);
        if (key === "child") o.kids.push(args[0]);
        else if (key === "children") o.kids.push(...args[0]);
        else if (key === "when") { if (args[0]) args[1](p); }
        else if (key.startsWith("on_")) {
          const name = key + (typeof args[0] === "string" ? ":" + args[0] : "");
          // GPUI keeps one hover handler per element: a second would replace the first.
          if (name === "on_hover" && o.handlers[name]) (host.twoHovers ??= []).push(o.ops.find(x => x[0] === "id")?.[1] ?? o.kind);
          o.handlers[name] = wrap(args.at(-1));
        }
        else o.ops.push([key, ...args]);
        return p;
      };
    }}); return p;
  }
  export const div = () => node("div"), svg = x => node("svg").child(x), image = x => node("image").child(x);
  export const h_flex = () => node("h_flex"), v_flex = () => node("v_flex");
  // State made during render: Herdr refuses it ("cannot run during render").
  const made = what => { if (host.phase === "render") throw new Error(what + " cannot run during render (Herdr)"); };
  // A scroll position: the rows a test asked it to reveal (host.scrolls).
  export const ScrollHandle = { new: () => { made("ScrollHandle.new()"); return { scroll_to_item(i) { (host.scrolls ??= []).push(i); }, release: () => true }; } };
  export const VirtualListScrollHandle = { new: () => { made("VirtualListScrollHandle.new()");
    return { scroll_to_item(i) { (host.scrolls ??= []).push(i); }, scroll_to_bottom() {}, release: () => true }; } };
  // A virtual list draws every row here, so the tests see them all.
  export const v_virtual_list = (id, count, sizes, key, render) => {
    const n = node("v_flex"); n.ops.push(["id", id], ["virtual", count, sizes]);
    n.kids.push(...render({ start: 0, end: count }, null)); return n;
  };
  // An input's text, as a test sets it (host.inputs[placeholder]); one made
  // with a value starts with it. Its selection and whether it was let go.
  export const InputState = { new: (opts = {}) => {
    made("InputState.new()");
    const state = { opts, value: opts.value ?? "", handlers: {},
      on(ev, fn) { this.handlers[ev] = wrap(fn); return true; }, set_value(v) { this.value = v; }, focus() { this.focused = true; } };
    state.value = () => state._v ?? opts.value ?? ""; state.set_value = v => { state._v = v; };
    state.set_selected_range = r => { state.range = r; }; state.blur = () => { state.focused = false; };
    state.focus = () => { made("InputState.focus()"); state.focused = true; };
    state.release = () => { state.released = true; return true; };
    (host.inputs ??= []).push(state); return state; } };
  export const Input = { new: state => node("input").child(state.opts.placeholder ?? "") };
  // Herdr's code view: its text, as a test reads it, and whether it was let go.
  export const EditorState = { new: (opts = {}) => {
    made("EditorState.new()");
    const state = { opts, value: () => opts.value ?? "", release() { state.released = true; return true; } };
    (host.editors ??= []).push(state); return state; } };
  export const Editor = { new: state => node("editor").child(state.opts.value ?? "") };
  export const readTextFile = async (path, opts) => { (host.reads ??= []).push({ path, opts });
    if (host.files?.[path] !== undefined) return host.files[path]; throw new Error("no such file"); };
  export const appHome = () => "/home/tester/.config/herdr-app";
  // As Herdr's: writes only if the file still matches EXPECTED. host.staleOnce changes the file
  // under it once (someone else wrote it meanwhile).
  export const writeTextFile = async (path, text, expected) => {
    if (host.staleOnce !== undefined) { host.files[path] = host.staleOnce; host.staleOnce = undefined; }
    if ((host.files?.[path] ?? null) !== expected) throw new Error("stale snapshot");
    (host.writes ??= []).push({ path, text }); (host.files ??= {})[path] = text; return null; };
  export const spaces = () => host.spaces, panes = () => host.panes, agents = () => host.agents, terminals = () => host.raw;
  export const props = () => host.props;
  export const theme = () => host.colors;
  export const settings = () => ({ zoom: host.zoom ?? 1, font_family: "JetBrains Mono" });
  export const keys = () => host.keys;
  export const machines = () => [];
  // A folder watch fires when a test says so (host.watchers' r(paths)); the folders watched are kept.
  export const watchFolder = path => { (host.watches ??= []).push(path); return new Promise(r => (host.watchers ??= []).push({ path, r })); };
  // Each copy's command loop waits here; a test resolves the last one to send it a command.
  export const nextCommand = () => new Promise(r => (host.waiting ??= []).push(r));
  export const shared = k => host.shared.get(k), setShared = (k, v) => host.shared.set(k, v);
  export const setAgentOrder = x => host.order = x;
  export const window = () => ({ active: host.active, platform: host.platform, buttons: host.buttons });
  // layout(): the live layout tree (host.layout); layout.resize, show, hide and
  // toggle change it, as Herdr does, unless host.layoutLag holds it back.
  export const layout = () => host.layout ?? null;
  const findNode = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => findNode(c, id)).find(Boolean) ?? null;
  const LAYOUT_CMDS = ["layout.resize", "layout.show", "layout.hide", "layout.toggle"];
  // host.events: runs, overlays opened (by role, else mod) and overlay closes in the order they happened.
  // run() refuses at once what Herdr's validate_args refuses (src/commands.rs):
  // arguments that aren't an object, and an id, pane, space, terminal or
  // target that isn't a string (or null).
  export const run = (name, args) => {
    if (args !== undefined && args !== null && (typeof args !== "object" || Array.isArray(args)))
      throw new Error(name + ": arguments must be an object (Herdr)");
    for (const k of ["id", "pane", "space", "terminal", "target"])
      if (args && args[k] !== undefined && args[k] !== null && typeof args[k] !== "string")
        throw new Error(name + ": argument " + k + " must be a string (or null to omit it) (Herdr)");
    host.calls.push({ name, args }); (host.events ??= []).push("run " + name); host.onRun?.(name, args);
    const n = LAYOUT_CMDS.includes(name) && host.layout && !host.layoutLag ? findNode(host.layout, args.id) : null;
    if (n && name === "layout.resize") n.size = args.px !== undefined ? { px: args.px } : { weight: args.weight };
    else if (n) n.hidden = name === "layout.hide" || (name === "layout.toggle" && n.hidden !== true); };
  export const openOverlay = spec => { host.overlays.push(spec); (host.events ??= []).push("open " + (spec.props?.role ?? spec.mod));
    return "o" + host.overlays.length; };
  export const notify = n => host.notes.push(n);
  export const closeOverlay = id => { (host.closed ??= []).push(id); (host.events ??= []).push("close " + id); }, commands = () => host.commands ?? [], focused = () => host.focused ?? null, home = () => "/home/tester";
  export const hc = async args => { host.hcs.push(args);
    if (args[0] === "read" && host.readOut != null) return { code: 0, stdout: host.readOut };
    if (args[0] === "machine") return { code: 0, stdout: JSON.stringify({ machines: host.machines ?? [] }) };
    return args[0] === "read" ? { code: 0, stdout: "\\x1b[32mone\\x1b[0m\\ntwo   \\n\\n" } : { code: 0, stdout: "" }; };
  export const exec = async (command, args, opts) => { host.execs.push({ command, args, opts });
    // A test's own answers first (host.execHook returns one, or nothing for the rest).
    const hooked = host.execHook && host.execHook(command, args, opts);
    if (hooked) return hooked;
    if (command === "herdr-app") return { code: 0, stdout: JSON.stringify({ space: "s0", tab: "tabNEW", terminal: "tNEW" }), stderr: "" };
    // hunk: the live sessions (host.hunkSessions), and whether a repo has saved notes.
    if (command === "hunk" && args[0] === "session") return { code: 0, stdout: JSON.stringify({ sessions: host.hunkSessions ?? [] }), stderr: "" };
    if (command === "test") return { code: host.notesFile ? 0 : 1, stdout: "", stderr: "" };
    // A scripted repo per folder (host.repoOut[cwd]), for git.js's parsing.
    const fake = command === "git" && host.repoOut?.[opts?.cwd];
    if (fake) {
      if (args.includes("status")) return { code: 0, stdout: fake.status, stderr: "" };
      if (args.includes("--git-common-dir")) return { code: 0, stdout: fake.common + "\\n", stderr: "" };
      if (args.includes("--show-toplevel")) return { code: 0, stdout: fake.top + "\\n", stderr: "" };
      if (args.includes("--numstat")) { (host.numstats ??= []).push(args); return { code: 0, stdout: fake.numstat, stderr: "" }; }
    }
    // The main stick's diff and commit box.
    if (command === "git" && args.includes("diff") && args.includes("--")) return { code: 0, stdout: host.diffText ?? "", stderr: "" };
    if (command === "git" && (args[0] === "add" || args[0] === "commit")) return { code: host.commitCode ?? 0, stdout: "", stderr: host.commitErr ?? "" };
    // LANG's read: a repo's tree from host.lsTree (none: no commit yet).
    if (command === "git" && args.includes("ls-tree"))
      return host.lsTree ? { code: 0, stdout: host.lsTree, stderr: "" } : { code: 128, stdout: "", stderr: "fatal: Not a valid object name HEAD" };
    // Folders under /repo/<name> are in that repo, for the key bar's lazygit and search outside RAM.
    if (command === "git" && args[0] === "rev-parse" && args[1] === "--show-toplevel" && opts?.cwd?.startsWith("/repo/"))
      return { code: 0, stdout: opts.cwd.split("/").slice(0, 3).join("/") + "\\n", stderr: "" };
    return { code: 1, stdout: "", stderr: "fatal: not a git repository" }; };
`);
const swap = src => src.replaceAll('"gpui-kit"', JSON.stringify(stub)).replaceAll('"gpui-base"', JSON.stringify(stub)).replaceAll('"herdr"', JSON.stringify(stub));
// A mod file as a data: URL, its herdr/gpui imports swapped for the stub and its
// own ./x.js imports for theirs (loaded the same way, once each).
const loaded = new Map();
async function load(path) {
  if (loaded.has(path)) return loaded.get(path);
  let src = swap(await read(path));
  const dir = path.replace(/[^/]*$/, "");
  for (const [, rel] of src.matchAll(/from "\.\/([a-z]+\.js)"/g))
    src = src.replaceAll(`"./${rel}"`, JSON.stringify(await load(`${dir}${rel}`)));
  assert(!/from "(?:herdr|gpui-kit|gpui-base|\.\/[a-z]+\.js)"/.test(src), `every import swapped in ${path}`);
  const u = url(src);
  loaded.set(path, u);
  return u;
}
const gitURL = await load("mods/ram/git.js");
const { default: Ram, LEVELS, level, sideWidth, sideHidden, sticksShown, fitBlocks } = await import(await load("mods/ram/main.js"));
const S = await import(await load("mods/ram/search.js"));
// Spawned tasks run at once; settle() lets their awaits finish. (Some never end,
// like the command loop waiting on nextCommand, so they can't be awaited.)
// A focus handle has the keyboard while host.keyboard is it (focus() gives it).
//
// Herdr's rules for a cx, as its runtime enforces them (gpui-kit.d.ts; each
// was checked in the real app on the Linux PC, Nov 30 2026):
//  - a handler's cx is good for that call only: used later (after an await)
//    it throws "cx is no longer valid"
//  - during render nothing may redraw (cx.notify() throws) and no state may
//    be made (a focus handle, input or editor state) or focus moved
//  - cx.spawn(body) runs the body at once, up to its first await, in the
//    phase it was started in; after that it may redraw
//  - a task that throws or rejects is reported: here it goes in host.errors,
//    and every PASS line checks there are none (the real app only logs it,
//    so a failure there is silent, as "d" was: its "yes" threw in render)
// This cx (the tests') is the async kind: good anywhere but render.
host.phase = "idle"; host.errors = [];
const live = new Set();
let calls = 0;
const inRender = what => new Error(`${what} is not allowed during the render phase (Herdr)`);
const report = e => { host.errors.push(e); };
const cx = { timer: { every: (ms, fn) => host.timers.push({ ms, fn }), after: (ms, fn) => { (host.afters ??= []).push(fn); setTimeout(() => {
    try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } }, 0); } },
  notify() { if (host.phase === "render") throw inRender("cx.notify()"); },
  sleep: ms => new Promise(r => setTimeout(r, ms ?? 0)),
  spawn: fn => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } return { cancel() {} }; },
  stop_propagation() { host.stopped = true; },
  // Key bindings a view installs (cx.bind_keys), and the clipboard.
  bind_keys(list) { if (host.phase === "render") throw inRender("cx.bind_keys()"); (host.bindings ??= []).push(...list); return list.length; },
  write_to_clipboard(text) { host.clipboard = text; }, read_from_clipboard() { return host.clipboard; },
  // A web address handed to the browser (cx.open_url).
  open_url(u) { (host.urls ??= []).push(u); },
  focus_handle() {
    if (host.phase === "render") throw new Error("cx.focus_handle() cannot run during render (Herdr)");
    const h = { focus() { if (host.phase === "render") throw inRender("FocusHandle.focus()"); host.keyboard = h; },
      is_focused: () => host.keyboard === h, release: () => true };
    return h;
  } };
// A cx for one call (a handler's, a render's): stale once the call is over.
// BASE: the cx it does its work with (a test may hand its own, to see timers).
function scoped(base = cx) {
  const id = ++calls;
  live.add(id);
  const c = {};
  const check = () => { if (!live.has(id)) throw new Error("cx is no longer valid: it was captured during an earlier call and used later (Herdr)"); };
  for (const k of ["notify", "spawn", "stop_propagation", "bind_keys", "write_to_clipboard", "read_from_clipboard", "open_url", "focus_handle", "sleep"])
    c[k] = (...a) => { check(); if (k === "notify" && host.phase === "render") throw inRender("cx.notify()"); return (base[k] ?? cx[k])(...a); };
  c.timer = { every: (...a) => { check(); return (base.timer ?? cx.timer).every(...a); }, after: (...a) => { check(); return (base.timer ?? cx.timer).after(...a); } };
  return { c, end: () => live.delete(id) };
}
// A call as Herdr makes it: PHASE ("event", "render"), its own cx in place
// of the test's (a handler's second argument), a rejected promise reported.
host.call = (phase, fn, args) => {
  const given = args[1] && typeof args[1] === "object" && typeof args[1].notify === "function" ? args[1] : cx;
  const { c, end } = scoped(given), was = host.phase;
  const a = [...args];
  a[1] = c;
  host.phase = phase;
  try {
    const r = fn(...a);
    if (r?.then) r.catch(report);
    return r;
  } finally { host.phase = was; end(); }
};
// A part that lights on hover is redrawn at once only when GPUI keeps state
// for it: it has an id, or a handler (Herdr's materializer then gives it
// one). A plain one's light waits for the window's next redraw, a caret's
// blink twice a second: the old key list lagged so (measured in the real app
// on the PC: 2 frames a second while the pointer crossed its rows).
const STATEFUL = /^(id|track_focus|key_context|tooltip|active|focus|tab_index|tab_stop|role|aria_|overflow_(x_|y_)?scroll)/;
const saidIn = n => typeof n === "string" ? n : (n?.kids ?? []).map(saidIn).join(" ");
function plainHovers() {
  const bad = (host.hovered ?? []).filter(o => !Object.keys(o.handlers).length && !o.ops.some(op => STATEFUL.test(op[0])));
  host.hovered = [];
  return [...new Set(bad.map(o => saidIn(o).replace(/\s+/g, " ").trim().slice(0, 50) || o.kind))];
}
// Every PASS line: no task failed meanwhile, and every hover light follows
// the pointer.
{
  const log = console.log;
  console.log = (...a) => {
    if (typeof a[0] === "string" && a[0].startsWith("PASS") && host.errors.length) {
      const errs = host.errors.splice(0).map(e => String(e?.stack ?? e).split("\n").slice(0, 4).join("\n")).join("\n---\n");
      throw new Error(`a task failed before "${a[0].slice(0, 60)}":\n${errs}`);
    }
    const plain = typeof a[0] === "string" && a[0].startsWith("PASS") ? plainHovers() : [];
    if (plain.length) throw new Error(`parts that light on hover without an id (their light lags) before "${a[0].slice(0, 60)}":\n  ${plain.join("\n  ")}`);
    log(...a);
  };
}
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 0)); };
const flatten = tree => typeof tree === "object" && tree ? [tree, ...tree.kids.flatMap(flatten)] : [];
const idOf = n => n?.ops?.find(([key]) => key === "id")?.[1];
const withId = (tree, id) => flatten(tree).find(n => idOf(n) === id);
const op = (n, key) => n?.ops.find(([k]) => k === key)?.slice(1);
const motions = tree => flatten(tree).flatMap(n => n.ops.filter(([key]) => ["loop", "frames", "transition", "spin"].includes(key)));
const textOf = tree => flatten(tree).flatMap(n => n.kids.filter(k => typeof k === "string"));
const click = (tree, id) => { const n = withId(tree, id); assert(n, `no ${id}`); (n.handlers["on_click"])({}, cx); };
// A part's hint (ui.js hint()): the pointer comes onto it, and the hint list says
// { text, key } for it (null: it has no hint); then the pointer leaves again.
const hintOn = n => {
  const on = n?.handlers?.on_hover;
  if (!on) return null;
  on(true, cx);
  const got = (host.shared.get("ram.hint") ?? []).find(x => x.id === idOf(n)) ?? null;
  on(false, cx);
  return got && { text: got.text, key: got.key };
};
// The hint as one line, its key after two spaces (as the tooltips were written).
const tip = n => { const h = hintOn(n); return h ? h.text + (h.key ? "  " + h.key : "") : undefined; };
// The settings window's rows (settings.js): a click on a row ticks it; its box shows
// Herdr's check icon while on.
const CHECK_ICON = "frame/settings/check.svg";
// Every hint in a tree, written that way.
const hintsIn = tree => flatten(tree).map(tip).filter(x => x !== undefined);
const view = (role = {}) => { host.props = role; const v = new Ram(); v.init({}, cx); return v; };
const layoutCalls = () => host.calls.filter(c => c.name.startsWith("layout."));
// props() is one value in this fixture, so set each copy's own before it renders.
// Every RAM copy's render runs as Herdr runs it: in the render phase, with a
// cx of its own that is stale after it (strictRender).
function strictRender(C) {
  const r0 = C.prototype.render;
  C.prototype.render = function (given) {
    const { c, end } = scoped(given && typeof given.notify === "function" ? given : cx), was = host.phase;
    host.phase = "render";
    try { return r0.call(this, c); } finally { host.phase = was; end(); }
  };
}
strictRender(Ram);
const R = (v, role) => { host.props = role; return v.render(cx); };
// The hint bar's copy (role "hint": no timers, no command loop).
const hintCopy = view({ role: "hint" });
// A part's width as drawn, the least it takes: its w (or size), 0 for a flex_1 part (it takes
// what's left), else its parts side by side (an h_flex adds them up with its gaps) or the
// widest, plus padding and borders, capped by max_w. Text: 0.6 em a character (the fonts are
// monospace), at the text_size it inherits. Absolute parts take no room.
const widthOf = (n, size = 12) => {
  if (typeof n === "string") return [...n].length * size * 0.6;
  if (typeof n !== "object" || !n) return 0;
  const own = op(n, "text_size")?.[0] ?? size;
  const fixed = op(n, "w")?.[0] ?? op(n, "size")?.[0];
  if (fixed !== undefined) return fixed;
  if (op(n, "flex_1")) return op(n, "min_w")?.[0] ?? 0;
  const kids = n.kids.filter(k => typeof k === "string" || (typeof k === "object" && k && !op(k, "absolute")));
  const sizes = kids.map(k => widthOf(k, own));
  const inner = n.kind === "h_flex" ? sizes.reduce((a, b) => a + b, 0) + (op(n, "gap")?.[0] ?? 0) * Math.max(0, kids.length - 1)
    : Math.max(0, ...sizes);
  const total = inner + 2 * (op(n, "px")?.[0] ?? 0) + 2 * (op(n, "border")?.[0] ?? 0);
  const max = op(n, "max_w")?.[0];
  return max !== undefined ? Math.min(max, total) : total;
};
// A part's height as drawn: its h, else its rows (a v_flex adds them up), its padding and borders.
const heightOf = n => {
  if (typeof n !== "object" || !n) return 0;
  const h = op(n, "h")?.[0];
  if (h !== undefined) return h;
  const kids = n.kids.filter(k => typeof k === "object" && k), sizes = kids.map(heightOf);
  const inner = n.kind === "v_flex" ? sizes.reduce((a, b) => a + b, 0) + (op(n, "gap")?.[0] ?? 0) * Math.max(0, kids.length - 1)
    : Math.max(0, ...sizes);
  const border = (op(n, "border_t")?.[0] ?? 0) + (op(n, "border_b")?.[0] ?? 0) + 2 * (op(n, "border")?.[0] ?? 0);
  return Math.max(op(n, "min_h")?.[0] ?? 0, inner + 2 * (op(n, "py")?.[0] ?? 0) + border);
};

// ---- Levels -------------------------------------------------------------------
assert.deepEqual(LEVELS, { meta: { map: { px: 74 }, side: 390, rams: true }, space: { map: { px: 74 }, side: 340, rams: false } },
  "two levels: meta (SP) and the space level (BP)");
assert.equal(level(), "space");
const map = view({});
assert.deepEqual(host.timers.map(t => t.ms), [250, 250, 1000, 2000, 1000],
  "git, the side column's edge, the commands in HEAP and their last lines, hunk's sessions");
map.size = { width: 1600, height: 58 };
let tree = R(map, {});
await settle();
assert.deepEqual(layoutCalls(), [{ name: "layout.resize", args: { id: "ram-map", px: 74 } },
  { name: "layout.resize", args: { id: "sidebar", px: 340 } }, { name: "layout.hide", args: { id: "ram-rams" } },
  { name: "layout.hide", args: { id: "ram-peek" } }], "no SP yet: nothing for the peek strip");
host.calls = [];
R(map, {});
await settle();
assert.equal(layoutCalls().length, 0, "sizes are set once per level");
assert.deepEqual([host.shared.get("ram.bp"), host.shared.get("ram.frame")], [{ s0: "tab0-0" }, "s0"],
  "the space level's tab is its space's BP, and that space is the one you work in");
assert.equal(host.shared.get("ram.sp"), undefined, "SP is meta's: it hasn't shown yet");
console.log("PASS: levels: meta and space, space by default; the map copy sizes the layout once per level; the space level keeps each space's BP");

// ---- The strip (space level): the current space's tabs ------------------------------
assert.deepEqual(textOf(withId(tree, "ram-strip-space")), ["0x01", "api"], "the strip starts with the space it shows");
for (const tb of spaces[0].tabs) assert(withId(tree, `tabchip-${tb.id}`), tb.id);
assert(!withId(tree, "tabchip-tab1-0"), "only the current space's tabs");
assert.deepEqual(op(withId(tree, "tabchip-tab0-0"), "border_color"), ["#ffb547"], "the shown tab is amber");
assert.equal(textOf(withId(tree, "tabchip-tab0-0"))[0], "*1", "the shown tab is dereferenced: *1");
assert.equal(textOf(withId(tree, "tabchip-tab0-1"))[0], "&2", "the others are references: &2");
assert(textOf(withId(tree, "tabchip-tab0-1")).includes("!1"), "&2 has the agent that needs you: !1");
assert(!flatten(tree).some(n => /^tab-close-/.test(idOf(n) ?? "")), "no - any more: each tab has its own x");
const plus = withId(tree, "tab-new-s0");
assert(plus, "one + pushes a tab");
assert.equal(tip(plus), "Push a frame: a new tab in api \u00b7 Click: the menu of what to start (a terminal or an agent)  ^b C");
assert.equal(op(plus, "w")[0], op(plus, "h")[0], "+ is a square");
assert.equal(op(plus, "h")[0], 23 * 1.25, "+ is as tall as the tab chips");
assert(spaces[0].tabs.every(tb => op(withId(tree, `tabchip-${tb.id}`), "h")[0] === 23 * 1.25), "the chips are 23 px tall");
assert(textOf(tree).includes("0x0000"));
assert(flatten(tree).some(n => op(n, "pl")?.[0] === 100), "100 points of room for the traffic lights");
assert(spaces[0].tabs.every(tb => op(withId(tree, `tabchip-${tb.id}`), "w")[0] === 118 * 1.25), "every tab chip is one fixed size");
assert(op(withId(tree, "tabchip-tab0-0").kids[1], "truncate"), "a long tab name truncates (the tooltip has it all)");
// Each tab's x: room kept on every chip, shown only while the pointer is on that tab.
const HIDDEN = ["#00000000"];
assert.deepEqual(op(withId(tree, "tabx-tab0-1"), "text_color"), HIDDEN, "the x hides until the pointer is on the tab");
host.calls = []; host.stopped = false;
click(tree, "tabx-tab0-1");
assert.deepEqual(host.calls, [], "a hidden x closes nothing");
assert(!host.stopped, "hidden, its spot is part of the chip (the click shows the tab)");
withId(tree, "tabchip-tab0-1").handlers.on_hover(true, cx);
tree = R(map, {});
assert.notDeepEqual(op(withId(tree, "tabx-tab0-1"), "text_color"), HIDDEN, "on the tab, its x shows");
assert.deepEqual(op(withId(tree, "tabx-tab0-0"), "text_color"), HIDDEN, "only that tab's");
assert.deepEqual(op(withId(tree, "tabx-tab0-1"), "size"), [15 * 1.25]);
click(tree, "tabx-tab0-1");
assert.deepEqual(host.calls, [{ name: "tab.close", args: { id: "tab0-1" } }], "the x closes that tab");
assert(!host.overlays.some(o => o.mod === "confirm"), "at once: Herdr asks first only for a space's last tab");
assert(host.stopped, "and the click stays off the chip (it doesn't select the tab)");
withId(tree, "tabchip-tab0-1").handlers.on_hover(false, cx);
tree = R(map, {});
assert.deepEqual(op(withId(tree, "tabx-tab0-1"), "text_color"), HIDDEN, "the pointer leaves: hidden again");
host.calls = [];
click(tree, "tabchip-tab0-1");
assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab0-1" } }], "a tab chip shows that tab");
withId(tree, "tabchip-tab0-1").handlers["on_mouse_down:left"]({ click_count: 2 }, cx);
assert.deepEqual(host.calls.at(-1), { name: "tab.rename", args: { id: "tab0-1" } }, "a double-click renames it");
// The views, top right: the clipboard's button, SP\u25b8 (the SP view) and BP\u25b8
// (the BP view), the one you're in lit, SP's mark amber and BP's white; then
// RAM's settings (sliders). b, P, follow and e are in the settings window
// (settings.js) and on their keys.
const levels = textOf(withId(tree, "ram-levels"));
assert.deepEqual(levels, ["mods/ram/icons/clipboard.svg", "SP\u25b8", "BP\u25b8", "mods/ram/sliders.svg"], levels);
assert.deepEqual(op(withId(tree, "ram-level-space"), "border_color"), ["#ffb547"], "the current view is lit");
assert.deepEqual(["meta", "space"].map(l => op(withId(tree, `ram-level-${l}`), "w")[0]), [40 * 1.25, 40 * 1.25], "two small buttons, one size");
assert.deepEqual(op(withId(tree, "ram-settings-open"), "size"), [26 * 1.25], "settings: a square as tall as them");
assert(!withId(tree, "ram-level-hunk"), "no hunk level: HUNK is a bar in the space level's column");
for (const id of ["ram-sidebar", "ram-peek-toggle"]) assert(!withId(tree, id), `${id}: in the settings window now`);
assert(!textOf(withId(tree, "ram-strip")).some(x => ["meta", "space", "^b"].includes(x)), "no words meta or space, no ^b on the strip");
{
  const markColor = (id, mark) => op(flatten(withId(tree, id)).find(n => n.kids.includes(mark)), "text_color")[0];
  assert.deepEqual([markColor("ram-level-meta", "SP\u25b8"), markColor("ram-level-space", "BP\u25b8")], ["#ffb547", "#ffffff"], "SP amber, BP white");
  // Their hints say what each is, where a click goes and its key.
  assert.equal(tip(withId(tree, "ram-level-meta")), "SP view: every space at once, at SP (the pointer that jumps) \u00b7 Click: go there  ^b m");
  assert.equal(tip(withId(tree, "ram-level-space")), "BP view (you're in it): api, at its BP (your work tab)  ^b i");
  assert.equal(tip(withId(tree, "ram-settings-open")),
    "RAM's settings: the side column, the sticks, the peek strip, follow and e, for each view \u00b7 Click: open them  ^b o");
  assert.deepEqual(textOf(withId(tree, "ram-settings-open")), ["mods/ram/sliders.svg"], "its icon: sliders, not Herdr's gear");
  host.overlays = [];
  host.stopped = false;
  click(tree, "ram-settings-open");
  assert(host.stopped, "the click stays off the strip");
  assert.deepEqual(host.overlays.at(-1), { mod: "ram", kind: "dialog", width: 0.9, height: 0.86,
    props: { role: "settings", at: host.shared.get("ram.settings.top") } }, "the settings window, as big as the search window");
  assert(typeof host.shared.get("ram.settings.top") === "number", "the newest settings window is the one kept");
}
assert(!withId(tree, "ram-close"));
host.platform = "linux"; host.buttons = true;
assert(withId(R(map, {}), "ram-close"));
host.platform = "macos"; host.buttons = false;
click(tree, "ram-level-meta");
assert.equal(host.shared.get("ram.zoom"), "meta");
assert.equal(level(), "meta");
console.log("PASS: strip: the space's tabs as small fixed chips (*n shown, &n the rest, !n faults), click shows, double-click renames, a hover x closes; one square +; the two views as SP\u25b8 and BP\u25b8, and the settings button");

// ---- meta: the strip on top, the space sticks under the terminal --------------------------
host.calls = [];
map.size = { width: 1600, height: 58 };
tree = R(map, {});
await settle();
assert.deepEqual(layoutCalls(), [{ name: "layout.resize", args: { id: "ram-map", px: 74 } },
  { name: "layout.resize", args: { id: "sidebar", px: 390 } }, { name: "layout.show", args: { id: "ram-rams" } }],
  "(the peek strip stays hidden: meta has none)");
// In the SP view its button's hint says a click goes to the BP view.
assert.equal(tip(withId(tree, "ram-level-meta")), "SP view (you're in it): every space at once, at SP (the pointer that jumps) \u00b7 Click: the BP view  ^b m");
assert.equal(tip(withId(tree, "ram-level-space")), "BP view: api, at its BP (your work tab) \u00b7 Click: go there  ^b i");
assert.equal(sticksShown(), true, "meta shows its sticks");
assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-0", pane: null }, "meta's first show: SP is the tab it shows");
assert(withId(tree, "ram-strip") && withId(tree, "tabchip-tab0-0"), "the strip stays on top: the space's tabs");
assert(!withId(tree, "ram-follow"), "follow isn't on the strip: it's in the settings window (and on ^b f)");
assert(!flatten(tree).some(n => /^region-/.test(idOf(n) ?? "")), "the space sticks aren't on the strip");
assert.deepEqual(op(withId(tree, "ram-level-meta"), "border_color"), ["#ffb547"], "meta is lit");
// The space sticks are a copy of their own (role rams), in the block under the terminal.
let timersBefore = host.timers.length;
const rams = view({ role: "rams" });
assert.deepEqual(host.timers.slice(timersBefore).map(t => t.ms), [250, 10000, 2000], "its git, the exit history, its commands' last lines");
rams.size = { width: 1400, height: 340 };
const RR = () => R(rams, { role: "rams" });
tree = RR();
for (const s of spaces) assert(withId(tree, `region-${s.id}`) && withId(tree, `head-${s.id}`), s.id);
assert.equal(op(withId(tree, "region-s0"), "h")[0], 340 - 24 * 1.25, "the sticks are as tall as their block");
const widths = spaces.map(s => op(withId(tree, `region-${s.id}`), "w")[0]);
assert(widths.reduce((n, w) => n + w, 0) <= 1400, `the sticks fit the block: ${widths}`);
assert.equal(new Set(widths).size, 1, `every stick one width: ${widths}`);
for (const id of ["frame-tab0-0", "frame-tab0-1", "alloc-t1", "alloc-t2", "alloc-child", "block-t1", "block-child", "ram-new-space"])
  assert(withId(tree, id), id);
// Right of the last stick: + (a new space), a square. follow's f and e are in the
// settings window now.
assert.equal(idOf(withId(tree, "ram-regions").kids.at(-1)), "ram-stick-buttons", "after the last stick");
assert.deepEqual(withId(tree, "ram-stick-buttons").kids.map(idOf), ["ram-new-space"], "only the +");
assert.deepEqual([op(withId(tree, "ram-new-space"), "w")[0], op(withId(tree, "ram-new-space"), "h")[0]], [30 * 1.25, 30 * 1.25], "+ is a square");
assert.equal(tip(withId(tree, "ram-new-space")), "New space \u00b7 Click: push a new space onto the stack  ^b N");
// *1 of api has five blocks (t1, its sub-agent, t5, t9 and a shell): the first two fit, +3 counts the rest.
assert.deepEqual(textOf(withId(tree, "more-tab0-0")), ["+3"]);
assert.equal(tip(withId(tree, "more-tab0-0")), "+3 more: Claude, Claude, zsh");
assert(!withId(tree, "block-shell"), "the shell is in the +3, not cut off at the stick's edge");
// A frame shows its tab's x while the pointer is on it.
assert(!flatten(tree).some(n => /^framex-/.test(idOf(n) ?? "")), "no x until the pointer is on a frame");
withId(tree, "frame-tab0-1").handlers.on_hover(true, cx);
tree = RR();
assert.deepEqual(op(withId(tree, "framex-tab0-1"), "size"), [(18 - 2) * 1.25]);
assert(!withId(tree, "framex-tab0-0"), "only on that frame");
host.calls = [];
click(tree, "framex-tab0-1");
assert.deepEqual(host.calls, [{ name: "tab.close", args: { id: "tab0-1" } }], "a frame's x closes its tab");
withId(tree, "frame-tab0-1").handlers.on_hover(false, cx);
tree = RR();
assert(!withId(tree, "framex-tab0-1"), "the pointer leaves: gone");
const text = textOf(tree);
for (const want of ["STACK \u2193  2", "HEAP \u2191  5", "*1", "&2", "@remote", "FAULT 2"]) assert(text.includes(want), want);
// The pointers: one SP in all the sticks (the tab meta shows, api *1) and a BP on each
// stick's work tab, white for the space you work in (api) and dim for the others. api's
// *1 is both: S (amber) B (white) \u25b8.
{
  const ptr = id => textOf(withId(tree, `ptr-${id}`));
  const colorOf = (id, mark) => op(flatten(withId(tree, `ptr-${id}`)).find(n => n.kids.includes(mark)), "text_color")[0];
  assert.deepEqual(ptr("tab0-0"), ["S", "B", "\u25b8"], "api *1: SP and api's BP");
  assert.deepEqual([colorOf("tab0-0", "S"), colorOf("tab0-0", "B"), colorOf("tab0-0", "\u25b8")], ["#ffb547", "#ffffff", "#ffb547"]);
  for (const id of ["tab1-0", "tab2-0", "tab3-0"]) {
    assert.deepEqual(ptr(id), ["BP\u25b8"], `${id}: its space's BP (the tab it shows, until you pick one)`);
    assert.equal(colorOf(id, "BP\u25b8"), host.colors.dim, `${id}: dim, not the space you work in`);
  }
  for (const id of ["tab0-1", "tab1-1", "tab2-1", "tab3-1"]) assert.deepEqual(ptr(id), [], `${id}: no pointer`);
  assert.equal(text.filter(x => x === "SP\u25b8" || x === "S").length, 1, "one SP");
  assert.equal(tip(withId(tree, "ptr-tab0-0")), "SP\u25b8 and BP\u25b8: the tab the SP view shows \u00b7 Click: BP here  ^b I",
    "SP's mark says what it is, and that a click moves the BP there");
  assert.equal(tip(withId(tree, "ptr-tab1-0")), "BP\u25b8: web's work tab");
  assert.equal(hintOn(withId(tree, "ptr-tab0-0")) && host.shared.get("ram.hint").length, 0, "the pointer left: no hint");
  assert(withId(tree, "ptr-tab0-0").ops.some(([k, prop]) => k === "loop" && prop === "opacity"), "SP's mark breathes");
}
// Each frame's arrow from &n to its blocks: a line, then the drawn head (mods/ram/arrow.svg),
// centered together on the row so they meet. Before, a "\u203a" glyph placed by hand sat
// off the line and looked wrong.
assert(!text.includes("\u203a"), "no hand-placed \u203a head");
{
  const frames = flatten(tree).filter(n => /^frame-/.test(idOf(n) ?? ""));
  assert(frames.length >= 5, `${frames.length} frames`);
  for (const row of frames) {
    const arrow = row.kids.find(k => typeof k === "object" && k.kids.some(c => typeof c === "object" && c.kind === "svg"));
    assert(arrow, `${idOf(row)} has an arrow`);
    const [line, head] = arrow.kids.filter(c => typeof c === "object" && !op(c, "absolute"));
    assert(op(arrow, "items_center") && op(line, "flex_1") && op(head, "flex_none"), `${idOf(row)}: line then head, centered on the row`);
    assert.deepEqual([head.kind, head.kids[0], op(head, "w"), op(head, "h")], ["svg", "mods/ram/arrow.svg", [5 * 1.25], [8 * 1.25]]);
    assert.deepEqual(op(line, "h"), [1.25], "a line as thick as the head's stroke (1 of its 5x8 units)");
    assert.equal(op(line, "bg")[0], op(head, "text_color")[0], "one color");
    assert.equal(op(arrow, "w")[0] >= 12 * 1.25, true, "at least ARROW_MIN: the head and some line");
  }
  // A working tab's green dot rides on the line (the line's middle is the row's: FRAME_H / 2).
  const running = frames.map(r => r.kids.find(k => typeof k === "object" && k.kids.some(c => typeof c === "object" && c.kind === "svg")))
    .map(a => a.kids.find(c => typeof c === "object" && op(c, "absolute") && c.ops.some(([k, prop]) => k === "loop" && prop === "left")))
    .filter(Boolean);
  assert(running.length > 0, "a working tab's dot");
  for (const dot of running) assert.deepEqual([op(dot, "top")[0] + op(dot, "size")[0] / 2], [18 * 1.25 / 2], "the dot is centered on the line");
  const asset = await read("mods/ram/arrow.svg");
  assert(/viewBox="0 0 5 8"/.test(asset) && /stroke-width="1"/.test(asset) && /stroke="currentColor"/.test(asset), "the head: 5x8 units, 1 thick, tinted");
  assert(/M0 4H4\.3/.test(asset), "its own short line runs on from the div's to the tip, at the middle (y 4 of 8)");
}
assert(!text.some(x => /^#\d+$/.test(x)), "tabs read as &n / *n, not #n");
// In a stick, an agent's row starts with its tab: *1 (the shown tab) or &2.
const t2row = textOf(withId(tree, "alloc-t2")), t1row = textOf(withId(tree, "alloc-t1"));
assert.equal(t2row[0], "&2"); assert.equal(t1row[0], "*1");
assert(!withId(tree, "ram-scan") && !withId(tree, "ram-rams").kids.some(k => typeof k === "object" && op(k, "absolute")),
  "nothing sweeps across the sticks (the scan line went)");
// The heap of s0, newest first: child (5000), t9 (1008), t5 (1004), t2 (1001), t1 (1000).
const heapOrder = flatten(withId(tree, "region-s0")).map(idOf).filter(id => id?.startsWith("alloc-"));
assert.deepEqual(heapOrder, ["alloc-child", "alloc-t9", "alloc-t5", "alloc-t2", "alloc-t1"], "the heap grows up: oldest at the bottom");
const region0 = withId(tree, "region-s0");
const heapAt = flatten(region0).findIndex(n => n.kids.includes("HEAP \u2191  5"));
assert(flatten(region0).findIndex(n => idOf(n) === "alloc-t1") < heapAt, "HEAP's label is under its blocks");
assert(flatten(region0).findIndex(n => n.kids.includes("STACK \u2193  2")) < flatten(region0).findIndex(n => idOf(n) === "frame-tab0-0"),
  "STACK's label (counting the frames) is over them");
assert(flatten(tree).flatMap(n => n.ops).filter(([key]) => key === "text_size").every(([, v]) => v >= 9), "text at least 9px");
// Clicks in meta only select: the level stays meta (the terminal above shows it).
host.calls = [];
click(tree, "head-s1");
assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab1-0" } }], "a stick's name shows its BP tab (SP goes there)");
assert.equal(host.shared.get("ram.zoom"), "meta", "a stick's name selects that space, still in meta");
host.calls = [];
click(tree, "frame-tab3-1");
assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab3-1" } }], "one command: the tab (and so its space)");
assert.equal(host.shared.get("ram.zoom"), "meta", "a frame selects that tab, still in meta");
host.calls = [];
click(tree, "alloc-t2");
assert.deepEqual(host.calls, [{ name: "agent.focus", args: { terminal: "t2" } }]);
click(tree, "block-t1");
assert.deepEqual(host.calls.at(-1), { name: "agent.focus", args: { terminal: "t1" } });
assert.equal(host.shared.get("ram.zoom"), "meta", "and so do heap rows and blocks");
// The level buttons are on the strip: meta again goes back into the space.
const metaStrip = R(map, {});
click(metaStrip, "ram-level-meta");
assert.equal(host.shared.get("ram.zoom"), "space", "meta again goes back into the space");
host.shared.set("ram.zoom", "meta");
click(metaStrip, "ram-level-space");
assert.equal(host.shared.get("ram.zoom"), "space");
// A stick's git line opens lazygit in that space (once its repo is known).
rams.gitInfo.git[JSON.stringify([null, "/repo/web"])] = { name: "web", branch: "main", ahead: 0, behind: 0, dirty: 0,
  upstream: true, top: "/repo/web", repo: JSON.stringify([null, "/repo/web/.git"]), files: [] };
spaces[1].folder = "/repo/web";
host.shared.set("ram.zoom", "meta");
tree = RR();
host.calls = []; host.execs = []; host.hcs = [];
click(tree, "git-s1");
await settle();
assert.deepEqual(host.execs.at(-1)?.args, ["do", "tab.new", "--space", "s1", "--name", "lazygit web", "--folder", "/repo/web",
  "--argv", '["exec","lazygit"]'], "a stick's git line opens lazygit in that space, for its repo, named after it");
assert.deepEqual(host.hcs.at(-1), ["label", "tNEW", "ram.lazygit=/repo/web"], "labelled with its folder: one lazygit per repo");
assert.equal(host.shared.get("ram.zoom"), "meta", "e is off: it shows in meta, at SP");
host.shared.set("ram.enter", true); host.execs = [];
click(RR(), "git-s1");
await settle();
assert.equal(host.execs.at(-1)?.args[5], "lazygit web");
assert.equal(host.shared.get("ram.zoom"), "space", "e on: it takes you into the space level");
host.shared.delete("ram.enter");
assert(!flatten(tree).some(n => idOf(n) === "git-s3" && n.handlers.on_click), "no repo, no click");
// The git line in symbols: web on main with a remote and nothing to do is just ✓.
assert.deepEqual(textOf(withId(tree, "git-s1")), ["\u2713"]);
assert.equal(tip(withId(tree, "git-s1")), "web \u00b7 main: clean \u00b7 Click: lazygit  ^b g");
spaces[1].folder = "";
// Short sticks: a "+n more" row where it fits (the labels count them all), the
// agents that need you first. From the block's least height up, every stick's
// parts fit in it and the sticks with their padding fit the block.
host.shared.set("ram.zoom", "meta");
rams.size = { width: 1400, height: 265 };
tree = RR();
const s0rows = flatten(withId(tree, "region-s0")).map(idOf).filter(id => id?.startsWith("alloc-"));
assert.deepEqual(s0rows, ["alloc-child", "alloc-t2"], "short of room: the agents that need you stay");
assert(textOf(withId(tree, "region-s0")).includes("+3 more blocks") && textOf(withId(tree, "region-s0")).includes("HEAP \u2191  5"),
  "a short stick says what it hides");
for (let height = byId("ram-rams").min; height <= 520; height += 4) {
  rams.size = { width: 1400, height };
  tree = RR();
  assert(op(withId(tree, "ram-regions"), "h")[0] <= height + 1e-9, `${height} px: the sticks and their padding fit`);
  for (const s of spaces) {
    const region = withId(tree, `region-${s.id}`), need = heightOf(region.kids[0]) + 6 * 1.25;
    assert(need <= op(region, "h")[0] + 1e-9, `${height} px: ${s.id} needs ${need} of ${op(region, "h")[0]}`);
    assert(textOf(region).some(x => x.startsWith("STACK")) && textOf(region).some(x => x.startsWith("HEAP")) && withId(tree, `git-${s.id}`),
      `${height} px: ${s.id} keeps its labels and git line`);
  }
  assert(flatten(withId(tree, "region-s0")).some(n => /^frame-/.test(idOf(n) ?? "") && textOf(n).includes("*1")), `${height} px: the shown frame stays`);
}
const r0 = flatten(withId(tree, "region-s0"));
const heapLabelAt = r0.findIndex(n => n.kids.includes("HEAP \u2191  5")), gitAt = r0.findIndex(n => idOf(n) === "git-s0");
assert(r0.slice(heapLabelAt + 1, gitAt).some(n => op(n, "h")?.[0] === 8 * 1.25), "a gap between HEAP's label and the git line");
rams.size = { width: 1400, height: 340 };
console.log("PASS: meta: the strip on top (tabs); under the terminal every space a stick of one width that fits its block (frames down with a hover x, heap up, +n more where it fits), one SP and a BP per stick, clicks only select, git lines open lazygit (in meta unless e is on)");

// ---- Nothing in a stick goes past its edge, however narrow it gets ----------------------
{
  const B = 4 * 1.25, ARROW = 26 * 1.25, ARROW_MIN = 12 * 1.25, MORE = n => `+${n}`.length * 10 * 1.25 * 0.6 + 2 * 1.25;
  const span = (ws, more) => (ws.length ? B * ws.length + ws.reduce((a, b) => a + b, 0) : 0) + (more ? B + MORE(more) : 0);
  const item = (natural, readable, least) => ({ natural, readable, least });
  // fitBlocks: room is what a frame row has after SP and &n.
  let f = fitBlocks([item(57.5, 48.75, 25)], 160);
  assert.deepEqual(f, { arrow: ARROW, widths: [57.5], more: 0 }, "room enough: the block at its own width, the arrow full length");
  f = fitBlocks([item(57.5, 48.75, 25)], 80);
  assert.deepEqual(f, { arrow: 80 - B - 57.5, widths: [57.5], more: 0 }, "the arrow gives way first");
  f = fitBlocks([item(57.5, 48.75, 25)], 60);
  assert.deepEqual([f.arrow, f.more], [ARROW_MIN, 0]);
  assert(Math.abs(f.widths[0] - (60 - ARROW_MIN - B)) < 1e-9, "then the block narrows (its name truncates)");
  f = fitBlocks([item(57.5, 48.75, 25)], 45);
  assert.deepEqual(f, { arrow: ARROW_MIN, widths: [25], more: 0 }, "no room for a readable name: the block keeps its light");
  f = fitBlocks([item(57.5, 48.75, 25), item(57.5, 48.75, 25)], 70.5);
  assert.deepEqual([f.widths.length, f.more], [1, 1], "at the narrowest stick, two blocks: the first's light and +1");
  assert(f.widths[0] >= 25 && f.arrow + span(f.widths, 1) <= 70.5 + 1e-9);
  assert.deepEqual(fitBlocks([item(57.5, 48.75, 25)], 20), { arrow: ARROW_MIN, widths: [], more: 1 }, "not even its light: +1");
  const five = [item(57.5, 48.75, 25), item(47.5, 38.75, 23.75), item(57.5, 48.75, 25), item(57.5, 48.75, 25), item(48.75, 48.75, 25)];
  for (let room = 30; room <= 400; room += 0.5) {
    const r = fitBlocks(five, room);
    const used = r.arrow + span(r.widths, r.more);
    assert(used <= room + 1e-9 || r.widths.length <= 1, `room ${room}: ${used}`);
    assert.equal(r.widths.length + r.more, 5, "every block is shown or counted");
    assert(r.arrow >= ARROW_MIN - 1e-9 && r.arrow <= ARROW + 1e-9);
    r.widths.forEach((w, k) => assert(w <= five[k].natural + 1e-9 && (w >= five[k].readable - 1e-9 || r.widths.length === 1), `room ${room}: block ${k} ${w}`));
  }
  assert.deepEqual(fitBlocks(five, 400).widths, five.map(x => x.natural));
  assert.equal(fitBlocks([], 100).arrow, ARROW, "no blocks (lazygit): the whole arrow");
  // The sticks, from the narrowest (80% of 200) up: every row's parts fit inside the border.
  // Fixture: api's *1 gets a long-named program; ops (another machine) needs you twice and has
  // an open review, so its header has ◆1, @remote and FAULT.
  host.shared.set("ram.zoom", "meta");
  agentList[4].program = { name: "a-very-long-program-name" };
  const ops = spaces[2];
  const reviewTab = { id: "tabR", name: "hunk", named: true, index: 3, active: false, settled: false, status: null };
  ops.tabs.push(reviewTab);
  panes.push({ pane: "pR", terminal: "remote/tR", tab: "tabR", title: "hunk", status: null, focused: false, cwd: null });
  raw.push({ address: "remote/tR", state: "live", created_ms: 9100, pid: 99, labels: { "ram.hunk": "diff" } });
  agentList[2].status = "blocked"; agentList[6].status = "blocked";
  const inside = (t2, width, where) => {
    for (const s of spaces) {
      const region = withId(t2, `region-${s.id}`), box = region.kids[0];
      assert.equal(op(region, "w")[0], width, `${where}: ${s.id} is ${op(region, "w")[0]} wide`);
      for (const row of box.kids.filter(k => typeof k === "object" && !op(k, "absolute"))) {
        const w = widthOf(row);
        assert(w <= width - 2 + 1e-9, `${where}: ${s.id}'s ${idOf(row) ?? textOf(row).join(" ")} needs ${w} of ${width - 2}`);
      }
    }
  };
  for (let each = 160; each <= 260; each += 4) {
    // The block's width that gives each stick EACH px: its padding, the + and the gaps.
    rams.size = { width: Math.max(each * 4 + 32 * 1.25 + 30 * 1.25 + 14 * 1.25 * 4, 0), height: 340 };
    const t2 = RR();
    inside(t2, Math.min(each, 200 * 1.25), `${each} px`);
  }
  rams.size = { width: 700, height: 340 };   // narrower than four sticks of 160 need: they keep 160 and scroll
  inside(RR(), 160, "scrolling");
  // At the narrowest: !n for FAULT n, @remote gives way, a heap row drops its state's word.
  let t2 = RR();
  const opsHead = textOf(withId(t2, "head-s2"));
  assert(opsHead.includes("!2") && !opsHead.includes("FAULT 2") && opsHead.includes("\u25c61"), opsHead.join("|"));
  assert.deepEqual([textOf(withId(t2, "headfault-s2")), tip(withId(t2, "headfault-s2"))], [["!2"], "FAULT 2: 2 agents need you"],
    "!2 says it in words in its hint");
  assert(!textOf(withId(t2, "alloc-t2")).includes("Needs you") && textOf(withId(t2, "alloc-t1")).includes("Working"),
    "Needs you doesn't fit at 160 (the red row and its light say it); Working does");
  const longName = flatten(withId(t2, "alloc-t5")).find(n => n.kids.includes("a-very-long-program-name"));
  assert(op(longName, "truncate") && op(longName, "max_w")[0] < 110 * 1.25, "a long name truncates to the room it has");
  // Wide: everything in full.
  rams.size = { width: 1400, height: 340 };
  t2 = RR();
  const wideHead = textOf(withId(t2, "head-s2"));
  assert(wideHead.includes("FAULT 2") && wideHead.includes("@remote"), wideHead.join("|"));
  assert(textOf(withId(t2, "alloc-t2")).includes("Needs you"));
  inside(t2, 250, "wide");
  // Back to the fixture as it was.
  agentList[4].program = program; agentList[2].status = "done"; agentList[6].status = "idle";
  ops.tabs.pop(); panes.pop(); raw.pop();
  host.shared.set("ram.zoom", "space");
}
console.log("PASS: sticks: a frame's arrow gives way, then its blocks narrow, then +n counts the rest; headers and heap rows fit too, so nothing goes past a stick's edge at any width");

// ---- The side column (space level) ----------------------------------------------------
// The Stack | Files switch at the column's top takes this much of its height.
const SWITCH = 28 * 1.25;
host.shared.set("ram.zoom", "space");
timersBefore = host.timers.length;
const side = view({ role: "side" });
side.size = { width: 300, height: 700 + SWITCH };
assert.deepEqual(host.timers.slice(timersBefore).map(t => t.ms), [250, 15000, 2000], "the side adds its git tick, a gentle machines check and its commands' last lines");
spaces[0].folder = "/repo/api";
side.gitInfo.git[JSON.stringify([null, "/repo/api"])] = { name: "herdr", branch: "feat-x", ahead: 2, behind: 1, dirty: 5,
  upstream: true, top: "/repo/api", repo: JSON.stringify([null, "/repo/api/.git"]),
  files: [{ xy: "M", path: "src/app.ts" }, { xy: "?", path: "notes.md" }, { xy: "D", path: "old.txt" }, { xy: "A", path: "new.rs" }, { xy: "M", path: "x.js" }] };
tree = R(side, { role: "side" });
for (const id of ["stack-s0", "stack-s1", "stack-s2", "stack-s3", "ram-space-new", "heap-t1", "heap-t2", "heap-child", "ram-git", "ram-settings", "ram-keys", "ram-commands"])
  assert(withId(tree, id), id);
const st = textOf(tree);
for (const want of ["0x01", "api", "STACK \u2193  4", "HEAP \u2191  5", "\u25c2BP", "GIT", "herdr", "feat-x", "\u21912", "\u21931",
  "\u00b15", "src/app.ts", "notes.md", "+1 more", "Needs you", "Working", "^b s", "^b ?", "^b :"])
  assert(st.includes(want), want);
// GIT's line says what the meta git line says, right after GIT: repo · branch (the
// repo name gives way first), then short marks: ↑ to push, ↓ to pull, ± uncommitted.
// Its key shows when there's room; the hint says it all in words, on one line.
assert.deepEqual(textOf(withId(tree, "ram-git-line")), ["GIT", "herdr", "\u00b7", "feat-x", "\u21912", "\u21931", "\u00b15", "^b g"]);
assert.equal(tip(withId(tree, "ram-git")),
  "GIT: herdr \u00b7 feat-x: 2 commits to push, 1 commit to pull, 5 uncommitted files \u00b7 Click: lazygit  ^b g");
const headRow = flatten(withId(tree, "ram-git-line")).find(n => n.kids.some(k => typeof k === "object" && k.kids.includes("herdr")));
assert(op(headRow.kids.find(k => k.kids?.includes("herdr")), "truncate") && op(headRow.kids.find(k => k.kids?.includes("feat-x")), "flex_none"),
  "the repo name truncates, the branch stays");
side.size = { width: 150, height: 700 + SWITCH };
assert.notEqual(textOf(withId(R(side, { role: "side" }), "ram-git-line")).at(-1), "^b g", "a narrow column leaves ^b g out");
side.size = { width: 300, height: 700 + SWITCH };
assert(!st.some(x => /\bt\d+\b/.test(x)), "no terminal addresses");
assert.deepEqual(textOf(withId(tree, "stack-s0")).slice(0, 2), ["0x01", "api"]);
assert.equal(textOf(withId(tree, "stack-s0")).at(-1), "\u25c2BP", "BP marks the space you work in, from the right");
assert.equal(op(flatten(withId(tree, "stack-s0")).find(n => n.kids.includes("\u25c2BP")), "text_color")[0], "#ffffff", "in BP's white");
assert.deepEqual(textOf(withId(tree, "stack-s1")).slice(0, 2), ["0x02", "web"]);
assert.equal(textOf(withId(tree, "stack-s1")).at(-1), "", "the others keep the BP column empty, so names line up");
assert(st.includes("^b w"), "STACK's row says its key (^b w, navigate) where it fits");
assert.equal(motions(withId(tree, "ram-stack")).length, 0, "nothing blinks in the stack");
assert(!flatten(withId(tree, "ram-stack")).some(n => idOf(n)?.startsWith?.("led") || (op(n, "size") && op(n, "rounded"))),
  "no status lights in the stack rows");
assert(textOf(withId(tree, "stack-s0")).includes("FAULT 2") && textOf(withId(tree, "stack-s1")).includes("FAULT 1"), "faults per space");
assert(textOf(withId(tree, "stack-s2")).includes("@remote"), "a space on another machine says where");
assert(!withId(tree, "stack-tab0-0"), "tabs aren't in the stack any more");
// A heap row is one line: its tab first, then the agent, what it does and its state.
assert.deepEqual(textOf(withId(tree, "heap-t2")).slice(0, 2), ["&2", "Claude"]);
assert.deepEqual(textOf(withId(tree, "heap-t1")).slice(0, 2), ["*1", "Claude"]);
assert.equal(op(withId(tree, "heap-t1"), "h")[0], 26 * 1.25);
const order = (t2, ...texts) => texts.map(x => flatten(t2).findIndex(n => n.kids.includes(x)));
const ids = (t2, ...want) => want.map(id => flatten(t2).findIndex(n => idOf(n) === id));
const [stackLabel, heapLabel] = order(tree, "STACK \u2193  4", "HEAP \u2191  5");
const [firstFrame, firstBlock, lastBlock] = ids(tree, "stack-s0", "heap-child", "heap-t1");
assert(stackLabel < firstFrame, "STACK's label is above its frames");
assert(firstBlock < lastBlock && lastBlock < heapLabel, "HEAP's label is under its blocks, at the heap's base");
const sideHeap = flatten(withId(tree, "ram-heap")).map(idOf).filter(id => id?.startsWith("heap-"));
assert.deepEqual(sideHeap, ["heap-child", "heap-t9", "heap-t5", "heap-t2", "heap-t1"]);
host.calls = [];
click(tree, "stack-s3");
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab3-0" } }, "a space in the stack shows it at its BP");
assert.equal(host.shared.get("ram.zoom"), "space", "a space in the stack shows it, in the space level");
withId(tree, "stack-s3").handlers["on_mouse_down:left"]({ click_count: 2 }, cx);
assert.deepEqual(host.calls.at(-1), { name: "space.rename", args: { id: "s3" } }, "a double-click renames it");
click(tree, "ram-space-new");
assert.deepEqual(host.calls.at(-1), { name: "space.new", args: undefined }, "+ pushes a new space");
click(tree, "heap-t2");
assert.deepEqual(host.calls.at(-1), { name: "agent.focus", args: { terminal: "t2" } });
assert.equal(host.shared.get("ram.zoom"), "space", "so does a heap block");
const stripTree = R(map, {});
click(stripTree, "tab-new-s0");
assert.deepEqual(host.calls.at(-1), { name: "space.select", args: { id: "s0" } });
assert.equal(host.overlays.at(-1).mod, "new-menu");
tree = R(side, { role: "side" });
click(tree, "ram-commands");
assert.equal(host.calls.at(-1).name, "app.palette");
// GIT opens lazygit in a new tab at the repo's top, named after it and labelled with it.
click(tree, "ram-git");
await settle();
assert.deepEqual(host.execs.at(-1), { command: "herdr-app", args: ["do", "tab.new", "--space", "s0", "--name", "lazygit api",
  "--folder", "/repo/api", "--argv", '["exec","lazygit"]'], opts: undefined });
assert.deepEqual(host.hcs.at(-1), ["label", "tNEW", "ram.lazygit=/repo/api"]);
assert.equal(host.shared.get("ram.opening"), null);
// HUNK, under GIT (the space has a repo): no review yet, so its + and its header open
// the menu of what to review.
map.gitInfo.git[JSON.stringify([null, "/repo/api"])] = side.gitInfo.git[JSON.stringify([null, "/repo/api"])];
host.shared.set("ram.zoom", "space");
assert.deepEqual(textOf(withId(tree, "ram-hunk-head")), ["HUNK", "no reviews", "^b r", "+"], "HUNK, no reviews, its key, +");
host.overlays = [];
click(tree, "ram-hunk-new");
assert.deepEqual(host.overlays.at(-1), { mod: "ram", kind: "dialog", width: 470, height: 310,
  props: { role: "hunk-menu", space: "s0", name: "api", repo: "herdr" } });
assert.equal(tip(withId(tree, "ram-hunk-head")), "HUNK: no reviews here yet \u00b7 Click: open one (the menu of what to review)  ^b r");
assert.equal(tip(withId(tree, "ram-hunk-new")), "New review here \u00b7 Click: the menu of what to review");
host.overlays = [];
click(tree, "ram-hunk-head");
assert.equal(host.overlays.at(-1)?.props?.role, "hunk-menu", "no review yet: the header (^b r) opens the menu too");
assert.equal(host.notes.length, 0);
// MACHINES, above the keys: state dots, + for a space there, + to add one.
host.machines = [{ name: "remote", state: "connected" }, { name: "pc", state: "unreachable", why: "cannot reach pc" },
  { name: "tmp-box", state: "connected", temporary: true }];
const side2 = view({ role: "side" });
side2.size = { width: 340, height: 900 };
await settle();
tree = R(side2, { role: "side" });
assert(withId(tree, "ram-machines") && withId(tree, "ram-machine-remote") && withId(tree, "ram-machine-pc"));
assert(!withId(tree, "ram-machine-tmp-box"), "temporary machines stay out");
const mt = textOf(withId(tree, "ram-machines"));
assert(mt.includes(".rodata") && !mt.includes("ROM") && mt.includes("remote") && mt.includes("pc") && mt.includes("unreachable"), mt);
assert(mt.includes("0xF1") && mt.includes("0xF2") && mt.includes("RO"), "machines read as read-only chips at high addresses");
assert(op(withId(tree, "ram-machine-remote"), "border_dashed") && op(withId(tree, "ram-machine-remote"), "bg")[0] === "#130f1b",
  ".rodata looks unlike a space: dashed, its own color");
assert.deepEqual(["ram-machine-remote", "ram-machine-pc", "ram-machine-new-remote", "ram-machine-add"].map(id => tip(withId(tree, id))),
  ["0xF1 remote: connected \u00b7 Click: go into ops, its first space", "0xF2 pc: cannot reach pc \u00b7 Click: Settings, Machines (to fix it)",
    "New space on remote \u00b7 Click: push one there", "Add a machine \u00b7 Click: connect one over ssh"], "each says what a click does");
const at = id => flatten(tree).findIndex(n => idOf(n) === id);
assert(at("ram-heap") < at("ram-machines") && at("ram-machines") < at("ram-git") && at("ram-git") < at("ram-settings"),
  ".rodata under the heap, GIT under .rodata, then the keys");
// meta's column keeps .rodata, under the main stick: a machine selects its space there too.
host.calls = []; host.shared.set("ram.zoom", "meta");
tree = R(side2, { role: "side" });
assert(withId(tree, "ram-all") && withId(tree, "ram-machine-remote") && withId(tree, "ram-machine-pc"), "meta: the main stick, then .rodata");
click(tree, "ram-machine-remote");
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab2-0" } }, "a connected machine selects its space (at its BP)");
assert.equal(host.shared.get("ram.zoom"), "meta", "without leaving meta");
click(tree, "ram-machine-new-remote");
assert.deepEqual(host.calls.at(-1), { name: "space.new", args: { machine: "remote" } });
click(tree, "ram-machine-pc");
assert.deepEqual(host.calls.at(-1), { name: "app.settings", args: { section: "machines" } }, "one that isn't connected opens Settings");
click(tree, "ram-machine-add");
assert.deepEqual(host.calls.at(-1), { name: "mod.open", args: { name: "machine-add" } });
host.machines = [];
side2.refreshMachines(cx); await settle();
tree = R(side2, { role: "side" });
click(tree, "ram-machine-none");
assert.deepEqual(host.calls.at(-1), { name: "mod.open", args: { name: "machine-add" } });
assert.equal(op(withId(tree, "ram-machine-none"), "flex_1").length, 0, "no machine yet: 'Add a machine' fills .rodata's own line");
const header = flatten(withId(tree, "ram-machines")).find(n => n.kids.includes(".rodata") && n.kind === "div");
const headerRow = flatten(withId(tree, "ram-machines")).find(n => n.kids.includes(header));
assert(headerRow.kids.some(k => idOf(k) === "ram-machine-none") && headerRow.kids.some(k => idOf(k) === "ram-machine-add"),
  ".rodata, Add a machine and + on one line");
// A short column (a small window) fits: its parts add up to no more than its
// height, so the keys at the bottom always show. Rows give way first (their labels
// count them), then GIT's file names; past that, .rodata and GIT scroll. Here in the
// space level.
host.shared.set("ram.zoom", "space");
const short = view({ role: "side" });
await settle();
short.gitInfo.git[JSON.stringify([null, "/repo/api"])] = side.gitInfo.git[JSON.stringify([null, "/repo/api"])];
const fits = (machines, height) => {
  short.machines = machines;
  short.size = { width: 290, height };
  const t2 = R(short, { role: "side" });
  return { tree: t2, total: heightOf(withId(t2, "ram-side")), text: textOf(t2) };
};
for (const [machines, height] of [[[], 270], [[], 330], [[{ name: "remote", state: "connected" }], 300], [[], 900]]) {
  const r = fits(machines, height);
  assert(r.total <= height, `${height} px with ${machines.length} machine(s) needs ${r.total}`);
  for (const id of ["stack-s0", "ram-machines", "ram-git", "ram-settings", "ram-keys", "ram-commands"]) assert(withId(r.tree, id), `${height}: ${id}`);
  assert(r.text.includes("STACK \u2193  4") && r.text.includes("HEAP \u2191  5"), "the labels count every space and agent");
}
let r = fits([], 270);
assert(!withId(r.tree, "stack-s1") && !withId(r.tree, "heap-t1") && !r.text.includes("src/app.ts") && r.text.includes("+5 more"),
  "at 270 px: the current space, GIT's counts, no file names");
r = fits([], 345 + 37.25 + SWITCH);  // (HUNK, under GIT, takes 37.25 px; the switch on top 35)
assert(["src/app.ts", "notes.md", "old.txt", "new.rs"].every(x => r.text.includes(x)) && !r.text.includes("x.js") && r.text.includes("+1 more"),
  "with room, four file names (and +1 more)");
r = fits([], 900);
assert(withId(r.tree, "stack-s3") && withId(r.tree, "heap-t1"), "a tall column shows every space and agent");
// Too short even so (a machine and a dirty repo at 270 px): .rodata and GIT scroll,
// the labels, the current space and the keys stay.
r = fits([{ name: "remote", state: "connected" }], 270);
const memory = withId(r.tree, "ram-side-memory"), details = withId(r.tree, "ram-side-details");
const keysRowNode = flatten(r.tree).find(n => n.kids.some(k => idOf(k) === "ram-settings"));
assert(op(memory, "flex_1") && op(memory, "overflow_hidden") && op(memory, "min_h")[0] === heightOf(memory), "the memory part keeps its minimum");
assert(op(details, "overflow_y_scrollbar") && 2 + SWITCH + heightOf(memory) + op(details, "h")[0] + heightOf(keysRowNode) === 270,
  ".rodata and GIT get what's left and scroll (under the switch)");
assert(op(keysRowNode, "flex_none"), "the keys always show");
// When everything fits, nothing scrolls and nothing has a set height (HUNK, under GIT,
// takes 37.25 px more than the 270 px this needed before).
r = fits([], 270 + 37.25 + SWITCH);
assert(!op(withId(r.tree, "ram-side-details"), "h") && !op(withId(r.tree, "ram-side-details"), "overflow_y_scrollbar"));
// Every height from 200 to 420 px, with and without a repo and a machine: the
// column never needs more than it has, and when spaces are hidden and there's
// room left for it, "+n more spaces" shows.
const sweep = lvl => {
  assert.equal(level(), lvl);
  for (const folder of ["/repo/api", "/nowhere"]) {
    spaces[0].folder = folder;
    for (const machines of [[], [{ name: "remote", state: "connected" }]]) {
      for (let height = 200; height <= 420; height += 5) {
        const r2 = fits(machines, height);
        const d = withId(r2.tree, "ram-side-details"), scrolls = Boolean(op(d, "overflow_y_scrollbar"));
        const keysNode = flatten(r2.tree).find(n => n.kids.some(k => idOf(k) === "ram-settings"));
        const need = scrolls ? 2 + SWITCH + heightOf(withId(r2.tree, "ram-side-memory")) + op(d, "h")[0] + heightOf(keysNode) : r2.total;
        const where = `${lvl}: ${folder}, ${machines.length} machine(s), ${height} px`;
        assert(need <= height + 1e-9, `${where} needs ${need}`);
        assert(withId(r2.tree, "stack-s0") && withId(r2.tree, "ram-settings"), where);
        const shownSpaces = spaces.filter(sp => withId(r2.tree, `stack-${sp.id}`)).length;
        if (!scrolls && shownSpaces < spaces.length && height - r2.total >= 18 * 1.25)
          assert(withId(r2.tree, "ram-stack-more"), `${where}: room for +n more spaces`);
      }
    }
  }
  spaces[0].folder = "/repo/api";
};
sweep("space");
host.shared.set("ram.zoom", "space");
console.log("PASS: side: stack down, heap up to its label, .rodata (Add a machine on its line) then GIT; in meta the column is the main stick over .rodata and the keys; a short column fits, the keys always show; the hunk button opens its menu");

// ---- Drag to reorder ----------------------------------------------------------------
// As Herdr's own lists: press a space or tab, move onto another of its group, let go there.
const down = (t2, id) => withId(t2, id).handlers["on_mouse_down:left"]({ click_count: 1 }, cx);
// (A real drag: the left button held while the pointer moves.)
const over = (t2, id) => withId(t2, id).handlers.on_mouse_move({ pressed_button: "left" }, cx);
const up = (t2, id) => withId(t2, id).handlers["on_mouse_up:left"]({}, cx);
const dropLine = n => n.kids.find(k => typeof k === "object" && op(k, "absolute") && (op(k, "w")?.[0] === 2 || op(k, "h")?.[0] === 2));
host.shared.set("ram.zoom", "space");
map.size = { width: 1600, height: 58 };
let dt = R(map, {});
host.calls = [];
down(dt, "tabchip-tab0-1"); over(dt, "tabchip-tab0-0");
dt = R(map, {});
assert.deepEqual(op(withId(dt, "tabchip-tab0-1"), "opacity"), [0.5], "the dragged tab dims");
const tabLine = dropLine(withId(dt, "tabchip-tab0-0"));
assert(tabLine && op(tabLine, "left") && op(tabLine, "w")[0] === 2, "a line where it lands: before *1");
up(dt, "tabchip-tab0-0");
assert.deepEqual(host.calls, [{ name: "tab.move", args: { id: "tab0-1", index: 1 } }], "&2 onto *1 moves it first");
dt = R(map, {});
assert(!dropLine(withId(dt, "tabchip-tab0-0")) && !op(withId(dt, "tabchip-tab0-1"), "opacity"), "dropped: the marks go");
host.calls = [];
down(dt, "tabchip-tab0-0"); over(dt, "tabchip-tab0-0"); up(dt, "tabchip-tab0-0");
assert.deepEqual(host.calls, [], "pressed and let go on the same tab: nothing moves (its click shows it)");
assert(!op(withId(R(map, {}), "tabchip-tab0-0"), "opacity"), "and a plain press doesn't dim it");
down(dt, "tabchip-tab0-0"); over(dt, "tabchip-tab0-1");
withId(dt, "ram-strip").handlers["on_mouse_up:left"]({}, cx);
assert.equal(map.drag, null, "let go elsewhere in the strip: the drag is off");
down(dt, "tabchip-tab0-0"); over(dt, "tabchip-tab0-1");
withId(dt, "ram-strip").handlers.on_hover(false, cx);
assert.equal(map.drag, null, "the pointer leaves the strip: the drag is off");
up(dt, "tabchip-tab0-1");
assert.deepEqual(host.calls, [], "nothing moves after that");
// Spaces in the side's STACK: 0x04 onto 0x02 moves it second; never onto another machine's.
let ds = R(side, { role: "side" });
down(ds, "stack-s3"); over(ds, "stack-s1");
ds = R(side, { role: "side" });
const spaceLine = dropLine(withId(ds, "stack-s1"));
assert(spaceLine && op(spaceLine, "top") && op(spaceLine, "h")[0] === 2, "moving up: the line above 0x02");
up(ds, "stack-s1");
assert.deepEqual(host.calls, [{ name: "space.move", args: { id: "s3", index: 2 } }]);
host.calls = [];
down(ds, "stack-s0"); over(ds, "stack-s2");
ds = R(side, { role: "side" });
assert(!dropLine(withId(ds, "stack-s2")), "0x03 is on another machine: no line");
up(ds, "stack-s2");
assert.deepEqual(host.calls, [], "and nothing moves");
withId(ds, "ram-side").handlers["on_mouse_up:left"]({}, cx);
assert.equal(side.drag, null);
// A plain click whose release the row never heard about (in the real app a
// click on a STACK row left the drag on): moving on with no button held is
// no drag, so no drop line shows and nothing dims.
host.calls = [];
ds = R(side, { role: "side" });
down(ds, "stack-s3"); withId(ds, "stack-s1").handlers.on_mouse_move({}, cx);
assert.equal(side.drag, null, "a move with no button held ends the drag");
ds = R(side, { role: "side" });
assert(!dropLine(withId(ds, "stack-s1")) && !op(withId(ds, "stack-s3"), "opacity"), "no drop line, nothing dimmed");
up(ds, "stack-s1");
assert.deepEqual(host.calls, [], "and letting go later moves nothing");
// meta, under the terminal: a stick by its name onto another stick; a frame onto a frame of its own space.
host.shared.set("ram.zoom", "meta");
rams.size = { width: 1400, height: 340 };
let dm = RR();
host.calls = [];
down(dm, "head-s0"); over(dm, "region-s1");
dm = RR();
const regionLine = dropLine(withId(dm, "region-s1"));
assert(regionLine && op(regionLine, "right") && op(regionLine, "w")[0] === 2, "moving right: the line after web");
up(dm, "region-s1");
assert.deepEqual(host.calls, [{ name: "space.move", args: { id: "s0", index: 2 } }]);
host.calls = [];
down(dm, "frame-tab3-0"); over(dm, "frame-tab3-1");
dm = RR();
assert(dropLine(withId(dm, "frame-tab3-1")), "a frame shows where the tab lands");
up(dm, "frame-tab3-1");
assert.deepEqual(host.calls, [{ name: "tab.move", args: { id: "tab3-0", index: 2 } }]);
host.calls = [];
down(dm, "frame-tab0-0"); over(dm, "frame-tab1-0"); up(dm, "frame-tab1-0");
assert.deepEqual(host.calls, [], "a tab stays in its own space");
down(dm, "frame-tab0-0"); over(dm, "region-s1"); up(dm, "region-s1");
assert.deepEqual(host.calls, [], "a tab dropped on a region isn't a space move");
withId(dm, "ram-rams").handlers["on_mouse_up:left"]({}, cx);
assert.equal(rams.drag, null);
// meta's main stick: a space by its row onto another space (its row or its files).
const mside = view({ role: "side" });
mside.size = { width: 390, height: 700 };
const MS = () => R(mside, { role: "side" });
let dg = MS();
host.calls = [];
down(dg, "all-space-s3"); over(dg, "all-group-s1");
dg = MS();
const groupLine = dropLine(withId(dg, "all-group-s1"));
assert(groupLine && op(groupLine, "top") && op(groupLine, "h")[0] === 2, "moving up: the line above web and its files");
assert.deepEqual(op(withId(dg, "all-group-s3"), "opacity"), [0.5], "the dragged space dims");
up(dg, "all-group-s1");
assert.deepEqual(host.calls, [{ name: "space.move", args: { id: "s3", index: 2 } }], "0x04 onto 0x02 moves it second");
host.calls = [];
down(dg, "all-space-s0"); over(dg, "all-group-s2");
dg = MS();
assert(!dropLine(withId(dg, "all-group-s2")), "0x03 is on another machine: no line");
up(dg, "all-group-s2");
assert.deepEqual(host.calls, [], "and nothing moves");
down(dg, "all-space-s0"); over(dg, "all-group-s1");
dg = MS();
const afterLine = dropLine(withId(dg, "all-group-s1"));
assert(afterLine && op(afterLine, "bottom"), "moving down: the line under web and its files");
withId(dg, "ram-side").handlers["on_mouse_up:left"]({}, cx);
assert.equal(mside.drag, null, "let go elsewhere in the column: the drag is off");
assert.deepEqual(host.calls, [], "and nothing moves");
host.shared.set("ram.zoom", "space");
console.log("PASS: drag to reorder: tabs on the strip and the sticks' frames (tab.move), spaces in the stack, the sticks and the main stick (space.move, same machine), a line shows where");

// ---- The side column's edge: drag it wider or narrower; each level keeps its width ----
{
  const sidebarNode = () => {
    const find = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => find(c, id)).find(Boolean) ?? null;
    return find(host.layout, "sidebar");
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sideCall = () => layoutCalls().find(c => c.args.id === "sidebar");
  assert.deepEqual(["meta", "space"].map(sideWidth), [390, 340], "each level's own width, until you drag it");
  host.shared.set("ram.side", { meta: 239, space: "wide" });
  assert.deepEqual(["meta", "space"].map(sideWidth), [390, 340], "a kept width under the side column's min (or not a number) is ignored");
  host.shared.delete("ram.side");
  host.layout = JSON.parse(JSON.stringify(layout));  // the live layout, as the file has it
  host.shared.set("ram.zoom", "space");
  const before = host.timers.length;
  const smap = view({});
  const watch = host.timers.slice(before)[1];
  assert.equal(watch.ms, 250);
  host.calls = [];
  R(smap, {}); await settle();
  assert.deepEqual(sideCall(), { name: "layout.resize", args: { id: "sidebar", px: 340 } });
  watch.fn(cx);
  assert.equal(smap.sideBase, 340, "it settles on the level's width");
  // You drag the edge to 610: kept for the space level once it holds still.
  sidebarNode().size = { px: 610 };
  watch.fn(cx);
  assert.equal(host.shared.get("ram.side"), undefined, "not while it may still be moving");
  sidebarNode().size = { px: 612.4 };
  watch.fn(cx);
  await sleep(320);
  watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 612 }, "held still: kept for the space level");
  // meta has its own width; back in the space level, the one you dragged.
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  R(smap, {}); await settle();
  assert.equal(sideCall().args.px, 390, "meta: its own width");
  watch.fn(cx);
  host.shared.set("ram.zoom", "space"); host.calls = [];
  R(smap, {}); await settle();
  assert.equal(sideCall().args.px, 612, "the space level: the width you dragged");
  watch.fn(cx);
  // A drag right before a level change is kept for the level it was made in.
  sidebarNode().size = { px: 500 };
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  R(smap, {}); await settle();
  assert.deepEqual(host.shared.get("ram.side"), { space: 500 });
  assert.equal(sideCall().args.px, 390);
  // The level's own resize is never a drag, even while the layout is slow to follow it...
  watch.fn(cx);
  host.layoutLag = true;
  host.shared.set("ram.zoom", "space");
  R(smap, {}); await settle();
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 500 }, "still the space level's 500, not meta's 390");
  sidebarNode().size = { px: 500 };
  watch.fn(cx);
  assert.equal(smap.sideBase, 500);
  host.layoutLag = false;
  // ...or when the layout holds it back for good (after 2 s it's where the level is).
  host.layoutLag = true;
  host.shared.set("ram.zoom", "meta");
  R(smap, {}); await settle();
  smap.sideWant.at -= 2500;
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 500 }, "a width the layout kept isn't a drag");
  assert.equal(smap.sideBase, 500);
  host.layoutLag = false;
  // In meta: drag to 760, kept for meta.
  sidebarNode().size = { px: 760 };
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 500, meta: 760 });
  // Dragged back to the level's own width: nothing to keep.
  sidebarNode().size = { px: 390 };
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 500 }, "back at meta's own 390: forgotten");
  sidebarNode().size = { px: 760 };
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.deepEqual(host.shared.get("ram.side"), { space: 500, meta: 760 });
  // Only an active window is watched; too narrow is never kept.
  host.active = false;
  sidebarNode().size = { px: 700 };
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.equal(host.shared.get("ram.side").meta, 760, "an inactive window isn't dragged");
  host.active = true;
  sidebarNode().size = { px: 200 };
  watch.fn(cx); await sleep(320); watch.fn(cx);
  assert.equal(host.shared.get("ram.side").meta, 760, "under the min isn't kept");
  // The main stick follows the column's width.
  const wide = view({ role: "side" });
  wide.size = { width: 760, height: 700 };
  assert.equal(op(withId(R(wide, { role: "side" }), "ram-all"), "w")[0], 760 - 2 - 2 * 6 * 1.25, "the main stick is as wide as you drag the column");
  host.layout = null;
  host.shared.delete("ram.side");
  host.shared.set("ram.zoom", "space");
}
console.log("PASS: the side column's edge drags (ram-work's gap); each level keeps the width you leave it at, the level's own resize never counts, the main stick follows");

// ---- The side column shown or hidden, and P, each level's own ---------------------------------
{
  const saved = new Map(host.shared);
  const find = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => find(c, id)).find(Boolean) ?? null;
  const sidebarNode = () => find(host.layout, "sidebar");
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const toggles = id => layoutCalls().filter(c => c.args.id === id && c.name !== "layout.resize");
  const SHOW = id => ({ name: "layout.show", args: { id } }), HIDE = id => ({ name: "layout.hide", args: { id } });
  const kept = () => host.shared.get("ram.side.hidden");
  host.layout = JSON.parse(JSON.stringify(layout));  // the live layout, as the file has it: the side column shown
  host.shared.set("ram.zoom", "space");
  const before = host.timers.length;
  const hm = view({});
  const watch = host.timers.slice(before)[1];
  assert.equal(watch.ms, 250);
  await settle();
  let next = host.waiting.at(-1);
  const sendHm = async c => { const w = next, b = host.waiting.length; w(c); await settle(); next = host.waiting.slice(b).at(-1); };
  const HR = () => R(hm, {});
  // b and P are in the settings window (settings.js): it ticks them for either view.
  host.shared.set("ram.settings.top", 7);
  const SETTINGS = { role: "settings", at: 7, overlay: "o-settings" };
  const sw = view(SETTINGS);
  const SW = () => R(sw, SETTINGS);
  const box = id => withId(SW(), `settings-row-${id}`);
  const tickBox = id => click(SW(), `settings-row-${id}`);
  const ticked = id => textOf(withId(SW(), `settings-${id}`)).includes(CHECK_ICON);
  host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [], "at the start the side column stays as the layout has it");
  assert.equal(kept(), undefined, "shown: nothing kept");
  // b (as ^b b: Herdr's layout.toggle) in the space level: the space level keeps it hidden.
  tickBox("side-space");
  assert.equal(sidebarNode().hidden, true);
  let t = HR();
  assert.deepEqual(kept(), { space: true }, "hidden in the space level: kept for it");
  assert.deepEqual([sideHidden("space"), sideHidden("meta")], [true, false]);
  assert.equal(tip(box("side-space")), "Side column in the BP view: hidden \u00b7 Click: show it  ^b b");
  assert(!ticked("side-space") && ticked("side-meta"), "the window says so: hidden in the BP view, shown in the SP view");
  assert.equal(tip(box("side-meta")), "Side column in the SP view: shown \u00b7 Click: hide it",
    "(^b b changes the view you're in: the other view's hint has no key)");
  // meta keeps its own: ^b m shows it there, and that show isn't yours.
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")], "meta: shown, as meta has it");
  t = HR();
  assert.deepEqual(kept(), { space: true }, "meta's own show isn't kept as yours");
  assert(ticked("side-meta") && !ticked("side-space"), "meta: ticked; the space level's still not");
  watch.fn(cx);
  assert.equal(hm.hiddenBase, false, "it settles on meta's");
  // ^b i: hidden again in the space level; shown there, nothing to keep.
  host.shared.set("ram.zoom", "space"); host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [HIDE("sidebar")], "the space level: hidden, as you left it");
  assert.equal(sidebarNode().hidden, true);
  tickBox("side-space");
  HR();
  assert.deepEqual(kept(), {}, "shown in the space level: forgotten");
  // A hide right before a level change is kept for the level it was made in,
  // even when the timer looks before the new level is applied.
  sidebarNode().hidden = true;
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  watch.fn(cx);
  assert.equal(kept().meta, undefined, "not taken for meta's");
  HR(); await settle();
  assert.deepEqual(kept(), { space: true }, "kept for the space level, where you hid it");
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")], "and meta shows its own");
  HR();
  // The timer keeps one too, with no render in between.
  sidebarNode().hidden = true;
  watch.fn(cx);
  assert.deepEqual(kept(), { space: true, meta: true }, "hidden in meta: kept for meta");
  sidebarNode().hidden = false;
  watch.fn(cx);
  assert.deepEqual(kept(), { space: true });
  // The level's own show or hide is never yours, even while the layout is slow to follow it...
  host.layoutLag = true;
  host.shared.set("ram.zoom", "space"); host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [HIDE("sidebar")]);
  watch.fn(cx); HR(); await sleep(50); watch.fn(cx);
  assert.deepEqual(kept(), { space: true }, "not taken for a show in the space level");
  sidebarNode().hidden = true;
  watch.fn(cx);
  assert.equal(hm.hiddenBase, true);
  host.layoutLag = false;
  // ...or when the layout holds it back for good (after 2 s it's where the level is).
  host.layoutLag = true;
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  HR(); await settle();
  hm.hideWant.at -= 2500;
  watch.fn(cx);
  assert.deepEqual(kept(), { space: true }, "a state the layout kept isn't yours");
  assert.equal(hm.hiddenBase, true);
  host.layoutLag = false;
  // That show is given up: the space level, which keeps it hidden, has nothing to do.
  host.shared.set("ram.zoom", "space"); host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [], "hidden already: nothing to do");
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  HR(); await settle(); HR();
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")], "meta's show, sent again");
  sidebarNode().hidden = false; watch.fn(cx);
  // Two level changes before the first one's own show or hide lands: the second
  // goes after it, and neither is yours when they land.
  host.layoutLag = true;
  host.shared.set("ram.zoom", "space"); host.calls = [];
  HR(); await settle();
  host.shared.set("ram.zoom", "meta");
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [HIDE("sidebar"), SHOW("sidebar")], "meta shows it after the space level's hide");
  host.layoutLag = false;
  sidebarNode().hidden = true; watch.fn(cx);
  sidebarNode().hidden = false; watch.fn(cx);
  assert.deepEqual(kept(), { space: true }, "neither counted as yours");
  assert.equal(hm.hiddenBase, false);
  // Back again before the hide lands: it's already going where the space level wants.
  host.layoutLag = true;
  host.shared.set("ram.zoom", "space"); host.calls = [];
  HR(); await settle();
  host.shared.set("ram.zoom", "meta"); HR(); await settle();
  host.shared.set("ram.zoom", "space"); HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [HIDE("sidebar"), SHOW("sidebar"), HIDE("sidebar")]);
  host.layoutLag = false;
  sidebarNode().hidden = true; watch.fn(cx);
  assert.deepEqual(kept(), { space: true });
  host.calls = [];
  host.shared.set("ram.zoom", "meta"); HR(); await settle(); HR();
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")]);
  // ^b d: Rift is meta's side column, so it shows the column again.
  sidebarNode().hidden = true; watch.fn(cx);
  assert.deepEqual(kept(), { space: true, meta: true });
  host.shared.set("ram.rift.on", {}); host.calls = [];
  await sendHm("changes");
  assert.deepEqual([host.shared.get("ram.rift.on"), kept()], [{ meta: true }, { space: true }],
    "meta, its column hidden: Rift, and the column back");
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")]);
  assert.equal(sidebarNode().hidden, false);
  watch.fn(cx);
  await sendHm("changes");
  assert.deepEqual(host.shared.get("ram.rift.on"), { meta: false }, "its column shown: d again puts the main stick back");
  host.shared.set("ram.side.hidden", { space: true, meta: true });
  host.shared.set("ram.zoom", "space"); HR(); await settle(); HR();
  host.calls = [];
  await sendHm("changes");
  assert.deepEqual([host.shared.get("ram.zoom"), host.shared.get("ram.rift.on"), kept()], ["meta", { meta: true }, { space: true }],
    "from the space level: meta with Rift, its column kept shown");
  HR(); await settle();
  assert.deepEqual(toggles("sidebar"), [SHOW("sidebar")], "meta shows the column");
  HR();
  host.shared.set("ram.rift.on", {});
  // P in meta: its sticks hide (the terminal takes their room); the space level's peek strip stays on.
  host.calls = [];
  tickBox("sticks");
  assert.deepEqual([host.shared.get("ram.sticks"), host.shared.get("ram.peek")], [false, undefined]);
  t = HR(); await settle();
  assert.deepEqual(toggles("ram-rams"), [HIDE("ram-rams")], "meta's sticks hide");
  assert.equal(sticksShown(), false);
  assert.equal(tip(box("sticks")), "Sticks in the SP view: hidden \u00b7 Click: show them  ^b P");
  assert(!ticked("sticks") && ticked("peek"), "not ticked; the peek strip still is");
  host.shared.set("ram.zoom", "space"); host.calls = [];
  t = HR(); await settle();
  assert.deepEqual(toggles("ram-rams"), [], "the space level has no sticks anyway");
  assert(ticked("peek"), "its P is the peek strip's, on");
  assert.equal(tip(box("peek")), "Peek strip in the BP view: shown \u00b7 Click: hide it  ^b P");
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  HR(); await settle();
  assert.deepEqual(toggles("ram-rams"), [], "back in meta: still hidden");
  tickBox("sticks");
  HR(); await settle();
  assert.deepEqual(toggles("ram-rams"), [SHOW("ram-rams")], "P again: back");
  assert.equal(host.shared.get("ram.sticks"), true);
  // Hidden, the sticks' copy reads nothing (as in the space level).
  const tb = host.timers.length;
  const rv = view({ role: "rams" });
  const [gitT, exitsT, tailsT] = host.timers.slice(tb);
  assert.deepEqual([gitT.ms, exitsT.ms, tailsT.ms], [250, 10000, 2000]);
  const ran = { git: 0, exits: 0, tails: 0 };
  rv.gitInfo.tick = () => ran.git++; rv.checkExits = () => ran.exits++; rv.readTails = () => ran.tails++; rv.update = () => {};
  host.shared.set("ram.sticks", false);
  gitT.fn(cx); exitsT.fn(cx); tailsT.fn(cx);
  assert.deepEqual(ran, { git: 0, exits: 0, tails: 0 }, "hidden in meta: nothing");
  host.shared.delete("ram.sticks");
  gitT.fn(cx); exitsT.fn(cx); tailsT.fn(cx);
  assert.deepEqual(ran, { git: 1, exits: 1, tails: 1 }, "shown: its git, the exit history and the last lines");
  // A copy that starts (the app, a reload) keeps what the layout has for its level.
  host.shared.delete("ram.side.hidden");
  sidebarNode().hidden = true;
  const fresh = view({}); host.calls = [];
  R(fresh, {}); await settle();
  assert.deepEqual(toggles("sidebar"), [], "nothing shown or hidden at the start");
  assert.deepEqual(kept(), { meta: true }, "meta keeps the hidden column it started with");
  host.layout = null; host.calls = [];
  host.shared.clear(); for (const [k, v] of saved) host.shared.set(k, v);
}
console.log("PASS: each level keeps its side column shown or hidden (b, ^b b) and its own P (meta: the sticks, the space level: the peek strip); the level's own show never counts; ^b d shows meta's column");

// ---- The main stick (0x00 @) ---------------------------------------------------------------
// git.js: each changed file with its Changes-panel letter and its +/- line counts.
{
  const { Git: G } = await import(gitURL);
  host.repoOut = { "/repo/z": { top: "/repo/z", common: "/repo/z/.git", numstat: "12\t3\tsrc/app.ts\u00000\t40\told.txt\u0000",
    status: "# branch.oid abc\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +1 -0\n" +
      "1 .M N... 100644 100644 100644 h1 h2 src/app.ts\n1 D. N... 100644 000000 000000 h1 h2 old.txt\n? new.md\n" } };
  const g = new G();
  await g.check(JSON.stringify([null, "/repo/z"]), cx);
  const z = g.git[JSON.stringify([null, "/repo/z"])];
  assert.deepEqual([z.name, z.branch, z.ahead, z.dirty, z.upstream, z.initial], ["z", "main", 1, 3, true, false]);
  assert.deepEqual(z.files, [
    { xy: "M", status: "M", path: "src/app.ts", add: 12, del: 3, binary: false },
    { xy: "D", status: "D", path: "old.txt", add: 0, del: 40, binary: false },
    { xy: "?", status: "A", fresh: true, path: "new.md", add: 0, del: 0, binary: false }]);
  assert.deepEqual(host.numstats.at(-1).slice(-5), ["diff", "HEAD", "--numstat", "-z", "--no-renames"]);
  // No commit yet: staged and unstaged changes (no HEAD to compare with).
  host.repoOut["/repo/z"].status = "# branch.oid (initial)\n# branch.head main\n? a.txt\n";
  host.numstats = [];
  await g.check(JSON.stringify([null, "/repo/z"]), cx);
  assert.equal(g.git[JSON.stringify([null, "/repo/z"])].initial, true);
  assert.deepEqual(host.numstats.map(a => a.slice(5, -3)), [["diff", "--cached"], ["diff"]]);
  host.repoOut = null;
}
// In meta the side column (role side) is the main stick, over .rodata and the keys.
const aside = view({ role: "side" });
aside.size = { width: 390, height: 700 + SWITCH };
const AS = () => R(aside, { role: "side" });
const apiGit = { name: "herdr", branch: "feat-x", ahead: 2, behind: 1, dirty: 3, upstream: true, initial: false, top: "/repo/api",
  repo: JSON.stringify([null, "/repo/api/.git"]),
  files: [{ xy: "M", status: "M", path: "src/app.ts", add: 12, del: 3 }, { xy: "?", status: "A", fresh: true, path: "notes.md", add: 0, del: 0 },
    { xy: "D", status: "D", path: "old.txt", add: 0, del: 40 }] };
const webGit = { name: "web", branch: "main", ahead: 0, behind: 0, dirty: 0, upstream: true, top: "/repo/web", repo: JSON.stringify([null, "/repo/web/.git"]), files: [] };
aside.gitInfo.git[JSON.stringify([null, "/repo/api"])] = apiGit;
aside.gitInfo.git[JSON.stringify([null, "/repo/web"])] = webGit;
spaces[0].folder = "/repo/api"; spaces[1].folder = "/repo/web";
host.shared.set("ram.zoom", "meta");
let at2 = AS();
const allStick = withId(at2, "ram-all");
assert(allStick, "in meta the side column is the main stick");
const underIt = (1 + 30 * 1.25) + (1 + 2 * 3 * 1.25 + 28 * 1.25);  // .rodata (no machine yet) and the keys
assert.deepEqual([op(allStick, "w")[0], op(allStick, "h")[0]], [390 - 2 - 2 * 6 * 1.25, 700 + SWITCH - 2 - SWITCH - underIt - 2 * 6 * 1.25],
  "it fills the column under the switch, over .rodata and the keys");
const metaIds = flatten(at2).map(idOf);
for (const id of ["ram-side-all", "ram-machines", "ram-settings", "ram-keys", "ram-commands"]) assert(metaIds.includes(id), id);
assert(metaIds.indexOf("ram-all") < metaIds.indexOf("ram-machines") && metaIds.indexOf("ram-machines") < metaIds.indexOf("ram-settings"),
  "the main stick, then .rodata, then the keys");
assert(!metaIds.some(id => /^(stack|heap)-/.test(id ?? "") || ["ram-stack", "ram-heap", "ram-git"].includes(id)),
  "no small stack in meta: the main stick has the spaces, the agents and the git");
assert.deepEqual(textOf(withId(at2, "ram-all-head")).slice(0, 2), ["0x00", "@"], "the main stick is called @");
assert(textOf(at2).includes("STACK \u2193  4"), "STACK counts the spaces");
// memory: every space as a tree of its changed files, each with its marks.
for (const sp of spaces) assert(withId(at2, `all-space-${sp.id}`) && withId(at2, `all-group-${sp.id}`), sp.id);
assert.deepEqual(textOf(withId(at2, "all-space-s0")), ["\u25be", "0x01", "api", "\u21912", "\u21931", "\u00b13", "!2"], "t2 and its sub-agent need you");
assert.deepEqual(textOf(withId(at2, "all-space-s1")), ["", "0x02", "web", "\u2713", "!1"], "a clean space: no arrow, just ✓");
assert.equal(tip(withId(at2, "allfault-s0")), "FAULT 2: 2 agents need you", "its !2 says it in words");
assert.deepEqual(textOf(withId(at2, "all-file-s0:src/app.ts")), ["M", "src/", "app.ts", "+12", "\u22123"],
  "as the Changes panel: letter, folder/ name, +added −removed");
assert.deepEqual(textOf(withId(at2, "all-file-s0:old.txt")), ["D", "", "old.txt", "\u221240"]);
assert(withId(at2, "all-file-s0:notes.md"));
// A tree: a space's files start one step (12) in from where its address does, so
// they read as its rows, not as more spaces. Several repos in one space: each repo
// one step in, its files another.
{
  const spaceRow = withId(at2, "all-space-s0");
  const addrX = op(spaceRow, "px")[0] + op(withId(at2, "all-fold-s0"), "w")[0] + op(spaceRow, "gap")[0];
  const step = 12 * 1.25;
  for (const id of ["all-file-s0:src/app.ts", "all-file-s0:old.txt", "all-file-s0:notes.md"])
    assert.equal(op(withId(at2, id), "pl")[0], addrX + step, `${id}: one step in from its space's address`);
  const s0 = spaces[0], r = { ...apiGit, name: "herdr" }, f = apiGit.files[0], t = host.colors;
  assert.equal(op(aside.all.row({ kind: "repo", s: s0, r }, {}, t), "pl")[0], addrX + step, "a repo: one step in");
  assert.equal(op(aside.all.row({ kind: "file", s: s0, r, f, depth: 2 }, {}, t), "pl")[0], addrX + 2 * step, "its files: two");
  assert.equal(op(aside.all.row({ kind: "more", n: 3, depth: 2 }, {}, t), "pl")[0], addrX + 2 * step + 2 * 1.25, "its +n more, with them");
  assert.equal(op(aside.all.row({ kind: "more", n: 3, depth: 1 }, {}, t), "pl")[0], addrX + step + 2 * 1.25);
}
host.calls = [];
click(at2, "all-space-s1");
assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab1-0" } }], "at its BP tab (SP goes there)");
assert.equal(host.shared.get("ram.zoom"), "meta", "a space in the tree selects it, still in meta");
click(at2, "all-fold-s0");
at2 = AS();
assert(!withId(at2, "all-file-s0:src/app.ts") && textOf(withId(at2, "all-space-s0"))[0] === "\u25b8", "the arrow folds a space");
click(at2, "all-fold-s0");
at2 = AS();
assert(withId(at2, "all-file-s0:src/app.ts"), "and unfolds it");
// As the space level's stack: + pushes a new space, a double-click renames one;
// a press on the fold arrow is the arrow's own (no drag, no rename).
host.calls = [];
click(at2, "ram-all-space-new");
assert.deepEqual(host.calls.at(-1), { name: "space.new", args: undefined }, "+ pushes a new space");
withId(at2, "all-space-s3").handlers["on_mouse_down:left"]({ click_count: 2 }, cx);
assert.deepEqual(host.calls.at(-1), { name: "space.rename", args: { id: "s3" } }, "a double-click renames it");
aside.drag = null; host.stopped = false;
const callsNow = host.calls.length;
withId(at2, "all-fold-s0").handlers["on_mouse_down:left"]({ click_count: 2 }, cx);
assert(host.stopped && aside.drag === null && host.calls.length === callsNow, "pressing the arrow starts no drag and renames nothing");
// HEAP: every agent from every space, the oldest at the bottom; a click shows it, in meta.
const allHeap = flatten(withId(at2, "ram-all")).map(idOf).filter(id => id?.startsWith("all-heap-"));
// Short of room: the ones that need you stay, then the newest; "+n more" says the rest.
assert.deepEqual(allHeap, ["all-heap-child", "all-heap-t10", "all-heap-t9", "all-heap-t8", "all-heap-remote/t7", "all-heap-t6", "all-heap-t2"]);
assert(textOf(withId(at2, "ram-all")).includes("+4 more blocks") && textOf(withId(at2, "ram-all")).includes("HEAP \u2191  11"));
// HEAP's label has room under it before the totals line, as a space stick's has before its git line.
{
  const box = flatten(withId(at2, "ram-all")).find(n => n.kids.some(k => idOf(k) === "ram-all-totals"));
  const kids = box.kids.filter(k => typeof k === "object");
  const heapLabel = kids.findIndex(k => k.kids.includes("HEAP \u2191  11")), totalsAt = kids.findIndex(k => idOf(k) === "ram-all-totals");
  assert.deepEqual([totalsAt - heapLabel, idOf(kids[heapLabel + 1]), op(kids[heapLabel + 1], "h")[0]], [2, "ram-all-heap-gap", 8 * 1.25],
    "a gap of 8 * U between HEAP's label and the totals");
  // And the memory view fits its box at any height of the column.
  for (let height = 330; height <= 1100; height += 10) {
    aside.size = { width: 390, height };
    const stick = withId(AS(), "ram-all"), inner = stick.kids[0];
    assert(heightOf(inner) + 6 * 1.25 <= op(stick, "h")[0] + 1e-9, `${height} px: the main stick needs ${heightOf(inner) + 6 * 1.25} of ${op(stick, "h")[0]}`);
  }
  aside.size = { width: 390, height: 700 + SWITCH };
}
aside.size = { width: 390, height: 1400 };
const tallHeap = flatten(withId(AS(), "ram-all")).map(idOf).filter(id => id?.startsWith("all-heap-"));
assert.equal(tallHeap.length, 11, "room for every agent of every space");
assert.equal(tallHeap.at(-1), "all-heap-t1", "the oldest at the bottom");
aside.size = { width: 390, height: 700 + SWITCH };
assert.equal(textOf(withId(at2, "all-heap-t6"))[0], "web", "each row says its space");
host.calls = [];
click(at2, "all-heap-t6");
assert.deepEqual(host.calls, [{ name: "agent.focus", args: { terminal: "t6" } }]);
assert.equal(host.shared.get("ram.zoom"), "meta");
assert.deepEqual(textOf(withId(at2, "ram-all-totals")), ["@", "\u21912", "\u21931", "\u00b13"], "every repo added up, under @");
// A click on a changed file opens its diff in Rift: Rift takes the column
// (the SP view's panel) and opens that file, wherever its space and repo are.
host.shared.set("ram.rift.on", {});
host.calls = [];
click(at2, "all-file-s0:src/app.ts");
assert.deepEqual(host.shared.get("ram.rift.on"), { meta: true }, "Rift takes the column");
const { asked, ...want } = aside.rift.waiting ?? {};
assert.deepEqual(want, { space: "s0", root: "/repo/api", path: "src/app.ts", machine: null },
  "and the file clicked is the one it opens");
assert(typeof asked === "number", "noted with when it was asked (a file not in what's compared is said once a later scan lands)");
assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "left" } }], "with the keyboard, as a click in Files asks for it");
host.shared.set("ram.rift.on", {});
aside.rift.waiting = null;
at2 = AS();
// The rift button, in the main stick's header: its ^b key, then the word.
assert.deepEqual(textOf(withId(at2, "ram-all-toggle")), ["d", "rift"], "it reads d rift");
assert.equal(tip(withId(at2, "ram-all-toggle")), "Rift: what changed in every space, file by file \u00b7 Click: show it  ^b d");
assert.deepEqual(withId(at2, "ram-all-head").kids.map(idOf).at(-1), "ram-all-toggle", "nothing else in the header now");
host.calls = [];
click(at2, "ram-all-toggle");
assert.deepEqual([host.shared.get("ram.rift.on"), host.calls], [{ meta: true }, [{ name: "pane.go", args: { direction: "left" } }]],
  "a click on it shows Rift");
host.shared.set("ram.rift.on", {});
at2 = AS();
// The main stick has no diff and no commit box of its own any more: they are
// Rift's (the old ones are gone, not hidden).
for (const id of ["ram-all-diff", "ram-all-diff-head", "ram-all-diff-rows", "ram-all-commit", "ram-all-commit-message", "ram-all-wrap"])
  assert(!withId(at2, id), `${id} belongs to Rift now`);
assert(!("mode" in aside.all) && !aside.all.input && !aside.all.sel, "and the stick keeps no diff state");
assert(withId(at2, "all-space-s1"), "memory lists every space, with changes or without");
host.shared.set("ram.zoom", "space");
spaces[1].folder = "";  // api keeps /repo/api, as the side section set it
console.log("PASS: main stick (0x00 @): meta's side column over .rodata and the keys (no small stack there); every space's changed files as a tree (+, double-click rename, drag) and every agent; a file or the rift button opens Rift");

// ---- ^b g: lazygit, as GIT's click ------------------------------------------------------
assert.equal(keysFile[`mod:${BAR}`].g, `${BAR}.lazygit`, "^b g is bound in every layout (the key bar sends RAM's to ram.git)");
const cmdMap = view({});
await settle();
// The strip copy's command loop: each command it takes, it waits for the next one
// (other copies wait on theirs too, so this one's is kept by hand).
let cmdNext = host.waiting.at(-1);
const send = async c => { const w = cmdNext, before = host.waiting.length; w(c); await settle(); cmdNext = host.waiting.slice(before).at(-1); };
cmdMap.gitInfo.git[JSON.stringify([null, "/repo/api"])] = side.gitInfo.git[JSON.stringify([null, "/repo/api"])];
host.execs = []; host.notes = []; host.calls = []; host.hcs = [];
await send("git");
assert.deepEqual(host.execs.at(-1)?.args, ["do", "tab.new", "--space", "s0", "--name", "lazygit api", "--folder", "/repo/api",
  "--argv", '["exec","lazygit"]'], "^b g opens lazygit at the repo of the space you work in, as clicking GIT does");
assert.equal(host.notes.length, 0);
// Not a repo: GIT's dialog (role git-init) asks what lazygit would ask there, and
// nothing opens yet.
spaces[0].folder = "/home/tester/notes";
for (const copy of [cmdMap, side]) copy.gitInfo.git[JSON.stringify([null, "/home/tester/notes"])] = null;
host.execs = []; host.hcs = []; host.overlays = []; host.shared.set("ram.zoom", "meta");
await send("git");
assert.equal(host.execs.filter(e => e.command === "herdr-app").length, 0, "nothing opens yet");
assert.deepEqual(host.overlays.at(-1), { mod: "ram", kind: "dialog", width: 520, height: 340,
  props: { role: "git-init", space: "s0", name: "api", folder: "/home/tester/notes", machine: null } }, "the dialog, for that folder");
assert.equal(host.notes.length, 0, "no toast for that");
assert.equal(host.shared.get("ram.zoom"), "meta", "and the level stays");
host.shared.set("ram.zoom", "space");
let gt = R(side, { role: "side" });
assert.deepEqual(textOf(withId(gt, "ram-git-line")), ["GIT", "not a repo", "^b g"], "GIT's line says it's not a repo");
host.overlays = [];
click(gt, "ram-git"); await settle();
assert.equal(host.overlays.at(-1)?.props?.role, "git-init", "and clicking it asks too");
// A lazygit tab open there already (lazygit ran there before): it shows instead.
spaces[0].tabs.push({ id: "tabLGN", name: "lazygit notes", named: true, index: 3, active: false, settled: false, status: null });
panes.push({ pane: "pLGN", terminal: "tLGN", tab: "tabLGN", title: "lazygit", status: null, focused: false, cwd: "/home/tester/notes", program: { name: "lazygit" } });
raw.push({ address: "tLGN", state: "live", created_ms: 9990, labels: { "ram.lazygit": "/home/tester/notes" } });
host.overlays = []; host.calls = [];
await send("git");
assert.deepEqual([host.overlays.length, host.calls.at(-1)], [0, { name: "tab.select", args: { id: "tabLGN" } }], "its tab shows, no dialog");
spaces[0].tabs.pop(); panes.pop(); raw.pop();
host.notes = [];
await send("hunk");
assert.match(host.notes.at(-1)?.body ?? "", /hunk has nothing to open/, "^b r without a repo says so (hunk needs one)");
// No folder at all: nowhere to open it.
spaces[0].folder = ""; host.execs = []; host.notes = [];
await send("git");
assert.deepEqual([host.execs.length, host.notes.at(-1)?.title, host.notes.at(-1)?.body], [0, "Nowhere for lazygit", "api has no folder yet."]);
spaces[0].folder = "/repo/unchecked";
await send("git");
assert.equal(host.notes.at(-1)?.title, "Checking git", "not looked at yet: try again in a moment");
spaces[0].folder = "/repo/api";

// ---- ^b /: the search window (search.js) over the window (the space level's / search) -------
assert.equal(keysFile[`mod:${BAR}`]["/"], `${BAR}.rg`, "^b / is bound in every layout (the key bar sends RAM's to ram.rg)");
{
  host.shared.set("ram.zoom", "space");
  side.gitInfo.git[JSON.stringify([null, "/repo/api"])] ??= cmdMap.gitInfo.git[JSON.stringify([null, "/repo/api"])];
  const shellPane = panes.find(p => p.pane === "shell-pane");
  let st = R(side, { role: "side" });
  const sb = withId(st, "ram-rg");
  assert(sb, "the space level's top row has search's button");
  assert.deepEqual(textOf(sb), ["/", "search"], "its key, then search, as meta's d diff");
  assert.equal(tip(sb), "Search api \u00b7 Click: the search window, at the terminal you're in  ^b /");
  const row = flatten(st).find(n => n.kids.includes(sb));
  assert.deepEqual(row.kids.slice(1).map(idOf), [undefined, "ram-rg", "ram-space-new"], "STACK's row: ^b w, search, then +");
  assert.deepEqual(textOf(row.kids[1]), ["^b w"]);
  // A click: the window, for the terminal you're in: its folder and its repo's top
  // (git asked there); what you pick goes to it.
  shellPane.cwd = "/repo/api/src";
  host.focused = { space: "s0", tab: "tab0-0", pane: "shell-pane", terminal: "shell", cwd: "/repo/api/src" };
  host.overlays = []; host.execs = []; host.calls = [];
  click(st, "ram-rg"); await settle();
  const o = host.overlays.at(-1);
  assert(o?.props?.at > 0, "it carries its mark");
  assert.deepEqual(o, { mod: "ram", kind: "dialog", width: 0.9, height: 0.86, props: { role: "search", at: o.props.at, space: "s0",
    name: "api", machine: null, target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/api/src", repo: "/repo/api" } },
    "a dialog over the window: the terminal's folder, its repo, and where picks go");
  assert.equal(host.shared.get(S.SEARCH_TOP), o.props.at, "the newest window's mark (an older one closes)");
  assert.deepEqual(host.execs.find(e => e.command === "git")?.args, ["rev-parse", "--show-toplevel"]);
  assert.equal(host.execs.find(e => e.command === "git")?.opts?.cwd, "/repo/api/src");
  assert.equal(host.calls.filter(c => c.name === "tab.new").length, 0, "no tab of its own any more");
  // ram.rg (^b / in RAM) does the same, and the level stays.
  host.shared.set("ram.zoom", "meta"); host.overlays = [];
  await send("rg");
  assert.equal(host.overlays.at(-1)?.props?.folder, "/repo/api/src", "^b / opens it as the button does");
  assert.equal(host.shared.get("ram.zoom"), "meta", "in meta, where you are");
  host.shared.set("ram.zoom", "space");
  // The keyboard in a mod's pane (no terminal): the space's repo, nowhere to paste.
  delete shellPane.cwd;   // (so the space is at its own folder, whose git RAM knows)
  host.focused = { space: "s0", tab: "tab0-0", pane: "pMOD", terminal: null, cwd: "/home/tester/elsewhere" }; host.overlays = [];
  const apiGitKey = JSON.stringify([null, "/repo/api"]), apiGit = cmdMap.gitInfo.git[apiGitKey];
  cmdMap.gitInfo.git[apiGitKey] = { ...apiGit, top: "/repo/api-top" };
  await send("rg");
  cmdMap.gitInfo.git[apiGitKey] = apiGit;
  assert.deepEqual([host.overlays.at(-1)?.props?.folder, host.overlays.at(-1)?.props?.repo, host.overlays.at(-1)?.props?.target],
    ["/repo/api-top", "/repo/api-top", null], "no terminal: the space's repo (as its tools open it); picks are copied");
  // The keyboard in another space's terminal: this space's repo, nowhere to paste.
  host.focused = { space: "s1", tab: "tab1-0", pane: "p5", terminal: "t6", cwd: "/repo/web" }; host.overlays = [];
  click(R(side, { role: "side" }), "ram-rg"); await settle();
  assert.deepEqual([host.overlays.at(-1)?.props?.space, host.overlays.at(-1)?.props?.folder, host.overlays.at(-1)?.props?.target],
    ["s0", "/repo/api", null], "the button's space, not the other one's terminal");
  // Not in a repo: that folder, no repo.
  shellPane.cwd = "/home/tester/notes";
  host.focused = { space: "s0", tab: "tab0-0", pane: "shell-pane", terminal: "shell", cwd: "/home/tester/notes" }; host.overlays = [];
  await send("rg");
  assert.deepEqual([host.overlays.at(-1)?.props?.folder, host.overlays.at(-1)?.props?.repo], ["/home/tester/notes", null]);
  // Nowhere at all: a toast.
  delete shellPane.cwd;
  host.focused = null; spaces[0].folder = ""; host.overlays = []; host.notes = [];
  await send("rg");
  assert.deepEqual([host.overlays.length, host.notes.at(-1)?.title, host.notes.at(-1)?.body], [0, "Nowhere to search", "api has no folder yet."]);
  spaces[0].folder = "/repo/api"; host.notes = [];
  // Only the space level has the button (meta's column is the main stick).
  host.shared.set("ram.zoom", "meta");
  assert(!withId(R(side, { role: "side" }), "ram-rg"), "not in meta");
  host.shared.set("ram.zoom", "space");
  // (The side column as it was, so the peek strip's height is as before.)
  R(side, { role: "side" }); R(map, {}); await settle();
}
console.log("PASS: ^b / and the space level's / search: the search window over the window, for the terminal you're in (its folder and repo; no terminal: the space's repo, picks copied); the level stays");

// ---- The search window itself (role search) ------------------------------------------------
{
  const DIR = n => `/tmp/T/ram-search.R${String(n).padStart(5, "0")}`;
  const runs = [], stops = [], bats = [], rgJson = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) {
      const n = runs.push({ args: args.slice(3), opts });
      return { code: 0, stdout: `${4000 + n}\n${DIR(n)}\n`, stderr: "" };
    }
    if (command === "sh" && args[1] === S.STOP_SH) { stops.push(args.slice(3)); return { code: 0, stdout: "", stderr: "" }; }
    if (command === "env" && args[1] === "bat") { bats.push({ args, opts }); return { code: 0, stdout: batText(args), stderr: "" }; }
    if (command === "rg" && args[0] === "--json") { rgJson.push({ args, opts }); return { code: 0, stdout: host.rgJsonOut ?? "", stderr: "" }; }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.bindings = [];
  let batText = a => {
    const [from, to] = a[a.indexOf("--line-range") + 1].split(":").map(Number);
    return Array.from({ length: Math.min(to, 5) - from + 1 }, (_, i) => from + i === 4 ? "x".repeat(200)
      : from + i === 5 ? "\x1b[38;5;196mred\x1b[0m" : `\x1b[38;2;117;113;94m// line ${from + i}\x1b[0m`).join("\n") + "\n";
  };
  const M = "\x1b[0m\x1b[1m\x1b[31m", E = "\x1b[0m";
  const line = (f, l, c, text) => [f, l, c, text].join("\x1f");
  const props0 = { role: "search", at: 111, space: "s0", name: "api", machine: null, overlay: "o9",
    target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/api/src", repo: "/repo/api" };
  host.shared.set(S.SEARCH_TOP, 111);
  host.shared.delete(S.SEARCH_LAST);
  host.keyboard = null;
  const sv = view(props0);
  await settle();
  const SV = () => R(sv, props0);
  const poll = host.timers.filter(t => t.ms === 40).at(-1).fn;
  const look = async () => { await poll(cx); await settle(); };
  const keyOn = (tree, keystroke, extra = {}) => {
    host.stopped = false;
    withId(tree, "ram-search").handlers.on_key_down({ key: keystroke.split("-").pop(), keystroke, modifiers: {}, ...extra }, cx);
  };
  const press = async (keystroke, extra) => { keyOn(SV(), keystroke, extra); await settle(); };
  const type = async text => { for (const ch of text) { keyOn(SV(), ch, { key_char: ch }); await settle(); } };
  const args = n => runs[n - 1].args;
  // It takes the keyboard, binds tab and shift-tab in its own key context (the
  // UI kit's root would take them), and searches at once: the repo, an empty
  // query (the files), every option off.
  assert.equal(host.keyboard, sv.searchView.handle, "the window has the keyboard");
  assert.deepEqual(host.bindings, [{ keystroke: "tab", action: "ram_search.next", context: "RamSearch" },
    { keystroke: "shift-tab", action: "ram_search.prev", context: "RamSearch" },
    { keystroke: "escape", action: "ram_search.escape", context: "RamSearch" }]);
  let tree = SV();
  assert.deepEqual(op(withId(tree, "ram-search"), "key_context"), ["RamSearch"]);
  assert(withId(tree, "ram-search").handlers["on_action:ram_search.next"] && withId(tree, "ram-search").handlers["on_action:ram_search.prev"]);
  assert.equal(runs.length, 1, "one run");
  assert.deepEqual(args(1), ["", "", "content", "", "", "", "", "default", "", "", "1", "", "", "", "", ""],
    "nothing to stop, the files, a sweep of old folders, no other option, not a replace");
  assert.deepEqual(runs[0].opts, { cwd: "/repo/api", on: null }, "in the repo");
  assert(textOf(tree).includes("Searching\u2026"), "nothing yet");
  // Results stream in: whole lines only, chunk after chunk.
  host.files[`${DIR(1)}/000000`] = "src/main.rs\nREADME.md\nsrc/li";
  await look();
  assert.deepEqual(sv.searchView.rows.map(r => r.file), ["src/main.rs", "README.md"], "the whole lines so far");
  host.files[`${DIR(1)}/000000`] = "src/main.rs\nREADME.md\nsrc/lib.rs\n";
  host.files[`${DIR(1)}/end`] = "";
  await look();
  assert.deepEqual(sv.searchView.rows.map(r => [r.kind, r.file]), [["file", "src/main.rs"], ["file", "README.md"], ["file", "src/lib.rs"]]);
  tree = SV();
  assert.equal(textOf(withId(tree, "search-count")).join(""), "3 files", "done: how many");
  assert(withId(tree, "search-row-0") && withId(tree, "search-row-2") && !withId(tree, "search-row-3"));
  // A chunk that's full means the next one: a run's lines come in files of CHUNK.
  // Typing searches again: the run before is stopped by the next one's script,
  // and its rows stay until the new one's first lines.
  await type("hel");
  assert.equal(sv.searchView.field(), "hel");
  assert.deepEqual(args(2).slice(0, 4), ["4001", DIR(1), "content", "h"], "the first key: run 2 stops run 1");
  assert.deepEqual(args(4).slice(0, 4), ["4003", DIR(3), "content", "hel"], "each key, the newest wins");
  assert.equal(sv.searchView.rows.length, 3, "the files stay until the new lines come");
  {
    // In words on every part: the pick boxes' and the clear button's hints too.
    const t2 = SV(), tips = hintsIn(t2);
    assert(withId(t2, "search-pick-0") && withId(t2, "search-clear"), "(rows and a query, so both show)");
    for (const x of [...textOf(t2), ...tips]) assert(!/[\u2325\u21e5\u21e7\u23ce\u2318\u232b]|\^[a-z]/.test(x), `in words: ${x}`);
    assert.equal(tip(withId(t2, "search-clear")), "Clear the query \u00b7 Click: clear it  Cmd-Backspace");
    assert.equal(tip(withId(t2, "search-pick-0")), "Click: pick this line  Tab");
    // Its hint line along the bottom: its main keys, in words too.
    assert.deepEqual(textOf(withId(t2, "ram-dialog-hint")), ["Enter", "files at the prompt", "Tab", "pick", "Ctrl-R", "replace",
      "Alt-/", "its keys", "Esc", "close"]);
  }
  host.files[`${DIR(4)}/000000`] = [line("src/main.rs", 2, 15, `    println!("${M}hel${E}lo");`),
    line("a.txt", 1, 1, `${M}Hel${E}lo world`), line("a.txt", 3, 11, `\tindented ${M}hel${E}lo`)].join("\n") + "\n";
  host.files[`${DIR(4)}/end`] = "";
  await look();
  const rows = sv.searchView.rows;
  assert.deepEqual(rows.map(r => [r.kind, r.file, r.line, r.col]), [["match", "src/main.rs", 2, 15], ["match", "a.txt", 1, 1], ["match", "a.txt", 3, 11]]);
  tree = SV();
  assert.equal(textOf(withId(tree, "search-count")).join(""), "3 lines");
  const r0 = withId(tree, "search-row-0");
  assert.deepEqual(textOf(r0), ["src/", "main.rs", ":2:15", "println!(\"", "hel", "lo\");"], "where it is, then the line, its indent dropped");
  assert(flatten(r0).some(n => n.kids.includes("hel") && op(n, "text_color")?.[0] === "#ffb547"), "the match in amber");
  assert.deepEqual(op(r0, "bg"), ["#ffb5471f"], "the cursor's row is lit");
  // The preview: bat, around the line, in its colors; the line lit, numbered.
  tree = SV(); await settle(); tree = SV();
  const batMain = bats.find(b => b.args.at(-1) === "src/main.rs");
  assert.deepEqual(batMain.args, ["COLORTERM=truecolor", "bat", "--color=always", "--paging=never", "--wrap=never", "--style=plain", "--tabs=0",
    "--line-range", "1:331", "--", "src/main.rs"], "bat for the file, plain style (the window draws the rest, tabs too), your theme");
  assert.deepEqual(batMain.opts, { cwd: "/repo/api", on: null, timeout: 15000 });
  assert.equal(bats.filter(b => b.args.at(-1) === "src/main.rs").length, 1, "once: its lines are kept while the window is open");
  const pv = withId(tree, "search-pv");
  assert(pv, "the preview shows");
  assert.deepEqual(textOf(withId(pv, "search-pv-head")), ["src/main.rs:2", "1\u20135"]);
  const pvLine = withId(pv, "search-pv-2-0");
  assert.deepEqual(textOf(pvLine), ["2", "// line 2"], "its number, then bat's text");
  assert.deepEqual(op(pvLine, "bg"), ["#ffb5472e"], "the match's line is lit");
  assert(flatten(pvLine).some(n => n.kids.includes("// line 2") && op(n, "text_color")?.[0] === "#75715e"), "in bat's color");
  assert(!withId(pv, "search-pv-6-0"), "the file ends at 5");
  assert(flatten(withId(pv, "search-pv-5-0")).some(n => n.kids.includes("red") && op(n, "text_color")?.[0] === "#ff0000"), "256 colors too");
  // A long line is cut at the preview's edge; ⌥w wraps it (rows that continue it
  // have no number).
  assert(withId(SV(), "search-pv-4-0") && !withId(SV(), "search-pv-4-1"), "cut");
  await press("alt-w");
  tree = SV();
  assert(withId(tree, "search-pv-4-2") && !withId(tree, "search-pv-4-3"), "wrapped: 200 characters on three rows");
  assert.deepEqual(textOf(withId(tree, "search-pv-4-1"))[0], "", "no number on the rows that continue it");
  await press("alt-w");
  // ⌥n: no numbers; ⌥w: wrapped; ^p: no preview (and back).
  await press("alt-n");
  assert.deepEqual(textOf(withId(SV(), "search-pv-2-0")), ["// line 2"]);
  await press("alt-n");
  await press("ctrl-p");
  assert(!withId(SV(), "search-pv"), "^p hides the preview");
  await press("ctrl-p");
  assert(withId(SV(), "search-pv"));
  // Moving: the cursor and the preview go along; bat runs again for another file only.
  bats.length = 0;
  await press("down");
  tree = SV(); await settle();
  assert.equal(sv.searchView.cursor, 1);
  assert.deepEqual(bats.map(b => b.args.at(-1)), ["a.txt"], "a.txt's lines");
  bats.length = 0;
  await press("down"); SV(); await settle();
  assert.deepEqual(bats.length, 0, "the same file's lines are kept");
  assert.deepEqual(op(withId(SV(), "search-pv-3-0"), "bg"), ["#ffb5472e"], "its line lit now");
  await press("up"); await press("up"); await press("up");
  assert.equal(sv.searchView.cursor, 0, "the first row is as far as it goes");
  // ⇥ (bound, as an action): pick and go down; ⇧⇥ pick and go up; ^a all; ^z none.
  withId(SV(), "ram-search").handlers["on_action:ram_search.next"]({ action: "ram_search.next" }, cx);
  assert.deepEqual([...sv.searchView.picked].map(k => k.split("\x1f")[0]), ["src/main.rs"]);
  assert.equal(sv.searchView.cursor, 1);
  keyOn(SV(), "tab");
  assert.equal(sv.searchView.picked.size, 2, "a tab that comes as a key works too");
  keyOn(SV(), "shift-tab");
  assert.deepEqual([sv.searchView.picked.size, sv.searchView.cursor], [3, 1], "\u21e7\u21e5: picks and goes up");
  withId(SV(), "ram-search").handlers["on_action:ram_search.prev"]({ action: "ram_search.prev" }, cx);
  assert.deepEqual([sv.searchView.picked.size, sv.searchView.cursor], [2, 0], "as the bound action too");
  keyOn(SV(), "down");
  tree = SV();
  assert.equal(textOf(withId(tree, "search-picked")).join(""), "2 picked");
  assert.deepEqual(op(withId(tree, "search-pick-0"), "bg"), ["#ffb547"], "a picked row's box is filled");
  keyOn(SV(), "ctrl-z");
  assert.equal(sv.searchView.picked.size, 0);
  keyOn(SV(), "ctrl-a");
  assert.equal(sv.searchView.picked.size, 3);
  keyOn(SV(), "ctrl-z");
  // A click on a row: the cursor there; on its box: picked; a double-click: ^e.
  click(SV(), "search-pick-2");
  assert.equal(sv.searchView.picked.size, 1);
  click(SV(), "search-pick-2");
  assert.equal(sv.searchView.picked.size, 0);
  withId(SV(), "search-row-2").handlers.on_click({ click_count: 1, modifiers: {} }, cx);
  assert.equal(sv.searchView.cursor, 2);
  // Enter: the files (picked, else this row's), as shell words, at the prompt you
  // came from: its pane gets the keyboard, Herdr pastes, then the window closes.
  host.events = []; host.calls = []; host.clipboard = null;
  keyOn(SV(), "enter"); await settle();
  assert.equal(host.clipboard, "/repo/api/a.txt", "a.txt isn't under src (where the terminal is): its whole path");
  assert.deepEqual(host.events, ["run pane.focus", "run terminal.paste", "close o9"], "focus, paste, then close");
  assert.deepEqual(host.calls.slice(0, 2), [{ name: "pane.focus", args: { pane: "shell-pane" } }, { name: "terminal.paste", args: undefined }]);
  // The terminal at the repo's top: paths as found.
  const shellPaneOf = panes.find(p => p.pane === "shell-pane");
  shellPaneOf.cwd = "/repo/api";
  const sv2 = view(props0); await settle();
  const SV2 = () => R(sv2, props0);
  assert.deepEqual(runs.at(-1).args.slice(2, 4), ["content", "hel"], "the space's last search, again");
  const D2 = DIR(runs.length);
  host.files[`${D2}/000000`] = [line("we ird.txt", 1, 5, `x ${M}hel${E}lo`), line("src/main.rs", 2, 15, `${M}hel${E}lo`),
    line("src/main.rs", 9, 1, `${M}hel${E}p`)].join("\n") + "\n";
  host.files[`${D2}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  const k2 = (ks, extra = {}) => withId(SV2(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx);
  k2("ctrl-a"); host.clipboard = null;
  k2("enter"); await settle();
  assert.equal(host.clipboard, "src/main.rs 'we ird.txt'", "each file once, sorted, quoted where it must be");
  // ^o: the lines, file:line:column:text, one a line.
  const sv3 = view(props0); await settle();
  const D3 = DIR(runs.length);
  host.files[`${D3}/000000`] = host.files[`${D2}/000000`]; host.files[`${D3}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  const k3 = (ks, extra = {}) => withId(R(sv3, props0), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx);
  k3("ctrl-a"); k3("ctrl-o"); await settle();
  assert.equal(host.clipboard, "we ird.txt:1:5:x hello\nsrc/main.rs:2:15:hello\nsrc/main.rs:9:1:help", "in the list's order");
  // ⌥⏎: JSON, the whole lines and matches from ripgrep's own JSON.
  const sv4 = view(props0); await settle();
  const D4 = DIR(runs.length);
  host.files[`${D4}/000000`] = host.files[`${D2}/000000`]; host.files[`${D4}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  host.rgJsonOut = [
    JSON.stringify({ type: "match", data: { path: { text: "src/main.rs" }, lines: { text: "hello there\n" }, line_number: 2, submatches: [{ match: { text: "hel" } }] } }),
    JSON.stringify({ type: "summary", data: {} })].join("\n");
  withId(R(sv4, props0), "ram-search").handlers.on_key_down({ key: "a", keystroke: "ctrl-a", modifiers: { control: true } }, cx);
  withId(R(sv4, props0), "ram-search").handlers.on_key_down({ key: "enter", keystroke: "alt-enter", modifiers: { alt: true } }, cx); await settle();
  assert.deepEqual(rgJson.at(-1).args, ["--json", "--engine", "default", "--ignore-case", "-e", "hel", "--", "we ird.txt", "src/main.rs"]);
  assert.deepEqual(JSON.parse(host.clipboard).results, [{ file: "we ird.txt", line: 1, column: 5, text: "x hello", matches: [] },
    { file: "src/main.rs", line: 2, column: 15, text: "hello there", matches: ["hel"] },
    { file: "src/main.rs", line: 9, column: 1, text: "help", matches: [] }], "ripgrep's whole line and matches where it has them");
  assert.deepEqual(JSON.parse(host.clipboard).query, "hel");
  assert.equal(host.clipboard.split("\n")[1], '  "query": "hel",', "two spaces, as jq writes it");
  // The terminal's pane is gone (closed meanwhile): copied instead.
  const svGone = view({ ...props0, target: { pane: "pGONE", terminal: "tGONE" } }); await settle();
  const DG = DIR(runs.length);
  host.files[`${DG}/000000`] = host.files[`${D2}/000000`]; host.files[`${DG}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  host.calls = []; host.notes = [];
  withId(R(svGone, props0), "ram-search").handlers.on_key_down({ key: "enter", keystroke: "enter", modifiers: {} }, cx); await settle();
  assert.deepEqual([host.calls.filter(c => c.name === "terminal.paste").length, host.notes.at(-1)?.title], [0, "Copied"], "its pane is gone: copied");
  // ⌥c: copied instead (a toast says so), nothing pasted.
  const sv5 = view(props0); await settle();
  const D5 = DIR(runs.length);
  host.files[`${D5}/000000`] = host.files[`${D2}/000000`]; host.files[`${D5}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  const k5 = (ks, extra = {}) => withId(R(sv5, props0), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx);
  k5("alt-c");
  assert.deepEqual(op(withId(R(sv5, props0), "search-copy"), "border_color"), ["#ffb547"], "copy is lit");
  host.calls = []; host.notes = [];
  k5("enter"); await settle();
  assert.deepEqual([host.clipboard, host.calls.filter(c => c.name === "terminal.paste").length, host.notes.at(-1)?.title], ["'we ird.txt'", 0, "Copied"]);
  assert.equal(host.shared.get(S.SEARCH_LAST).look.copy, true, "and the next window copies too");
  // ^e: $EDITOR at the line, in a new tab of the space, in the folder searched.
  const sv6 = view(props0); await settle();
  const D6 = DIR(runs.length);
  host.files[`${D6}/000000`] = host.files[`${D2}/000000`]; host.files[`${D6}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  assert.deepEqual(op(withId(R(sv6, props0), "search-copy"), "border_color"), ["#ffb547"], "a new window copies too (as it was left)");
  // A cmd-click (or ctrl or shift) on a row picks it, as \u21e5 does.
  withId(R(sv6, props0), "search-row-0").handlers.on_click({ click_count: 1, modifiers: { platform: true } }, cx);
  assert.equal(sv6.searchView.picked.size, 1);
  withId(R(sv6, props0), "search-row-0").handlers.on_click({ click_count: 1, modifiers: { platform: true } }, cx);
  assert.equal(sv6.searchView.picked.size, 0);
  host.calls = []; host.closed = [];
  withId(R(sv6, props0), "search-row-2").handlers.on_click({ click_count: 2, modifiers: {} }, cx);
  assert.deepEqual(host.calls.at(-1), { name: "tab.new", args: { space: "s0", name: "main.rs", folder: "/repo/api",
    argv: ["exec", "sh", "-c", S.EDIT_SH, "sh", "9", "src/main.rs"] } }, "a double-click opens it as ^e does, at its line");
  assert.equal(S.EDIT_SH, 'exec ${EDITOR:-vim} "+$1" "$2"', "the line first, as rg-fzf's ^e");
  assert.deepEqual(host.closed, ["o9"], "and the window closes");
  // Closing stops its run and keeps the search for this space.
  stops.length = 0;
  await sv6.close();
  assert.deepEqual(stops, [[String(4000 + runs.length), D6, "", ""]], "its run stopped, its folder removed (no list, no replace's folder)");
  const kept = host.shared.get(S.SEARCH_LAST).spaces.s0;
  assert.deepEqual(kept, { q: "hel", fq: "", mode: "content", hidden: false, invert: false, pcre2: false, unique: false, scope: "repo",
    case: false, word: false, literal: false, rep: "", keep: false });
  delete shellPaneOf.cwd;
  host.files = filesBefore;
  host.execHook = null;
}
console.log("PASS: the search window: results stream in from its run's files, typing starts a new run that stops the last, bat's preview at the line; keys and clicks pick, Enter/^o/⌥⏎ paste files/lines/JSON at the prompt you came from (⌥c copies), ^e or a double-click edits; closing stops the run and keeps the search");

{
  // Options and modes: each a key and a button; the run gets them.
  const DIR = n => `/tmp/T/ram-search.R${String(n).padStart(5, "0")}`;
  const runs = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push({ args: args.slice(3), opts }); return { code: 0, stdout: `${7000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    return null;
  };
  host.shared.delete(S.SEARCH_LAST);
  const p = { role: "search", at: 222, space: "s1", name: "web", machine: null, overlay: "o10",
    target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/web/app", repo: "/repo/web" };
  host.shared.set(S.SEARCH_TOP, 222);
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  const k = (ks, extra = {}) => { withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx); };
  const last = () => runs.at(-1).args;
  for (const ch of "foo") k(ch, { key_char: ch });
  await settle();
  assert.deepEqual(last().slice(2, 11), ["content", "foo", "", "", "", "default", "", "", ""]);
  assert.deepEqual([runs.length, last().slice(0, 2)], [3, [String(7002), DIR(2)]],
    "typed while a run started: only the newest query runs next, and it stops the one that started");
  k("alt-v"); await settle(); assert.equal(last()[6], "1", "\u2325v invert");
  k("alt-i"); await settle(); assert.equal(last()[5], "1", "\u2325i hidden");
  k("alt-p"); await settle(); assert.equal(last()[7], "pcre2", "\u2325p PCRE2");
  k("alt-u"); await settle(); assert.equal(last()[8], "1", "\u2325u one per file");
  let tree = T();
  for (const id of ["search-invert", "search-hidden", "search-pcre2", "search-unique"])
    assert.deepEqual(op(withId(tree, id), "border_color"), ["#ffb547"], `${id} lit`);
  assert(textOf(withId(tree, "search-mode")).includes("Content (pcre2)"), "the mode says which engine");
  // Its buttons do the same.
  for (const id of ["search-invert", "search-hidden", "search-pcre2", "search-unique"]) click(T(), id);
  await settle();
  assert.deepEqual(last().slice(5, 9), ["", "", "default", ""], "a click toggles each back");
  // ^f: filename mode, with its own query (fzf's match on the file's name); the
  // content query stays, and the run filters what it finds by name.
  k("ctrl-f");
  assert.equal(sv.searchView.field(), "", "the name query is its own");
  for (const ch of "ma") k(ch, { key_char: ch });
  await settle();
  assert.deepEqual(last().slice(2, 5), ["filename", "foo", "ma"]);
  assert(textOf(withId(T(), "search-mode")).includes("Filename (fuzzy)"));
  k("ctrl-f"); await settle();
  assert.deepEqual([sv.searchView.field(), last().slice(2, 5)], ["foo", ["content", "foo", "ma"]], "back in content mode: the name query picks the files searched");
  click(T(), "search-mode"); await settle();
  assert.equal(last()[2], "filename", "the mode's button does it too");
  click(T(), "search-mode"); await settle();
  // ⌥s: the folder you're in instead of the repo (and back); its button too.
  k("alt-s"); await settle();
  assert.deepEqual(runs.at(-1).opts, { cwd: "/repo/web/app", on: null }, "the folder");
  assert(textOf(withId(T(), "search-scope")).includes("folder"));
  click(T(), "search-scope"); await settle();
  assert.deepEqual(runs.at(-1).opts, { cwd: "/repo/web", on: null }, "the repo");
  // Editing the query: the cursor moves, words go, the clipboard pastes; a click puts the cursor there.
  k("left"); k("left"); k("x", { key_char: "x" });
  assert.deepEqual([sv.searchView.field(), sv.searchView.at], ["fxoo", 2]);
  k("alt-backspace");
  assert.deepEqual([sv.searchView.field(), sv.searchView.at], ["oo", 0]);
  host.clipboard = "bar\n"; k("cmd-v");
  assert.deepEqual([sv.searchView.field(), sv.searchView.at], ["bar oo", 4]);
  k("backspace");
  assert.deepEqual([sv.searchView.field(), sv.searchView.at], ["baroo", 3], "backspace takes the character before the cursor");
  k("ctrl-x", { key_char: "x", modifiers: { control: true } });
  k("alt-x", { key_char: "x", modifiers: { alt: true } });
  assert.equal(sv.searchView.field(), "baroo", "ctrl keys and Option as Alt (its plain letter) type nothing");
  k("alt-x", { key_char: "\u2248", modifiers: { alt: true } });
  assert.deepEqual([sv.searchView.field(), sv.searchView.at], ["bar\u2248oo", 4], "where Option types (\u2248), it's typed");
  withId(T(), "search-field").handlers["on_mouse_down:left"]({ local_position: { x: 2.2 * 12 * 1.25 * 0.6 } }, cx);
  assert.equal(sv.searchView.at, 2, "a click between characters");
  await settle();
  const runsBeforeClear = runs.length;
  click(T(), "search-clear"); await settle();
  assert.deepEqual([sv.searchView.field(), last()[3], runs.length], ["", "", runsBeforeClear + 1], "\u2715 clears it: the files again");
  // \u2325/ and F1: every key, each a button that does it.
  k("alt-/");
  tree = T();
  assert(withId(tree, "search-keylist"), "the key list");
  for (const [, action] of S.KEYS) assert(withId(tree, `search-key-${action}`), `the list has ${action}`);
  assert.deepEqual(textOf(withId(tree, "search-key-keys")).slice(0, 1), ["Alt-/ F1"]);
  assert.deepEqual(["up", "down", "pageup", "pagedown"].map(a => textOf(withId(tree, `search-key-${a}`))[0]),
    ["Up Ctrl-K", "Down Ctrl-J Ctrl-N", "PageUp", "PageDown"], "the list's moves are in it too");
  click(tree, "search-key-down");
  assert(!withId(T(), "search-keylist"), "a move from the list closes it");
  k("alt-/"); tree = T();
  click(tree, "search-key-invert"); await settle();
  assert.equal(last()[6], "1", "a click on a key in the list does it");
  assert(!withId(T(), "search-keylist"), "and the list goes");
  k("f1"); assert(withId(T(), "search-keylist")); k("f1"); assert(!withId(T(), "search-keylist"));
  // Keys are written in words, as rg-fzf's help writes them (the user's ask), on
  // the buttons, in their hints and in the key list.
  tree = T();
  assert.deepEqual([["search-lines"], ["search-json"], ["search-next"], ["search-prev"], ["search-close"], ["search-invert"],
    ["search-files"], ["search-mode"], ["search-numbers"]].map(([id]) => textOf(withId(tree, id))[0]),
    ["Ctrl-O", "Alt-Enter", "Tab", "Shift-Tab", "Esc", "Alt-V", "Enter", "Ctrl-F", "Alt-N"]);
  assert(op(withId(tree, "search-foot"), "flex_wrap") && op(withId(tree, "search-flags"), "flex_wrap"),
    "the button rows wrap in a narrow window rather than run past its edge");
  const symbols = /[\u2325\u21e5\u21e7\u23ce\u2318\u232b]|\^[a-z]/;
  k("alt-/");
  for (const t2 of [T(), (k("alt-/"), T())])
    for (const x of [...textOf(t2), ...hintsIn(t2)]) assert(!symbols.test(x), `in words, not symbols: ${x}`);
  // Every key has a button on the window (or the wheel: Ctrl-D Ctrl-U scroll the preview; the replace
  // row's own, with the row, in the replace's checks).
  tree = T();
  const buttons = { files: "search-files", lines: "search-lines", json: "search-json", copy: "search-copy", edit: "search-edit",
    mode: "search-mode", pcre2: "search-pcre2", invert: "search-invert", hidden: "search-hidden", unique: "search-unique",
    scope: "search-scope", next: "search-next", prev: "search-prev", all: "search-all", none: "search-none", preview: "search-preview",
    wrap: "search-wrap", numbers: "search-numbers", keys: "search-keys", close: "search-close", replace: "search-replace-on",
    case: "search-case", word: "search-word", literal: "search-literal", listwrap: "search-listwrap" };
  for (const [, action] of S.KEYS) {
    if (["pvdown", "pvup", "divleft", "divright", "keep", "apply", "applyall", "undo", "tofind", "torep"].includes(action)) continue;
    assert(withId(tree, buttons[action]), `${action}: a button`);
    assert.match(tip(withId(tree, buttons[action])), /  \S+$/, `${action}'s hint ends with its key`);
  }
  assert(withId(tree, "search-pv-body") === undefined || withId(tree, "search-pv-body").handlers.on_scroll_wheel, "the preview scrolls with the wheel");
  assert.deepEqual([textOf(withId(tree, "search-keys")).at(-1), tip(withId(tree, "search-keys"))],
    ["?", "The search window's keys \u00b7 Click: the list  Alt-/"], "the key list's box is a ?, as Files' and Rift's are");
  // A newer window (^b / again) closes this one.
  host.closed = [];
  host.shared.set(S.SEARCH_TOP, 333);
  T(); await settle();
  assert.deepEqual(host.closed, ["o10"]);
  await sv.close();
  // Options are each space's: s1's are kept, s0's untouched.
  assert.deepEqual(Object.keys(host.shared.get(S.SEARCH_LAST).spaces), ["s1"]);
  assert.equal(host.shared.get(S.SEARCH_LAST).spaces.s1.invert, true);
  host.execHook = null;
}
{
  // Alt-S: until the other folder's rows come, the rows shown are from where they were found:
  // Enter gives their paths from there, Ctrl-E opens there, the preview reads that file.
  const DIR = n => `/tmp/T/ram-search.F${String(n).padStart(5, "0")}`;
  const runs = [], bats = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push(opts.cwd); return { code: 0, stdout: `${7500 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    if (command === "env" && args[1] === "bat") { bats.push([opts.cwd, args.at(-1)]); return { code: 0, stdout: "x\n", stderr: "" }; }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s1: { q: "x" } } });
  const p = { role: "search", at: 223, space: "s1", name: "web", machine: null, overlay: "o24",
    target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/web/app", repo: "/repo/web" };
  host.shared.set(S.SEARCH_TOP, 223);
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  const k = ks => withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {} }, cx);
  const drawn = withId(T(), "ram-search");   // (drawn before the rows come: nothing for the preview to read yet)
  host.files[`${DIR(1)}/000000`] = ["app/x.txt", "3", "1", "x"].join("\x1f") + "\n";
  host.files[`${DIR(1)}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  drawn.handlers.on_key_down({ key: "s", keystroke: "alt-s", modifiers: { alt: true } }, cx); await settle();
  T(); await settle();
  assert.deepEqual([runs, bats], [["/repo/web", "/repo/web/app"], [["/repo/web", "app/x.txt"]]], "the folder's search runs; the preview reads the repo's app/x.txt");
  assert.equal(sv.searchView.pv.get("/repo/web/app/x.txt")?.lines[0], "x", "kept by its whole path");
  k("ctrl-e");
  assert.deepEqual(host.calls.at(-1).args.folder, "/repo/web", "Ctrl-E opens it from where it was found");
  k("enter");
  assert.equal(host.clipboard, "x.txt", "Enter: its path from the folder you're in (the prompt's)");
  await sv.searchView.close();
  host.files = filesBefore;
  host.execHook = null;
}
console.log("PASS: the search window's options: \u2325v \u2325i \u2325p \u2325u and their buttons, ^f filename mode with its own query, \u2325s repo or folder, the field's keys and clicks, \u2325/ F1 the key list (each key a button); a newer window closes this one; each space keeps its own");

{
  // ram-search's tab (a file list piped in): its own pane, which a pick or Esc
  // closes; its runs search the list from where it ran; closing removes the list.
  const DIR = n => `/tmp/T/ram-search.L${String(n).padStart(5, "0")}`;
  const runs = [], stops = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push({ args: args.slice(3), opts }); return { code: 0, stdout: `${9000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) { stops.push(args.slice(3)); return { code: 0, stdout: "", stderr: "" }; }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s0: { q: "kept", mode: "content" } } });
  const LIST = "/tmp/T/ram-search-list.AbCdEf";
  const p = { role: "search", list: LIST, cwd: "/repo/api", target: { pane: null, terminal: "shell" } };
  host.focused = { space: "s0", tab: "tabS", pane: "pS", terminal: null, cwd: null };
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  const k = (ks, extra = {}) => { withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx); };
  const poll = host.timers.filter(t => t.ms === 40).at(-1).fn;
  assert.deepEqual(runs[0].args.slice(2), ["content", "", "", "", "", "default", "", LIST, "1", "", "", "", "", ""], "a fresh search (not the space's), on the list");
  assert.deepEqual(runs[0].opts, { cwd: "/repo/api", on: null }, "from where ram-search ran");
  assert.equal(sv.searchView.p.space, "s0", "its space: where it opened");
  assert(textOf(withId(T(), "search-scope")).includes("files given"), "the scope is the list");
  assert.equal(op(withId(T(), "search-scope"), "cursor_pointer"), undefined, "and can't change");
  k("alt-s"); await settle();
  assert.equal(runs.length, 1, "\u2325s does nothing here");
  // Many results: a full chunk (CHUNK lines) goes on to the next; a run that
  // stopped at MAX_ROWS says "+".
  const many = Array.from({ length: S.CHUNK + 3 }, (_, i) => i === 7 ? "caf\ufffd.txt" : `f${String(i).padStart(4, "0")}.txt`);
  host.files[`${DIR(1)}/000000`] = many.slice(0, S.CHUNK).join("\n") + "\n";
  // (the second chunk isn't UTF-8: readTextFile refuses it, cat gives it with U+FFFD)
  const hookBefore = host.execHook, second = many.slice(S.CHUNK).join("\n") + "\n";
  host.execHook = (command, args, opts) => command === "cat" && args[0] === `${DIR(1)}/000001` ? { code: 0, stdout: second, stderr: "" }
    : hookBefore(command, args, opts);
  host.files[`${DIR(1)}/more`] = "";
  host.files[`${DIR(1)}/end`] = "";
  await poll(cx); await settle();
  assert.equal(sv.searchView.rows.length, S.CHUNK + 3, "both chunks read in one look");
  assert.equal(sv.searchView.rows[7].file, "caf\ufffd.txt");
  host.execHook = hookBefore;
  assert.equal(textOf(withId(T(), "search-count")).join(""), `${(S.CHUNK + 3).toLocaleString("en-US")}+ files`, "+: more than it kept");
  // Its size: as many rows as fit; the wheel scrolls (the cursor stays on screen),
  // page down jumps a screen.
  withId(T(), "search-list").handlers.on_size_change({ width: 700, height: 5 * 17 * 1.25 + 4 * 1.25 }, cx);
  assert.equal(sv.searchView.size.rows, 5);
  let tree = T();
  assert(withId(tree, "search-row-4") && !withId(tree, "search-row-5"), "only the rows that fit are drawn");
  withId(tree, "search-list").handlers.on_scroll_wheel({ delta: { x: 0, y: -3 * 17 * 1.25 } }, cx);
  assert.deepEqual([sv.searchView.top, sv.searchView.cursor], [3, 3], "the wheel: three rows down, the cursor along");
  tree = T();
  assert(withId(tree, "search-row-3") && !withId(tree, "search-row-2") && withId(tree, "search-row-7"));
  withId(tree, "search-list").handlers.on_scroll_wheel({ delta: { x: 0, y: 1 }, delta_lines: { x: 0, y: 2 } }, cx);
  assert.equal(sv.searchView.top, 1, "lines from a wheel that counts them");
  k("pagedown");
  assert.deepEqual([sv.searchView.cursor, sv.searchView.top], [7, 3], "a screen down, kept in view");
  k("pageup"); k("pageup");
  assert.deepEqual([sv.searchView.cursor, sv.searchView.top], [0, 0], "back at the top, and shown");
  k("ctrl-j"); k("ctrl-n"); k("down");
  assert.equal(sv.searchView.cursor, 3, "^j ^n and \u2193 go down");
  k("ctrl-k"); k("up");
  assert.equal(sv.searchView.cursor, 1, "^k and \u2191 go up");
  // A new search: its first lines replace the list, the cursor back at the top.
  k("ctrl-j"); k("ctrl-j");
  k("f", { key_char: "f" }); await settle();
  assert.equal(sv.searchView.cursor, 3, "the last search's rows stay meanwhile");
  host.files[`${DIR(2)}/000000`] = ["f0001.txt", "1", "1", "\x1b[0m\x1b[1m\x1b[31mf\x1b[0m"].join("\x1f") + "\n";
  host.files[`${DIR(2)}/end`] = "";
  await poll(cx); await settle();
  assert.deepEqual([sv.searchView.rows.length, sv.searchView.cursor, sv.searchView.top], [1, 0, 0]);
  k("backspace"); await settle();
  host.files[`${DIR(3)}/000000`] = host.files[`${DIR(1)}/000000`];
  host.files[`${DIR(3)}/end`] = "";
  await poll(cx); await settle();
  // A pick goes to ram-search's terminal (by its address: it's not a pane of a
  // layout block), then its tab's pane closes.
  host.events = []; host.calls = []; host.clipboard = null;
  k("enter"); await settle();
  assert.equal(host.clipboard, "f0000.txt");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { terminal: "shell" } }, { name: "terminal.paste", args: undefined },
    { name: "pane.close", args: { pane: "pS" } }], "its terminal, paste, then this tab's pane closes");
  assert.equal(host.shared.get(S.SEARCH_LAST).spaces.s0.q, "kept", "a list's search isn't kept for the space");
  stops.length = 0;
  await sv.close();
  assert.deepEqual(stops, [[String(9003), DIR(3), LIST, ""]], "closing stops its run and removes the list");
  // Esc in the tab (no dialog: Esc comes as a key) closes it too.
  const sv2 = view(p); await settle();
  host.calls = [];
  withId(R(sv2, p), "ram-search").handlers.on_key_down({ key: "escape", keystroke: "escape", modifiers: {} }, cx);
  assert.deepEqual(host.calls, [{ name: "pane.close", args: { pane: "pS" } }], "Esc closes its tab");
  // A run that can't start says why; one that ends with nothing says what rg said.
  const sv3 = view({ ...p, list: undefined, folder: "/repo/api", repo: "/repo/api" }); await settle();
  const n3 = runs.length;
  host.files[`${DIR(n3)}/err`] = "rg: regex parse error:\n    (?:(foo)\n    ^\nerror: unclosed group\n";
  host.files[`${DIR(n3)}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  tree = R(sv3, { ...p, list: undefined });
  assert.deepEqual(textOf(withId(tree, "search-empty")), ["rg: regex parse error:\n    (?:(foo)\n    ^\nerror: unclosed group"]);
  assert.deepEqual(op(withId(tree, "search-empty"), "text_color"), ["#ff5f6d"], "in red");
  host.execHook = (command, args) => (command === "sh" && args[1] === S.RUN_SH ? { code: 127, stdout: "", stderr: "sh: rg: command not found" } : null);
  const sv4 = view({ ...p, list: undefined, folder: "/repo/api", repo: "/repo/api" }); await settle();
  tree = R(sv4, { ...p, list: undefined });
  assert.deepEqual([textOf(withId(tree, "search-empty")), textOf(withId(tree, "search-count"))], [["sh: rg: command not found"], ["couldn't search"]]);
  host.files = filesBefore;
  host.execHook = null;
  host.focused = null;
}
{
  // The preview scrolls: ^d ^u by half its height, the wheel by lines, down to the
  // file's last screen; past what bat gave, bat again for those lines.
  const DIR = n => `/tmp/T/ram-search.P${String(n).padStart(5, "0")}`;
  const runs = [], bats = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push({ args: args.slice(3) }); return { code: 0, stdout: `${5000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    if (command === "env" && args[1] === "bat") {
      bats.push(args);
      const [from, to] = args[args.indexOf("--line-range") + 1].split(":").map(Number), last = Math.min(to, 2000);
      return { code: 0, stdout: Array.from({ length: Math.max(0, last - from + 1) }, (_, i) => `line ${from + i}`).join("\n") + "\n", stderr: "" };
    }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.delete(S.SEARCH_LAST);
  const p = { role: "search", at: 444, space: "s0", name: "api", machine: null, overlay: "o12", target: null, folder: "/repo/api", repo: "/repo/api" };
  host.shared.set(S.SEARCH_TOP, 444);
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  sv.searchView.rows = [S.parseRow(["big.txt", "1000", "1", "x"].join("\x1f"), 3)];
  T(); await settle();
  withId(T(), "search-pv-body").handlers.on_size_change({ width: 600, height: 20 * 15 * 1.25 + 4 * 1.25 }, cx);
  assert.equal(sv.searchView.size.pvRows, 20);
  assert.equal(sv.searchView.pvTop, 1000 - Math.floor(30 / 3), "its line a third down (as sized when it first showed)");
  const top0 = sv.searchView.pvTop;
  const key = (ks, n = 1) => { for (let i = 0; i < n; i++) withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: { control: true } }, cx); };
  key("ctrl-d");
  assert.equal(sv.searchView.pvTop, top0 + 10, "^d: half of 20 lines");
  key("ctrl-u", 2);
  assert.equal(sv.searchView.pvTop, top0 - 10, "^u twice");
  withId(T(), "search-pv-body").handlers.on_scroll_wheel({ delta: { x: 0, y: -4 * 15 * 1.25 } }, cx);
  assert.equal(sv.searchView.pvTop, top0 - 6, "the wheel: four lines down");
  // Holding ^d: as far as bat's lines go, then bat again for the next ones, to the
  // file's last screen and no further.
  const got = bats.length;
  key("ctrl-d", 100);
  assert.equal(sv.searchView.pvTop, sv.searchView.pv.get("/repo/api/big.txt").b - 20 + 1, "no further than bat's lines");
  for (let i = 0; i < 20; i++) { key("ctrl-d", 50); T(); await settle(); }
  assert(bats.length > got + 1, "bat again for the lines further down");
  assert.equal(sv.searchView.pvTop, 2000 - 20 + 1, "down to the file's last screen, no further");
  assert(withId(T(), "search-pv-2000-0") && !withId(T(), "search-pv-2001-0"), "its last line shows");
  key("ctrl-u", 400);
  assert.equal(sv.searchView.pvTop, 1, "up to its first line");
  // Another file under the cursor, not read yet: ^d waits (how far it goes isn't known yet).
  sv.searchView.rows.push(S.parseRow(["other.txt", "40", "1", "x"].join("\x1f"), 3));
  sv.searchView.cursor = 1; T();
  const top1 = sv.searchView.pvTop;
  key("ctrl-d");
  assert.deepEqual([top1, sv.searchView.pvTop], [34, 34], "^d before its lines come: it stays");
  await settle();
  key("ctrl-d");
  assert.equal(sv.searchView.pvTop, 44, "then it goes");
  sv.searchView.rows.pop(); sv.searchView.cursor = 0;
  // No terminal to paste in: the copy button shows it's copying, and can't be turned off.
  const copy = withId(T(), "search-copy");
  assert.deepEqual([op(copy, "border_color"), op(copy, "cursor_pointer")], [["#ffb547"], undefined]);
  await sv.close();
  host.files = filesBefore;
  host.execHook = null;
}
{
  // The divider between the list and the preview: a drag moves it (the preview's
  // edge follows the pointer anywhere in the window until the button goes up),
  // Alt-[ and Alt-] move it a step, within limits; the next window starts there.
  const DIR = n => `/tmp/T/ram-search.D${String(n).padStart(5, "0")}`;
  const runs = [];
  host.execHook = (command, args) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push(1); return { code: 0, stdout: `${3000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    return null;
  };
  host.shared.delete(S.SEARCH_LAST);
  const p = { role: "search", at: 666, space: "s3", name: "docs", machine: null, overlay: "o14", target: null, folder: "/repo/docs", repo: null };
  host.shared.set(S.SEARCH_TOP, 666);
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  const k = ks => withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: { alt: true } }, cx);
  const pvW = () => op(withId(T(), "search-pv"), "w")[0];
  withId(T(), "search-body").handlers.on_size_change({ width: 1000, height: 600 }, cx);
  assert.equal(pvW(), 550, "the preview's share, 55%, by default");
  let dv = withId(T(), "search-divider");
  assert(dv && op(dv, "cursor_col_resize"), "between the list and the preview: a divider with a resize cursor");
  assert.equal(tip(dv), "The divider between the list and the preview \u00b7 Drag: move it  Alt-[ Alt-]", "its keys in its hint");
  assert.deepEqual(flatten(withId(T(), "search-body")).filter(n => idOf(n)).map(idOf).filter(id => ["search-list", "search-divider", "search-pv"].includes(id)),
    ["search-list", "search-divider", "search-pv"], "list, divider, preview");
  // The drag: the divider's middle under the pointer (body px, zoom 1).
  host.keyboard = null;
  dv.handlers["on_mouse_down:left"]({ position: { x: 0, y: 0 }, local_position: { x: 3, y: 10 }, click_count: 1 }, cx);
  assert.equal(host.keyboard, sv.searchView.handle, "a press on the divider gives the window the keyboard");
  const move = (x, pressed = "left") => withId(T(), "search-body").handlers.on_window_mouse_move({ local_position: { x, y: 10 }, pressed_button: pressed }, cx);
  move(600);
  assert.equal(pvW(), Math.round(1000 * Math.round((1000 - 600 - 7 * 1.25 / 2) / 1000 * 1000) / 1000), "the preview's edge follows the pointer");
  assert(flatten(withId(T(), "search-divider")).some(n => op(n, "bg")?.[0] === "#ffb547"), "amber while dragged");
  move(10);
  assert.equal(sv.searchView.look.split, S.SPLIT_MAX, "no further than 80%");
  assert.equal(pvW(), 1000 - 7 * 1.25 - 200 | 0, "and the list keeps its least width");
  move(990);
  assert.equal(sv.searchView.look.split, S.SPLIT_MIN, "no less than 20%");
  move(500);
  withId(T(), "search-body").handlers["on_window_mouse_up:left"]({}, cx);
  const kept = sv.searchView.look.split;
  move(700);
  assert.equal(sv.searchView.look.split, kept, "the button went up: moving doesn't drag");
  assert(!flatten(withId(T(), "search-divider")).some(n => op(n, "bg")?.[0] === "#ffb547"), "not amber then");
  // A release outside the window: the next move without the button ends the drag.
  withId(T(), "search-divider").handlers["on_mouse_down:left"]({ local_position: { x: 3, y: 10 } }, cx);
  move(400, null);
  move(300);
  assert.equal(sv.searchView.look.split, kept, "no drag after a move without the button");
  // The keys: a step each way, within the limits.
  k("alt-[");
  assert.equal(sv.searchView.look.split, Math.round((kept + S.DIV_STEP) * 1000) / 1000, "Alt-[: the divider left, a wider preview");
  k("alt-]"); k("alt-]");
  assert.equal(sv.searchView.look.split, Math.round((kept - S.DIV_STEP) * 1000) / 1000, "Alt-]: right, a wider list");
  for (let i = 0; i < 20; i++) k("alt-]");
  assert.equal(sv.searchView.look.split, S.SPLIT_MIN);
  for (let i = 0; i < 20; i++) k("alt-[");
  assert.equal(sv.searchView.look.split, S.SPLIT_MAX);
  k("alt-]");
  // No preview: no divider, the list has the room.
  withId(T(), "ram-search").handlers.on_key_down({ key: "p", keystroke: "ctrl-p", modifiers: { control: true } }, cx);
  assert(!withId(T(), "search-divider") && !withId(T(), "search-pv"), "hidden with the preview");
  withId(T(), "ram-search").handlers.on_key_down({ key: "p", keystroke: "ctrl-p", modifiers: { control: true } }, cx);
  // The next window starts where this one left it.
  const left = sv.searchView.look.split;
  await sv.close();
  assert.equal(host.shared.get(S.SEARCH_LAST).look.split, left);
  const sv2 = view(p); await settle();
  withId(R(sv2, p), "search-body").handlers.on_size_change({ width: 1000, height: 600 }, cx);
  assert.equal(op(withId(R(sv2, p), "search-pv"), "w")[0], Math.round(1000 * left), "kept");
  host.shared.set(S.SEARCH_LAST, { look: { split: 7 } });
  const sv3 = view(p); await settle();
  assert.equal(sv3.searchView.look.split, S.SPLIT_MAX, "a kept value out of range comes back within it");
  host.shared.set(S.SEARCH_LAST, { look: { split: "x" } });
  assert.equal(view(p).searchView.look.split, S.SPLIT, "a broken one: the default");
  await settle();
  host.execHook = null;
}
console.log("PASS: the search window's divider: a drag moves it (until the button goes up, even outside the window), Alt-[ Alt-] step it, 20-80% and the list's least width; hidden with the preview; kept for the next window");
// The run's script: rg-fzf's ripgrep options, the stop of the run before, and what it writes.
for (const part of [
  'if [ -n "$old" ] && [ ! -e "$olddir/end" ]; then kill -s TERM -- "-$old" 2>/dev/null; fi',
  'case $olddir in */ram-search.??????) rm -rf -- "$olddir" 2>/dev/null || { (sleep 1; rm -rf -- "$olddir") </dev/null >/dev/null 2>&1 & } ;; esac',
  'd=$(mktemp -d "${TMPDIR:-/tmp}/ram-search.XXXXXX") || exit 1', 'echo "$$"', 'echo "$d"',
  'H=; [ "$hidden" = 1 ] && H=--hidden', 'ff=; [ "$mode" = content ] && ff=$fq', 'meta=3; [ "$invert" = 1 ] && meta=2; [ -z "$q" ] && meta=0',
  'C=--ignore-case; [ "$cs" = 1 ] && C=--case-sensitive', 'G=; [ "$json" = 1 ] && G=--glob=!.git',
  'set -- --engine "$engine" $C --column --line-number --no-heading --color=always',
  '--colors path:none --colors line:none --colors column:none --with-filename',
  "--field-match-separator '\\x1f' --max-columns 500 --max-columns-preview $H",
  '[ "$invert" = 1 ] && set -- "$@" --invert-match', '[ "$unique" = 1 ] && set -- "$@" --max-count 1', 'set -- "$@" -e "$q"',
  'if [ "$json" = 1 ]; then set -- --no-config --json --engine "$engine" $C $H $G',
  '[ "$word" = 1 ] && set -- "$@" --word-regexp', '[ "$lit" = 1 ] && set -- "$@" --fixed-strings',
  '[ "$json" = 1 ] && set -- "$@" --replace "$rep"', "if [ \"$json\" = 1 ]; then grep '^{\"type\":\"match\"'; else",
  'if [ -n "$list" ]; then xargs -0 -r rg --files --null $H $G -- < "$list"; else rg --files --null $H $G; fi |',
  'if [ -n "$ff" ]; then fzf --filter "$ff" --read0 --print0 --no-sort; else cat; fi |',
  'if [ -z "$q" ]; then LC_ALL=C tr "\\000" "\\n"; else xargs -0 -r rg "$@" --; fi',
  'elif [ -n "$list" ]; then xargs -0 -r rg "$@" -- < "$list"', 'else rg "$@"',
  'if [ "$meta" = 0 ]; then fzf --filter "$fq" --no-sort', "else fzf --filter \"$fq\" --delimiter '\\x1f' --nth 1 --no-sort; fi",
  `awk -v d="$d" -v n=${S.CHUNK} -v max=${S.MAX_ROWS} '`, 'NR > max { printf "" > (d "/more"); exit }',
  '(NR - 1) % n == 0 { if (f != "") close(f); f = sprintf("%s/%06d", d, int((NR - 1) / n)) }', '{ print > f; fflush(f) }',
  '} 2> "$d/err"', ': > "$d/end"', ') < /dev/null > /dev/null 2>&1 &'])
  assert(S.RUN_SH.includes(part), `the run's script has: ${part}`);
assert.deepEqual(S.STOP_SH.split("\n"), ['if [ -n "$1" ] && [ ! -e "$2/end" ]; then kill -s TERM -- "-$1" 2>/dev/null; fi',
  'case $2 in */ram-search.??????) rm -rf -- "$2" 2>/dev/null || { (sleep 1; rm -rf -- "$2") </dev/null >/dev/null 2>&1 & } ;; esac',
  'case $3 in */ram-search-list.??????) rm -f -- "$3" ;; esac', 'case $4 in */ram-replace.??????) rm -rf -- "$4" ;; esac']);
{
  // Inverted lines (no column, no matches), a tab inside a line, a file whose name
  // reads as an option.
  const DIR = n => `/tmp/T/ram-search.V${String(n).padStart(5, "0")}`;
  const runs = [], rgJson = [];
  host.execHook = (command, args) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push({ args: args.slice(3) }); return { code: 0, stdout: `${6000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    if (command === "rg") { rgJson.push(args); return { code: 0, stdout: "", stderr: "" }; }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s2: { q: "x", invert: true } } });
  const p = { role: "search", at: 555, space: "s2", name: "ops", machine: null, overlay: "o13",
    target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/ops", repo: "/repo/ops" };
  host.shared.set(S.SEARCH_TOP, 555);
  const fresh = async () => {
    const v = view(p); await settle();
    host.files[`${DIR(runs.length)}/000000`] = ["-dash.txt\x1f3\x1fa\tb", "src/x.rs\x1f1\x1fno match here"].join("\n") + "\n";
    host.files[`${DIR(runs.length)}/end`] = "";
    await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
    const k = (ks, extra = {}) => withId(R(v, p), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx);
    return { v, k };
  };
  let { v, k } = await fresh();
  assert.deepEqual([runs[0].args[3], runs[0].args[6]], ["x", "1"], "the space's search again: invert on");
  assert.deepEqual(v.searchView.rows.map(r => [r.kind, r.file, r.line, r.col]), [["line", "-dash.txt", 3, null], ["line", "src/x.rs", 1, null]]);
  assert.deepEqual(textOf(withId(R(v, p), "search-row-0")), ["-dash.txt", ":3", "a   b"], "no column; a tab is 4 spaces");
  k("ctrl-a"); k("ctrl-o"); await settle();
  assert.equal(host.clipboard, "./-dash.txt:3:a\tb\nsrc/x.rs:1:no match here", "file:line:text, the tab as it is");
  ({ v, k } = await fresh());
  k("ctrl-a"); k("enter"); await settle();
  assert.equal(host.clipboard, "./-dash.txt src/x.rs", "a name like an option starts with ./");
  ({ v, k } = await fresh());
  k("ctrl-a"); k("alt-enter", { key: "enter", modifiers: { alt: true } }); await settle();
  assert.deepEqual(JSON.parse(host.clipboard).results, [{ file: "./-dash.txt", line: 3, text: "a\tb" }, { file: "src/x.rs", line: 1, text: "no match here" }],
    "inverted lines: file, line, text");
  assert.equal(rgJson.length, 0, "no ripgrep JSON for them (they have no matches)");
  // macOS's /private/var is /var (and /private/tmp /tmp): paths come out relative either way.
  assert.equal(S.pathFor("src/a.rs", "/private/var/x/repo", "/var/x/repo/src"), "a.rs");
  assert.equal(S.pathFor("lib/c.rs", "/private/tmp/r", "/tmp/r/src"), "/tmp/r/lib/c.rs", "outside it: the whole path (one spelling)");
  assert.equal(S.pathFor("src/a.rs", "/var/x/repo", "/private/var/x/repo/src"), "a.rs", "/private on the terminal's side");
  assert.equal(S.pathFor("/private/tmp/r/b.rs", "/tmp/r", "/tmp/r"), "b.rs", "a name given whole with /private");
  ({ v, k } = await fresh());
  host.calls = [];
  k("ctrl-e");
  assert.deepEqual(host.calls.at(-1)?.args?.argv, ["exec", "sh", "-c", S.EDIT_SH, "sh", "3", "./-dash.txt"]);
  host.files = filesBefore;
  host.execHook = null;
}
console.log("PASS: the search window in ram-search's tab (a list, its terminal, Esc and picks close the tab, the list removed); results past a chunk, + at the cap, errors; the wheel, page keys and sizes; the preview's ^d ^u and wheel; the run's script");

// ---- The search window's replace (Ctrl-R): its pure parts ----------------------------------
{
  // Bytes: ripgrep's JSON gives what isn't UTF-8 as base64; a match's place is in bytes.
  assert.deepEqual(S.b64("aGVsbG8="), [...Buffer.from("hello")]);
  assert.deepEqual(S.b64(Buffer.from([0, 255, 128, 10, 233, 1]).toString("base64")), [0, 255, 128, 10, 233, 1]);
  for (const s of ["a", "\u00e9", "\u20ac", "\ud83d\ude00", "a\u00e9\u20ac\ud83d\ude00z"]) assert.deepEqual(S.utf8Bytes(s), [...Buffer.from(s)], `UTF-8 of ${s}`);
  const lo = S.lossy([0x63, 0x61, 0x66, 0xe9, 0x20, 0xc3, 0xa9, 0x21]);
  assert.deepEqual([lo.text, lo.at], ["caf\ufffd \u00e9!", [0, 1, 2, 3, 4, 5, 5, 6, 7]], "a byte that isn't UTF-8 is U+FFFD; each byte's place");
  assert.deepEqual(S.lossy([0xed, 0xa0, 0x80, 0xc0, 0xaf, 0xf0, 0x9f, 0x98, 0x80]).text, "\ufffd\ufffd\ufffd\ufffd\ufffd\ud83d\ude00",
    "a surrogate's or an overlong encoding's bytes aren't UTF-8; an emoji is");
  assert.deepEqual([S.lossy([0xe0, 0x80, 0xaf]).text, S.lossy([0xf0, 0x80, 0x80, 0xaf]).text, S.lossy([0xf4, 0x90, 0x80, 0x80]).text],
    ["\ufffd\ufffd\ufffd", "\ufffd\ufffd\ufffd\ufffd", "\ufffd\ufffd\ufffd\ufffd"], "3- and 4-byte overlong encodings, past U+10FFFF");
  assert.deepEqual([0, 1, 3, 4, 7, 8].map(b => S.indexAt("a\u00e9\ud83d\ude00z", b)), [0, 1, 2, 4, 4, 5], "byte offsets in JavaScript's units");
  for (const s of ["", "a", "\u00e9\u20ac", "\ud83d\ude00x", "a\u00e9\u20ac\ud83d\ude00z\n"]) assert.equal(S.utf8Length(s), Buffer.byteLength(s), `UTF-8 length of ${s}`);
  assert.equal(S.escText("a\\b\tc\r\0\n\u00e9"), "a\\\\b\tc\r\\x00\\x0a\u00e9", "the plan: \\\\ for a backslash, \\xHH for a NUL or a line end, the rest as it is");
  assert.equal(S.escBytes([0x63, 0xe9, 0x5c, 0x0d, 0xc3, 0xa9]), "c\\xe9\\\\\r\u00e9", "bytes that aren't UTF-8 as \\xHH");
  // A JSON line as a row: the line as found (with its end), what to show, each match in bytes and in text.
  const L = "\u00e9 fetchUser\r\n", s0 = Buffer.byteLength("\u00e9 ");
  const jrow = (data) => S.parseJsonRow(JSON.stringify({ type: "match", data }));
  let row = jrow({ path: { text: "x.ts" }, lines: { text: L }, line_number: 4, absolute_offset: 9,
    submatches: [{ match: { text: "fetchUser" }, replacement: { text: "loadAccount" }, start: s0, end: s0 + 9 }] });
  assert.deepEqual([row.kind, row.json, row.file, row.line, row.col, row.raw, row.text, row.bytes, row.badPath],
    ["match", true, "x.ts", 4, s0 + 1, L, "\u00e9 fetchUser", null, false], "the column in bytes, as rg's --column");
  assert.deepEqual(row.subs, [{ sb: s0, eb: s0 + 9, s: 2, e: 11, m: "fetchUser", mb: null, r: "loadAccount", rb: null }]);
  const bytesRow = jrow({ path: { text: "l.txt" }, lines: { bytes: Buffer.from("caf\xe9 hello\n", "latin1").toString("base64") }, line_number: 1,
    submatches: [{ match: { text: "hello" }, replacement: { text: "bye" }, start: 5, end: 10 }] });
  assert.deepEqual([bytesRow.raw, bytesRow.text, bytesRow.bytes.length, bytesRow.subs[0].s, bytesRow.subs[0].e], [null, "caf\ufffd hello", 11, 5, 10]);
  assert.equal(jrow({ path: { bytes: Buffer.from("n\xe9.txt", "latin1").toString("base64") }, lines: { text: "x\n" }, line_number: 1, submatches: [] }).badPath, true);
  assert.equal(S.parseJsonRow("not json"), null);
  assert.equal(jrow({ path: { text: "a" }, lines: { text: "x" } }), null, "no line number: not a row");
  // Keep case: all capitals, a capital first, else a small letter first; the rest as typed.
  for (const [m, r, want] of [["USER", "account", "ACCOUNT"], ["User", "account", "Account"], ["user", "Account", "account"],
    ["User", "accountHolder", "AccountHolder"], ["user", "AccountHolder", "accountHolder"], ["U", "x", "X"], ["123", "abc", "abc"],
    ["user", "", ""], ["_user", "_account", "_account"], ["\u00c9lan", "\u00e9t\u00e9", "\u00c9t\u00e9"], ["XMLHttp", "fetch", "Fetch"], ["U", "ab", "Ab"]])
    assert.equal(S.keepCase(m, r), want, `keep case: ${m} -> ${r}`);
  // The new line: each match as it becomes, the line's end kept; as bytes too.
  const two = jrow({ path: { text: "a.ts" }, lines: { text: "let FetchUser = 1; // fetchUser\n" }, line_number: 2,
    submatches: [{ match: { text: "FetchUser" }, replacement: { text: "loadAccount" }, start: 4, end: 13 },
      { match: { text: "fetchUser" }, replacement: { text: "loadAccount" }, start: 22, end: 31 }] });
  assert.equal(S.newLineText(two, false), "let loadAccount = 1; // loadAccount\n");
  assert.equal(S.newLineText(two, true), "let LoadAccount = 1; // loadAccount\n", "keep case: each match's own");
  assert.equal(S.newLineText(row, false), "\u00e9 loadAccount\r\n", "after a 2-byte character, the line end kept");
  assert.deepEqual(S.newLineBytes(bytesRow, false), [...Buffer.from("caf\xe9 bye\n", "latin1")], "a line that isn't UTF-8, byte for byte");
  assert.deepEqual(S.newLineBytes(row, false), [...Buffer.from("\u00e9 loadAccount\r\n")]);
  const empty = jrow({ path: { text: "e" }, lines: { text: "abc\n" }, line_number: 1,
    submatches: [{ match: { text: "" }, replacement: { text: "<>" }, start: 0, end: 0 }] });
  assert.equal(S.newLineText(empty, false), "<>abc\n", "an empty match: the new text goes in there");
  assert.deepEqual([S.changes(two, false), S.changes(jrow({ path: { text: "s" }, lines: { text: "same\n" }, line_number: 1,
    submatches: [{ match: { text: "same" }, replacement: { text: "same" }, start: 0, end: 4 }] }), false)], [true, false],
    "a match that becomes what it was changes nothing");
  // A file's lines replaced: only the rows', each checked against the file; the rest as it was.
  const at = (line, raw, subs) => ({ kind: "match", json: true, file: "f", line, raw, bytes: null, subs: subs.map(([m, r]) => {
    const i = raw.indexOf(m); return { sb: Buffer.byteLength(raw.slice(0, i)), eb: Buffer.byteLength(raw.slice(0, i + m.length)), m, r }; }) });
  const text = "one fetchUser\r\ntwo\nthree fetchUser\nfour fetchUser";
  const rows = [at(1, "one fetchUser\r\n", [["fetchUser", "loadAccount"]]), at(4, "four fetchUser", [["fetchUser", "loadAccount"]])];
  assert.equal(S.spliceLines(text, rows, false), "one loadAccount\r\ntwo\nthree fetchUser\nfour loadAccount",
    "CRLF kept, the line not listed (3) left alone, no line end added to the last");
  assert.equal(S.spliceLines(text, [rows[1], rows[0], rows[0]], false), "one loadAccount\r\ntwo\nthree fetchUser\nfour loadAccount", "in any order, each once");
  assert.equal(S.spliceLines("one fetchUser\n" + text.slice(15), rows, false), null, "a line that reads otherwise: the file changed");
  assert.equal(S.spliceLines("one fetchUser\r\ntwo\n", rows, false), null, "a line that's gone: the file changed");
  assert.equal(S.spliceLines("\ufeffone fetchUser\r\n", [rows[0]], false), "\ufeffone loadAccount\r\n", "a UTF-8 BOM stays (rg doesn't count it)");
  // REPLACE_SH's plan: a change's line number, then the line as found and the new one ("=" before
  // each, escaped, the line end left out), in parts of PLAN_MAX bytes at most.
  assert.deepEqual(S.planParts([rows[0], { ...bytesRow, line: 2 }], false), ["1\n=one fetchUser\r\n=one loadAccount\r\n2\n=caf\\xe9 hello\n=caf\\xe9 bye\n"],
    "bytes escaped, line ends left out");
  // A long line goes on several plan lines ("+" before each piece that goes on), and a change can
  // go on in the next part: read back, every change is whole and in order.
  const unplan = parts => {
    const out = [];
    let k = 0, cur = null, v = "";
    for (const x of parts.join("").split("\n").slice(0, -1)) {
      if (k === 0) { cur = { line: Number(x) }; k = 1; v = ""; continue; }
      assert(x[0] === "+" || x[0] === "=", `a piece starts with + or =: ${x.slice(0, 10)}`);
      v += x.slice(1);
      if (x[0] === "+") continue;
      if (k === 1) { cur.was = v; v = ""; k = 2; } else { cur.now = v; out.push(cur); k = 0; }
    }
    assert.equal(k, 0, "the plan ends with a whole change");
    return out;
  };
  const long = (n, x = "x") => at(n, (x.length > 1 ? "a" : "") + x.repeat(200 * 1024) + " fetchUser\n", [["fetchUser", "y"]]);
  const parts = S.planParts([long(1), long(2), long(3, "\u00e9"), long(4, "\ud83d\ude00")], false);
  assert(parts.length > 1 && parts.every(p => Buffer.byteLength(p) <= S.PLAN_MAX), "parts that writeTextFile takes");
  assert(parts.every(p => p === Buffer.from(p).toString()), "never half a character at a piece's edge");
  assert.deepEqual(unplan(parts).map(c => [c.line, c.was.length, c.now]), [[1, 204810, "x".repeat(204800) + " y"], [2, 204810, "x".repeat(204800) + " y"],
    [3, 204810, "\u00e9".repeat(204800) + " y"], [4, 409611, "a" + "\ud83d\ude00".repeat(204800) + " y"]], "each change whole, in order");
  const huge = S.planParts([at(7, "z".repeat(3 << 20) + " fetchUser\n", [["fetchUser", "y"]])], false);
  assert.deepEqual([huge.length > 3, unplan(huge)[0].now === "z".repeat(3 << 20) + " y"], [true, true], "a 3 MiB line too");
  // What the list and preview draw: the matches, struck out and new; the preview's runs.
  assert.deepEqual(S.hitRanges("a \x1b[0m\x1b[1m\x1b[31mhel\x1b[0m lo \x1b[0m\x1b[1m\x1b[31mx\x1b[0m"), [{ s: 2, e: 5 }, { s: 9, e: 10 }]);
  assert.deepEqual(S.replaceRuns(two, false), [{ text: "let ", mark: "" }, { text: "FetchUser", mark: "old" }, { text: "loadAccount", mark: "new" },
    { text: " = 1; // ", mark: "" }, { text: "fetchUser", mark: "old" }, { text: "loadAccount", mark: "new" }]);
  assert.deepEqual(S.replaceRuns(empty, false), [{ text: "<>", mark: "new" }, { text: "abc", mark: "" }]);
  assert.deepEqual(S.replaceRuns(jrow({ path: { text: "s" }, lines: { text: "a same\n" }, line_number: 1,
    submatches: [{ match: { text: "same" }, replacement: { text: "same" }, start: 2, end: 6 }] }), false),
    [{ text: "a ", mark: "" }, { text: "same", mark: "hit" }], "a match that stays the same is only lit");
  assert.deepEqual(S.viewRuns([{ text: "\t  a\tb", mark: "" }, { text: "c", mark: "old" }]), [{ text: "a   b", mark: "" }, { text: "c", mark: "old" }],
    "the indent dropped, tabs to 4");
  const bat = [{ text: "let x = ", fg: "#111111" }, { text: "fetchUser(id);", fg: "#222222" }], hit = [{ s: 8, e: 17, r: "loadAccount" }];
  assert.deepEqual(S.markRuns(bat, hit, "old"), [{ text: "let x = ", fg: "#111111" }, { text: "fetchUser", fg: "#222222", hit: "old" },
    { text: "(id);", fg: "#222222" }]);
  assert.deepEqual(S.swapRuns(bat, hit), [{ text: "let x = ", fg: "#111111" }, { text: "loadAccount", hit: "new" }, { text: "(id);", fg: "#222222" }]);
  assert.deepEqual(S.swapRuns([{ text: "abc" }], [{ s: 3, e: 3, r: "!" }]), [{ text: "abc" }, { text: "!", hit: "new" }], "at the line's end too");
  assert.deepEqual(S.expandTabs([{ text: "\ta" }, { text: "\tb", fg: "#1" }]), [{ text: "    a" }, { text: "   b", fg: "#1" }], "tab stops of 4, across runs");
  assert.deepEqual(S.wrapRuns([{ text: "abcdefghij" }], 4, 3).map(r => r.map(x => x.text).join("")), ["abcd", "efg", "hij"]);
  assert.deepEqual(S.cutRuns([{ text: "abcdefghij" }], 4, false).map(r => r.map(x => x.text).join("")), ["abcd"]);
  // The scripts' parts that make a replace safe.
  for (const part of ['while [ -L "$t" ]; do', '[ "$(tr -d "\\000" < "$t" | wc -c)" -eq "$(wc -c < "$t")" ] || exit 4',
    'export LC_ALL=C', 'sum=$(cksum < "$t")', '[ "$(cksum < "$t")" = "$sum" ] || { rm -f -- "$tmp" "$keep"; exit 3; }',
    'if [ -s "$t" ] && [ -z "$(tail -c 1 -- "$t")" ]; then printf "\\n" >> "$tmp"; fi', '[ -n "$mode" ] && chmod "$mode" "$tmp"',
    'cp -p -- "$t" "$keep"', 'mv -f -- "$tmp" "$t"', 'NR in was { if (line != was[NR]) { bad = 3; exit } line = now[NR]; done++ }',
    'END { if (bad) exit bad; if (done != want) exit 3; if (NR) printf "%s", prev }', "' < \"$t\" > \"$tmp\"",
    'if (k == 1) { was[at] = dec(v); k = 2; v = "" } else { now[at] = dec(v); want++; k = 0 }', '  if (k != 0) { bad = 2; exit }'])
    assert(S.REPLACE_SH.includes(part), `the replace's script has: ${part}`);
  for (const part of ['[ "$(cksum < "$t")" = "$sum" ] || exit 3', 'cp -- "$keep" "$tmp"', 'mv -f -- "$tmp" "$t"', 'rm -f -- "$keep"'])
    assert(S.UNDO_SH.includes(part), `undo's script has: ${part}`);
  assert.equal(S.RDIR_SH, 'mktemp -d "${TMPDIR:-/tmp}/ram-replace.XXXXXX"');
}

// ---- The search window's replace: the window ----------------------------------------------
{
  const DIR = n => `/tmp/T/ram-search.X${String(n).padStart(5, "0")}`, RD = "/tmp/T/ram-replace.Qq1234";
  const runs = [], stops = [], helpers = [], rgJson = [], rdirs = [];
  let replaceOut = { code: 0, stdout: "1234 99\n", stderr: "" }, undoOut = { code: 0, stdout: "", stderr: "" };
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push({ args: args.slice(3), opts }); return { code: 0, stdout: `${8000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) { stops.push(args.slice(3)); return { code: 0, stdout: "", stderr: "" }; }
    if (command === "sh" && args[1] === S.RDIR_SH) { rdirs.push(1); return { code: 0, stdout: RD + "\n", stderr: "" }; }
    if (command === "sh" && args[1] === S.REPLACE_SH) { helpers.push(["replace", ...args.slice(3)]); return replaceOut; }
    if (command === "sh" && args[1] === S.UNDO_SH) { helpers.push(["undo", ...args.slice(3)]); return undoOut; }
    if (command === "env" && args[1] === "bat") return host.batWait ?? { code: 0, stdout: host.batOut ?? "", stderr: "" };
    if (command === "rg" && args[0] === "--json") { rgJson.push(args); return { code: 0, stdout: "", stderr: "" }; }
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.delete(S.SEARCH_LAST);
  const p = { role: "search", at: 777, space: "s0", name: "api", machine: null, overlay: "o20",
    target: { pane: "shell-pane", terminal: "shell" }, folder: "/repo/api/src", repo: "/repo/api" };
  host.shared.set(S.SEARCH_TOP, 777);
  let sv = view(p); await settle();
  const V = () => sv.searchView, T = () => R(sv, p);
  const k = (ks, extra = {}) => { withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx); };
  const alt = ks => k(ks, { modifiers: { alt: true } });
  const type = async s => { for (const ch of s) k(ch, { key_char: ch }); await settle(); };
  const last = () => runs.at(-1).args;
  const poll = async () => { await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle(); };
  const noteText = () => textOf(withId(T(), "search-note")).join("");
  // rg's JSON for a line: each match [what it matched, what it becomes], found in order.
  const jm = (path, line, text, subs) => {
    let from = 0;
    return JSON.stringify({ type: "match", data: { path: { text: path }, lines: { text }, line_number: line, absolute_offset: 0,
      submatches: subs.map(([m, r]) => {
        const i = text.indexOf(m, from);
        from = i + m.length;
        return { match: { text: m }, replacement: { text: r }, start: Buffer.byteLength(text.slice(0, i)), end: Buffer.byteLength(text.slice(0, i + m.length)) };
      }) } });
  };
  // The newest run's lines arrive, and it ends.
  const feed = async lines => { const d = DIR(runs.length); host.files[`${d}/000000`] = lines.join("\n") + "\n"; host.files[`${d}/end`] = ""; await poll(); };
  const A = "src/a.ts", A1 = "const u = fetchUser(id);\n", A2 = "let FetchUser = 1; // fetchUser\n", A3 = "\tfetchUsers();\n";
  const E = "\u00e9.ts", E1 = "// \u00e9 fetchUser\n";
  const AF = "/repo/api/src/a.ts", EF = "/repo/api/\u00e9.ts";
  host.batOut = A1 + A2 + A3;
  const reset = () => { host.files[AF] = A1 + A2 + A3; host.files[EF] = E1; };
  const found = () => [jm(A, 1, A1, [["fetchUser", "loadAccount"]]), jm(A, 2, A2, [["FetchUser", "loadAccount"], ["fetchUser", "loadAccount"]]),
    jm(E, 1, E1, [["fetchUser", "loadAccount"]])];
  reset();
  await type("fetchUser");
  assert.deepEqual([last().slice(2, 4), last().slice(11)], [["content", "fetchUser"], ["", "", "", "", ""]], "a plain search first");
  // The preview lights what matched, where the list's row says it did.
  await feed([[A, 1, 11, "const u = \x1b[0m\x1b[1m\x1b[31mfetchUser\x1b[0m(id);"].join("\x1f")]);
  T(); await settle();
  assert.deepEqual(textOf(withId(T(), "search-pv-1-0")), ["1", "const u = ", "fetchUser", "(id);"]);
  assert(flatten(withId(T(), "search-pv-1-0")).some(n => n.kids.includes("fetchUser") && op(n, "bg")?.[0] === "#ffb5474d"), "the match lit");
  assert(!withId(T(), "search-pv-1-new-0"), "once: not a replace");
  // Ctrl-R: the replace row, its field typing; the search runs as a replace (ripgrep's JSON, the new text).
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  assert.equal(V().focus, "replace");
  let tree = T();
  assert(withId(tree, "search-replace-row") && withId(tree, "search-rfield"), "the replace row, under the query");
  assert.deepEqual(flatten(withId(tree, "ram-search")).filter(n => ["search-query", "search-replace-row", "search-flags"].includes(idOf(n))).map(idOf),
    ["search-query", "search-replace-row", "search-flags"]);
  assert.deepEqual([op(withId(tree, "search-replace"), "border_color")[0], op(withId(tree, "search-query"), "border_color")[0]], ["#ffb547", colors.input],
    "the field that types has the amber border");
  assert.deepEqual(last().slice(14), ["1", ""], "a replace's run, nothing to put yet (it deletes)");
  await type("loadAccount");
  assert.deepEqual([V().st.rep, V().st.q, last().slice(14)], ["loadAccount", "fetchUser", ["1", "loadAccount"]], "the new text; the query as it was");
  await feed(found());
  withId(T(), "search-list").handlers.on_size_change({ width: 1400, height: 600 }, cx);
  assert.deepEqual(V().rows.map(r => [r.file, r.line, r.col, r.subs.length]), [[A, 1, 11, 1], [A, 2, 5, 2], [E, 1, 7, 1]],
    "rows from ripgrep's JSON, columns in bytes as rg's");
  tree = T();
  assert.equal(textOf(withId(tree, "search-count")).join(""), "4 matches in 2 files");
  assert.equal(textOf(withId(tree, "search-head"))[0], "SEARCH & REPLACE");
  let r0 = withId(tree, "search-row-0");
  assert.deepEqual(textOf(r0), ["src/", "a.ts", ":1:11", "const u = ", "fetchUser", "loadAccount", "(id);"]);
  const oldEl = flatten(r0).find(n => n.kids.includes("fetchUser")), newEl = flatten(r0).find(n => n.kids.includes("loadAccount"));
  assert.deepEqual([op(oldEl, "text_color")[0], Boolean(op(oldEl, "line_through")), op(newEl, "text_color")[0], Boolean(op(newEl, "line_through"))],
    ["#ff5f6d", true, "#7dff9b", false], "struck out in red, the new text after it in green");
  // Alt-K: each match in its case (FetchUser's becomes LoadAccount), at once: no new search.
  const nRuns = runs.length;
  alt("alt-k");
  assert.deepEqual(textOf(withId(T(), "search-row-1")).slice(3), ["let ", "FetchUser", "LoadAccount", " = 1; // ", "fetchUser", "loadAccount"]);
  assert.deepEqual([runs.length, op(withId(T(), "search-keep"), "border_color")[0]], [nRuns, "#ffb547"], "no new search; its button lit");
  T(); await settle();
  assert.deepEqual(textOf(withId(T(), "search-pv-2-new-0")), ["+", "let ", "LoadAccount", " = 1; // ", "loadAccount"], "the preview too");
  alt("alt-k");
  // The preview: each line found shows twice, struck out (red), then as it will be (+, green).
  T(); await settle(); tree = T();
  const pOld = withId(tree, "search-pv-1-0"), pNew = withId(tree, "search-pv-1-new-0");
  assert(pOld && pNew, "line 1 as it is, and as it will be");
  assert.deepEqual([textOf(pOld), textOf(pNew)], [["1", "const u = ", "fetchUser", "(id);"], ["+", "const u = ", "loadAccount", "(id);"]]);
  assert(flatten(pOld).some(n => n.kids.includes("fetchUser") && op(n, "line_through") && op(n, "text_color")[0] === "#ff5f6d"), "struck out, red");
  assert(flatten(pNew).some(n => n.kids.includes("loadAccount") && op(n, "text_color")[0] === "#7dff9b"), "the new text green");
  assert.deepEqual([op(pOld, "bg")[0].slice(0, 7), op(pNew, "bg")[0].slice(0, 7)], ["#ff5f6d", "#7dff9b"], "their lines tinted red, then green");
  assert.deepEqual(textOf(withId(tree, "search-pv-2-new-0")), ["+", "let ", "loadAccount", " = 1; // ", "loadAccount"], "both of line 2's");
  assert(withId(tree, "search-pv-3-0") && !withId(tree, "search-pv-3-new-0"), "a line the list doesn't have shows once");
  assert.deepEqual(textOf(withId(tree, "search-pv-3-0")), ["3", "    fetchUsers();"], "a tab to the next stop of 4");
  // Alt-V and Alt-U are off while replacing (their buttons too).
  alt("alt-v");
  assert.deepEqual([V().st.invert, /Off while replacing/.test(noteText())], [false, true]);
  assert.deepEqual([op(withId(T(), "search-invert"), "cursor_pointer"), op(withId(T(), "search-unique"), "cursor_pointer")], [undefined, undefined]);
  // Alt-R in a repo: the cursor's line, at once, through writeTextFile with the file as read
  // (one that changed meanwhile is refused); the old rows go, it searches again.
  host.writes = [];
  let before = runs.length;
  alt("alt-r"); await settle();
  assert.deepEqual(host.writes.map(w => w.path), [AF]);
  assert.equal(host.files[AF], "const u = loadAccount(id);\n" + A2 + A3, "only that line; the rest as it was");
  assert.deepEqual([runs.length, V().rows.length, noteText()], [before + 1, 0, "Replaced 1 match in 1 file"], "the list goes, the search runs again");
  // Alt-Z: back as it was (only while it's still what the replace wrote).
  host.writes = [];
  alt("alt-z"); await settle();
  assert.deepEqual([host.writes.map(w => w.path), host.files[AF], noteText()], [[AF], A1 + A2 + A3, "Put back 1 file"]);
  alt("alt-z");
  assert.equal(noteText(), "Nothing to undo");
  // Alt-A: every line listed, after a question; Esc (the window's own key) says no and the window stays.
  await feed(found());
  host.writes = []; host.closed = [];
  alt("alt-a");
  tree = T();
  assert.equal(textOf(withId(tree, "search-ask")).join(""), "Replace 4 matches in 2 files?");
  assert.deepEqual([textOf(withId(tree, "search-yes")), textOf(withId(tree, "search-no"))], [["Enter", "yes"], ["Esc", "no"]]);
  assert(!withId(tree, "search-files"), "the question takes the foot's place");
  k("ctrl-a", { modifiers: { control: true } });
  withId(T(), "ram-search").handlers["on_action:ram_search.next"]({}, cx);
  assert.deepEqual([V().picked.size, V().cursor, Boolean(V().ask)], [0, 0, true], "other keys do nothing meanwhile");
  withId(T(), "ram-search").handlers["on_action:ram_search.escape"]({}, cx);
  assert.deepEqual([V().ask, host.writes.length, host.closed.length], [null, 0, 0], "Esc: no, and nothing written");
  alt("alt-a");
  click(T(), "search-keep");
  assert.deepEqual([V().ask, host.writes.length, V().st.keep], [null, 0, true], "a click on another button lets the question go");
  click(T(), "search-keep");
  // So does a click on a row, its pick box or a field, or the query's ✕ (the question was about
  // what was picked when it asked).
  for (const [what, go] of [["a row", () => withId(T(), "search-row-1").handlers.on_click({}, cx)], ["a pick box", () => click(T(), "search-pick-1")],
    ["the query", () => withId(T(), "search-field").handlers["on_mouse_down:left"]({ local_position: { x: 0 } }, cx)],
    ["the new text", () => withId(T(), "search-rfield").handlers["on_mouse_down:left"]({ local_position: { x: 0 } }, cx)],
    ["the query's \u2715", () => click(T(), "search-clear")]]) {
    alt("alt-a");
    assert(V().ask, what);
    go();
    assert.equal(V().ask, null, what);
  }
  assert.deepEqual([V().cursor, V().picked.size, V().st.q, host.writes.length], [1, 1, "", 0], "each did what it does");
  V().picked.clear(); V().cursor = 0;
  await type("fetchUser"); await feed(found());
  alt("alt-a"); k("enter"); await settle();
  assert.deepEqual(host.writes.map(w => w.path).sort(), [AF, EF].sort());
  assert.deepEqual([host.files[AF], host.files[EF]], ["const u = loadAccount(id);\nlet loadAccount = 1; // loadAccount\n" + A3, "// \u00e9 loadAccount\n"],
    "each line listed; a line that wasn't (3) as it was");
  assert.equal(noteText(), "Replaced 4 matches in 2 files");
  alt("alt-z"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF], noteText()], [A1 + A2 + A3, E1, "Put back 2 files"]);
  // A file that changed since the search is left alone, and said so; the rest goes ahead.
  await feed(found());
  host.files[AF] = "// new first line\n" + A1 + A2 + A3;
  alt("alt-a"); k("enter"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], ["// new first line\n" + A1 + A2 + A3, "// \u00e9 loadAccount\n"]);
  assert.equal(noteText(), "Replaced 1 match in 1 file \u00b7 skipped 1: src/a.ts (it changed since the search)");
  assert.equal(op(flatten(withId(T(), "search-note")).find(n => n.kids.length && typeof n.kids[0] === "string"), "text_color")[0], "#ffb547", "amber: not all of it");
  // Undo leaves a file that changed since the replace as it is.
  host.files[EF] = "// edited again\n";
  alt("alt-z"); await settle();
  assert.deepEqual([host.files[EF], noteText()], ["// edited again\n", "Left 1 as it is: \u00e9.ts (it changed since the replace)"]);
  assert.equal(op(flatten(withId(T(), "search-note")).find(n => n.kids.length && typeof n.kids[0] === "string"), "text_color")[0], "#ff5f6d", "red: none of it");
  reset();
  // After a replace (and an undo) the preview reads the file again; a read on its way meanwhile
  // brings the file as it was, so it's dropped too.
  await feed(found());
  V().cursor = 0;
  V().pv.clear();   // (nothing read yet)
  let release;
  host.batWait = new Promise(r => { release = r; });
  T(); await settle();
  alt("alt-r"); await settle();
  assert.equal(host.files[AF], "const u = loadAccount(id);\n" + A2 + A3);
  host.batWait = null;
  host.batOut = host.files[AF];
  release({ code: 0, stdout: A1 + A2 + A3, stderr: "" }); await settle();
  await feed([jm(A, 2, A2, [["FetchUser", "loadAccount"], ["fetchUser", "loadAccount"]])]);
  T(); await settle();
  assert.deepEqual(textOf(withId(T(), "search-pv-1-0")), ["1", "const u = loadAccount(id);"], "the file as it is now");
  host.batOut = A1 + A2 + A3;
  alt("alt-z"); await settle();
  await feed(found());
  T(); await settle();
  assert.deepEqual([textOf(withId(T(), "search-pv-1-0")), textOf(withId(T(), "search-pv-1-new-0"))],
    [["1", "const u = ", "fetchUser", "(id);"], ["+", "const u = ", "loadAccount", "(id);"]], "and after the undo");
  // A file writeTextFile can't read (here: not there for the stand-in; for Herdr over 1 MiB, or not
  // UTF-8) goes through REPLACE_SH: its plan in the replace's own folder, a copy kept for undo.
  await feed(found());
  delete host.files[EF];
  helpers.length = 0; host.writes = [];
  V().cursor = 2;
  alt("alt-r"); await settle();
  assert.equal(rdirs.length, 1, "the replace's folder, made once");
  assert.deepEqual(host.writes.map(w => [w.path, w.text]), [[`${RD}/plan-1.0`, "1\n=// \u00e9 fetchUser\n=// \u00e9 loadAccount\n"]]);
  assert.deepEqual(helpers, [["replace", EF, `${RD}/kept-1`, `${RD}/plan-1`, "1"]]);
  assert.equal(noteText(), "Replaced 1 match in 1 file");
  alt("alt-z"); await settle();
  assert.deepEqual(helpers.at(-1), ["undo", EF, `${RD}/kept-1`, "1234 99"], "undo puts the copy back while the file is what the replace left");
  await feed(found());
  for (const [code, why] of [[3, "it changed since the search"], [4, "it isn't text"], [2, "can't write in its folder"]]) {
    replaceOut = { code, stdout: "", stderr: code === 2 ? "can't write in its folder\n" : "" };
    V().cursor = 2;
    alt("alt-r"); await settle();
    assert.equal(noteText(), `Skipped 1: \u00e9.ts (${why})`, `exit ${code}`);
    await feed(found());
  }
  assert.equal(rdirs.length, 1, "one folder for all of them");
  replaceOut = { code: 0, stdout: "1234 99\n", stderr: "" };
  // Nothing to change: the script isn't run.
  const nHelpers = helpers.length;
  k("x", { key_char: "x" }); k("backspace"); await settle();
  await feed([jm(E, 1, E1, [["fetchUser", "fetchUser"]])]);
  alt("alt-r"); await settle();
  assert.deepEqual([helpers.length, noteText()], [nHelpers, "Nothing changed"]);
  // Gone since the search (Herdr's readTextFile gives null): said so, the script isn't run.
  host.files[EF] = null;
  await feed(found());
  V().cursor = 2;
  alt("alt-r"); await settle();
  assert.deepEqual([helpers.length, noteText()], [nHelpers, "Skipped 1: \u00e9.ts (it's gone)"]);
  delete host.files[EF];
  await feed(found());
  undoOut = { code: 3, stdout: "", stderr: "" };
  V().cursor = 2;
  alt("alt-r"); await settle(); alt("alt-z"); await settle();
  assert.equal(noteText(), "Left 1 as it is: \u00e9.ts (it changed since the replace)");
  undoOut = { code: 0, stdout: "", stderr: "" };
  reset();
  // Never inside .git (a file given to ram-search, say), nor a name that isn't UTF-8, nor a file with a NUL.
  await feed([jm(".git/config", 1, "x fetchUser\n", [["fetchUser", "y"]])]);
  host.writes = [];
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText()], [0, "Skipped 1: .git/config (it's in .git)"]);
  await feed([JSON.stringify({ type: "match", data: { path: { bytes: Buffer.from("n\xe9.ts", "latin1").toString("base64") }, lines: { text: "x fetchUser\n" },
    line_number: 1, submatches: [{ match: { text: "fetchUser" }, replacement: { text: "y" }, start: 2, end: 11 }] } })]);
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText()], [0, "Skipped 1: n\ufffd.ts (its name isn't UTF-8)"]);
  host.files["/repo/api/nul.ts"] = "x fetchUser\0\n";
  await feed([jm("nul.ts", 1, "x fetchUser\0\n", [["fetchUser", "y"]])]);
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText(), host.files["/repo/api/nul.ts"]], [0, "Skipped 1: nul.ts (it isn't text)", "x fetchUser\0\n"]);
  // A ripgrep that doesn't say what a match becomes (before 14): nothing written, and it says why.
  await feed([JSON.stringify({ type: "match", data: { path: { text: A }, lines: { text: A1 }, line_number: 1,
    submatches: [{ match: { text: "fetchUser" }, start: 10, end: 19 }] } })]);
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText()], [0, "This ripgrep doesn't say what each match becomes: replace needs ripgrep 14 or newer"]);
  assert.deepEqual(textOf(withId(T(), "search-row-0")).slice(3), ["const u = ", "fetchUser", "(id);"], "lit, not struck out");
  // A match that becomes what it was: lit, once, in the list and the preview; nothing to write.
  k("x", { key_char: "x" }); k("backspace"); await settle();
  await feed([jm(A, 1, A1, [["fetchUser", "fetchUser"]])]);
  T(); await settle(); tree = T();
  assert(withId(tree, "search-pv-1-0") && !withId(tree, "search-pv-1-new-0"), "the preview shows it once");
  assert(flatten(withId(tree, "search-pv-1-0")).some(n => n.kids.includes("fetchUser") && op(n, "bg")?.[0] === "#ffb5474d"), "lit amber");
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText()], [0, "Nothing changed"]);
  await feed(found());
  // Picks: Alt-R replaces the picked lines only.
  V().cursor = 0; k("tab"); V().cursor = 2; k("tab");
  host.writes = [];
  alt("alt-r"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], ["const u = loadAccount(id);\n" + A2 + A3, "// \u00e9 loadAccount\n"], "lines 1 of each, not line 2");
  assert.equal(V().picked.size, 0, "the picks go with the rows");
  // Undo goes back one replace at a time, the newest first.
  alt("alt-z"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], [A1 + A2 + A3, E1], "(the picks' replace undone)");
  await feed(found());
  V().cursor = 0; alt("alt-r"); await settle();
  await feed(found());
  V().cursor = 2; alt("alt-r"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], ["const u = loadAccount(id);\n" + A2 + A3, "// \u00e9 loadAccount\n"], "two replaces");
  alt("alt-z"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], ["const u = loadAccount(id);\n" + A2 + A3, E1], "undo: the newest replace only");
  alt("alt-z"); await settle();
  assert.deepEqual([host.files[AF], host.files[EF]], [A1 + A2 + A3, E1], "then the one before it");
  // Undo keeps UNDO_STEPS replaces and UNDO_MAX characters at most, dropping the oldest.
  const undosBefore = V().undos;
  V().undos = [];
  for (let i = 0; i < S.UNDO_STEPS + 5; i++) V().keepUndo([{ kind: "text", file: `/f${i}`, before: "a", after: "b" }]);
  assert.deepEqual([V().undos.length, V().undos[0].files[0].file], [S.UNDO_STEPS, "/f5"], "the oldest go first");
  V().keepUndo([{ kind: "text", file: "/huge", before: "x".repeat(S.UNDO_MAX / 2 + 1), after: "y".repeat(S.UNDO_MAX / 2) }]);
  assert.deepEqual(V().undos.map(u => u.files[0].file), ["/huge"], "too much text: only the newest is kept");
  V().undos = undosBefore;
  reset();
  // A file that would grow past what writeTextFile takes goes through REPLACE_SH instead.
  const G1 = "x".repeat(1048000) + " fetchUser\n";
  host.files["/repo/api/grow.ts"] = G1;
  await feed([jm("grow.ts", 1, G1, [["fetchUser", "y".repeat(1000)]])]);
  helpers.length = 0; host.writes = [];
  alt("alt-r"); await settle();
  assert.deepEqual([helpers.map(h => h.slice(0, 2)), host.files["/repo/api/grow.ts"] === G1],
    [[["replace", "/repo/api/grow.ts"]], true], "over 1 MiB once replaced: the script");
  delete host.files["/repo/api/grow.ts"];
  // Not while a newer search is on its way (what's shown would be old), nor before typing what to find.
  await feed(found());
  k("x", { key_char: "x" }); await settle();
  host.writes = [];
  alt("alt-r"); await settle();
  assert.deepEqual([host.writes.length, noteText()], [0, "Still searching: a moment"]);
  k("backspace"); await settle();
  await feed(found());
  // Replace all waits for every line, and refuses a list that stopped at the cap.
  await type("Q"); host.files[`${DIR(runs.length)}/000000`] = found()[0] + "\n"; await poll();
  alt("alt-a");
  assert.equal(noteText(), "Still searching: replace all waits for every line");
  host.files[`${DIR(runs.length)}/more`] = ""; host.files[`${DIR(runs.length)}/end`] = ""; await poll();
  alt("alt-a");
  assert.equal(noteText(), `Over ${S.MAX_ROWS.toLocaleString("en-US")} lines: narrow the search to replace them all`);
  assert.equal(V().ask, null);
  k("backspace"); await settle(); await feed(found());
  // Options: Alt-M match case, Alt-B whole words, Alt-L literal, each a button; the run gets them.
  alt("alt-m"); alt("alt-b"); alt("alt-l"); await settle();
  assert.deepEqual(last().slice(11, 14), ["1", "1", "1"]);
  tree = T();
  for (const id of ["search-case", "search-word", "search-literal"]) assert.deepEqual(op(withId(tree, id), "border_color"), ["#ffb547"], `${id} lit`);
  assert(textOf(withId(tree, "search-mode")).includes("Content (literal)"), "the mode says literal");
  for (const id of ["search-case", "search-word", "search-literal"]) click(T(), id);
  await settle();
  assert.deepEqual(last().slice(11, 14), ["", "", ""], "their buttons turn them off again");
  // The replace row's keys are its buttons, in words; nothing in the window is a symbol.
  await feed(found());
  tree = T();
  for (const [id, action] of [["search-keep", "keep"], ["search-apply", "apply"], ["search-applyall", "applyall"], ["search-undo", "undo"],
    ["search-replace-field", "torep"], ["search-find", "tofind"], ["search-replace-on", "replace"]]) {
    assert(withId(tree, id), `${action}: a button`);
    assert.equal(hintOn(withId(tree, id)).key, S.keyText(S.KEYS.find(x => x[1] === action)[0]), `${id}'s hint has its key`);
  }
  assert.deepEqual(["search-keep", "search-apply", "search-applyall", "search-undo", "search-replace-on", "search-find", "search-replace-field"]
    .map(id => textOf(withId(tree, id)).slice(0, 2)),
    [["Alt-K", "keep case"], ["Alt-R", "replace"], ["Alt-A", "replace all"], ["Alt-Z", "undo"], ["Ctrl-R", "replace"], ["Alt-Up", "find"],
      ["Alt-Down", "replace with"]]);
  assert.equal(tip(withId(tree, "search-replace-on")), "Replace: show or hide the row for the new text  Ctrl-R");
  assert.equal(tip(withId(tree, "search-replace-hide")), "Hide the replace row \u00b7 Click: hide it  Ctrl-R");
  alt("alt-a");
  for (const x of [...textOf(T()), ...hintsIn(T())]) assert(!/[\u2325\u21e5\u21e7\u23ce\u2318\u232b]|\^[a-z]/.test(x), `in words: ${x}`);
  k("escape");
  assert.equal(V().ask, null, "Esc as a key says no too");
  // Alt-Up and Alt-Down (the fields' buttons too, and a click in a field): which field types,
  // the amber border on it.
  const borders = () => [op(withId(T(), "search-query"), "border_color")[0], op(withId(T(), "search-replace"), "border_color")[0]];
  alt("alt-up");
  assert.deepEqual([V().focus, borders(), op(withId(T(), "search-find"), "border_color")[0]], ["query", ["#ffb547", colors.input], "#ffb547"]);
  k("z", { key_char: "z" }); await settle();
  assert.deepEqual([V().st.q, V().st.rep, last()[3]], ["fetchUserz", "loadAccount", "fetchUserz"], "the query types now");
  k("backspace"); await settle();
  alt("alt-down");
  assert.deepEqual([V().focus, borders(), op(withId(T(), "search-find"), "border_color")[0]], ["replace", [colors.input, "#ffb547"], colors.input]);
  k("end"); k("Z", { key_char: "Z" }); await settle();
  assert.deepEqual([V().st.q, V().st.rep, last().slice(14)], ["fetchUser", "loadAccountZ", ["1", "loadAccountZ"]], "the new text types");
  k("backspace"); await settle();
  click(T(), "search-find");
  assert.equal(V().focus, "query", "its button too");
  click(T(), "search-replace-field");
  assert.equal(V().focus, "replace", "and the other's");
  alt("alt-up");
  withId(T(), "search-rfield").handlers["on_mouse_down:left"]({ local_position: { x: 4.2 * 12 * 1.25 * 0.6 } }, cx);
  assert.deepEqual([V().focus, V().rat], ["replace", 4], "a click in the new text's field: it types there, at the click");
  withId(T(), "search-field").handlers["on_mouse_down:left"]({ local_position: { x: 2.2 * 12 * 1.25 * 0.6 } }, cx);
  assert.deepEqual([V().focus, V().at], ["query", 2], "and in the query's");
  alt("alt-down");
  // Ctrl-R again: replace off. At once the list shows the rows as a search does (the matches lit,
  // nothing struck out), the head says SEARCH, the count counts lines and the preview shows each
  // line once; a plain search runs, and the new text is kept for the next Ctrl-R.
  await feed(found());
  V().cursor = 0;
  T(); await settle();
  assert(withId(T(), "search-pv-1-new-0"), "(replacing: line 1 twice)");
  const nOff = runs.length;
  k("ctrl-r", { modifiers: { control: true } });
  tree = T();
  assert.deepEqual([V().st.replacing, V().focus, V().st.rep, runs.length, last().slice(14)], [false, "query", "loadAccount", nOff + 1, ["", ""]]);
  assert.deepEqual([Boolean(withId(tree, "search-replace-row")), Boolean(withId(tree, "search-find")), textOf(withId(tree, "search-head"))[0],
    textOf(withId(tree, "search-count")).join(""), op(withId(tree, "search-query"), "border_color")[0]],
  [false, false, "SEARCH", "3 lines \u2026", "#ffb547"]);
  r0 = withId(tree, "search-row-0");
  assert.deepEqual(textOf(r0), ["src/", "a.ts", ":1:11", "const u = ", "fetchUser", "(id);"], "the old rows as a search shows them");
  assert.deepEqual(textOf(withId(tree, "search-row-1")).slice(3), ["let ", "FetchUser", " = 1; // ", "fetchUser"]);
  const hitEl = flatten(r0).find(n => n.kids.includes("fetchUser"));
  assert.deepEqual([op(hitEl, "text_color")[0], Boolean(op(hitEl, "line_through"))], ["#ffb547", false], "lit amber, not struck out");
  assert(!withId(tree, "search-pv-1-new-0") && withId(tree, "search-pv-1-0"), "the preview: each line once");
  assert(flatten(withId(tree, "search-pv-1-0")).some(n => n.kids.includes("fetchUser") && op(n, "bg")?.[0] === "#ffb5474d"), "its match lit");
  assert(!flatten(withId(tree, "search-pv-1-0")).some(n => op(n, "line_through")), "nothing struck out");
  assert.deepEqual([op(withId(tree, "search-invert"), "cursor_pointer"), op(withId(tree, "search-unique"), "cursor_pointer")], [[], []],
    "invert and one per file can go on again");
  // (On again before the plain search's rows come: struck out again at once; and off.)
  k("ctrl-r", { modifiers: { control: true } });
  assert.deepEqual([textOf(withId(T(), "search-row-0")).slice(3), textOf(withId(T(), "search-count")).join(""), V().focus],
    [["const u = ", "fetchUser", "loadAccount", "(id);"], "4 matches in 2 files \u2026", "replace"]);
  k("ctrl-r", { modifiers: { control: true } });
  assert.deepEqual(textOf(withId(T(), "search-row-0")).slice(3), ["const u = ", "fetchUser", "(id);"]);
  await settle();
  assert.deepEqual(last().slice(14), ["", ""], "the newest wins: a plain search");
  alt("alt-r");
  assert.equal(noteText(), "Ctrl-R first: the row for the new text");
  // Its rows come: a search's.
  host.files[`${DIR(runs.length)}/000000`] = [A, 1, 11, "const u = \x1b[0m\x1b[1m\x1b[31mfetchUser\x1b[0m(id);"].join("\x1f") + "\n";
  host.files[`${DIR(runs.length)}/end`] = ""; await poll();
  assert.deepEqual([V().rows.map(r => Boolean(r.json)), textOf(withId(T(), "search-count")).join("")], [[false], "1 line"]);
  // Ctrl-R once more: the row back with its new text, typing there; a replace's run.
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  assert.deepEqual([V().st.replacing, V().focus, last().slice(14), Boolean(withId(T(), "search-replace-row"))], [true, "replace", ["1", "loadAccount"], true]);
  assert.equal(textOf(withId(T(), "search-head"))[0], "SEARCH & REPLACE");
  // With replace off, Alt-Up and Alt-Down do nothing (the query types).
  k("ctrl-r", { modifiers: { control: true } });
  alt("alt-down");
  assert.deepEqual([V().focus, V().note], ["query", null]);
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  // The row's ✕ hides it too, and the search is a plain one again.
  click(T(), "search-replace-hide"); await settle();
  assert.deepEqual([V().st.replacing, V().focus, last().slice(14), Boolean(withId(T(), "search-replace-row"))], [false, "query", ["", ""], false]);
  alt("alt-r");
  assert.equal(noteText(), "Ctrl-R first: the row for the new text");
  // Ctrl-R from filename mode: content mode, the row back with its text; invert and one per
  // file go off. Ctrl-F hides the row (filename mode has no replace) and keeps it for later;
  // back in content mode invert and one per file are off again, if they went on meanwhile.
  k("ctrl-f", { modifiers: { control: true } }); alt("alt-v"); await settle();
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  assert.deepEqual([V().st.mode, V().st.invert, V().st.rep, V().focus, last().slice(14)], ["content", false, "loadAccount", "replace", ["1", "loadAccount"]]);
  k("ctrl-f", { modifiers: { control: true } }); await settle();
  assert.deepEqual([Boolean(withId(T(), "search-replace-row")), last()[14], V().st.replacing, V().focus], [false, "", true, "query"]);
  alt("alt-v"); alt("alt-u"); await settle();
  assert.deepEqual([V().st.invert, V().st.unique, last()[6], last()[8]], [true, true, "1", "1"], "filename mode: invert and one per file work");
  k("ctrl-f", { modifiers: { control: true } }); await settle();
  assert(withId(T(), "search-replace-row"), "back in content mode, the row is back");
  assert.deepEqual([V().st.invert, V().st.unique, last()[6], last()[8], last()[14]], [false, false, "", "", "1"], "invert and one per file off again");
  assert.deepEqual([op(withId(T(), "search-invert"), "border_color")[0], op(withId(T(), "search-unique"), "border_color")[0]], [colors.input, colors.input]);
  // Alt-Enter's JSON asks ripgrep with the list's options.
  await feed(found());
  alt("alt-m"); alt("alt-b"); await settle(); await feed(found());
  alt("alt-enter"); await settle();
  assert.deepEqual(rgJson.at(-1).slice(0, 7), ["--json", "--engine", "default", "--case-sensitive", "--word-regexp", "-e", "fetchUser"]);
  // The space keeps it all for its next window, which opens to search: no replace row, a plain
  // search, the new text kept for Ctrl-R.
  const sv1 = sv;
  sv = view(p); await settle();
  assert.deepEqual([V().st.replacing, V().st.rep, V().focus, Boolean(withId(T(), "search-replace-row")), textOf(withId(T(), "search-head"))[0],
    last()[3], last().slice(14)], [false, "loadAccount", "query", false, "SEARCH", "fetchUser", ["", ""]]);
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  assert.deepEqual([V().focus, last().slice(14), V().st.case, V().st.word], ["replace", ["1", "loadAccount"], true, true], "Ctrl-R: the row with its new text");
  await sv.searchView.close();
  assert.deepEqual(host.shared.get(S.SEARCH_LAST).spaces.s0, { q: "fetchUser", fq: "", mode: "content", hidden: false, invert: false, pcre2: false,
    unique: false, scope: "repo", case: true, word: true, literal: false, rep: "loadAccount", keep: false });
  // Closing removes the replace's folder: undo ends with the window.
  stops.length = 0;
  await sv1.searchView.close();
  assert.deepEqual(stops.at(-1).slice(2), ["", RD], "its run stopped, the replace's folder removed");
  host.files = filesBefore;
  host.execHook = null;
}
{
  // Not in a repo: every replace asks, and says only undo can take it back. On another machine
  // there's no replace (writeTextFile writes this Mac's files).
  const DIR = n => `/tmp/T/ram-search.N${String(n).padStart(5, "0")}`;
  const runs = [], stops = [];
  host.execHook = (command, args) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push(args.slice(3)); return { code: 0, stdout: `${2000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) { stops.push(args.slice(3)); return { code: 0, stdout: "", stderr: "" }; }
    if (command === "sh" && args[1] === S.RDIR_SH) return { code: 0, stdout: "/tmp/T/ram-replace.Zz9999\n", stderr: "" };
    if (command === "sh" && args[1] === S.REPLACE_SH) return { code: 0, stdout: "77 7\n", stderr: "" };
    return null;
  };
  const filesBefore = host.files;
  host.files = { "/home/tester/notes/n.md": "a fetchUser\n" };
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s3: { q: "fetchUser", replacing: true, rep: "x", invert: true, unique: true } } });
  const p = { role: "search", at: 888, space: "s3", name: "docs", machine: null, overlay: "o21", target: null, folder: "/home/tester/notes", repo: null };
  host.shared.set(S.SEARCH_TOP, 888);
  const sv = view(p); await settle();
  const T = () => R(sv, p);
  // (An older window's saved replace doesn't open one: a window opens to search, with invert and
  // one per file as they were; Ctrl-R turns those off.)
  assert.deepEqual([sv.searchView.st.replacing, sv.searchView.st.invert, sv.searchView.st.unique, runs[0].slice(14)], [false, true, true, ["", ""]],
    "opens to search");
  withId(T(), "ram-search").handlers.on_key_down({ key: "r", keystroke: "ctrl-r", modifiers: { control: true } }, cx); await settle();
  assert.deepEqual([sv.searchView.st.invert, sv.searchView.st.unique, runs.at(-1).slice(14), runs.at(-1)[6], runs.at(-1)[8]], [false, false, ["1", "x"], "", ""],
    "Ctrl-R: a replace, invert and one per file off");
  host.files[`${DIR(runs.length)}/000000`] = JSON.stringify({ type: "match", data: { path: { text: "n.md" }, lines: { text: "a fetchUser\n" }, line_number: 1,
    submatches: [{ match: { text: "fetchUser" }, replacement: { text: "x" }, start: 2, end: 11 }] } }) + "\n";
  host.files[`${DIR(runs.length)}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  withId(T(), "ram-search").handlers.on_key_down({ key: "r", keystroke: "alt-r", modifiers: { alt: true } }, cx);
  assert.equal(textOf(withId(T(), "search-ask")).join(""), "Replace 1 match in 1 file? Not in a git repo: only Alt-Z undoes it.");
  click(T(), "search-yes"); await settle();
  assert.equal(host.files["/home/tester/notes/n.md"], "a x\n");
  stops.length = 0;
  await sv.searchView.close();
  assert.deepEqual(stops.at(-1).slice(2), ["", ""], "no list; the replace's folder wasn't needed (a small file), so none to remove");
  // An empty new text deletes: the question says so.
  host.files["/home/tester/notes/n.md"] = "a fetchUser\n";
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s3: { q: "fetchUser", replacing: true, rep: "" } } });
  const sv2 = view(p); await settle();
  withId(R(sv2, p), "ram-search").handlers.on_key_down({ key: "r", keystroke: "ctrl-r", modifiers: { control: true } }, cx); await settle();
  const n2 = runs.length;
  host.files[`${DIR(n2)}/000000`] = JSON.stringify({ type: "match", data: { path: { text: "n.md" }, lines: { text: "a fetchUser\n" }, line_number: 1,
    submatches: [{ match: { text: "fetchUser" }, replacement: { text: "" }, start: 2, end: 11 }] } }) + "\n";
  host.files[`${DIR(n2)}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  withId(R(sv2, p), "ram-search").handlers.on_key_down({ key: "a", keystroke: "alt-a", modifiers: { alt: true } }, cx);
  assert.equal(textOf(withId(R(sv2, p), "search-ask")).join(""), "Delete 1 match in 1 file? Not in a git repo: only Alt-Z undoes it.");
  assert.deepEqual(textOf(withId(R(sv2, p), "search-row-0")).slice(2), ["a ", "fetchUser"], "struck out, nothing after it");
  click(R(sv2, p), "search-no");
  await sv2.searchView.close();
  // The row with nothing to find yet: a plain search (the files), not a replace's run.
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s3: { q: "", rep: "x" } } });
  const svE = view(p); await settle();
  withId(R(svE, p), "ram-search").handlers.on_key_down({ key: "r", keystroke: "ctrl-r", modifiers: { control: true } }, cx); await settle();
  assert.deepEqual([Boolean(withId(R(svE, p), "search-replace-row")), runs.at(-1)[3], runs.at(-1)[14]], [true, "", ""]);
  withId(R(svE, p), "ram-search").handlers.on_key_down({ key: "r", keystroke: "alt-r", modifiers: { alt: true } }, cx);
  assert.equal(textOf(withId(R(svE, p), "search-note")).join(""), "Type what to find first");
  await svE.searchView.close();
  // Another machine's space: no replace row, its button says why, and its search is a plain one.
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s3: { q: "fetchUser", replacing: true, rep: "x" } } });
  const sv3 = view({ ...p, machine: "pc", at: 889 }); host.shared.set(S.SEARCH_TOP, 889); await settle();
  const T3 = () => R(sv3, { ...p, machine: "pc", at: 889 });
  assert(!withId(T3(), "search-replace-row"), "no replace row there");
  assert.equal(runs.at(-1)[14], "", "a plain search");
  withId(T3(), "ram-search").handlers.on_key_down({ key: "r", keystroke: "ctrl-r", modifiers: { control: true } }, cx);
  assert.equal(textOf(withId(T3(), "search-note")).join(""), "Replace works on this Mac's files only");
  assert.equal(tip(withId(T3(), "search-note-text")), "Replace works on this Mac's files only", "its hint has all of it");
  assert.deepEqual([op(withId(T3(), "search-replace-on"), "cursor_pointer"), tip(withId(T3(), "search-replace-on"))],
    [undefined, "Replace works on this Mac's files only  Ctrl-R"]);
  await sv3.searchView.close();
  host.files = filesBefore;
  host.execHook = null;
}
{
  // Halfway through a replace (or an undo) the window stays: Esc, its close button, Enter, Ctrl-O,
  // Alt-Enter, Ctrl-E and a double-click wait, and so do another replace and undo (the note row
  // says what it's doing). A newer window's close comes once it's done.
  const DIR = n => `/tmp/T/ram-search.B${String(n).padStart(5, "0")}`, RD = "/tmp/T/ram-replace.Bb1234";
  const runs = [], helpers = [];
  let replaceOut = null, undoOut = null;
  host.execHook = (command, args) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push(args.slice(3)); return { code: 0, stdout: `${3000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    if (command === "sh" && args[1] === S.RDIR_SH) return { code: 0, stdout: RD + "\n", stderr: "" };
    if (command === "sh" && args[1] === S.REPLACE_SH) { helpers.push("replace"); return replaceOut; }
    if (command === "sh" && args[1] === S.UNDO_SH) { helpers.push("undo"); return undoOut; }
    if (command === "env" && args[1] === "bat") return { code: 0, stdout: "a fetchUser\n", stderr: "" };
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s5: { q: "fetchUser", rep: "x" } } });
  const p = { role: "search", at: 901, space: "s5", name: "big", machine: null, overlay: "o23", target: { pane: "shell-pane", terminal: "shell" },
    folder: "/repo/big", repo: "/repo/big" };
  host.shared.set(S.SEARCH_TOP, 901);
  const sv = view(p); await settle();
  const V = () => sv.searchView, T = () => R(sv, p);
  const k = (ks, extra = {}) => { withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {}, ...extra }, cx); };
  const noteText = () => textOf(withId(T(), "search-note")).join("");
  const feed = async () => {
    const d = DIR(runs.length);
    host.files[`${d}/000000`] = JSON.stringify({ type: "match", data: { path: { text: "big.txt" }, lines: { text: "a fetchUser\n" }, line_number: 1,
      submatches: [{ match: { text: "fetchUser" }, replacement: { text: "x" }, start: 2, end: 11 }] } }) + "\n";
    host.files[`${d}/end`] = "";
    await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  };
  // Everything that would close the window, or replace or undo again.
  const tryAll = async () => {
    const nCalls = host.calls.length, nHelpers = helpers.length;
    host.closed = [];
    k("escape"); withId(T(), "ram-search").handlers["on_action:ram_search.escape"]({}, cx); click(T(), "search-close");
    k("enter"); k("ctrl-o", { modifiers: { control: true } }); k("alt-enter", { modifiers: { alt: true } }); k("ctrl-e", { modifiers: { control: true } });
    withId(T(), "search-row-0").handlers.on_click({ click_count: 2 }, cx);
    k("alt-r", { modifiers: { alt: true } }); k("alt-a", { modifiers: { alt: true } }); k("alt-z", { modifiers: { alt: true } });
    await settle();
    return [host.closed, host.calls.length - nCalls, Boolean(V().leaving), helpers.length - nHelpers, V().ask];
  };
  k("ctrl-r", { modifiers: { control: true } }); await settle();
  await feed();
  let done;
  replaceOut = new Promise(r => { done = r; });
  k("alt-r", { modifiers: { alt: true } }); await settle();
  assert.deepEqual([helpers, noteText()], [["replace"], "Replacing\u2026"]);
  assert.deepEqual(await tryAll(), [[], 0, false, 0, null], "replacing: nothing closes it, nothing else starts");
  done({ code: 0, stdout: "5 5\n", stderr: "" }); await settle();
  assert.equal(noteText(), "Replaced 1 match in 1 file");
  undoOut = new Promise(r => { done = r; });
  k("alt-z", { modifiers: { alt: true } }); await settle();
  assert.deepEqual([helpers, noteText()], [["replace", "undo"], "Undoing\u2026"]);
  await feed();
  assert.deepEqual(await tryAll(), [[], 0, false, 0, null], "undoing: the same");
  // A newer window (^b / again) meanwhile: this one goes once the undo is done.
  host.shared.set(S.SEARCH_TOP, 902);
  T(); await settle();
  assert.deepEqual([host.closed, Boolean(V().leaving)], [[], false]);
  done({ code: 0, stdout: "", stderr: "" }); await settle();
  T(); await settle();
  assert.deepEqual([host.closed, noteText()], [["o23"], "Put back 1 file"], "then it closes");
  await sv.searchView.close();
  host.files = filesBefore;
  host.execHook = null;
}
{
  // The list wraps (Alt-Shift-W, its button too): a long line on as many rows as it needs, under
  // where it is; the cursor's row stays whole on screen, page keys go by what fits.
  const DIR = n => `/tmp/T/ram-search.W${String(n).padStart(5, "0")}`;
  const runs = [];
  host.execHook = (command, args) => {
    if (command === "sh" && args[1] === S.RUN_SH) { const n = runs.push(1); return { code: 0, stdout: `${1000 + n}\n${DIR(n)}\n`, stderr: "" }; }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    return null;
  };
  const filesBefore = host.files;
  host.files = {};
  host.shared.set(S.SEARCH_LAST, { look: {}, spaces: { s4: { q: "x" } } });
  const p = { role: "search", at: 999, space: "s4", name: "w", machine: null, overlay: "o22", target: null, folder: "/repo/w", repo: "/repo/w" };
  host.shared.set(S.SEARCH_TOP, 999);
  const sv = view(p); await settle();
  const V = sv.searchView, T = () => R(sv, p);
  const k = ks => withId(T(), "ram-search").handlers.on_key_down({ key: ks.split("-").pop(), keystroke: ks, modifiers: {} }, cx);
  const line = (f, l, text) => [f, l, 1, text].join("\x1f");
  host.files[`${DIR(1)}/000000`] = [line("a.txt", 1, "x".repeat(250)), line("b.txt", 2, "short x"), line("c.txt", 3, "x".repeat(120)),
    line("d.txt", 4, "x"), line("e.txt", 5, "x".repeat(250)), line("f.txt", 6, "x"), line("g.txt", 7, "x")].join("\n") + "\n";
  host.files[`${DIR(1)}/end`] = "";
  await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await settle();
  // 100 characters a row: the list's width for it.
  withId(T(), "search-list").handlers.on_size_change({ width: 100 * 11 * 1.25 * 0.6 + 30 * 1.25, height: 4 * 17 * 1.25 + 4 * 1.25 }, cx);
  assert.deepEqual([V.listCols(), V.size.rows], [100, 4]);
  let tree = T();
  assert(withId(tree, "search-row-3") && !withId(tree, "search-row-0-1"), "unwrapped: a row a line, four of them");
  k("alt-shift-w");
  tree = T();
  assert.deepEqual(op(withId(tree, "search-listwrap"), "border_color"), ["#ffb547"], "its button lit");
  assert(withId(tree, "search-row-0-2") && !withId(tree, "search-row-0-3"), "250 characters on three rows (the first shorter, after where it is)");
  assert.deepEqual(op(withId(tree, "search-row-0"), "h"), [3 * 17 * 1.25]);
  assert(withId(tree, "search-row-1") && !withId(tree, "search-row-2"), "then b fits; c (two rows) doesn't");
  assert.equal(textOf(withId(tree, "search-row-0")).filter(s => /^x+$/.test(s)).join("").length, 250, "all of it shows");
  k("down"); k("down");
  assert.deepEqual([V.cursor, V.top], [2, 1], "the cursor's row whole on screen: the list moves down");
  k("pagedown");
  assert.deepEqual([V.cursor, V.top], [4, 3], "a page: as many rows as fit (b c d), less one");
  k("pageup"); k("pageup"); k("pageup"); k("pageup"); k("pageup");
  assert.deepEqual([V.cursor, V.top], [0, 0]);
  k("pagedown");
  assert.deepEqual([V.cursor, V.top], [1, 0], "from the top only a and b fit: a page is one row");
  k("pageup");
  click(T(), "search-listwrap");
  assert.equal(V.look.listWrap, false, "its button turns it off");
  k("alt-shift-w");
  await V.close();
  assert.equal(host.shared.get(S.SEARCH_LAST).look.listWrap, true, "the next window wraps too");
  const sv2 = view(p); await settle();
  assert.equal(sv2.searchView.look.listWrap, true);
  await sv2.searchView.close();
  host.files = filesBefore;
  host.execHook = null;
}
console.log("PASS: the search window's replace (Ctrl-R): ripgrep's JSON gives each match's new text; the list strikes it out and shows the new text, the preview shows each line twice; Alt-R the picked lines (else this one), Alt-A all after a question, Alt-Z undo; only the lines listed, each checked first, through writeTextFile or REPLACE_SH; keep case, match case, whole words, literal; the list wraps");
{
  // At random, seeded (a failure says its seed and steps, and repeats): keys, clicks, typing and
  // results coming in, in any order, in a repo and outside one. After each step the window agrees
  // with a model of what was done: replace on or off (its row, the head, the count, the list's and
  // the preview's look, the run's flags), which field types and where, each option, the note and
  // the question; the list holds the lines that came; the preview shows the files as they are now;
  // files change only by a replace or an undo, and then as the rows shown say (each match's new
  // text from the run, its case kept or not); keys are in words. A closed window's next one opens
  // to search, with the same options and new text.
  const SEEDS = Number(process.env.RAM_SEEDS ?? 30), STEPS = Number(process.env.RAM_STEPS ?? 80);
  const ROOT = "/repo/rnd", SUB = "/repo/rnd/b", D = n => `/tmp/T/ram-search.R${String(n).padStart(5, "0")}`;
  const START = { "a.txt": "ab ba\nAb aB\nxx\n", "b/c.txt": "bab\n\tab ab\nAB\n", "b/\u00e9.md": "\u00e9 ab\nno\n", "b/.h.txt": "ab\n",
    "e.txt": "ba", "f.txt": "ab\r\nb\r\n" };
  const AMB = "#ffb547", RED = "#ff5f6d", GRN = "#7dff9b", ALPHA = ["a", "b", "A", "x", "\u00e9"];
  const quick = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
  const prng = seed => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let rnd = prng(1);
  const pickOf = list => list[Math.floor(rnd() * list.length)];
  const pl = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const linesOf = text => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  // fzf's filter, roughly: the pattern's characters in order (smart case).
  const fuzzy = (pat, s) => {
    const cs = pat !== pat.toLowerCase(), a = cs ? s : s.toLowerCase(), b = cs ? pat : pat.toLowerCase();
    let i = 0;
    for (const ch of a) if (ch === b[i]) i++;
    return i === b.length;
  };
  // Keep case as its doc says: all capitals, a capital first, else a small letter first.
  const kc = (m, rep) => {
    const cased = c => c.toLowerCase() !== c.toUpperCase(), L = [...m].filter(cased);
    if (!L.length || !rep) return rep;
    if (L.length > 1 && L.every(c => c === c.toUpperCase())) return rep.toUpperCase();
    const ch = [...rep], i = ch.findIndex(cased);
    if (i < 0) return rep;
    ch[i] = L[0] === L[0].toUpperCase() ? ch[i].toUpperCase() : ch[i].toLowerCase();
    return ch.join("");
  };
  const nowOf = (m, rep, keep) => keep ? kc(m, rep) : rep;
  const newRaw = (d, keep) => {
    let s = "", last = 0;
    for (const m of d.ms) { s += d.raw.slice(last, m.i) + nowOf(m.m, d.rep, keep); last = m.i + m.m.length; }
    return s + d.raw.slice(last);
  };
  // ripgrep as the window runs it (RUN_SH's arguments), over the files under CWD: plain rows, or
  // a replace's JSON (each line's matches and what they become, kept for the model).
  const rg = (a, cwd) => {
    const [, , , q, fq, hidden, invert, , unique, , , cs, word, , json, rep] = a;
    const names = Object.keys(host.files).filter(f => f.startsWith(cwd + "/")).map(f => f.slice(cwd.length + 1))
      .filter(f => hidden === "1" || !f.split("/").some(s => s.startsWith("."))).filter(f => !fq || fuzzy(fq, f)).sort();
    if (!q) return { meta: 0, lines: names, keys: names.map(f => `${f}:`), data: new Map() };
    const re = new RegExp(word === "1" ? `(?<![\\p{L}\\p{N}_])${q}(?![\\p{L}\\p{N}_])` : q, cs === "1" ? "gu" : "giu");
    const lines = [], keys = [], data = new Map();
    for (const f of names) {
      let first = true;
      linesOf(host.files[`${cwd}/${f}`]).forEach((raw, i) => {
        const body = raw.replace(/\n$/, ""), ms = [...body.matchAll(re)].map(m => ({ i: m.index, m: m[0] }));
        const at = n => Buffer.byteLength(body.slice(0, n));
        if (json === "1") {
          if (!ms.length) return;
          lines.push(JSON.stringify({ type: "match", data: { path: { text: f }, lines: { text: raw }, line_number: i + 1, absolute_offset: 0,
            submatches: ms.map(m => ({ match: { text: m.m }, replacement: { text: rep }, start: at(m.i), end: at(m.i + m.m.length) })) } }));
          keys.push(`${f}:${i + 1}`);
          data.set(`${f}:${i + 1}`, { file: f, line: i + 1, raw, ms, rep });
          return;
        }
        if ((invert === "1") === (ms.length > 0) || (unique === "1" && !first)) return;
        first = false;
        keys.push(`${f}:${i + 1}`);
        if (invert === "1") { lines.push([f, i + 1, body].join("\x1f")); data.set(`${f}:${i + 1}`, { body, ms: [] }); return; }
        let s = "", last = 0;
        for (const m of ms) { s += body.slice(last, m.i) + "\x1b[0m\x1b[1m\x1b[31m" + m.m + "\x1b[0m"; last = m.i + m.m.length; }
        lines.push([f, i + 1, at(ms[0].i) + 1, s + body.slice(last)].join("\x1f"));
        data.set(`${f}:${i + 1}`, { body, ms });
      });
    }
    return { meta: invert === "1" ? 2 : 3, lines, keys, data };
  };
  const runs = [];
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === S.RUN_SH) {
      const a = args.slice(3), n = runs.length + 1, got = rg(a, opts.cwd);
      runs.push({ n, args: a, cwd: opts.cwd, dir: D(n), json: a[14] === "1", ...got, sent: 0, ended: false });
      return { code: 0, stdout: `${7000 + n}\n${D(n)}\n`, stderr: "" };
    }
    if (command === "sh" && args[1] === S.STOP_SH) return { code: 0, stdout: "", stderr: "" };
    if (command === "env" && args[1] === "bat") {
      const [a, b] = args[args.indexOf("--line-range") + 1].split(":").map(Number), text = host.files[`${opts.cwd}/${args.at(-1)}`];
      if (text === undefined) return { code: 1, stdout: "", stderr: "[bat error]: no such file\n" };
      return { code: 0, stdout: linesOf(text).slice(a - 1, b).map(l => l.replace(/\n$/, "") + "\n").join(""), stderr: "" };
    }
    if (command === "rg") return { code: 0, stdout: "", stderr: "" };
    return null;
  };
  const filesBefore = host.files;
  let M, sv, p, nWin = 0;
  const V = () => sv.searchView, T = () => R(sv, p);
  const on = () => M.st.replacing && M.st.mode === "content";
  const field = () => M.st.mode === "filename" ? "fq" : "q";
  const canScope = () => Boolean(p.repo) && p.repo !== p.folder;
  const open = async inRepo => {
    nWin += 1;
    p = { role: "search", at: 5000 + nWin, space: "s9", name: "rnd", machine: null, overlay: `oR${nWin}`,
      target: { pane: "shell-pane", terminal: "shell" }, folder: SUB, repo: inRepo ? ROOT : null };
    host.shared.set(S.SEARCH_TOP, p.at);
    host.closed = [];
    sv = view(p); await quick();
    Object.assign(M, { focus: "query", at: M.st[field()].length, rat: M.st.rep.length, help: false, ask: null, askRows: null, note: null,
      undo: [], shown: null, closing: false });
    M.st.replacing = false;
  };
  // The newest run's lines come: ALL of them, else one or two more (its end once they're all there).
  const deliver = async all => {
    const r = runs.at(-1);
    if (r.ended) return;
    r.sent = all || !r.lines.length ? r.lines.length : Math.min(r.lines.length, r.sent + 1 + Math.floor(rnd() * 2));
    if (r.sent) host.files[`${r.dir}/000000`] = r.lines.slice(0, r.sent).join("\n") + "\n";
    if (r.sent === r.lines.length) { host.files[`${r.dir}/end`] = ""; r.ended = true; }
    M.shown = r;
    await host.timers.filter(t => t.ms === 40).at(-1).fn(cx); await quick();
  };
  // The model of the window: what each action does.
  const searched = () => { M.note = null; };
  const replaceRows = rows => {
    const run = M.shown, byFile = new Map(), before = {};
    for (const r of rows) {
      const abs = `${run.cwd}/${r.file}`;
      if (!byFile.has(abs)) byFile.set(abs, []);
      byFile.get(abs).push(run.data.get(`${r.file}:${r.line}`));
    }
    let files = 0, matches = 0;
    for (const [abs, list] of byFile) {
      const ls = linesOf(M.files[abs]);
      for (const d of list) { assert.equal(ls[d.line - 1], d.raw, "(the model: the file is as the run read it)"); ls[d.line - 1] = newRaw(d, M.st.keep); }
      if (ls.join("") === M.files[abs]) continue;
      before[abs] = M.files[abs];
      M.files[abs] = ls.join("");
      files += 1;
      matches += list.reduce((k, d) => k + d.ms.length, 0);
    }
    if (files) { M.undo.push(before); if (M.undo.length > S.UNDO_STEPS) M.undo.shift(); }
    M.note = files ? `Replaced ${pl(matches, "match", "matches")} in ${pl(files, "file")}` : "Nothing changed";
    M.shown = null;
  };
  // The rows the list draws: each picked, or under the cursor (what a replace takes).
  const drawn = () => {
    const t = T();
    return V().rows.map((r, i) => ({ file: r.file, line: r.line, picked: op(withId(t, `search-pick-${i}`), "bg")?.[0] === AMB,
      here: op(withId(t, `search-row-${i}`), "bg")?.[0] === AMB + "1f" }));
  };
  const askOrReplace = all => {
    const st = M.st, nr = runs.at(-1);
    if (!on()) { M.note = "Ctrl-R first: the row for the new text"; return; }
    if (!st.q) { M.note = "Type what to find first"; return; }
    if (M.shown !== nr || !nr.json) { M.note = "Still searching: a moment"; return; }
    if (all && !nr.ended) { M.note = "Still searching: replace all waits for every line"; return; }
    const rows = drawn(), picked = rows.filter(r => r.picked), here = rows.filter(r => r.here);
    if (rows.length) assert.equal(here.length, 1, "one row under the cursor");
    const chosen = all ? rows : picked.length ? picked : here;
    if (!chosen.length) { M.note = "Nothing to replace here"; return; }
    if (!all && p.repo) { replaceRows(chosen); return; }
    const m = chosen.reduce((k, r) => k + nr.data.get(`${r.file}:${r.line}`).ms.length, 0), f = new Set(chosen.map(r => r.file)).size;
    M.ask = `${nr.args[15] === "" ? "Delete" : "Replace"} ${pl(m, "match", "matches")} in ${pl(f, "file")}?`
      + (p.repo ? "" : " Not in a git repo: only Alt-Z undoes it.");
    M.askRows = chosen;
  };
  const doAct = name => {
    const st = M.st, rows = M.shown ? M.shown.sent : 0;
    if (name !== "keys" && name !== "close") M.help = false;
    if (M.ask && name !== "yes" && name !== "no") { M.ask = null; M.askRows = null; }
    switch (name) {
      case "files": case "lines": case "json": case "edit": if (rows) M.closing = true; return;
      case "copy": M.look.copy = !M.look.copy; return;
      case "mode":
        st.mode = st.mode === "content" ? "filename" : "content";
        if (on()) { st.invert = false; st.unique = false; }
        M.focus = "query"; M.at = st[field()].length; searched(); return;
      case "pcre2": case "hidden": case "case": case "word": case "literal": st[name] = !st[name]; searched(); return;
      case "invert": case "unique":
        if (on()) { M.note = "Off while replacing (Ctrl-R turns replace off)"; return; }
        st[name] = !st[name]; searched(); return;
      case "scope": if (canScope()) { st.scope = st.scope === "repo" ? "folder" : "repo"; searched(); } return;
      case "replace":
        if (on()) { st.replacing = false; M.focus = "query"; searched(); return; }
        if (st.mode !== "content") { st.mode = "content"; M.at = st.q.length; }
        Object.assign(st, { replacing: true, invert: false, unique: false });
        M.focus = "replace"; M.rat = Math.min(M.rat, st.rep.length); searched(); return;
      case "hide": if (st.replacing) { st.replacing = false; M.focus = "query"; searched(); } return;
      case "tofind": case "torep":
        if (!on()) return;
        M.focus = name === "tofind" ? "query" : "replace";
        if (name === "torep") M.rat = Math.min(M.rat, st.rep.length);
        return;
      case "keep": st.keep = !st.keep; return;
      case "apply": case "applyall": askOrReplace(name === "applyall"); return;
      case "undo": {
        const u = M.undo.pop();
        if (!u) { M.note = "Nothing to undo"; return; }
        Object.assign(M.files, u);
        M.note = `Put back ${pl(Object.keys(u).length, "file")}`;
        M.shown = null;
        return;
      }
      case "yes": if (M.ask) { const rows2 = M.askRows; M.ask = null; M.askRows = null; replaceRows(rows2); } return;
      case "no": M.ask = null; M.askRows = null; return;
      case "preview": case "wrap": case "numbers": M.look[name] = !M.look[name]; return;
      case "listwrap": M.look.listWrap = !M.look.listWrap; return;
      case "divleft": case "divright":
        M.look.split = Math.round(Math.min(S.SPLIT_MAX, Math.max(S.SPLIT_MIN, M.look.split + (name === "divleft" ? S.DIV_STEP : -S.DIV_STEP))) * 1000) / 1000;
        return;
      case "keys": M.help = !M.help; return;
      case "close": M.closing = true; return;
      default: return;   // the picks, the cursor and the preview's place: read off the list as drawn
    }
  };
  // A key as the window's key handler takes it (CH: the character it types).
  const doKey = (ks, ch) => {
    if (M.ask) { if (ks === "enter") doAct("yes"); else if (ks === "escape") doAct("no"); return; }
    if (S.ACTIONS[ks]) { doAct(S.ACTIONS[ks]); return; }
    const rep = M.focus === "replace" && on(), key = rep ? "rep" : field(), pos = rep ? "rat" : "at";
    let v = M.st[key], at = Math.min(M[pos], v.length);
    if (ks === "backspace") { if (at) { v = v.slice(0, at - 1) + v.slice(at); at -= 1; } }
    else if (ks === "delete") v = v.slice(0, at) + v.slice(at + 1);
    else if (ks === "left") at = Math.max(0, at - 1);
    else if (ks === "right") at = Math.min(v.length, at + 1);
    else if (ks === "home") at = 0;
    else if (ks === "end") at = v.length;
    else if (ks === "cmd-backspace") { v = v.slice(at); at = 0; }
    else { v = v.slice(0, at) + ch + v.slice(at); at += ch.length; }
    M[pos] = at;
    if (v !== M.st[key]) { M.st[key] = v; searched(); }
  };
  const press = (ks, ch) => {
    doKey(ks, ch);
    const parts = ks.split("-");
    withId(T(), "ram-search").handlers.on_key_down({ key: ch ?? parts.at(-1), keystroke: ks, key_char: ch,
      modifiers: { control: parts.includes("ctrl"), alt: parts.includes("alt"), shift: parts.includes("shift"), platform: parts.includes("cmd") } }, cx);
  };
  const BUTTONS = { "search-replace-on": "replace", "search-case": "case", "search-word": "word", "search-literal": "literal",
    "search-pcre2": "pcre2", "search-invert": "invert", "search-hidden": "hidden", "search-unique": "unique", "search-preview": "preview",
    "search-wrap": "wrap", "search-listwrap": "listwrap", "search-numbers": "numbers", "search-scope": "scope", "search-keys": "keys",
    "search-close": "close", "search-mode": "mode", "search-find": "tofind", "search-replace-field": "torep", "search-replace-hide": "hide",
    "search-keep": "keep", "search-apply": "apply", "search-applyall": "applyall", "search-undo": "undo", "search-yes": "yes",
    "search-no": "no", "search-files": "files", "search-lines": "lines", "search-json": "json", "search-copy": "copy",
    "search-edit": "edit", "search-next": "next", "search-prev": "prev", "search-all": "all", "search-none": "none" };
  const LEAVE = new Set(["close", "files", "lines", "json", "edit"]);
  // Which buttons there are, and which a click works on, as the model has it.
  const present = id => ({ "search-find": on(), "search-replace-field": on(), "search-replace-hide": on(), "search-keep": on(),
    "search-apply": on(), "search-applyall": on(), "search-undo": on(), "search-yes": Boolean(M.ask), "search-no": Boolean(M.ask) })[id]
    ?? (["search-files", "search-lines", "search-json", "search-copy", "search-edit", "search-next", "search-prev", "search-all", "search-none"]
      .includes(id) ? !M.ask : true);
  const enabled = id => ({ "search-invert": !on(), "search-unique": !on(), "search-scope": canScope(),
    "search-apply": Boolean(M.shown?.json && M.shown.sent), "search-applyall": Boolean(M.shown?.json && M.shown.sent),
    "search-undo": M.undo.length > 0 })[id] ?? true;
  const clickButton = () => {
    const t = T(), ids = Object.keys(BUTTONS);
    for (const id of ids) assert.equal(Boolean(withId(t, id)), present(id), `${id} there`);
    const list = ids.filter(present).flatMap(id => LEAVE.has(BUTTONS[id]) ? [id] : [id, id, id, id]);
    const id = pickOf(list);
    assert.equal(Boolean(op(withId(t, id), "cursor_pointer")), enabled(id), `${id} works`);
    if (enabled(id)) doAct(BUTTONS[id]);
    click(t, id);
    return id;
  };
  const STEP_LIST = [
    [12, () => { const v = M.focus === "replace" && on() ? M.st.rep : M.st[field()], ch = pickOf(ALPHA);
      if (v.length >= 5) { press("backspace"); return "backspace"; } press(ch, ch); return `type ${ch}`; }],
    [4, () => { press("backspace"); return "backspace"; }],
    [3, () => { const ks = pickOf(["left", "right", "home", "end", "delete", "cmd-backspace"]); press(ks); return ks; }],
    [7, () => { press("ctrl-r"); return "ctrl-r"; }],
    [4, () => { const ks = pickOf(["alt-up", "alt-down"]); press(ks); return ks; }],
    [3, () => { press("ctrl-f"); return "ctrl-f"; }],
    [8, () => { const ks = pickOf(["alt-m", "alt-b", "alt-l", "alt-p", "alt-i", "alt-v", "alt-u", "alt-k", "alt-s"]); press(ks); return ks; }],
    [3, () => { const ks = pickOf(["ctrl-p", "alt-w", "alt-shift-w", "alt-n", "alt-c", "alt-[", "alt-]", "alt-/", "f1", "ctrl-d", "ctrl-u"]);
      press(ks); return ks; }],
    [6, () => { const ks = pickOf(["tab", "tab", "shift-tab", "ctrl-a", "ctrl-z", "up", "down", "down", "pageup", "pagedown", "ctrl-j", "ctrl-k"]);
      press(ks); return ks; }],
    [2, () => { const a = pickOf(["next", "prev", "escape"]);
      if (a === "escape") doAct(M.ask ? "no" : "close"); else if (!M.ask) doAct(a);
      withId(T(), "ram-search").handlers[`on_action:ram_search.${a}`]({}, cx); return `(bound) ${a}`; }],
    [6, () => { press("alt-r"); return "alt-r"; }],
    [5, () => { press("alt-a"); return "alt-a"; }],
    [3, () => { press("alt-z"); return "alt-z"; }],
    [0.5, () => { const ks = pickOf(["enter", "escape", "ctrl-o", "alt-enter", "ctrl-e"]); press(ks); return ks; }],
    [() => M.ask ? 30 : 0, () => { const ks = pickOf(["enter", "escape"]); press(ks); return ks; }],
    [10, async () => { await deliver(false); return "some lines come"; }],
    [7, async () => { await deliver(true); return "the rest come"; }],
    [12, () => `click ${clickButton()}`],
    [3, () => {
      const which = on() && rnd() < 0.5 ? "replace" : "query", v = which === "replace" ? M.st.rep : M.st[field()], c = Math.floor(rnd() * (v.length + 2));
      M[which === "replace" ? "rat" : "at"] = Math.min(c, v.length); M.focus = which; M.ask = null; M.askRows = null;
      withId(T(), which === "replace" ? "search-rfield" : "search-field").handlers["on_mouse_down:left"]({ local_position: { x: c * 12 * 1.25 * 0.6 } }, cx);
      return `click the ${which} field at ${c}`;
    }],
    [() => M.st[field()] ? 1 : 0, () => {
      M.ask = null; M.askRows = null; M.st[field()] = ""; M.at = 0; M.focus = "query"; searched();
      click(T(), "search-clear"); return "click the query's \u2715";
    }],
    [() => !M.help && M.shown?.sent ? 4 : 0, () => {
      const i = Math.floor(rnd() * M.shown.sent), how = pickOf(["click", "click", "cmd-click", "pick box", "double-click"]);
      M.ask = null; M.askRows = null;
      if (how === "pick box") { click(T(), `search-pick-${i}`); return `pick box ${i}`; }
      if (how === "double-click") M.closing = true;
      withId(T(), `search-row-${i}`).handlers.on_click({ click_count: how === "double-click" ? 2 : 1, modifiers: { platform: how === "cmd-click" } }, cx);
      return `${how} row ${i}`;
    }],
    [() => M.help ? 4 : 0, () => {
      const a = pickOf([...new Set(S.KEYS.map(k => k[1]))].filter(x => !LEAVE.has(x) || rnd() < 0.2));
      if (a === "keys") M.help = false; else doAct(a);
      click(T(), `search-key-${a}`); return `the key list's ${a}`;
    }],
    // A replace from start to end, one step at a time (each checked): replace on (the name filter
    // and whole words mostly off, so it finds something), a query and new text typed, its lines
    // in, Alt-R or Alt-A (yes or no), sometimes an undo after.
    [9, () => {
      const key = ks => () => { press(ks); return ks; };
      const clear = () => [key("end"), key("cmd-backspace")];
      const typed = s => [...s].map(ch => () => { press(ch, ch); return `type ${ch}`; });
      // (Steps decided when their turn comes: the state may have changed by then.)
      const lazy = (cond, steps) => () => { if (cond()) queue.unshift(...steps()); return null; };
      queue.push(
        lazy(() => !on(), () => [key("ctrl-r")]),
        lazy(() => M.st.fq && rnd() < 0.7, () => [key("ctrl-f"), ...clear(), key("ctrl-f")]),
        lazy(() => M.st.word && rnd() < 0.7, () => [key("alt-b")]),
        key("alt-up"),
        lazy(() => !M.st.q || rnd() < 0.5, () => [...clear(), ...typed(pickOf(["a", "b", "x", "A", "ab", "ba", "aB", "xx", "\u00e9", "bab", "no"]))]),
        key("alt-down"),
        lazy(() => rnd() < 0.6, () => [...clear(), ...typed(Array.from({ length: Math.floor(rnd() * 4) }, () => pickOf(ALPHA)).join(""))]),
        async () => { await deliver(true); return "the rest come"; },
        () => { const ks = pickOf(["alt-r", "alt-r", "alt-a"]); press(ks); return ks; },
        lazy(() => Boolean(M.ask), () => [key(rnd() < 0.8 ? "enter" : "escape")]),
        lazy(() => rnd() < 0.35, () => [async () => { await deliver(true); return "the rest come"; }, key("alt-z")]));
      return null;
    }],
  ];
  const queue = [];
  const step = async () => {
    for (;;) {
      let name;
      if (queue.length) name = await queue.shift()();
      else {
        const ws = STEP_LIST.map(([w]) => typeof w === "function" ? w() : w), total = ws.reduce((k, w) => k + w, 0);
        let x = rnd() * total, i = 0;
        while (x >= ws[i]) x -= ws[i++];
        name = await STEP_LIST[i][1]();
      }
      if (name === null) continue;
      await quick();
      return name;
    }
  };
  // The view a row shows (what viewRuns makes of its parts: the lead's blanks out, tabs to 4).
  const viewOf = (segs, cut) => {
    const out = [];
    let lead = true, col = 0, n = 0;
    for (const [mark, text] of segs) {
      let s = "";
      for (const ch of text) {
        if (lead && (ch === " " || ch === "\t")) continue;
        lead = false;
        if (n >= cut) break;
        if (ch === "\t") { const w = 4 - (col % 4); s += " ".repeat(w); col += w; n += w; } else { s += ch; col += 1; n += 1; }
      }
      if (!s) continue;
      if (out.at(-1)?.[0] === mark) out.at(-1)[1] += s; else out.push([mark, s]);
    }
    return out;
  };
  const markOf = n => {
    const c = op(n, "text_color")?.[0], struck = Boolean(op(n, "line_through"));
    assert.equal(struck, c === RED, "struck out only where it's red");
    return c === RED ? "old" : c === GRN ? "new" : c === AMB ? "hit" : "";
  };
  const drawnRuns = row => {
    const runs2 = [...row.kids[0].kids.slice(2), ...row.kids.slice(1).flatMap(k => k.kids.slice(1))], out = [];
    for (const n of runs2) {
      const mark = markOf(n), s = n.kids[0];
      if (out.at(-1)?.[0] === mark) out.at(-1)[1] += s; else out.push([mark, s]);
    }
    return out;
  };
  const check = async label => {
    T(); await quick();
    const v = V(), t = T(), st = M.st, isOn = on(), nr = runs.at(-1), say = `${label}: `;
    assert.deepEqual({ ...v.st }, { ...st }, say + "the options");
    assert.deepEqual([v.replaceOn(), v.focus, v.at, v.rat, Boolean(v.help), v.ask?.text ?? null, v.note?.text ?? null, v.busy],
      [isOn, M.focus, M.at, M.rat, M.help, M.ask, M.note, null], say + "replace, the field that types, the key list, the question, the note");
    assert.deepEqual({ ...v.look }, M.look, say + "the look");
    // The newest run: the options as they are now.
    const json = st.replacing && st.mode === "content" && st.q !== "";
    assert.deepEqual([nr.args[2], nr.args[3], nr.args[4], nr.args[5], nr.args[6], nr.args[7], nr.args[8], nr.args[11], nr.args[12], nr.args[13],
      nr.args[14], nr.args[15], nr.cwd], [st.mode, st.q, st.fq, st.hidden ? "1" : "", st.invert ? "1" : "", st.pcre2 ? "pcre2" : "default",
      st.unique ? "1" : "", st.case ? "1" : "", st.word ? "1" : "", st.literal ? "1" : "", json ? "1" : "", json ? st.rep : "",
      st.scope === "repo" && p.repo ? p.repo : p.folder], say + "the newest run");
    // The rows: the lines that came, in order.
    assert.deepEqual(v.rows.map(r => `${r.file}:${r.line ?? ""}`), M.shown ? M.shown.keys.slice(0, M.shown.sent) : [], say + "the rows");
    // The window as drawn.
    assert.equal(Boolean(withId(t, "search-replace-row")), isOn, say + "the replace row");
    assert.equal(textOf(withId(t, "search-head"))[0], isOn ? "SEARCH & REPLACE" : "SEARCH", say + "the head");
    assert.equal(op(withId(t, "search-query"), "border_color")[0], M.focus === "query" || !isOn ? AMB : colors.input, say + "the query's border");
    if (isOn) assert.equal(op(withId(t, "search-replace"), "border_color")[0], M.focus === "replace" ? AMB : colors.input, say + "the new text's border");
    for (const k of ["case", "word", "literal", "pcre2", "invert", "hidden", "unique"])
      assert.equal(op(withId(t, `search-${k}`), "border_color")[0], st[k] ? AMB : colors.input, say + k);
    for (const k of ["invert", "unique"]) assert.equal(Boolean(op(withId(t, `search-${k}`), "cursor_pointer")), !isOn, say + k + " works");
    assert.equal(textOf(withId(t, "search-ask")).join("") || null, M.ask, say + "the question");
    assert.equal(textOf(withId(t, "search-note")).join("") || null, M.note, say + "the note row");
    const swap = isOn && Boolean(M.shown?.json), dots = nr.ended && M.shown === nr ? "" : " \u2026";
    let count;
    if (swap) {
      const got = M.shown.keys.slice(0, M.shown.sent).map(k => M.shown.data.get(k)), m = got.reduce((k, d) => k + d.ms.length, 0);
      count = `${pl(m, "match", "matches")} in ${pl(new Set(got.map(d => d.file)).size, "file")}${dots}`;
    } else {
      const n = M.shown ? M.shown.sent : 0, meta = M.shown ? M.shown.meta : !st.q ? 0 : st.invert ? 2 : 3;
      count = `${pl(n, meta === 0 ? "file" : "line")}${dots}`;
    }
    assert.equal(textOf(withId(t, "search-count")).join(""), count, say + "the count");
    for (const x of [...textOf(t), ...flatten(t).flatMap(n => n.ops.filter(o => o[0] === "tooltip").map(o => o[1]))])
      assert(!/[\u2325\u21e5\u21e7\u23ce\u2318\u232b]|\^[a-z]/.test(x), `${say}in words: ${x}`);
    if (!M.help) {
      // Each row: its matches lit; with replace on, struck out with the new text after it (unless it stays the same).
      const cols = v.listCols();
      v.rows.forEach((r, i) => {
        const row = withId(t, `search-row-${i}`), k = M.shown.keys[i], d = M.shown.data.get(k), loc = r.kind === "file" ? "" : r.kind === "line" ? `:${r.line}` : `:${r.line}:${r.col}`;
        const cut = M.look.listWrap ? Infinity : Math.max(4, cols - Array.from(r.file + loc).length - 2) + 8;
        const segs = [];
        if (d) {
          // (A plain row's text goes through the color reader, which drops a CR.)
          const body = M.shown.json ? d.raw.replace(/\r?\n$/, "") : d.body.replace(/\r/g, "");
          let last = 0;
          for (const m of d.ms) {
            segs.push(["", body.slice(last, m.i)]);
            const now = nowOf(m.m, d.rep, st.keep);
            if (!swap || !M.shown.json || now === m.m) segs.push(["hit", m.m]); else segs.push(["old", m.m], ["new", now]);
            last = m.i + m.m.length;
          }
          segs.push(["", body.slice(last)]);
        }
        assert.deepEqual(drawnRuns(row), viewOf(segs, cut), `${say}row ${i} (${k})`);
      });
      // The preview: the file under the cursor as it is now; with replace on, each line that
      // changes twice (struck out, then as it will be).
      const here = v.rows.findIndex((_, i) => op(withId(t, `search-row-${i}`), "bg")?.[0] === AMB + "1f");
      assert.equal(here, v.rows.length ? v.cursor : -1, say + "the cursor's row lit");
      if (M.look.preview && here >= 0) {
        const r = v.rows[here], text = M.files[`${M.shown.cwd}/${r.file}`], ls = linesOf(text ?? "").map(l => l.replace(/\n$/, "").replace(/\r/g, ""));
        const shownLines = flatten(withId(t, "search-pv")).map(idOf).filter(id => /^search-pv-\d+-0$/.test(id ?? ""));
        if (text === "") assert(textOf(withId(t, "search-pv")).includes("(empty)"), say + "an empty file");
        else assert(shownLines.length, say + "the preview shows its lines");
        const lineText = id => { const n = withId(t, id), parts = textOf(n); return M.look.numbers ? parts.slice(1).join("") : parts.join(""); };
        const tabs = s => { let o = "", c = 0; for (const ch of s) { if (ch === "\t") { const w = 4 - (c % 4); o += " ".repeat(w); c += w; } else { o += ch; c += 1; } } return o; };
        for (const id of shownLines) {
          const n = Number(id.split("-")[2]), d = M.shown.json ? M.shown.data.get(`${r.file}:${n}`) : null;
          const listed = d && M.shown.keys.slice(0, M.shown.sent).includes(`${r.file}:${n}`);
          assert.equal(lineText(id), tabs(ls[n - 1]), `${say}preview line ${n}`);
          const changing = Boolean(swap && listed && d.ms.some(m => nowOf(m.m, d.rep, st.keep) !== m.m));
          assert.equal(Boolean(withId(t, `search-pv-${n}-new-0`)), changing, `${say}preview line ${n} twice`);
          if (changing) assert.equal(lineText(`search-pv-${n}-new-0`), tabs(newRaw(d, st.keep).replace(/\n$/, "").replace(/\r/g, "")), `${say}preview line ${n} as it will be`);
        }
      }
    }
    assert(!flatten(t).some(n => /^search-pv-\d+-new-/.test(idOf(n) ?? "")) || swap, say + "no new lines without a replace");
    // The files: changed only by a replace or an undo, as the model says.
    for (const f of new Set([...Object.keys(M.files), ...Object.keys(host.files).filter(f => f.startsWith(ROOT + "/"))]))
      assert.equal(host.files[f], M.files[f], `${say}${f}`);
    assert.equal(host.closed.includes(p.overlay), Boolean(M.closing), say + "closed or not");
  };
  let steps = 0, windows = 0, replaced = 0, undone = 0, asked = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    rnd = prng(seed * 7919);
    queue.length = 0;
    host.files = Object.fromEntries(Object.entries(START).map(([f, text]) => [`${ROOT}/${f}`, text]));
    host.shared.delete(S.SEARCH_LAST);
    M = { st: { q: "", fq: "", mode: "content", hidden: false, invert: false, pcre2: false, unique: false, scope: "repo", case: false,
      word: false, literal: false, rep: "", keep: false, replacing: false },
    look: { preview: true, wrap: false, numbers: true, copy: false, split: S.SPLIT, listWrap: false }, files: { ...host.files } };
    await open(rnd() < 0.6); windows += 1;
    const log = [];
    try {
      await check(`seed ${seed}, opened`);
      for (let s = 1; s <= STEPS; s++) {
        M.closing = false;
        const before = JSON.stringify(M.files), asks = M.ask;
        const name = await step();
        log.push(name);
        await check(`seed ${seed}, step ${s} (${name})`);
        steps += 1;
        if (JSON.stringify(M.files) !== before) { if (/z$|undo/.test(name)) undone += 1; else replaced += 1; }
        if (M.ask && !asks) asked += 1;
        if (M.closing) {
          // Herdr closes the dialog; the space's next window opens to search.
          await V().close();
          const saved = host.shared.get(S.SEARCH_LAST), { replacing: _, ...keep } = M.st;
          assert.deepEqual([saved.spaces.s9, saved.look], [keep, M.look], `seed ${seed}, step ${s}: kept for the next window`);
          await open(rnd() < 0.6); windows += 1;
          await check(`seed ${seed}, step ${s}: the next window`);
        }
      }
    } catch (e) {
      e.message += `\n  (seed ${seed}; steps: ${log.join(", ")})`;
      throw e;
    }
    await V().close();
  }
  assert(replaced > SEEDS && undone > SEEDS / 2 && asked > SEEDS / 2 && windows > SEEDS, `enough of each: ${replaced} replaces, ${undone} undos, ${asked} questions, ${windows} windows`);
  host.files = filesBefore;
  host.execHook = null;
  console.log(`PASS: the search window at random (${SEEDS} seeds, ${steps} steps, ${windows} windows; ${replaced} replaces, ${undone} undos, ${asked} questions): after every step it agrees with a model of what was done: replace on or off (row, head, count, list, preview, the run's flags), the field that types, each option, the note and question; files change only by a replace or undo, as the rows shown say; a closed window's next one opens to search`);
}

// ---- LANG: the space's repo by language, under GIT (space level) ---------------------------
{
  const lg = await import(await load("mods/ram/langs.js"));
  // A file's language: by extension, by name, or its key when the table doesn't know it.
  assert.deepEqual(["src/a.rs", "x/Makefile", "app.TSX", ".zshrc", "notes.md", "a.weird", "LICENSE", "a.min.js"].map(p => lg.langOf(p).key),
    ["Rust", "Makefile", "TSX", "Shell", "Markdown", ".weird", "(no extension)", "JavaScript"]);
  // git ls-tree -r -l -z: blobs with sizes; symlinks, submodules and vendored files are left out.
  const tree = ["100644 blob aaa     1200\tsrc/main.rs", "100644 blob bbb      300\tsrc/lib.rs", "100755 blob ccc       90\tbuild.sh",
    "100644 blob ddd      400\tREADME.md", "100644 blob eee      100\t.github/ci.yml", "100644 blob fff       50\tdata.weird",
    "120000 blob ggg       11\tlink.rs", "160000 commit hhh       -\tsub", "100644 blob iii     9000\tCargo.lock",
    "100644 blob jjj     5000\tnode_modules/x/i.js", "100644 blob kkk      700\tweb/app.min.js", "100644 blob lll       60\tweb/app.ts", ""].join("\0");
  const files = lg.parseTree(tree);
  assert.deepEqual(files.map(f => [f.path, f.size]), [["src/main.rs", 1200], ["src/lib.rs", 300], ["build.sh", 90], ["README.md", 400],
    [".github/ci.yml", 100], ["data.weird", 50], ["web/app.ts", 60]], "no symlink, submodule, lock file, node_modules or .min.js");
  // By default programming and markup count, biggest first, shares of the bytes counted.
  let list = lg.summarize(files);
  assert.deepEqual(list.map(l => [l.name, l.bytes, l.count]), [["Rust", 1500, 2], ["Shell", 90, 1], ["TypeScript", 60, 1]]);
  assert.equal(Math.round(list.reduce((n, l) => n + l.share, 0) * 1e9), 1e9, "the shares add up to all of it");
  assert.deepEqual(list.map(l => lg.shareText(l.share)), ["90.9%", "5.5%", "3.6%"]);
  assert.deepEqual(list[0].files.map(f => f.path), ["src/main.rs", "src/lib.rs"], "a language's files, biggest first");
  // Included: data, prose and unknown types count too.
  list = lg.summarize(files, ["Markdown", "YAML", ".weird"]);
  assert.deepEqual(list.map(l => l.name), ["Rust", "Markdown", "YAML", "Shell", "TypeScript", ".weird"]);
  assert.deepEqual(lg.others(files, ["YAML"]).map(o => [o.key, o.count, o.on, o.exts.join(" ")]),
    [["Markdown", 1, false, ".md .markdown"], ["YAML", 1, true, ".yml .yaml"], [".weird", 1, false, ""]], "the picker: what doesn't count by default");
  assert.deepEqual([lg.shareText(0.0001), lg.shareText(1), lg.sizeText(900), lg.sizeText(2048), lg.sizeText(3 * 1048576)],
    ["<0.1%", "100.0%", "900 B", "2.0 KB", "3.0 MB"]);
  assert.deepEqual([lg.visible("#292929"), lg.visible("#dea584")], ["#898989", "#dea584"], "the darkest colors are lifted to show on black");
  // The side column reads the repo on its 250 ms tick: git ls-tree at the repo's top, on its machine.
  host.shared.set("ram.zoom", "space"); host.shared.delete("ram.lang.include");
  spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
  const lside = view({ role: "side" });
  lside.size = { width: 340, height: 1100 };
  lside.gitInfo.git[JSON.stringify([null, "/repo/api"])] = side.gitInfo.git[JSON.stringify([null, "/repo/api"])];
  let lt = R(lside, { role: "side" });
  assert.deepEqual(textOf(withId(lt, "ram-lang-head")), ["LANG", "counting\u2026", "ext"], "under GIT, before the first read");
  host.execs = []; host.lsTree = tree;
  const ticks = host.timers.filter(tm => tm.ms === 250);
  const apiGit = lside.gitInfo.git[JSON.stringify([null, "/repo/api"])];
  ticks.at(-1).fn(cx); await settle();
  // (That tick also asked git again, which this fixture can't answer for /repo/api.)
  lside.gitInfo.git[JSON.stringify([null, "/repo/api"])] = apiGit;
  const reads = host.execs.filter(e => e.args.includes("ls-tree"));
  assert.deepEqual(reads.map(e => [e.args.slice(-6), e.opts]), [[["ls-tree", "-r", "-l", "-z", "--full-tree", "HEAD"], { cwd: "/repo/api", on: null }]]);
  ticks.at(-1).fn(cx); await settle();
  assert.equal(host.execs.filter(e => e.args.includes("ls-tree")).length, 1, "not again within the minute");
  lt = R(lside, { role: "side" });
  const order = flatten(lt).map(idOf).filter(id => ["ram-git", "ram-lang", "ram-settings"].includes(id));
  assert.deepEqual(order, ["ram-git", "ram-lang", "ram-settings"], "LANG sits between GIT and the keys");
  assert.deepEqual(textOf(withId(lt, "ram-lang-head")), ["LANG", "3 languages", "ext"]);
  assert.equal(withId(lt, "ram-lang-bar").kids.length, 3, "a bar segment per language");
  assert.deepEqual(textOf(withId(lt, "ram-lang-0")), ["Rust", "90.9%", "2 files"]);
  assert(withId(lt, "ram-lang-2") && !withId(lt, "ram-lang-more"), "three languages: all three, no +n more");
  // More than three: the biggest three, then +n more.
  host.shared.set("ram.lang.include", ["Markdown", "YAML", ".weird"]);
  lt = R(lside, { role: "side" });
  assert(withId(lt, "ram-lang-2") && !withId(lt, "ram-lang-3"));
  assert.deepEqual(textOf(withId(lt, "ram-lang-more")), ["+3 more"]);
  assert.deepEqual(["ram-lang-head", "ram-lang-ext", "ram-lang-0", "ram-lang-more"].map(id => tip(withId(lt, id))),
    ["LANG: herdr's languages, by size \u00b7 Click: every one", "ext: what else counts (YAML, Markdown and others) \u00b7 Click: pick them",
      "Rust: 68.2%, 2 files \u00b7 Click: its files", "+3 more languages \u00b7 Click: every one"]);
  // Clicks: a language opens its files, the header and +n more all of them, ext the picker.
  host.overlays = [];
  const want = (mode, lang = null) => ({ mod: "ram", kind: "dialog", width: 500, height: 420,
    props: { role: "lang", space: "s0", top: "/repo/api", machine: null, repo: "herdr", mode, lang } });
  click(lt, "ram-lang-1"); click(lt, "ram-lang-head"); click(lt, "ram-lang-more"); click(lt, "ram-lang-ext");
  assert.deepEqual(host.overlays, [want("files", "Markdown"), want("list"), want("list"), want("ext")]);
  // A short column: LANG's rows give way, then LANG, so the stack and heap keep room.
  const heightWith = h => { lside.size = { width: 340, height: h }; const tr = R(lside, { role: "side" });
    return { rows: flatten(tr).filter(n => /^ram-lang-\d$/.test(idOf(n) ?? "")).length, lang: Boolean(withId(tr, "ram-lang")), tr }; };
  const tall = heightWith(1100), mid = heightWith(560 + SWITCH), short = heightWith(470 + SWITCH);
  assert.deepEqual([tall.rows, tall.lang], [3, true]);
  assert(mid.lang && mid.rows < 3, `a shorter column has fewer language rows (${mid.rows})`);
  assert.deepEqual([short.rows, short.lang], [0, false], "a short one has no LANG");
  for (const { tr } of [tall, mid, short]) assert(withId(tr, "stack-s0") && withId(tr, "ram-git") && withId(tr, "ram-settings"));
  lside.size = { width: 340, height: 1100 };
  // Only the space level, and only with a repo.
  host.shared.set("ram.zoom", "meta");
  assert(!withId(R(lside, { role: "side" }), "ram-lang"), "not in meta");
  host.shared.set("ram.zoom", "space");
  spaces[0].tabs.push({ id: "tabHK2", name: "hunk diff", named: true, index: 3, active: false, settled: false, status: null });
  panes.push({ pane: "pHK2", terminal: "tHK2", tab: "tabHK2", title: "hunk", status: null, focused: true, program: { name: "hunk" } });
  raw.push({ address: "tHK2", state: "live", created_ms: 9800, labels: { "ram.hunk": "diff" } });
  spaces[0].tabs.forEach(t => t.active = t.id === "tabHK2");
  assert.equal(level(), "space", "a review shows in the space level (there's no hunk level)");
  assert(withId(R(lside, { role: "side" }), "ram-git") && withId(R(lside, { role: "side" }), "ram-lang"), "GIT and LANG stay");
  spaces[0].tabs.pop(); panes.pop(); raw.pop();
  spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
  spaces[0].folder = "/home/tester/notes"; lside.gitInfo.git[JSON.stringify([null, "/home/tester/notes"])] = null;
  const keepGit = lside.gitInfo.git[JSON.stringify([null, "/repo/api"])];
  delete lside.gitInfo.git[JSON.stringify([null, "/repo/api"])];
  assert(!withId(R(lside, { role: "side" }), "ram-lang"), "not a repo: no LANG");
  spaces[0].folder = "/repo/api"; lside.gitInfo.git[JSON.stringify([null, "/repo/api"])] = keepGit;
  // The dialog (role "lang"): every language, a language's files, the picker. It reads the repo itself.
  host.shared.delete("ram.lang.include");
  const dprops = mode => ({ role: "lang", space: "s0", top: "/repo/api", machine: null, repo: "herdr", mode, lang: null, overlay: "oL" });
  let dv = view(dprops("list")); await settle();
  let dt = R(dv, dprops("list"));
  assert.deepEqual(textOf(withId(dt, "lang-row-0")), ["Rust", "90.9%", "2 files"]);
  assert.deepEqual(textOf(withId(dt, "ram-dialog-hint")), ["\u2191\u2193", "choose", "Enter", "its files", "Esc", "close"], "its keys on its hint line");
  assert.equal(tip(withId(dt, "lang-row-0")), "Rust: 90.9%, 2 files \u00b7 Click: its files");
  assert.equal(withId(dt, "lang-view-bar").kids.length, 3);
  host.props = dprops("list");
  click(dt, "lang-row-0");
  dt = R(dv, dprops("list"));
  assert.deepEqual(textOf(withId(dt, "lang-file-0")), ["src/main.rs", "1.2 KB"], "Rust's files, biggest first");
  assert.deepEqual(textOf(withId(dt, "ram-dialog-hint")), ["\u2191\u2193", "choose", "Enter", "open in $EDITOR", "\u2190", "all languages", "Esc", "close"]);
  assert.equal(tip(withId(dt, "lang-file-0")), "src/main.rs: 1.2 KB \u00b7 Click: open it in $EDITOR, in a new tab");
  assert.equal(tip(withId(dt, "lang-back")), "All languages \u00b7 Click: back to the list  \u2190");
  host.calls = []; host.closed = [];
  click(dt, "lang-file-1");
  assert.deepEqual(host.calls, [{ name: "tab.new", args: { space: "s0", folder: "/repo/api", name: "lib.rs",
    argv: ["exec", "sh", "-c", 'exec "${EDITOR:-vi}" "$1"', "sh", "src/lib.rs"] } }], "a file opens in $EDITOR in a new tab");
  assert.deepEqual(host.closed, ["oL"], "and the dialog closes");
  click(dt, "lang-back");
  assert(withId(R(dv, dprops("list")), "lang-row-0"), "← all: the list again");
  // The picker: a click includes a type in every repo's LANG; again leaves it out.
  dv = view(dprops("ext")); await settle();
  dt = R(dv, dprops("ext"));
  assert.deepEqual(textOf(withId(dt, "lang-ext-0")).slice(1), ["Markdown", ".md .markdown", "1 file", "400 B"]);
  click(dt, "lang-ext-1");
  assert.deepEqual(host.shared.get("ram.lang.include"), ["YAML"]);
  click(R(dv, dprops("ext")), "lang-ext-0");
  assert.deepEqual(host.shared.get("ram.lang.include"), ["Markdown", "YAML"]);
  assert.deepEqual(textOf(withId(R(dv, dprops("ext")), "lang-ext-0"))[0], "\u2713", "ticked");
  assert.equal(tip(withId(R(dv, dprops("ext")), "lang-ext-0")), "Markdown counts \u00b7 Click: leave it out");
  assert.deepEqual(textOf(withId(R(dv, dprops("ext")), "ram-dialog-hint")), ["\u2191\u2193", "choose", "Enter", "count it or not", "Esc", "close"]);
  click(R(dv, dprops("ext")), "lang-ext-0");
  assert.deepEqual(host.shared.get("ram.lang.include"), ["YAML"], "again: left out");
  assert.deepEqual(textOf(withId(R(lside, { role: "side" }), "ram-lang-head")).slice(0, 2), ["LANG", "4 languages"], "the column counts it");
  host.shared.delete("ram.lang.include"); host.lsTree = null; host.props = {};
}
console.log("PASS: LANG (space level, under GIT): the repo's committed files by language, GitHub's way (bytes, programming and markup; vendored out); a bar, the top three and +n more; a language's files open in $EDITOR; ext picks what else counts");
// The space's repo is the one it's named after: its first terminal's folder's (the
// first tab with a terminal in a folder), and only that one. Another tab in another
// repo doesn't stand in for it, even while that tab shows.
const { Git } = await import(gitURL);
const gi = new Git(), K = d => JSON.stringify([null, d]);
const homeSpace = { id: "x", name: "~", machine: null, folder: "/home/tester", tabs: [{ id: "a", active: false }, { id: "b", active: true }] };
const homePanes = [{ tab: "a", cwd: "/home/tester", focused: false }, { tab: "b", cwd: "/repo/other", focused: true }];
const other = { name: "other", branch: "mainline", ahead: 1, behind: 0, dirty: 1, upstream: false, top: "/repo/other",
  repo: JSON.stringify([null, "/repo/other/.git"]), files: [] };
assert.equal(gi.info(homeSpace, homePanes), undefined, "nothing looked at yet");
gi.git[K("/repo/other")] = other;
assert.equal(gi.info(homeSpace, homePanes), undefined, "its first terminal's folder isn't looked at yet: the other tab's repo doesn't count");
gi.git[K("/home/tester")] = null;
assert.equal(gi.info(homeSpace, homePanes), null, "~ isn't a repo: the space has none, though the tab that shows is in one");
assert.deepEqual([gi.summary(homeSpace, homePanes).repo, gi.summary(homeSpace, homePanes).tip], [null, "Not a git repo"]);
assert.deepEqual(gi.folders(homeSpace, homePanes), ["/home/tester", "/repo/other"], "its folders: its first terminal's first");
const { place } = await import(gitURL);
assert.equal(place(homeSpace, homePanes), "/home/tester");
assert.equal(place({ ...homeSpace, tabs: [] }, homePanes), "/home/tester", "no terminal in a folder: where it was made");
// The first tab's terminal in the repo: that repo is the space's.
const repoSpace = { ...homeSpace, tabs: [homeSpace.tabs[1], homeSpace.tabs[0]] };
assert.equal(gi.info(repoSpace, homePanes)?.name, "other");
const sum = gi.summary(repoSpace, homePanes);
assert.equal(sum.head.text, "other \u00b7 mainline");
assert.deepEqual(sum.marks.map(m => m.short), ["\u21911", "\u00b11", "\u2302"], "↑ to push, ± uncommitted, ⌂ no remote");
assert.equal(sum.tip, "other \u00b7 mainline: 1 commit to push, 1 uncommitted file, no remote", "the same in words, one line");
// A third repo in another tab adds nothing to its marks (the main stick lists it).
gi.git[K("/repo/third")] = { ...other, name: "third", top: "/repo/third", ahead: 0, behind: 2, dirty: 0, repo: JSON.stringify([null, "/repo/third/.git"]) };
const both = [...homePanes, { tab: "a", cwd: "/repo/third", focused: false }];
assert.deepEqual(gi.summary(repoSpace, both).marks.map(m => m.short), ["\u21911", "\u00b11", "\u2302"], "only the space's own repo");
assert.deepEqual(gi.repos(repoSpace, both).map(r => r.name), ["other", "third"], "every repo, its own first, for the main stick");
const cleanRepo = { ...other, ahead: 0, behind: 0, dirty: 0, upstream: true, files: [] };
gi.git[K("/repo/other")] = cleanRepo;
assert.deepEqual(gi.summary(repoSpace, homePanes).marks.map(m => [m.short, m.text]), [["\u2713", "clean"]]);
assert.equal(new Git().summary(repoSpace, homePanes).tip, "Checking git\u2026");
gi.git[K("/repo/other")] = other;
gi.git[K("/home/tester")] = { ...other, name: "dots", top: "/home/tester", repo: JSON.stringify([null, "/home/tester/.git"]) };
assert.equal(gi.info(homeSpace, homePanes)?.name, "dots", "~ as a repo: the space's");
console.log("PASS: ^b g opens lazygit like GIT's click, at the repo (a folder that isn't one: GIT's dialog); the space's repo is its first terminal's, and only that one");

// ---- GIT's dialog: a folder that isn't in a repo (role git-init) ------------------------------
{
  const gi2 = await import(await load("mods/ram/gitinit.js"));
  // lazygit's state.yml: its recent repos, in its order (quoted or not), up to the next key.
  assert.deepEqual(gi2.recentRepos("lastupdatecheck: 0\nrecentrepos:\n    - /a\n    - '/b c'\n    - \"/d\"\nstartuppopupversion: 5\n    - /e\n"),
    ["/a", "/b c", "/d"]);
  assert.deepEqual([gi2.recentRepos("recentrepos: []\n"), gi2.recentRepos(""), gi2.recentRepos(undefined)], [[], [], []]);
  const gp = { role: "git-init", space: "s0", name: "api", folder: "/home/tester/notes", machine: null, overlay: "oG" };
  host.files = { "/home/tester/lg/state.yml": "lastupdatecheck: 0\nrecentrepos:\n    - /home/tester/notes\n    - /repo/api\n    - '/repo/gone'\n    - \"/home/tester/dots\"\nstartuppopupversion: 5\n" };
  // (notes has a .git that git won't read: not a repo here, and never offered as one.)
  const realRepos = new Set(["/repo/api", "/home/tester/dots", "/home/tester/notes"]);
  let initAnswer = { code: 0, stdout: "Initialized empty Git repository\n", stderr: "" };
  host.execHook = (command, args) => {
    if (command === "git" && args[0] === "var") return { code: 0, stdout: "main\n", stderr: "" };
    if (command === "lazygit") return { code: 0, stdout: "/home/tester/lg\n", stderr: "" };
    if (command === "sh") return { code: 0, stdout: args.slice(3).filter(d => realRepos.has(d)).join("\n") + "\n", stderr: "" };
    if (command === "git" && args[0] === "init") return initAnswer;
  };
  host.shared.set("layout", "ram");
  host.execs = [];
  let gv = view(gp);
  assert(gv.gitView.branch.focused, "the branch name has the keyboard");
  await settle();
  const GV = () => R(gv, gp);
  let gt2 = GV();
  for (const want of ["GIT", "api \u00b7 ~/notes", "~/notes isn't in a git repository.", "Its first branch: the name typed, else git's default (main)",
    "Create a repo here", "git init, then lazygit", "Open a recent repo \u25b8", "2 of lazygit's, to open instead"])
    assert(textOf(gt2).includes(want), want);
  // Its keys on its hint line; the part under the pointer says what it does there instead.
  assert.deepEqual(textOf(withId(gt2, "ram-dialog-hint")), ["\u2191\u2193", "choose", "Enter", "open", "Esc", "close"]);
  withId(gt2, "git-create").handlers.on_hover(true, cx);
  assert.deepEqual(textOf(withId(GV(), "ram-dialog-hint")), ["git init in ~/notes, then lazygit there \u00b7 Click: do it"]);
  assert(!textOf(R(hintCopy, { role: "hint" })).includes("git init in ~/notes, then lazygit there \u00b7 Click: do it"),
    "a dialog's hint stays in the dialog: not on the hint bar");
  withId(gt2, "git-create").handlers.on_hover(false, cx);
  assert.equal(textOf(withId(GV(), "ram-dialog-hint")).length, 6, "the pointer leaves: its keys again");
  assert.deepEqual(host.execs.map(e => [e.command, e.args[0], e.opts?.on ?? null]), [["git", "var", null], ["lazygit", "--print-config-dir", null], ["sh", "-c", null]],
    "git's default branch, lazygit's list and which of its repos still are, on the space's machine");
  assert.equal(textOf(withId(gt2, "git-create"))[0], "\u25b8", "Create is chosen first");
  const gkey = k => { host.stopped = false; withId(GV(), "git-init").handlers.on_key_down({ key: k }, cx); };
  gkey("down");
  assert.deepEqual([textOf(withId(GV(), "git-recent-open"))[0], host.stopped], ["\u25b8", true], "down: the recent repos");
  gkey("up");
  assert.equal(textOf(withId(GV(), "git-create"))[0], "\u25b8");
  host.stopped = false;
  gkey("enter");
  assert(!host.stopped, "Enter in the name field is its own (submit)");
  // Enter (submit) on Create, no name: git init with git's default, in that folder; then
  // every copy looks there again, and RAM's strip opens lazygit there.
  host.execs = []; host.closed = [];
  gv.gitView.branch.handlers.submit({}, cx); await settle();
  assert.deepEqual(host.execs.map(e => [e.args, e.opts]), [[["init"], { cwd: "/home/tester/notes", on: null }]]);
  assert.deepEqual([host.shared.get("ram.git.again")?.folder, host.shared.get("ram.git.again")?.on], ["/home/tester/notes", null]);
  const req = host.shared.get("ram.tool.open");
  assert.deepEqual([req.kind, req.space, req.folder], ["lazygit", "s0", "/home/tester/notes"], "RAM's strip opens it, by its own rules");
  assert.deepEqual(host.closed, ["oG"], "and the dialog closes");
  // A name: that first branch.
  gv = view(gp); await settle();
  gv.gitView.branch.set_value("trunk");
  host.execs = [];
  gv.gitView.branch.handlers.submit({}, cx); await settle();
  assert.deepEqual(host.execs.at(-1).args, ["init", "--initial-branch=trunk"]);
  // git says no: its error shows, the dialog stays.
  initAnswer = { code: 128, stdout: "", stderr: "hint: something\nfatal: invalid initial branch name: 'a b'\n" };
  gv = view(gp); await settle();
  gv.gitView.branch.set_value("a b");
  host.closed = [];
  click(R(gv, gp), "git-create"); await settle();
  gt2 = R(gv, gp);
  assert.deepEqual([textOf(withId(gt2, "git-error")), host.closed, textOf(withId(gt2, "git-create"))[1]],
    [["fatal: invalid initial branch name: 'a b'"], [], "Create a repo here"], "the error, the dialog, and Create again");
  initAnswer = { code: 0, stdout: "", stderr: "" };
  // Open a recent repo: lazygit's list (but this folder and what isn't a repo any more).
  gv = view(gp); await settle();
  gkey("down");
  gv.gitView.branch.handlers.submit({}, cx);
  gt2 = GV();
  assert.equal(gv.gitView.mode, "recent");
  assert(gv.gitView.handle.is_focused(), "the list has the keyboard (not the name field)");
  assert.deepEqual([textOf(withId(gt2, "git-recent-0"))[1], textOf(withId(gt2, "git-recent-1"))[1], withId(gt2, "git-recent-2")], ["/repo/api", "~/dots", undefined]);
  assert.equal(textOf(withId(gt2, "git-recent-0"))[0], "\u25b8");
  gkey("down"); gkey("down");
  assert.equal(textOf(withId(GV(), "git-recent-1"))[0], "\u25b8", "down stops at the last");
  gkey("left");
  assert.deepEqual([gv.gitView.mode, gv.gitView.choice, gv.gitView.branch.focused], ["main", 1, true], "\u2190: back, on that row");
  gkey("enter");
  assert.equal(gv.gitView.mode, "main", "(Enter is the name field's)");
  gv.gitView.branch.handlers.submit({}, cx);
  gkey("down");
  host.closed = [];
  gkey("enter");
  assert.equal(host.shared.get("ram.tool.open").folder, "/home/tester/dots", "Enter: lazygit in that repo");
  assert.deepEqual(host.closed, ["oG"]);
  // Clicks do the same; outside RAM, a tab of its own (labelled as the key bar's).
  host.shared.set("layout", "traveler");
  gv = view(gp); await settle();
  click(R(gv, gp), "git-recent-open");
  host.calls = [];
  click(R(gv, gp), "git-recent-0");
  assert.deepEqual(host.calls, [{ name: "tab.new", args: { space: "s0", name: "lazygit api", folder: "/repo/api",
    argv: ["exec", "sh", "-c", 'hc label "$HC_TERMINAL_ID" "ram.lazygit=$PWD" >/dev/null 2>&1; exec lazygit'] } }]);
  gv = view(gp); await settle();
  host.calls = [];
  click(R(gv, gp), "git-create"); await settle();
  assert.deepEqual([host.calls.at(-1)?.args?.name, host.calls.at(-1)?.args?.folder], ["lazygit notes", "/home/tester/notes"]);
  assert.deepEqual(gi2.LAZY_ARGV, ["exec", "sh", "-c", 'hc label "$HC_TERMINAL_ID" "ram.lazygit=$PWD" >/dev/null 2>&1; exec lazygit']);
  host.shared.set("layout", "ram");
  // No lazygit (or no recent repos): that row says so and does nothing.
  host.execHook = (command, args) => {
    if (command === "git" && args[0] === "var") return { code: 1, stdout: "", stderr: "" };
    if (command === "lazygit") return { code: 127, stdout: "", stderr: "not found" };
  };
  gv = view(gp); await settle();
  gt2 = R(gv, gp);
  assert(textOf(gt2).includes("lazygit has none") && textOf(gt2).includes("Its first branch: the name typed, else git's default (master)"),
    "an older git: master");
  click(gt2, "git-recent-open");
  assert.equal(gv.gitView.mode, "main", "nothing to open");
  withId(R(gv, gp), "git-init").handlers.on_key_down({ key: "down" }, cx);
  gv.gitView.branch.handlers.submit({}, cx);
  assert.equal(gv.gitView.mode, "main", "nor by Enter");
  host.execHook = null; host.files = {};
  // RAM's strip takes the request once (fresh ones only): lazygit there, labelled with it.
  host.shared.set("ram.zoom", "space");
  const toolReq = { at: Date.now(), kind: "lazygit", space: "s0", folder: "/home/tester/notes" };
  host.shared.set("ram.tool.open", toolReq);
  host.execs = []; host.hcs = [];
  R(map, {}); await settle();
  assert.deepEqual(host.execs.filter(e => e.command === "herdr-app").map(e => e.args.slice(4, 8)), [["--name", "lazygit notes", "--folder", "/home/tester/notes"]]);
  assert.deepEqual(host.hcs.at(-1), ["label", "tNEW", "ram.lazygit=/home/tester/notes"]);
  assert.equal(host.shared.get("ram.tool.open"), null, "taken");
  host.shared.set("ram.tool.open", toolReq);   // (as if its clearing hadn't landed yet)
  host.execs = [];
  R(map, {}); await settle();
  assert.equal(host.execs.filter(e => e.command === "herdr-app").length, 0, "once");
  host.shared.set("ram.tool.open", { at: Date.now() - 60000, kind: "lazygit", space: "s0", folder: "/x" });
  R(map, {}); await settle();
  assert.equal(host.execs.filter(e => e.command === "herdr-app").length, 0, "an old one is left alone");
  host.shared.set("ram.tool.open", null);
  // Every copy's git looks again at the folder made a repo (and the folders under it).
  const { Git: G2, GIT_AGAIN } = await import(gitURL);
  assert.equal(GIT_AGAIN, "ram.git.again");
  const g2 = new G2();
  const gsp = [{ id: "x", name: "notes", machine: null, folder: "/home/tester/notes", tabs: [{ id: "a", active: true }, { id: "b", active: false }] }];
  const gps = [{ pane: "pa", terminal: "ta", tab: "a", cwd: "/home/tester/notes/src", program: { shell: true } },
    { pane: "pb", terminal: "tb", tab: "b", cwd: "/home/tester/other", program: { shell: true } }];
  const first = g2.due(Date.now(), gsp, gps);
  for (const k of first) g2.git[k] = null;
  host.shared.delete("ram.git.again");
  assert.equal(g2.due(Date.now(), gsp, gps).size, 0, "known and not repos: not asked again");
  host.shared.set("ram.git.again", { at: 123, on: null, folder: "/home/tester/notes/" });
  assert.deepEqual([...g2.due(Date.now(), gsp, gps)], [JSON.stringify([null, "/home/tester/notes/src"])], "the folder under it, not the other");
  assert.equal(g2.due(Date.now(), gsp, gps).size, 0, "once");
  host.shared.set("ram.git.again", { at: 124, on: "pc", folder: "/home/tester" });
  assert.equal(g2.due(Date.now(), gsp, gps).size, 0, "another machine's folder isn't this one");
  host.shared.delete("ram.git.again");
  spaces[0].folder = "/repo/api";
}
console.log("PASS: GIT's dialog (a folder that isn't a repo): lazygit's questions as a menu; Create runs git init (the name typed, else git's default) and opens lazygit; Open a recent repo lists lazygit's; RAM's strip opens it; every copy's git looks again");

// ---- Follow: SP to each agent that needs you, then back --------------------------------
// Fixture: t2 (api, &2) and t6 (web, &1) need you; t6 has waited longer. You're on api *1.
const show = (spaceId, tabId) => {
  for (const s of spaces) { s.active = s.id === spaceId; if (s.active) s.tabs.forEach(t => t.active = t.id === tabId); }
  for (const a of agentList) a.focused = a.tab === tabId;
};
const focusCalls = () => host.calls.filter(c => c.name === "agent.focus");
const fmap = view({});
fmap.size = { width: 1600, height: 700 };
// follow is ticked in the settings window (Behavior: SP view, Follow mode, Always
// on) or turned on with ^b f; follow itself runs in the strip's copy.
host.shared.set("ram.settings.top", 11);
const FSET = { role: "settings", at: 11, overlay: "o-fset" };
const fset = view(FSET);
const FW = () => R(fset, FSET);
host.shared.set("ram.zoom", "meta"); host.shared.set("ram.follow", false);
host.calls = [];
let ft = R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "follow off: nothing moves");
click(FW(), "settings-section-1");
assert.deepEqual(textOf(withId(FW(), "settings-follow")), [], "Behavior: follow's box, not ticked");
assert.equal(tip(withId(FW(), "settings-row-follow")), "Follow mode: off \u00b7 Click: turn it on  ^b f", "its hint says its key");
click(FW(), "settings-row-follow");
assert.equal(host.shared.get("ram.follow"), true);
R(fmap, {}); await settle();
assert.deepEqual(focusCalls(), [{ name: "agent.focus", args: { terminal: "t6" } }], "on: the agent that has waited longest");
show("s1", "tab1-0");
host.calls = [];
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "it stays there: nothing new happened");
assert.deepEqual(textOf(withId(FW(), "settings-follow")), [CHECK_ICON], "ticked in the window");
// Another agent starts needing you while the one you're on still does: follow waits.
agentList[3].status = "blocked"; raw[3].status_ms = Date.now();
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "the shown tab's agent needs you too: it waits");
// You answer it: follow moves on, to the one waiting longest (t2, not the newer t4).
agentList[5].status = "working";
R(fmap, {}); await settle();
assert.deepEqual(focusCalls(), [{ name: "agent.focus", args: { terminal: "t2" } }], "answered: on to the next");
show("s0", "tab0-1");
host.calls = [];
// While it waits, picking another tab yourself ends the wait: nothing pulls you back.
agentList[6].status = "blocked"; raw[6].status_ms = Date.now() + 5;
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "on t2 (needs you): t7 waits");
show("s3", "tab3-1");
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "you picked a tab yourself: follow leaves you there");
// In the BP view follow does nothing (the user's ask): t9 asks, and neither the
// screen nor SP moves.
host.shared.set("ram.zoom", "space");
agentList[8].status = "blocked"; raw[8].status_ms = Date.now() + 9;
host.calls = [];
const spThen = host.shared.get("ram.sp");
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0, "in the BP view the screen stays");
assert.deepEqual(host.shared.get("ram.sp"), spThen, "and so does SP");
// Off is off.
host.shared.set("ram.zoom", "meta"); host.shared.set("ram.follow", false);
R(fmap, {}); await settle();
assert.equal(focusCalls().length, 0);
// ^b f: on or off, wherever you are.
host.shared.set("ram.zoom", "space");
await send("follow");
assert.equal(host.shared.get("ram.follow"), true);
assert.equal(host.shared.get("ram.zoom"), "space", "^b f turns it on without changing the view (it acts in the SP view)");
await send("follow");
assert.equal(host.shared.get("ram.follow"), false, "again: off");
assert.equal(keysFile[`mod:${BAR}`].f, `${BAR}.ram.follow`);
// Back to the fixture as it was.
Object.assign(agentList[3], { status: "idle" }); Object.assign(agentList[5], { status: "blocked" });
Object.assign(agentList[6], { status: "idle" }); Object.assign(agentList[8], { status: "idle" });
raw.forEach((r, i) => { if (i < 10) r.status_ms = now - i * 1000; });
// The way back: when you answer the last agent that needed you, follow goes
// straight back to the tab you were on before its first move. A fresh strip
// copy, so nothing above carries over; the clock is moved on by hand (later).
{
  const realNow = Date.now;
  let skew = 0;
  Date.now = () => realNow() + skew;
  const later = ms => { skew += ms; };
  const fb = view({});
  fb.size = { width: 1600, height: 700 };
  const FB = async () => { R(fb, {}); await settle(); };
  const selects = () => host.calls.filter(c => c.name === "space.select" || c.name === "tab.select");
  const back = [{ name: "tab.select", args: { id: "tab3-1" } }];
  const t2 = agentList[1], t6 = agentList[5];
  const ask = (a, i) => { a.status = "blocked"; raw[i].status_ms = Date.now(); };
  const focus = terminal => ({ name: "agent.focus", args: { terminal } });
  host.shared.set("ram.zoom", "meta"); host.shared.set("ram.follow", true);
  // Only t6 (web *1) needs you; you're on docs &2.
  t2.status = "idle";
  show("s3", "tab3-1"); host.calls = [];
  await FB();
  assert.deepEqual(focusCalls(), [focus("t6")]);
  show("s1", "tab1-0"); await FB();
  assert.deepEqual(selects(), [], "it waits for your answer");
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), back, "answered: straight back to docs &2");
  show("s3", "tab3-1"); host.calls = [];
  await FB();
  assert.deepEqual(selects(), [], "only once");
  // It asks again once you're back: shown again at once.
  ask(t6, 5); await FB();
  assert.deepEqual(focusCalls(), [focus("t6")], "asked again: straight to it");
  // It asks again before the move back has shown: not missed.
  show("s1", "tab1-0"); await FB();
  t6.status = "working"; host.calls = []; await FB();
  assert.deepEqual(selects(), back);
  ask(t6, 5); await FB();
  assert.deepEqual(focusCalls(), [], "still on web *1: nothing is decided before the move back shows");
  show("s3", "tab3-1"); await FB();
  assert.deepEqual(focusCalls(), [focus("t6")], "then it's shown again, though it asked before you got back");
  show("s1", "tab1-0"); await FB();
  t6.status = "working"; await FB();
  show("s3", "tab3-1"); await FB(); host.calls = [];
  // Answered before follow's move has shown: back once it shows.
  ask(t6, 5); await FB();
  assert.deepEqual(focusCalls(), [focus("t6")]);
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), [], "not before follow's move shows");
  show("s1", "tab1-0"); await FB();
  assert.deepEqual(selects(), back, "it showed with nothing needing you: straight back");
  show("s3", "tab3-1"); await FB(); host.calls = [];
  // Two agents one after the other: back to where you were before the first.
  ask(t2, 1); raw[1].status_ms -= 5000; ask(t6, 5); await FB();
  assert.deepEqual(focusCalls(), [focus("t2")], "t2 waited longest");
  show("s0", "tab0-1"); await FB();
  t2.status = "idle"; await FB();
  assert.deepEqual(focusCalls().at(-1), focus("t6"), "then t6");
  assert.deepEqual(selects(), [], "not back while t6 needs you");
  show("s1", "tab1-0"); await FB();
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), back, "back to docs &2, not to api &2");
  show("s3", "tab3-1"); await FB(); host.calls = [];
  // Your tab closed meanwhile: you stay on the one you answered in.
  ask(t6, 5); await FB();
  show("s1", "tab1-0"); await FB();
  const docs = spaces[3], gone = docs.tabs.splice(1, 1)[0];
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), [], "docs &2 closed: you stay");
  docs.tabs.splice(1, 0, gone);
  // You picked another tab yourself after follow's move: it leaves you there.
  show("s3", "tab3-1"); await FB(); host.calls = [];
  ask(t6, 5); await FB();
  show("s1", "tab1-0"); await FB();
  show("s0", "tab0-0"); await FB();
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), [], "you moved: no way back");
  // Even when you go back to that agent's tab yourself before you answer.
  show("s3", "tab3-1"); await FB(); host.calls = [];
  ask(t6, 5); await FB();
  show("s1", "tab1-0"); await FB();
  show("s0", "tab0-0"); await FB();
  show("s1", "tab1-0"); await FB();
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), [], "you picked its tab yourself: you stay");
  // follow turned off: no way back either.
  show("s3", "tab3-1"); await FB(); host.calls = [];
  ask(t6, 5); await FB();
  show("s1", "tab1-0"); await FB();
  host.shared.set("ram.follow", false); await FB();
  t6.status = "working"; await FB();
  assert.deepEqual(selects(), [], "follow off: you stay");
  // The move back never shows: 3 s on, follow looks at what needs you again.
  host.shared.set("ram.follow", true);
  show("s3", "tab3-1"); await FB(); host.calls = [];
  ask(t6, 5); await FB();
  show("s1", "tab1-0"); await FB();
  t6.status = "working"; await FB();
  ask(t2, 1); await FB();
  assert.deepEqual(focusCalls(), [focus("t6")], "t2 waits while the move back is out");
  later(3100); await FB();
  assert.deepEqual(focusCalls().at(-1), focus("t2"), "3 s on: t2 is shown");
  // follow turned off while a move back is out (it never shows), then on: it
  // decides at once.
  show("s0", "tab0-1"); await FB();
  t2.status = "idle"; await FB();
  host.shared.set("ram.follow", false); await FB();
  host.shared.set("ram.follow", true); ask(t6, 5); host.calls = []; await FB();
  assert.deepEqual(focusCalls(), [focus("t6")], "off and on again: no move back left over");
  Date.now = realNow;
  Object.assign(t2, { status: "blocked" }); Object.assign(t6, { status: "blocked" });
  raw.forEach((r, i) => { if (i < 10) r.status_ms = now - i * 1000; });
  host.shared.set("ram.follow", false);
}
// In the BP view follow does nothing: SP stays, and so does the screen. Coming into
// the SP view with follow on counts every agent that needs you as new, as turning
// it on does: SP goes straight to the one waiting longest. SP\u25b8 turns red while
// SP's agent needs you.
{
  const fs = view({});
  fs.size = { width: 1600, height: 700 };
  // (A tree can't come out of an async function: the recorder answers "then", so it
  // would pass for a promise. Render, settle, then render again to look.)
  const FS = async () => { R(fs, {}); await settle(); };
  const t2 = agentList[1], t6 = agentList[5];
  const metaButton = () => withId(R(fs, {}), "ram-level-meta");
  const moves = () => host.calls.filter(c => ["agent.focus", "tab.select", "space.select", "pane.focus"].includes(c.name));
  host.shared.set("ram.zoom", "space"); host.shared.set("ram.follow", true);
  host.shared.set("ram.sp", { space: "s3", tab: "tab3-1", pane: null });
  t2.status = "idle";
  show("s0", "tab0-0"); host.calls = [];
  await FS();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s3", tab: "tab3-1", pane: null }, "t6 needs you: in the BP view SP stays");
  assert.deepEqual(moves(), [], "nothing moves");
  assert.notDeepEqual(op(metaButton(), "border_color"), ["#ff5f6d"], "nobody asks on SP's tab: SP\u25b8 is calm");
  // Into the SP view: it shows SP (docs &2) first, then follow goes to t6.
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  await FS();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab3-1" } }], "the SP view shows SP");
  show("s3", "tab3-1"); host.calls = [];
  await FS();
  assert.deepEqual(moves(), [{ name: "agent.focus", args: { terminal: "t6" } }], "then follow: straight to t6, waiting longest");
  show("s1", "tab1-0"); await FS();
  assert.deepEqual(op(metaButton(), "border_color"), ["#ff5f6d"], "SP\u25b8 is red: SP's agent needs you");
  assert.equal(tip(metaButton()), "SP view (you're in it): SP is on an agent that needs you \u00b7 Click: the BP view  ^b m");
  assert(flatten(metaButton()).some(n => n.ops.some(([k, prop]) => k === "loop" && prop === "opacity")), "and pulses");
  // You answer it: back to docs &2, where SP was.
  t6.status = "working"; host.calls = [];
  await FS();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab3-1" } }], "answered: back");
  show("s3", "tab3-1"); await FS();
  assert.notDeepEqual(op(metaButton(), "border_color"), ["#ff5f6d"], "and SP\u25b8 calms down");
  // In the BP view again, a new ask moves nothing.
  host.shared.set("ram.zoom", "space"); show("s0", "tab0-0"); await FS(); host.calls = [];
  t6.status = "blocked"; raw[5].status_ms = Date.now() + 20;
  await FS();
  assert.deepEqual(moves(), [], "the BP view: nothing moves");
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s3", tab: "tab3-1", pane: null });
  t2.status = "blocked"; t6.status = "blocked";
  raw.forEach((r, i) => { if (i < 10) r.status_ms = now - i * 1000; });
  host.shared.set("ram.follow", false);
}
show("s0", "tab0-0");
host.shared.set("ram.bp", { s0: "tab0-0" }); host.shared.set("ram.frame", "s0"); host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
host.shared.set("ram.zoom", "space"); host.calls = [];
console.log("PASS: follow (the settings window, ^b f; the SP view only): SP to the agent waiting longest, waits while yours needs you, moves on once answered, never undoes your own pick, and goes straight back after the last answer (unless it closed or you moved), without missing an agent that asks again; in the BP view nothing moves, and coming back goes straight to the one waiting longest; SP\u25b8 turns red");

// ---- RET: follow's return address, a dim mark on that frame while follow is away ------------
{
  const fr = view({});
  fr.size = { width: 1600, height: 700 };
  const FRR = async () => { R(fr, {}); await settle(); };
  const t2 = agentList[1], t6 = agentList[5];
  const ptrText = id => textOf(withId(RR(), `ptr-${id}`));
  const ptrColors = id => flatten(withId(RR(), `ptr-${id}`)).filter(n => n.kind === "div").map(n => op(n, "text_color")?.[0]);
  host.shared.set("ram.zoom", "meta"); host.shared.set("ram.follow", true);
  host.shared.set("ram.bp", { s3: "tab3-0" });
  t2.status = "idle";   // only t6 (web *1) needs you
  show("s3", "tab3-1");
  await FRR();
  assert.deepEqual(host.shared.get("ram.ret"), { space: "s3", tab: "tab3-1", pane: null }, "follow's first move: the return address");
  show("s1", "tab1-0"); await FRR();   // (its move shows: SP is on web *1)
  assert.deepEqual(host.shared.get("ram.ret"), { space: "s3", tab: "tab3-1", pane: null }, "kept while t6 needs you");
  rams.size = { width: 1400, height: 340 };
  assert.deepEqual(ptrText("tab3-1"), ["RET\u25b8"], "a RET mark on docs &2");
  assert.deepEqual(ptrColors("tab3-1"), ["#ffb54788"], "in SP's amber, dimmed");
  assert.equal(tip(withId(RR(), "ptr-tab3-1")), "RET\u25b8: follow takes SP back here once you've answered");
  assert.equal(textOf(withId(RR(), "frame-tab3-1"))[1], "*2", "a pointer points there: *2");
  assert(widthOf(withId(RR(), "ptr-tab3-1")) >= [..."RET\u25b8"].length * 10.5 * 1.25 * 0.6, "RET\u25b8 fits its column");
  // On docs' BP: both, by their initials.
  host.shared.set("ram.bp", { s3: "tab3-1" });
  assert.deepEqual(ptrText("tab3-1"), ["B", "R", "\u25b8"]);
  assert.equal(tip(withId(RR(), "ptr-tab3-1")), "BP\u25b8: docs's work tab \u00b7 RET\u25b8: follow takes SP back here once you've answered");
  host.shared.set("ram.bp", { s3: "tab3-0" });
  // You answer: SP goes back, and the mark goes.
  show("s1", "tab1-0"); await FRR();
  t6.status = "working"; await FRR();
  show("s3", "tab3-1"); await FRR();
  assert.equal(host.shared.get("ram.ret"), null, "home: no return address");
  assert(!ptrText("tab3-1").some(x => x.startsWith("RET") || x === "R"), "no RET mark");
  // follow off while away: the mark goes too.
  t6.status = "blocked"; raw[5].status_ms = Date.now() + 30;
  await FRR();
  assert(host.shared.get("ram.ret"));
  host.shared.set("ram.follow", false); await FRR();
  assert.equal(host.shared.get("ram.ret"), null, "follow off: no return address");
  t2.status = "blocked"; t6.status = "blocked";
  raw.forEach((r, i) => { if (i < 10) r.status_ms = now - i * 1000; });
  show("s0", "tab0-0");
  host.shared.set("ram.bp", { s0: "tab0-0" }); host.shared.set("ram.frame", "s0"); host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
  host.shared.set("ram.zoom", "space"); await FRR();
}
console.log("PASS: RET: while follow is away, a dim RET\u25b8 marks its return address (BR\u25b8 on a BP); it goes once SP is back or follow is off");

// ---- Commands running in your tabs, in HEAP (procs.js) ------------------------------------------
{
  const pr = await import(await load("mods/ram/procs.js"));
  const realNow = Date.now;
  let skew = 0;
  Date.now = () => realNow() + skew;
  const later = ms => { skew += ms; };
  const shellProg = { key: "shell", name: "zsh", shell: true, agent: false };
  const cargo = { key: "cargo", name: "Cargo", shell: false, agent: false };
  // web &2 runs a shell, its terminal tB.
  const term = { address: "tB", state: "live", created_ms: 9800, labels: {}, program: shellProg, foreground: { pid: 600, argv: ["zsh", "-i"] } };
  raw.push(term);
  panes.push({ pane: "pB", terminal: "tB", tab: "tab1-1", title: "zsh", status: null, focused: false, cwd: "/repo/web", program: shellProg });
  const runs = (program, argv, pid) => Object.assign(term, { program, foreground: { pid, argv } });
  // What counts as a command: not a shell at its prompt, an agent, a sub-agent, a tool's
  // tab, or a program that waits for you; an interpreter alone is a REPL.
  const c = (program, argv, extra = {}) => pr.command({ state: "live", labels: {}, program, foreground: { pid: 1, argv }, ...extra });
  assert.deepEqual(c(cargo, ["cargo", "test"]), { pid: 1, name: "Cargo" });
  assert.equal(c(shellProg, ["zsh"]), null, "a shell at its prompt");
  assert.equal(c({ key: "kiro", name: "Kiro", agent: true }, ["kiro-cli"]), null, "an agent");
  assert.equal(c(cargo, ["cargo"], { status: "working" }), null, "a terminal reporting a status is an agent's");
  assert.equal(c(cargo, ["cargo"], { parent: "t1" }), null, "a sub-agent");
  assert.equal(c(cargo, ["cargo"], { labels: { "ram.lazygit": "/r" } }), null, "a tool's tab");
  for (const [key, argv] of [["nvim", ["nvim", "x"]], ["program", ["fresh", "x"]], ["lazygit", ["lazygit"]], ["less", ["less", "f"]], ["htop", ["top"]], ["ssh", ["ssh", "pc"]], ["program", ["fzf"]], ["program", ["hunk", "diff"]]])
    assert.equal(c({ key, name: key }, argv), null, `${argv[0]} waits for you`);
  assert.equal(c({ key: "python", name: "Python" }, ["python3"]), null, "a REPL");
  assert.deepEqual(c({ key: "python", name: "Python" }, ["python3", "x.py"]), { pid: 1, name: "Python" }, "a script runs");
  assert.equal(c({}, []), null, "nothing known: not a command");
  assert.deepEqual([pr.lastLine("\x1b[32mok\x1b[0m 12 tests\r\nlast \x1b]0;t\x07line  \n\n  \n"), pr.lastLine(""), pr.lastLine("x".repeat(200)).length],
    ["last line", "", 160], "the last line with text, colors and controls out, 160 at most");
  assert(pr.sameProcs({ a: { x: 1 }, b: { y: 2 } }, { b: { y: 2 }, a: { x: 1 } }) && !pr.sameProcs({ a: 1 }, { a: 2 }), "key order aside");
  // The strip's copy keeps a command the moment it sees it run: no wait.
  host.shared.delete("ram.procs");
  const pmBefore = host.timers.length;
  const pm = view({});
  const pmTail = host.timers.slice(pmBefore).find(tm => tm.ms === 2000);   // its last-lines reader
  show("s0", "tab0-0");
  runs(cargo, ["cargo", "test"], 700);
  pm.trackProcs();
  const counted = host.shared.get("ram.procs").tB;
  assert.deepEqual([counted.pid, counted.name, counted.done, counted.line], [700, "Cargo", null, null], "at once");
  assert(Math.abs(Date.now() - counted.since) < 300, "since now");
  later(1000); pm.trackProcs();
  assert.equal(host.shared.get("ram.procs").tB, counted, "the same command: kept as it is");
  runs({ key: "npm", name: "npm" }, ["npm", "test"], 699); pm.trackProcs();
  assert.deepEqual([host.shared.get("ram.procs").tB.name, host.shared.get("ram.procs").tB.pid], ["npm", 699], "another command (the one between not seen): that one");
  runs(cargo, ["cargo", "test"], 700); pm.trackProcs();
  host.hcs = [];
  pmTail.fn(cx); await settle();
  assert.deepEqual(host.hcs, [["read", "tB"]], "the strip's copy reads its last line too (every 2 s)");
  // The space level's column (web): its row, working, with its last output line.
  show("s1", "tab1-0");
  host.shared.set("ram.zoom", "space");
  const ps = view({ role: "side" });
  ps.size = { width: 340, height: 900 };
  let pt = R(ps, { role: "side" });
  assert.deepEqual(textOf(withId(pt, "heap-tB")), ["&2", "Cargo", "", "Working"], "web &2, Cargo, (no line read yet here), Working");
  assert(textOf(pt).includes("HEAP \u2191  3"), "HEAP counts it: web's two agents and it");
  host.hcs = []; host.readOut = "Compiling ram v0.1.0\n   Running 48 tests\n";
  host.timers.filter(tm => tm.ms === 2000).at(-1).fn(cx); await settle();
  assert.deepEqual(host.hcs, [["read", "tB"]], "the column reads the running commands of the space it shows");
  pt = R(ps, { role: "side" });
  assert.deepEqual(textOf(withId(pt, "heap-tB")), ["&2", "Cargo", "Running 48 tests", "Working"], "and shows their last lines");
  host.readOut = "/repo/web/src/lib.rs:3: warning: unused\n";
  host.timers.filter(tm => tm.ms === 2000).at(-1).fn(cx); await settle();
  assert.equal(textOf(withId(R(ps, { role: "side" }), "heap-tB"))[2], "/repo/web/src/lib.rs:3: warning: unused", "whatever it says (a path too)");
  host.readOut = "Compiling ram v0.1.0\n   Running 48 tests\n";
  host.timers.filter(tm => tm.ms === 2000).at(-1).fn(cx); await settle();
  pt = R(ps, { role: "side" });
  host.shared.set("ram.zoom", "meta");
  host.hcs = [];
  host.timers.filter(tm => tm.ms === 2000).at(-1).fn(cx); await settle();
  assert.deepEqual(host.hcs, [], "(not in meta: the column is the main stick there)");
  host.shared.set("ram.zoom", "space");
  pmTail.fn(cx); await settle();
  host.readOut = null;
  assert(tip(withId(pt, "heap-tB")).startsWith("Cargo: Running 48 tests \u00b7 web / 2 \u00b7 working") &&
    tip(withId(pt, "heap-tB")).endsWith(" \u00b7 Click: peek at its output"), tip(withId(pt, "heap-tB")));
  {
    const agentRow = flatten(pt).find(n => /^heap-t\d+$/.test(idOf(n) ?? ""));
    assert(agentRow && tip(agentRow).endsWith(" \u00b7 Click: show it"), "an agent's row: a click shows it");
  }
  // A click (or Enter) peeks at its output, over the tab you're on.
  host.calls = [];
  click(pt, "heap-tB");
  assert.deepEqual(host.calls, [{ name: "terminal.peek", args: { terminal: "tB" } }]);
  // Not agents: agent.next and follow don't see it.
  R(pm, {}); await settle();
  assert(!host.order.includes("tB"), "not in agent.next's order");
  // It ends while you're on web &1: done, with its last line, until you look.
  runs(shellProg, ["zsh", "-i"], 600);
  later(1000); pm.trackProcs();
  const ended = host.shared.get("ram.procs").tB;
  assert.deepEqual([ended.done != null, ended.line], [true, "Running 48 tests"], "done, keeping its last line (the strip read it)");
  pt = R(ps, { role: "side" });
  assert.deepEqual(textOf(withId(pt, "heap-tB")), ["&2", "Cargo", "Running 48 tests", "Done"]);
  assert.deepEqual(op(withId(pt, "heap-tB"), "bg"), ["#12423caa"], "lit as a finished agent's");
  host.hcs = [];
  pmTail.fn(cx); await settle();
  host.timers.filter(tm => tm.ms === 2000).at(-1).fn(cx); await settle();
  assert.deepEqual(host.hcs, [], "a done one isn't read again (its screen is your prompt now)");
  assert(textOf(withId(pt, "stack-s1")).includes("+1"), "web's +1 counts it");
  // In meta: its stick's row and its block, done.
  host.shared.set("ram.zoom", "meta");
  pt = RR();
  assert(withId(pt, "alloc-tB") && textOf(withId(pt, "alloc-tB")).includes("Running 48 tests"), "the stick's heap row, with its last line");
  assert.deepEqual([op(withId(pt, "block-tB"), "bg")[0], op(withId(pt, "block-tB"), "border_color")[0]], ["#12423c", "#6fe3d3"], "its block, done");
  assert(textOf(withId(pt, "head-s1")).includes("+1"));
  const ms = view({ role: "side" }); ms.size = { width: 390, height: 1400 };
  assert(withId(R(ms, { role: "side" }), "all-heap-tB"), "the main stick lists it too");
  host.shared.set("ram.zoom", "space");
  // A running one shows its block working.
  // You look at web &2: seen, gone (the strip's copy looks as it draws, too).
  show("s1", "tab1-1");
  R(pm, {}); await settle();
  assert.equal(host.shared.get("ram.procs").tB, undefined, "seen");
  assert(!withId(R(ps, { role: "side" }), "heap-tB"));
  // It ends while you look: never done. While the window is inactive: done.
  runs(cargo, ["cargo", "build"], 701); pm.trackProcs();
  assert(host.shared.get("ram.procs").tB && !host.shared.get("ram.procs").tB.done, "running on the tab you're on: still listed");
  runs(shellProg, ["zsh", "-i"], 600); pm.trackProcs();
  assert.equal(host.shared.get("ram.procs").tB, undefined, "ended where you looked: gone");
  runs(cargo, ["cargo", "build"], 702); pm.trackProcs();
  host.active = false;
  runs(shellProg, ["zsh", "-i"], 600); pm.trackProcs();
  assert(host.shared.get("ram.procs").tB?.done, "ended while the window wasn't active: done");
  host.active = true;
  // Peeking at a done one is seeing it.
  show("s1", "tab1-0");
  host.calls = [];
  click(R(ps, { role: "side" }), "heap-tB");
  assert.deepEqual([host.calls, host.shared.get("ram.procs").tB], [[{ name: "terminal.peek", args: { terminal: "tB" } }], undefined]);
  // A short one shows too, and ends done (it ran where you weren't looking); a new
  // command there replaces a done mark; a closed tab drops it.
  runs({ key: "program", name: "ls" }, ["ls"], 703); pm.trackProcs();
  assert.equal(host.shared.get("ram.procs").tB.name, "ls", "an ls shows at once");
  runs(shellProg, ["zsh", "-i"], 600); pm.trackProcs();
  assert(host.shared.get("ram.procs").tB.done, "and stays done until you look");
  runs(cargo, ["cargo", "run"], 703); pm.trackProcs();
  assert.deepEqual([host.shared.get("ram.procs").tB.name, host.shared.get("ram.procs").tB.done], ["Cargo", null],
    "a new command there replaces it (even one given the same pid)");
  // The exit history is the agents': a command never shows there as freed.
  host.shared.set("ram.zoom", "meta");
  RR();   // (the sticks keep the exit history as they draw)
  assert(rams.history.length > 0 && !rams.history.some(a => a.address === "tB"));
  host.shared.set("ram.zoom", "space");
  raw.splice(raw.indexOf(term), 1);
  panes.splice(panes.findIndex(p => p.pane === "pB"), 1);
  pm.trackProcs();
  assert.deepEqual(host.shared.get("ram.procs"), {}, "its terminal gone: dropped");
  Date.now = realNow;
  host.shared.delete("ram.procs");
  show("s0", "tab0-0");
  host.shared.set("ram.zoom", "space");
}
console.log("PASS: commands in HEAP: a shell's command shows the moment it runs (not agents, sub-agents, tools or programs that wait for you), working with its last line, done until you look (or peek), and a click peeks at it");

// ---- SP and BP: the two levels' places ------------------------------------------------------
// SP (shared ram.sp) is the tab meta shows: there's one, and it jumps. Each space has a
// BP (ram.bp), its work tab, which the space level shows in it; the space you work in
// (ram.frame) has the bright one. A level change shows that level's place.
{
  const pm = view({});
  pm.size = { width: 1600, height: 700 };
  const PM = async () => { R(pm, {}); await settle(); };
  const moves = () => host.calls.filter(c => ["tab.select", "pane.focus", "space.select"].includes(c.name));
  host.shared.set("ram.zoom", "space");
  host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
  host.shared.set("ram.bp", { s0: "tab0-0" }); host.shared.set("ram.frame", "s0");
  show("s0", "tab0-0");
  await PM();
  // Into meta: SP's tab shows. Until it has, what still shows isn't taken for SP.
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab1-0" } }], "meta shows SP's tab");
  await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s1", tab: "tab1-0", pane: null }, "the space level's tab, still showing, isn't SP");
  show("s1", "tab1-0"); await PM();
  // In meta what shows is SP: picking a tab moves SP, and the BPs stay.
  show("s0", "tab0-1"); await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-1", pane: null }, "SP follows what meta shows");
  assert.deepEqual([host.shared.get("ram.bp"), host.shared.get("ram.frame")], [{ s0: "tab0-0" }, "s0"], "BP and the frame stay");
  // Back in the space level: the bright BP shows (api *1), and SP stays.
  host.shared.set("ram.zoom", "space"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab0-0" } }], "the space level shows the bright BP");
  show("s0", "tab0-0"); await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-1", pane: null }, "SP stays where meta left it");
  // In the space level what shows is the BP: a tab change moves it; another space is the frame.
  show("s0", "tab0-1"); await PM();
  assert.deepEqual(host.shared.get("ram.bp"), { s0: "tab0-1" });
  show("s1", "tab1-1"); await PM();
  assert.deepEqual([host.shared.get("ram.bp"), host.shared.get("ram.frame")], [{ s0: "tab0-1", s1: "tab1-1" }, "s1"], "web is where you work now");
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-1", pane: null }, "and SP never moved");
  // SP on a pane: meta shows that pane (pane.focus shows its tab and space too).
  host.shared.set("ram.sp", { space: "s3", tab: "tab3-0", pane: "p3" });
  host.shared.set("ram.zoom", "meta"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [{ name: "pane.focus", args: { pane: "p3" } }]);
  host.focused = { space: "s3", tab: "tab3-0", pane: "p3" }; show("s3", "tab3-0");
  await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s3", tab: "tab3-0", pane: "p3" });
  host.focused = null;
  // ^b I (ram.bp): the bright BP moves to SP. In the space level that shows.
  host.shared.set("ram.zoom", "space"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab1-1" } }], "(the space level at web's BP)");
  show("s1", "tab1-1"); await PM();
  host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null }); host.calls = [];
  await send("bp");
  assert.deepEqual([host.shared.get("ram.frame"), host.shared.get("ram.bp").s0], ["s0", "tab0-0"], "^b I: api is where you work, at SP's tab");
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab0-0" } }], "in the space level it shows");
  show("s0", "tab0-0"); await PM();
  // From meta it only moves the BP (the sticks show it), unless e is on.
  host.shared.set("ram.zoom", "meta");
  await PM();
  show("s3", "tab3-1"); await PM();
  host.calls = [];
  await send("bp");
  assert.deepEqual([host.shared.get("ram.frame"), host.shared.get("ram.bp").s3, host.shared.get("ram.zoom")], ["s3", "tab3-1", "meta"],
    "from meta: docs &2 is the bright BP, and you stay in meta");
  assert.deepEqual(moves(), []);
  host.shared.set("ram.enter", true);
  show("s1", "tab1-0"); await PM();
  await send("bp");
  assert.deepEqual([host.shared.get("ram.frame"), host.shared.get("ram.bp").s1, host.shared.get("ram.zoom")], ["s1", "tab1-0", "space"],
    "e on: into the space level, at SP's tab");
  await PM();
  assert.deepEqual(moves(), [], "it shows already: nothing to do");
  host.shared.delete("ram.enter");
  // A click on SP's mark in a stick does what ^b I does.
  host.shared.set("ram.zoom", "meta");
  await PM();
  show("s0", "tab0-1"); await PM();
  let mt3 = RR();
  host.stopped = false;
  click(mt3, "ptr-tab0-1");
  assert(host.stopped, "(the click stays off the frame)");
  assert.deepEqual([host.shared.get("ram.frame"), host.shared.get("ram.bp").s0, host.shared.get("ram.zoom")], ["s0", "tab0-1", "meta"]);
  mt3 = RR();
  assert.deepEqual(textOf(withId(mt3, "ptr-tab0-1")), ["S", "B", "\u25b8"], "SP and the bright BP on one frame");
  assert.deepEqual(textOf(withId(mt3, "ptr-tab0-0")), [], "api's old work tab: no mark");
  assert(textOf(withId(mt3, "ptr-tab1-0")).includes("BP\u25b8"), "web keeps its (dim) BP");
  // e: in the settings window (Behavior; off by default), and ^b e.
  host.shared.set("ram.settings.top", 12);
  const ESET = { role: "settings", at: 12, overlay: "o-eset" };
  const eset = view(ESET);
  const EW = () => R(eset, ESET);
  click(EW(), "settings-section-1");
  assert.deepEqual(textOf(withId(EW(), "settings-enter")), [], "e is off by default");
  assert.equal(tip(withId(EW(), "settings-row-enter")), "Open tools in the BP view: off \u00b7 Click: turn it on  ^b e", "its hint says its key");
  assert.deepEqual(textOf(withId(EW(), "settings-row-enter")), ["Open tools in the BP view",
    "lazygit, hunk and BP here (^b I) take you to the BP view. Off: they open here, in the SP view.", "^b e"], "its row says what it does, with the keys");
  click(EW(), "settings-row-enter");
  assert.equal(host.shared.get("ram.enter"), true);
  assert.deepEqual(textOf(withId(EW(), "settings-enter")), [CHECK_ICON], "ticked while on");
  await send("enter");
  assert.equal(host.shared.get("ram.enter"), false, "^b e: off again");
  // A tool from meta (e off) shows in meta: SP moves onto it, and back when you quit it.
  show("s0", "tab0-0"); await PM();
  spaces[0].tabs.push({ id: "tabLG2", name: "lazygit api", named: true, index: 3, active: false, settled: false, status: null });
  panes.push({ pane: "pLG2", terminal: "tLG2", tab: "tabLG2", title: "lazygit", status: null, focused: true, cwd: "/repo/api", program: { name: "lazygit" } });
  raw.push({ address: "tLG2", state: "live", created_ms: Date.now(), labels: { "ram.lazygit": "/repo/api" } });
  show("s0", "tabLG2"); await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tabLG2", pane: null }, "meta shows lazygit: SP is on it");
  assert.deepEqual(host.shared.get("ram.came"), { level: "meta", space: "s0", tab: "tab0-0", pane: null }, "where SP was is kept");
  spaces[0].tabs.pop(); panes.pop(); raw.pop();
  show("s0", "tab0-1"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab0-0" } }], "lazygit quit: SP goes back (not where Herdr went)");
  show("s0", "tab0-0"); await PM();
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-0", pane: null });
  // e on: the tool takes you into the space level (SP stays put), and quitting it brings
  // you back to meta, at SP.
  host.shared.set("ram.enter", true);
  spaces[0].tabs.push({ id: "tabLG2", name: "lazygit api", named: true, index: 3, active: false, settled: false, status: null });
  panes.push({ pane: "pLG2", terminal: "tLG2", tab: "tabLG2", title: "lazygit", status: null, focused: true, cwd: "/repo/api", program: { name: "lazygit" } });
  raw.push({ address: "tLG2", state: "live", created_ms: Date.now(), labels: { "ram.lazygit": "/repo/api" } });
  host.shared.set("ram.opening", { space: "s0", at: Date.now() }); host.shared.set("ram.zoom", "space");  // (as openTool does)
  show("s0", "tabLG2"); host.calls = [];
  await PM();
  assert.deepEqual(moves(), [], "while it opens, the level change shows nothing of its own");
  host.shared.set("ram.opening", null);
  await PM();
  assert.deepEqual(host.shared.get("ram.came"), { level: "meta", space: "s0", tab: "tab0-0", pane: null }, "it came from meta");
  assert.deepEqual(host.shared.get("ram.sp"), { space: "s0", tab: "tab0-0", pane: null }, "SP stayed on what you watched");
  spaces[0].tabs.pop(); panes.pop(); raw.pop();
  show("s0", "tab0-1"); host.calls = [];
  await PM();
  assert.equal(host.shared.get("ram.zoom"), "meta", "lazygit quit: back to meta");
  await PM();
  assert.deepEqual(moves(), [{ name: "tab.select", args: { id: "tab0-0" } }], "at SP's tab (ram.goto)");
  show("s0", "tab0-0"); await PM();
  host.shared.delete("ram.enter");
  // ^b P (ram.peek): what's under the terminal, the level's own. In meta its
  // sticks off and on, the space level's peek strip left as it was...
  await send("peek");
  assert.deepEqual([host.shared.get("ram.sticks"), host.shared.get("ram.peek")], [false, undefined], "meta: the sticks off");
  await send("peek");
  assert.deepEqual([host.shared.get("ram.sticks"), host.shared.get("ram.peek")], [true, undefined], "and on");
  // ...and in the space level its peek strip, meta's sticks left as they were.
  host.shared.set("ram.zoom", "space");
  await send("peek");
  assert.deepEqual([host.shared.get("ram.sticks"), host.shared.get("ram.peek")], [true, false], "the space level: the peek strip off");
  await send("peek");
  assert.equal(host.shared.get("ram.peek"), true);
  host.shared.set("ram.zoom", "meta");
  host.shared.delete("ram.peek"); host.shared.delete("ram.sticks");
  // Meta has no peek strip; the space level's shows SP's tab, unless it's the tab you're on.
  const pk = view({ role: "peek" });
  host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
  assert.equal(withId(R(pk, { role: "peek" }), "ram-peek").kids.length, 0, "meta: none");
  host.shared.set("ram.zoom", "space");
  assert.deepEqual(withId(R(pk, { role: "peek" }), "ram-peek").kids.map(idOf), ["peek-sp"], "the space level: SP's tab");
  host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
  assert.equal(withId(R(pk, { role: "peek" }), "ram-peek").kids.length, 0, "SP is the tab you're on: nothing to peek at");
  host.shared.set("ram.bp", { s0: "tab0-0" }); host.shared.set("ram.frame", "s0");
  host.shared.delete("ram.came"); host.calls = [];
}
console.log("PASS: SP and BP: meta shows SP and the space level the bright BP; a level change shows its place (what still shows isn't taken for it); ^b I and SP's mark move the BP to SP (from meta into the space level only with e on); a tool from meta (e off) takes SP and gives it back; ^b e, ^b P; no peek strip in meta");

// ---- Finished agents (done, unseen): +n, and brighter in meta ---------------------------------
{
  // remote/t3 (ops *1) finished while you weren't looking.
  host.shared.set("ram.zoom", "space");
  let ft3 = R(side, { role: "side" });
  assert(textOf(withId(ft3, "stack-s2")).includes("+1"), "STACK: ops +1");
  assert.equal(op(flatten(withId(ft3, "stack-s2")).find(n => n.kids.includes("+1")), "border_color")[0], "#6fe3d3", "in done's cyan");
  assert(!textOf(withId(ft3, "stack-s1")).some(x => /^\u2713\d/.test(x)), "web has none");
  host.shared.set("ram.zoom", "meta");
  rams.size = { width: 1400, height: 340 };
  ft3 = RR();
  assert(textOf(withId(ft3, "head-s2")).includes("+1"), "its stick's header: +1");
  const doneBlock = withId(ft3, "block-remote/t3");
  assert.deepEqual([op(doneBlock, "bg")[0], op(doneBlock, "border_color")[0]], ["#12423c", "#6fe3d3"], "its block: a brighter cell, a cyan outline");
  const doneRow = withId(ft3, "alloc-remote/t3");
  assert.deepEqual(op(doneRow, "bg"), ["#12423caa"], "its heap row is lit");
  const doneWord = flatten(doneRow).find(n => n.kids.includes("Done"));
  assert(doneWord && op(doneWord, "font_semibold") && op(doneWord, "text_color")[0] === "#6fe3d3", "Done, in bold cyan");
  assert(textOf(withId(AS(), "all-space-s2")).includes("+1"), "the main stick: +1 too");
  aside.size = { width: 390, height: 1400 };  // room for every agent's row
  const doneMain = flatten(withId(AS(), "all-heap-remote/t3")).find(n => n.kids.includes("Done"));
  assert(doneMain && op(doneMain, "font_semibold") && op(doneMain, "text_color")[0] === "#6fe3d3", "and its heap row's Done is bold cyan");
  assert.deepEqual(op(withId(AS(), "all-heap-remote/t3"), "bg"), ["#12423caa"]);
  aside.size = { width: 390, height: 700 };
  host.shared.set("ram.zoom", "space");
}
console.log("PASS: finished agents: +n by their space in STACK, the sticks and the main stick; in meta their blocks and rows are brighter and say Done in bold cyan");

// ---- hunk: reviews in tabs of their own ---------------------------------------------------
// hunk.js on its own: what each menu item runs, what a review is called, notes.
const hk = await import(await load("mods/ram/hunk.js"));
const cmd = id => hk.COMMANDS.find(c => c.id === id);
assert.deepEqual(hk.COMMANDS.map(c => c.name), ["diff", "diff --staged", "show", "log", "stash show", "status"]);
assert.deepEqual(cmd("diff").args(""), ["diff", "--watch", "--transparent-bg"], "a diff is live, on RAM's background");
assert.deepEqual(cmd("diff").args("main"), ["diff", "main", "--watch", "--transparent-bg"]);
assert.deepEqual(cmd("staged").args("x"), ["diff", "--staged", "--watch", "--transparent-bg"]);
assert.deepEqual(cmd("show").args("HEAD~2"), ["show", "HEAD~2", "--transparent-bg"]);
assert.deepEqual(cmd("log").args(""), ["log"], "hunk log has no --transparent-bg");
assert.deepEqual(cmd("stash").args("stash@{1}"), ["stash", "show", "stash@{1}", "--transparent-bg"]);
assert.deepEqual(cmd("status").args(""), ["status", "--transparent-bg"]);
assert.deepEqual([hk.labelOf(cmd("diff"), ""), hk.labelOf(cmd("show"), "HEAD~2"), hk.labelOf(cmd("staged"), "x")], ["diff", "show HEAD~2", "diff --staged"]);
assert.deepEqual(hk.reduce({ sessionId: "abcd1234", pid: 7, cwd: "/r", repoRoot: "/r", title: "r working tree", fileCount: 3,
  snapshot: { state: { reviewNoteCount: 3, reviewNotes: [{ source: "user" }, { source: "agent" }, { source: "user" }] } } }),
  { id: "abcd1234", pid: 7, cwd: "/r", repo: "/r", title: "r working tree", files: 3, mine: 2, agent: 1 }, "your notes apart from the agents'");
// A session finds its tab: by its terminal's pid (RAM starts hunk with exec), the
// foreground pid (typed in a shell), a pane running hunk in its folder (/private/tmp
// is /tmp), or none (outside Herdr). RAM's tab with no session yet is listed too.
{
  const sp2 = [{ id: "a", name: "alpha", tabs: [{ id: "ta" }, { id: "tb" }, { id: "tc" }] }];
  const ps2 = [{ pane: "p1", terminal: "x1", tab: "ta", cwd: "/r" }, { pane: "p2", terminal: "x2", tab: "tb", cwd: "/tmp/w", program: { name: "hunk" } },
    { pane: "p3", terminal: "x3", tab: "tc", cwd: "/r" }];
  const ts2 = [{ address: "x1", pid: 10, foreground: { pid: 11 } }, { address: "x2", pid: 20 }, { address: "x3", pid: 30, labels: { "ram.hunk": "log" } }];
  const got = hk.entries([{ id: "s1", pid: 11, cwd: "/r" }, { id: "s2", pid: 99, cwd: "/private/tmp/w" }, { id: "s3", pid: 98, cwd: "/far" }], ts2, ps2, sp2);
  assert.deepEqual(got.map(e => [e.id, e.terminal, e.tab, e.space, e.ram, e.label]), [
    ["s1", "x1", "ta", "a", false, null], ["s2", "x2", "tb", "a", false, null], ["s3", null, null, null, false, null], [null, "x3", "tc", "a", true, "log"]]);
  assert.deepEqual(hk.entries([{ id: "s4", pid: 30, cwd: "/r" }], ts2, ps2, sp2).map(e => [e.id, e.tab, e.label]), [["s4", "tc", "log"]], "RAM's own, by pid");
}
// RAM's review tab (labelled ram.hunk), last in its space, opened 5 minutes ago. It
// shows in the space level (there's no hunk level of its own) as a tool's tab: never a
// BP, and quitting it comes back.
spaces[0].tabs.push({ id: "tabNEW", name: "hunk diff", named: true, index: 3, active: false, settled: false, status: null });
panes.push({ pane: "pNEW", terminal: "tNEW", tab: "tabNEW", title: "hunk", status: null, focused: true, cwd: "/repo/api", program: { name: "hunk" } });
raw.push({ address: "tNEW", state: "live", created_ms: Date.now() - 5 * 60000 - 1000, pid: 4242, labels: { "ram.hunk": "diff" } });
// hunk reports itself like an agent: it isn't one (not in any heap).
agentList.push({ address: "tNEW", pane: "pNEW", space: "s0", space_name: "api", tab: "tabNEW", tab_name: "hunk diff", tab_index: 3,
  status: "idle", title: "hunk", app: "hunk", program: { name: "Hunk" }, focused: false });
host.shared.set("ram.zoom", "space");
R(map, {}); await settle();
spaces[0].tabs.forEach(t => t.active = t.id === "tabNEW");
assert.equal(level(), "space", "no hunk level");
host.calls = [];
R(map, {});
await settle();
// (The peek strip may take its kept height, ram.peek.h, the first time it shows.)
const keptPeek = c => c.name === "layout.resize" && c.args.id === "ram-peek" && c.args.px === host.shared.get("ram.peek.h");
assert.deepEqual(layoutCalls().filter(c => !keptPeek(c)), [{ name: "layout.show", args: { id: "ram-peek" } }], "nothing resizes; the peek strip shows (where you came from)");
assert.equal(host.shared.get("ram.bp").s0, "tab0-0", "the review's tab isn't a BP");
assert.deepEqual(host.shared.get("ram.came"), { level: "space", space: "s0", tab: "tab0-0", pane: null }, "where you came from is kept");
assert.deepEqual(host.shared.get("ram.hunk.last"), { s0: "tabNEW" }, "it's the space's last review");
const stripHunk = R(map, {});
assert(!withId(stripHunk, "tabchip-tabNEW"), "reviews stay out of the tab strip");
assert.deepEqual(textOf(withId(stripHunk, "ram-strip-space")), ["0x01", "api", "\u25c61"], "the space says it has one");
// The side column: HUNK, between GIT and LANG, a line per review of this space (no
// session yet: RAM's label). Each says what it shows, its notes and how long ago it opened.
const hside = view({ role: "side" });
hside.size = { width: 340, height: 900 };
hside.gitInfo.git[K("/repo/api")] = side.gitInfo.git[K("/repo/api")];
tree = R(hside, { role: "side" });
const sideIds = flatten(tree).map(idOf);
assert(sideIds.indexOf("ram-git") < sideIds.indexOf("ram-hunk") && sideIds.indexOf("ram-hunk") < sideIds.indexOf("ram-lang"), "HUNK between GIT and LANG");
assert.deepEqual(textOf(withId(tree, "ram-hunk-head")), ["HUNK", "1", "^b r", "+"]);
const words = n => textOf(n).filter(x => !x.endsWith(".svg"));  // without icons' file names
assert.deepEqual(words(withId(tree, "hunk-tNEW")), ["\u25c6", "diff", "5m"], "what it shows, how long ago it opened");
assert.deepEqual(op(withId(tree, "hunk-tNEW"), "bg"), ["#ffb54714"], "the one on screen is lit");
assert.equal(op(withId(tree, "hunk-tNEW"), "h")[0], 17 * 1.25);
assert.equal(heightOf(withId(tree, "ram-hunk")), hk.hunkHeight(1), "HUNK is as tall as hunkHeight() counts");
assert.deepEqual(textOf(withId(tree, "stack-s0")).slice(0, 3), ["0x01", "api", "\u25c61"], "the stack marks the space too");
assert(!sideIds.includes("heap-tNEW"), "hunk isn't in the heap");
// Only this space's reviews: web's isn't listed under api's HUNK.
spaces[1].tabs.push({ id: "tabW", name: "hunk log", named: true, index: 3, active: false, settled: false, status: null });
panes.push({ pane: "pW", terminal: "tW", tab: "tabW", title: "hunk", status: null, focused: false, cwd: "/repo/web", program: { name: "hunk" } });
raw.push({ address: "tW", state: "live", created_ms: Date.now() - 2 * 3600000, labels: { "ram.hunk": "log" } });
tree = R(hside, { role: "side" });
assert(!withId(tree, "hunk-tW") && textOf(withId(tree, "ram-hunk-head"))[1] === "1", "web's review is web's");
assert.deepEqual(textOf(withId(tree, "stack-s1")).slice(0, 3), ["0x02", "web", "\u25c61"], "(the stack still marks web)");
spaces[1].tabs.pop(); panes.pop(); raw.pop();
assert.deepEqual([hk.reviewsIn([{ ram: true, tab: "a", space: "x" }, { ram: false, tab: "b", space: "x" }, { ram: true, tab: null, space: "x" },
  { ram: true, tab: "c", space: "y" }], "x").map(e => e.tab), hk.forRepo([{ cwd: "/private/tmp/r/" }, { cwd: "/tmp/q" }], "/tmp/r").length], [["a"], 1],
  "RAM's own reviews in that space; for a repo, /private/tmp is /tmp");
{
  const { ago } = await import(await load("mods/ram/ui.js"));
  const t0 = 10 * 86400000;
  assert.deepEqual([ago(t0 - 59000, t0), ago(t0 - 60000, t0), ago(t0 - 3599000, t0), ago(t0 - 3600000, t0), ago(t0 - 86400000, t0), ago(t0 + 5000, t0)],
    ["now", "1m", "59m", "1h", "1d", "now"]);
}
// Its session registers: notes and its id show (the map copy polls hunk and shares it).
host.hunkSessions = [{ sessionId: "9ff4921d-337b-420c-bee1-f1ca7b1176ac", pid: 4242, cwd: "/repo/api", repoRoot: "/repo/api",
  title: "herdr working tree", fileCount: 3, snapshot: { state: { reviewNoteCount: 3, reviewNotes: [{ source: "user" }, { source: "user" }, { source: "agent" }] } } }];
host.execs = [];
host.timers.filter(tm => tm.ms === 1000).forEach(tm => tm.fn(cx));
await settle();
assert(host.execs.some(e => e.command === "hunk" && e.args.join(" ") === "session list --json"));
assert.deepEqual(host.shared.get("ram.hunk.sessions")?.map(x => [x.id.slice(0, 4), x.mine, x.agent]), [["9ff4", 2, 1]]);
tree = R(hside, { role: "side" });
const sessRow = withId(tree, "hunk-tNEW");
assert.deepEqual(words(sessRow), ["\u25c6", "diff", "\u270e3", "5m"], "its 3 notes (yours and the agent's)");
assert.equal(tip(sessRow), "herdr working tree: 2 of your notes, 1 agent notes \u00b7 /hunk 9ff4", "and the id /hunk takes");
host.calls = [];
click(tree, "hunk-tNEW");
assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tabNEW" } }], "a click shows it");
// Its x (on hover) asks first: closing loses notes that weren't saved.
assert.deepEqual(op(withId(tree, "hunkx-tNEW"), "text_color"), ["#00000000"], "the x hides until the pointer is on the line");
sessRow.handlers.on_hover(true, cx);
tree = R(hside, { role: "side" });
host.overlays = [];
click(tree, "hunkx-tNEW");
assert.deepEqual(host.overlays.at(-1).props, { title: "Close hunk diff?", detail: "Its 3 notes go with it, unless saved first (/hunk save).",
  command: { name: "tab.close", args: { id: "tabNEW", confirmed: true } } });
// (hunk is asked again every 3 s while a review is open; here, at once.)
host.hunkSessions[0].snapshot.state = { reviewNoteCount: 0, reviewNotes: [] };
map.sessions.soon();
host.timers.filter(tm => tm.ms === 1000).forEach(tm => tm.fn(cx)); await settle();
assert.deepEqual(host.shared.get("ram.hunk.sessions").map(x => x.mine + x.agent), [0]);
tree = R(hside, { role: "side" }); host.calls = [];
click(tree, "hunkx-tNEW");
assert.deepEqual(host.calls, [{ name: "tab.close", args: { id: "tabNEW" } }], "no notes: it just closes");
withId(tree, "hunk-tNEW").handlers.on_hover(false, cx);
// In meta the main stick and the space's stick mark it as well (the review has no frame).
host.shared.set("ram.zoom", "meta");
assert(textOf(withId(AS(), "all-space-s0")).includes("\u25c61"));
const hr = RR();
assert(textOf(withId(hr, "head-s0")).includes("\u25c61") && !withId(hr, "frame-tabNEW"), "the stick: ◆1 by its name, no frame for the review");
host.shared.set("ram.zoom", "space");
// ^b r on the review: back where you came from (it stays open); from there, back to it.
host.calls = [];
await send("hunk");
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab0-0" } }, "^b r on a review goes back");
assert.equal(host.shared.get("ram.came"), null);
spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
R(map, {}); await settle();
host.calls = [];
await send("hunk");
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tabNEW" } }, "^b r: the space's last review");
spaces[0].tabs.forEach(t => t.active = t.id === "tabNEW");
R(map, {}); await settle();
assert.deepEqual(host.shared.get("ram.came"), { level: "space", space: "s0", tab: "tab0-0", pane: null });
// HUNK's header (^b r) does the same.
host.calls = [];
click(R(hside, { role: "side" }), "ram-hunk-head");
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab0-0" } }, "HUNK's header, on the review: back");
host.shared.set("ram.came", { level: "space", space: "s0", tab: "tab0-0", pane: null });
// The peek strip, under a review: split, where you came from on the left (↩) and SP's
// tab on the right. It reads both terminals every 1.5 s.
host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
const peek = view({ role: "peek" });
assert.equal(host.timers.at(-1).ms, 1500);
host.hcs = [];
host.timers.at(-1).fn(cx);
await settle();
tree = R(peek, { role: "peek" });
assert.deepEqual(host.hcs, [["read", "t1"], ["read", "t6"]], "the tab you came from (its focused terminal) and SP's");
assert.deepEqual(withId(tree, "ram-peek").kids.map(idOf), ["peek-came", "peek-sp"], "where you came from left, SP right");
const came = textOf(withId(tree, "peek-came")), spBox = textOf(withId(tree, "peek-sp"));
assert(came[0] === "\u21a9" && came.includes("api \u00b7 *1") && came.includes("one") && came.includes("two"), came.join("|"));
assert(spBox[0] === "SP\u25b8" && spBox.includes("web \u00b7 *1") && spBox.includes("Claude \u00b7 Claude"), spBox.join("|"));
assert.deepEqual(op(withId(tree, "peek-sp"), "border_color"), ["#ff5f6d"], "SP's agent needs you: its box is red");
assert(tip(withId(tree, "peek-came")).startsWith("\u21a9 api \u00b7 *1") && tip(withId(tree, "peek-came")).endsWith(": where you came from \u00b7 Click: back there  ^b r"),
  tip(withId(tree, "peek-came")));
assert(tip(withId(tree, "peek-sp")).startsWith("SP\u25b8: ") && tip(withId(tree, "peek-sp")).endsWith(", the tab the SP view shows \u00b7 Click: the SP view  ^b m"),
  tip(withId(tree, "peek-sp")));
host.calls = [];
click(tree, "peek-came");
assert.deepEqual([host.calls.at(-1), host.shared.get("ram.came")], [{ name: "tab.select", args: { id: "tab0-0" } }, null], "↩: back there");
host.shared.set("ram.came", { level: "space", space: "s0", tab: "tab0-0", pane: null });
click(tree, "peek-sp");
assert.equal(host.shared.get("ram.zoom"), "meta", "SP's box: meta, at SP");
host.shared.set("ram.zoom", "space");
// No box repeats a tab: SP where you came from is one box.
host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
assert.deepEqual(withId(R(peek, { role: "peek" }), "ram-peek").kids.map(idOf), ["peek-came"], "SP's tab is where you came from: one box");
// A review opened from meta (came is meta's place): only SP's box.
host.shared.set("ram.came", { level: "meta", space: "s1", tab: "tab1-0", pane: null });
host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
assert.deepEqual(withId(R(peek, { role: "peek" }), "ram-peek").kids.map(idOf), ["peek-sp"], "came from meta: SP's box only");
host.shared.set("ram.came", { level: "space", space: "s0", tab: "tab0-0", pane: null });
// P (shared ram.peek false) turns it off everywhere; the map copy hides its block.
host.shared.set("ram.peek", false); host.calls = [];
assert.equal(withId(R(peek, { role: "peek" }), "ram-peek").kids.length, 0, "P off: nothing");
R(map, {}); await settle();
assert.deepEqual(layoutCalls(), [{ name: "layout.hide", args: { id: "ram-peek" } }], "and its block hides");
host.shared.delete("ram.peek"); host.calls = [];
R(map, {}); await settle();
assert.deepEqual(layoutCalls(), [{ name: "layout.show", args: { id: "ram-peek" } }], "P on: back");
// hunk quits: its tab goes, and the window goes back to the tab you came from.
spaces[0].tabs.splice(spaces[0].tabs.findIndex(t => t.id === "tabNEW"), 1);
panes.splice(panes.findIndex(p => p.pane === "pNEW"), 1);
agentList.splice(agentList.findIndex(a => a.address === "tNEW"), 1);
raw.splice(raw.findIndex(r => r.address === "tNEW"), 1);
host.hunkSessions = [];
spaces[0].tabs.forEach(t => t.active = t.id === "tab0-1");
host.calls = [];
R(map, {});
await settle();
assert(host.calls.some(c => c.name === "tab.select" && c.args.id === "tab0-0"), "back to the tab before the review");
spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");  // (as the window would, after that tab.select)
// The menu (this mod as a dialog): an optional ref, then what to open.
const menu = view({ role: "hunk-menu", space: "s0", name: "api", repo: "herdr", overlay: "oM" });
let mt2 = R(menu, { role: "hunk-menu", space: "s0", name: "api", repo: "herdr", overlay: "oM" });
for (const c of hk.COMMANDS) assert(withId(mt2, `hunk-cmd-${c.id}`), c.id);
assert(textOf(mt2).includes("api \u00b7 herdr") && menu.menuView.ref.focused, "its input has the keyboard");
assert.equal(textOf(withId(mt2, "hunk-cmd-diff"))[0], "\u25b8", "Enter opens the first, diff");
withId(mt2, "hunk-menu").handlers.on_key_down({ key: "down" }, cx);
mt2 = R(menu, { role: "hunk-menu", space: "s0", name: "api", repo: "herdr", overlay: "oM" });
assert.equal(textOf(withId(mt2, "hunk-cmd-staged"))[0], "\u25b8", "down moves the choice");
// Its hint line: its keys, or what the command under the pointer opens.
assert.deepEqual(textOf(withId(mt2, "ram-dialog-hint")), ["\u2191\u2193", "choose", "Enter", "open", "Esc", "close"]);
withId(mt2, "hunk-cmd-log").handlers.on_hover(true, cx);
assert.deepEqual(textOf(withId(R(menu, { role: "hunk-menu", space: "s0", name: "api", repo: "herdr", overlay: "oM" }), "ram-dialog-hint")),
  ["hunk log: history (from the ref) \u00b7 Click: open it"]);
withId(mt2, "hunk-cmd-log").handlers.on_hover(false, cx);
menu.menuView.ref.set_value("HEAD~2");
host.closed = [];
host.props = { role: "hunk-menu", space: "s0", name: "api", repo: "herdr", overlay: "oM" };
click(mt2, "hunk-cmd-show");
const req = host.shared.get("ram.hunk.open");
assert.deepEqual([req.space, req.cmd, req.ref], ["s0", "show", "HEAD~2"]);
assert.deepEqual(host.closed, ["oM"], "and it closes");
// The map copy opens it: a tab at the repo, named and labelled, moved to the end.
host.execs = []; host.hcs = []; host.calls = [];
R(map, {}); await settle();
assert.deepEqual(host.execs.at(-1), { command: "herdr-app", args: ["do", "tab.new", "--space", "s0", "--name", "hunk show HEAD~2",
  "--folder", "/repo/api", "--argv", '["exec","hunk","show","HEAD~2","--transparent-bg"]'], opts: undefined });
assert.deepEqual(host.hcs.at(-1), ["label", "tNEW", "ram.hunk=show HEAD~2"]);
assert.deepEqual(host.calls.find(c => c.name === "tab.move"), { name: "tab.move", args: { id: "tabNEW", index: 3 } }, "last: the space's own tabs keep their numbers");
assert.equal(host.shared.get("ram.hunk.open"), null, "taken once");
host.execs = [];
R(map, {}); await settle();
assert(!host.execs.some(e => e.command === "herdr-app"), "not twice");
// A plain diff loads the repo's saved notes when it has some (as hunk-open does).
host.notesFile = true; host.execs = [];
host.shared.set("ram.hunk.open", { at: Date.now() + 1, space: "s0", cmd: "diff", ref: "" });
R(map, {}); await settle();
assert.deepEqual(host.execs.find(e => e.command === "test"), { command: "test", args: ["-f", "/repo/api/.hunk/notes.json"], opts: { on: null } });
assert.equal(host.execs.at(-1).args.at(-1), '["exec","hunk","diff","--watch","--transparent-bg","--agent-context",".hunk/notes.json","--agent-notes"]');
host.notesFile = false;
// An old request (from before a restart) is left alone.
host.execs = [];
host.shared.set("ram.hunk.open", { at: Date.now() - 60000, space: "s0", cmd: "log", ref: "" });
R(map, {}); await settle();
assert(!host.execs.some(e => e.command === "herdr-app"));
host.shared.set("ram.hunk.open", null);
// lazygit's tab works the same way: not a level of its own, and quitting it comes back.
spaces[0].tabs.push({ id: "tabLG", name: "lazygit", named: true, index: 3, active: false, settled: false, status: null });
panes.push({ pane: "pLG", terminal: "tLG", tab: "tabLG", title: "lazygit", status: null, focused: true, program: { name: "lazygit" } });
raw.push({ address: "tLG", state: "live", created_ms: 9500, labels: { "ram.lazygit": "1" } });
spaces[0].tabs.forEach(t => t.active = t.id === "tabLG");
R(map, {}); await settle();
tree = R(side, { role: "side" });
assert.deepEqual(textOf(withId(R(map, {}), "tabchip-tabLG")).filter(x => x === "lazygit"), ["lazygit"]);
assert.deepEqual(op(withId(tree, "ram-git"), "border_color"), ["#ffb547"], "GIT is lit while lazygit shows");
assert.equal(host.shared.get("ram.bp").s0, "tab0-0", "lazygit's tab isn't a BP");
spaces[0].tabs.splice(spaces[0].tabs.findIndex(t => t.id === "tabLG"), 1);
panes.splice(panes.findIndex(p => p.pane === "pLG"), 1);
spaces[0].tabs.forEach(t => t.active = t.id === "tab0-1");
host.calls = [];
R(map, {}); await settle();
assert(host.calls.some(c => c.name === "tab.select" && c.args.id === "tab0-0"), "back to the tab before lazygit");
console.log("PASS: hunk: menu, reviews in their own tabs (out of the strip, ◆n on the space), HUNK under GIT with this space's reviews (notes, age, a hover x), sessions matched to tabs; the peek strip (split under a review, P turns it off); quitting returns");

// ---- The peek strip's height: up to the line over .rodata --------------------------------------
{
  host.shared.set("ram.zoom", "space");
  spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
  const ph = view({ role: "side" });
  ph.gitInfo.git[K("/repo/api")] = side.gitInfo.git[K("/repo/api")];
  const parts = (t, height) => {
    const details = withId(t, "ram-side-details"), keysNode = flatten(t).find(n => n.kids.some(k => idOf(k) === "ram-settings"));
    return { details: op(details, "h")?.[0] ?? heightOf(details), keys: heightOf(keysNode), height };
  };
  // (At 270 px with a machine and a dirty repo, .rodata..LANG scroll in what's left.)
  for (const [height, machines] of [[900, []], [900, [{ name: "remote", state: "connected" }]], [270, [{ name: "remote", state: "connected" }]]]) {
    ph.machines = machines;
    ph.size = { width: 340, height };
    host.shared.delete("ram.peek.h");
    const t = R(ph, { role: "side" }); await settle();
    const p2 = parts(t, height), want = Math.round(p2.details + p2.keys + 1);
    assert.equal(host.shared.get("ram.peek.h"), want, `${height} px, ${machines.length} machine(s): .rodata, GIT, HUNK, LANG, the keys and the border`);
    // The column from its top: its border, STACK..HEAP, then the line over .rodata, at
    // the height the peek strip's top is at (the row's bottom minus the strip).
    assert(Math.abs((height - p2.details - p2.keys - 1) - (height - want)) < 1, "its top on that line");
    if (height === 270) assert(op(withId(t, "ram-side-details"), "overflow_y_scrollbar"), "(scrolling: the part as drawn)");
  }
  ph.machines = [];
  ph.size = { width: 340, height: 900 };
  R(ph, { role: "side" }); await settle();
  const want = host.shared.get("ram.peek.h");
  // The strip's copy gives the peek block that height when it shows (SP's tab is web *1).
  host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
  const pk2 = view({});
  host.calls = [];
  R(pk2, {}); await settle();
  const peekCalls = () => layoutCalls().filter(c => c.args.id === "ram-peek");
  assert.deepEqual(peekCalls(), [{ name: "layout.resize", args: { id: "ram-peek", px: want } }, { name: "layout.show", args: { id: "ram-peek" } }]);
  host.calls = [];
  R(pk2, {}); await settle();
  assert.deepEqual(peekCalls(), [], "once");
  host.shared.set("ram.peek.h", want + 40);
  R(pk2, {}); await settle();
  assert.deepEqual(peekCalls(), [{ name: "layout.resize", args: { id: "ram-peek", px: want + 40 } }], "a new height: resized");
  host.calls = [];
  host.shared.set("ram.peek.h", "tall");
  R(pk2, {}); await settle();
  assert.deepEqual(peekCalls(), [{ name: "layout.resize", args: { id: "ram-peek", px: 180 } }], "nothing usable: the layout's 180");
  ph.sharePeekHeight(12, cx);
  assert.equal(host.shared.get("ram.peek.h"), 56, "never under its header and a line");
  // With the side column hidden (^b b in the space level) there's no line to meet:
  // the peek strip keeps the height it had.
  host.shared.set("ram.peek.h", want);
  host.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "block", hidden: true }] };
  ph.size = { width: 340, height: 270 };
  R(ph, { role: "side" }); await settle();
  assert.equal(host.shared.get("ram.peek.h"), want, "the column hidden: the height it had");
  host.layout.children[0].hidden = false;
  R(ph, { role: "side" }); await settle();
  assert.notEqual(host.shared.get("ram.peek.h"), want, "shown: from the column again");
  host.layout = null; ph.size = { width: 340, height: 900 };
  host.shared.delete("ram.peek.h"); host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
}
// Its boxes show as many of their last lines as fit that height (not a fixed 8).
{
  host.shared.set("ram.zoom", "space");
  spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
  host.shared.set("ram.sp", { space: "s1", tab: "tab1-0", pane: null });
  host.readOut = Array.from({ length: 40 }, (_, k) => `line ${k + 1}`).join("\n") + "\n";
  const pv = view({ role: "peek" });
  host.timers.at(-1).fn(cx); await settle();
  const shownLines = height => {
    pv.size = { width: 900, height };
    return textOf(withId(R(pv, { role: "peek" }), "peek-sp")).filter(x => /^line \d+$/.test(x));
  };
  const fitRows = height => Math.floor((height - 2 - 24 * 1.25 - 8 * 1.25) / (13 * 1.25));
  for (const height of [120, 300, 520]) {
    const got = shownLines(height);
    assert.equal(got.length, fitRows(height), `${height} px: ${fitRows(height)} lines`);
    assert.equal(got.at(-1), "line 40", `${height} px: the last ones`);
  }
  assert(shownLines(520).length > 8, "a tall strip shows more than 8");
  assert.deepEqual(shownLines(56), ["line 40"], "the shortest: one line");
  // The box's lines, its header and padding fit inside it.
  pv.size = { width: 900, height: 300 };
  const box = withId(R(pv, { role: "peek" }), "peek-sp");
  assert(heightOf(box) <= 300 + 1e-9, `the box needs ${heightOf(box)} of 300`);
  // Its size comes from the block it's drawn in.
  withId(R(pv, { role: "peek" }), "ram-peek").handlers.on_size_change({ width: 900, height: 400 }, cx);
  assert.deepEqual(pv.size, { width: 900, height: 400 });
  host.readOut = null;
  host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
}
console.log("PASS: the peek strip is as tall as the side column from the line over .rodata down, so its top lines up with that line, and shows as many lines as fit");

// ---- The keyboard in the side column (^b h; RAM's mod.json is "focusable") ---------------------
{
  assert.deepEqual(JSON.parse(await read("mods/ram/mod.json")), { place: "none", focusable: true }, "pane.go can give RAM's copies the keyboard");
  host.shared.set("ram.zoom", "space");
  show("s0", "tab0-0");
  // A review in api, for HUNK's line.
  spaces[0].tabs.push({ id: "tabK", name: "hunk diff", named: true, index: 3, active: false, settled: false, status: null });
  panes.push({ pane: "pK", terminal: "tK", tab: "tabK", title: "hunk", status: null, focused: false, cwd: "/repo/api", program: { name: "hunk" } });
  raw.push({ address: "tK", state: "live", created_ms: Date.now() - 120000, labels: { "ram.hunk": "diff" } });
  const ks = view({ role: "side" });
  let kNext = host.waiting.at(-1);  // its nextCommand()
  const take = async c => { const w = kNext, before = host.waiting.length; w(c); await settle(); kNext = host.waiting.slice(before).at(-1); };
  ks.size = { width: 340, height: 900 };
  ks.gitInfo.git[K("/repo/api")] = side.gitInfo.git[K("/repo/api")];
  const KS = () => R(ks, { role: "side" });
  // The part with the keyboard has a cyan outline: an absolute child with a cyan border.
  const outlined = t => flatten(t).filter(n => n.kids.some(k => typeof k === "object" && k && op(k, "absolute") && op(k, "border")?.[0] === 1
    && op(k, "border_color")?.[0] === "#6fe3d3" && op(k, "top")?.[0] === 0)).map(idOf);
  const press = k => { host.stopped = false; withId(KS(), "ram-side").handlers.on_key_down({ key: k }, cx); };
  const to = id => {
    for (let i = 0; i < 80 && outlined(KS())[0] !== id; i++) press("down");
    assert.deepEqual(outlined(KS()), [id], `the keyboard reaches ${id}`);
  };
  let kt = KS();
  assert(!withId(kt, "ram-kb-keys") && withId(kt, "ram-settings") && !outlined(kt).length, "without the keyboard: the keys row, nothing outlined");
  await take("focus");
  assert(ks.handle.is_focused(), "\"focus\" (pane.go into the column): it takes the keyboard");
  kt = KS();
  assert.deepEqual(outlined(kt), ["ram-rg"], "its first part is outlined: search's button");
  assert.deepEqual(textOf(withId(kt, "ram-kb-keys")), ["\u2191\u2193", "move", "\u23ce", "search", "esc", "back"], "the bottom row: its keys");
  assert(!withId(kt, "ram-settings"), "instead of Settings, Keys and Commands");
  press("down");
  assert.deepEqual(outlined(KS()), ["ram-space-new"], "down: the next");
  assert(host.stopped, "the column keeps the key");
  press("j");
  assert.deepEqual(outlined(KS()), ["stack-s0"], "j too");
  assert.deepEqual(textOf(withId(KS(), "ram-kb-keys")), ["\u2191\u2193", "move", "\u23ce", "show", "r", "rename", "esc", "back"]);
  host.calls = [];
  press("enter");
  assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab0-0" } }], "Enter: what a click does (api at its BP)");
  press("r");
  assert.deepEqual(host.calls.at(-1), { name: "space.rename", args: { id: "s0" } }, "r renames");
  press("k"); press("up"); press("up");
  assert.deepEqual(outlined(KS()), ["ram-rg"], "k and up go back, and stop at the first");
  to("heap-t2");
  host.calls = [];
  press("enter");
  assert.deepEqual(host.calls, [{ name: "agent.focus", args: { terminal: "t2" } }], "a heap row: that agent");
  to("ram-git");
  host.execs = [];
  press("enter"); await settle();
  assert.equal(host.execs.at(-1)?.args[5], "lazygit api", "GIT: lazygit");
  to("ram-hunk-new");
  host.overlays = [];
  press("enter");
  assert.equal(host.overlays.at(-1)?.props?.role, "hunk-menu", "HUNK's +: the menu");
  to("hunk-tK");
  assert.deepEqual(textOf(withId(KS(), "ram-kb-keys")), ["\u2191\u2193", "move", "\u23ce", "show", "x", "close", "esc", "back"]);
  host.calls = [];
  press("x");
  assert.deepEqual(host.calls, [{ name: "tab.close", args: { id: "tabK" } }], "x: what its \u2715 does");
  to("ram-lang-ext");
  host.overlays = [];
  press("enter");
  assert.equal(host.overlays.at(-1)?.props?.mode, "ext", "LANG's ext: the picker");
  for (let i = 0; i < 20; i++) press("down");
  const last = outlined(KS())[0];
  press("down");
  assert.deepEqual(outlined(KS()), [last], "down stops at the last");
  host.stopped = false;
  press("q");
  assert(!host.stopped, "other keys aren't the column's");
  // Esc: the keyboard back to the terminal, to the pane the tab shown has
  // focused (where it came from, whoever gave the column the keys).
  host.calls = [];
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  press("escape");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }], "Esc: back to the terminal it came from");
  host.focused = null;
  host.calls = [];
  await take("focus"); press("escape");
  assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "right" } }], "(no focused pane known: the way it came)");
  host.focused = { terminal: "t9" };
  host.calls = [];
  await take("focus"); press("escape");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { terminal: "t9" } }], "(a terminal of the layout's own: that one)");
  host.focused = null;
  kt = KS();
  assert(withId(kt, "ram-settings") && !outlined(kt).length, "the keys row again");
  // A click elsewhere takes the keyboard away: the outline goes too.
  await take("focus");
  assert(outlined(KS()).length === 1);
  host.keyboard = null; ks.kb.since -= 1000;
  assert(!outlined(KS()).length && withId(KS(), "ram-settings"), "the keyboard went elsewhere: back to normal");
  // A click in Files (kbClaim()): Herdr moves the keyboard in from the
  // terminal (pane.go left), a step per pane in a tab split side by side; in
  // a zoomed tab the column takes it itself; with it already here, nothing.
  const tab0 = spaces[0].tabs[0], left = { name: "pane.go", args: { direction: "left" } };
  host.calls = [];
  ks.kbClaim();
  assert.deepEqual([host.calls, ks.handle.is_focused()], [[left], false], "one pane: one step left (the keys come with \"focus\")");
  host.calls = []; tab0.panes = 3;
  ks.kbClaim();
  assert.deepEqual(host.calls, [left, left, left], "three panes: up to three steps (one past the column does nothing)");
  host.calls = []; tab0.zoomed = true;
  ks.kbClaim();
  assert.deepEqual([host.calls, ks.handle.is_focused()], [[], true], "a zoomed tab: the column takes them, its zoom stays");
  delete tab0.panes; delete tab0.zoomed;
  host.calls = [];
  ks.kbClaim();
  assert.deepEqual(host.calls, [], "with the keyboard: nothing to ask");
  host.keyboard = null; ks.kb.since -= 1000;
  // ^b S (the column hears "stack"): Herdr hands the keyboard back here as
  // the key bar closes, just after it, and that goes on to the terminal.
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  host.calls = [];
  await take("stack"); await take("focus");
  assert.deepEqual([host.calls, ks.kb, ks.handle.is_focused()], [[{ name: "pane.focus", args: { pane: "p0" } }], null, false],
    "^b S: the handover is passed on, not taken");
  await take("focus");
  assert(ks.handle.is_focused(), "the next \"focus\" (^b h) is taken");
  host.keyboard = null; ks.kb.since -= 1000;
  await take("stack"); ks.leaveAt -= 1000; host.calls = [];
  await take("focus");
  assert.deepEqual([host.calls, ks.handle.is_focused()], [[], true], "a \"focus\" well after ^b S is taken too");
  host.focused = null;
  // In meta the main stick's rows: Enter shows, ← → fold a space.
  host.shared.set("ram.zoom", "meta");
  ks.gitInfo.git[K("/repo/web")] = webGit;
  await take("focus");
  to("all-space-s0");
  assert(textOf(withId(KS(), "ram-kb-keys")).includes("fold"), "a space with files can fold");
  press("left");
  assert(!withId(KS(), "all-file-s0:src/app.ts"), "\u2190 folds it");
  press("left");
  assert(!withId(KS(), "all-file-s0:src/app.ts"), "and again stays folded");
  press("right");
  assert(withId(KS(), "all-file-s0:src/app.ts"), "\u2192 unfolds it");
  host.scrolls = [];
  press("down");
  assert.deepEqual(outlined(KS()), ["all-file-s0:src/app.ts"], "its files come next");
  assert.deepEqual(host.scrolls, [0], "the tree scrolls to the row the keyboard is on (its space's group)");
  host.scrolls = [];
  to("all-space-s1");
  assert.equal(host.scrolls.at(-1), 1, "web's group");
  host.calls = [];
  press("enter");
  assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab1-0" } }], "Enter: web at its BP (SP goes there)");
  press("escape");
  host.shared.set("ram.zoom", "space");
  spaces[0].tabs.pop(); panes.pop(); raw.pop();
  // The strip, the sticks, the peek strip and the hint bar hand the keyboard straight back.
  host.calls = [];
  await send("focus");
  assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "down" } }], "the strip: back down to the terminal");
  for (const role of ["rams", "peek", "hint"]) {
    const before = host.waiting.length, v2 = view({ role });
    assert(host.waiting.length > before, `${role}: it listens for "focus"`);
    const w2 = host.waiting.at(-1);
    host.calls = [];
    w2("focus"); await settle();
    assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "up" } }], `${role}: back up to the terminal`);
    assert(v2);
  }
}
console.log("PASS: keyboard: \"focus\" gives the side column the keyboard (^b h, or a click in Files: kbClaim() asks Herdr, a step per pane, a zoomed tab taking it itself); \u2191\u2193 j k move an outline over every part a click reaches, Enter clicks, x closes, r renames, \u2190 \u2192 fold, Esc goes back to the pane it came from; ^b S passes Herdr's handover on; the bottom row says the keys; the other copies (the hint bar too) hand it back");

// ---- LANG's dialog by keyboard --------------------------------------------------------------
{
  host.lsTree = ["100644 blob a     1200\tsrc/main.rs", "100644 blob b      300\tsrc/lib.rs", "100755 blob c       90\tbuild.sh", ""].join("\0");
  const lp = { role: "lang", space: "s0", top: "/repo/api", machine: null, repo: "herdr", mode: "list", lang: null, overlay: "oK" };
  const lv = view(lp);
  assert(lv.langView.handle.is_focused(), "the dialog takes the keyboard");
  const LV = () => R(lv, lp);
  const lkey = k => { host.stopped = false; withId(LV(), "lang-view").handlers.on_key_down({ key: k }, cx); };
  lkey("down");
  assert.equal(lv.langView.at, 0, "nothing read yet: nothing to move to");
  await settle();
  const lit = t => flatten(t).filter(n => /^lang-(row|file|ext)-\d+$/.test(idOf(n) ?? "") && op(n, "bg")?.[0] === "#ffb5471f").map(idOf);
  assert.deepEqual(lit(LV()), ["lang-row-0"], "the first language is chosen");
  lkey("down");
  assert.deepEqual(lit(LV()), ["lang-row-1"], "down: the next");
  assert(host.stopped);
  lkey("up"); lkey("up");
  assert.deepEqual(lit(LV()), ["lang-row-0"], "up stops at the first");
  lkey("down"); lkey("enter");
  assert.deepEqual([lv.langView.mode, lv.langView.lang, lit(LV())], ["files", "Shell", ["lang-file-0"]], "Enter: its files");
  host.calls = []; host.closed = [];
  lkey("enter");
  assert.deepEqual(host.calls.at(-1), { name: "tab.new", args: { space: "s0", folder: "/repo/api", name: "build.sh",
    argv: ["exec", "sh", "-c", 'exec "${EDITOR:-vi}" "$1"', "sh", "build.sh"] } }, "Enter on a file: $EDITOR");
  assert.deepEqual(host.closed, ["oK"]);
  lkey("left");
  assert.deepEqual([lv.langView.mode, lit(LV())], ["list", ["lang-row-0"]], "\u2190: every language again");
  lkey("down"); lkey("enter"); lkey("backspace");
  assert.equal(lv.langView.mode, "list", "Backspace too");
  host.closed = [];
  lkey("escape");
  assert.deepEqual(host.closed, ["oK"], "Esc closes it");
  host.lsTree = null; host.props = {};
}
console.log("PASS: LANG's dialog: \u2191\u2193 choose, Enter does what a click does, \u2190 or Backspace go back, Esc closes");

// ---- RAM's right-click menu (the layout's terminal_menu) -------------------------------------
{
  assert.equal(layout.terminal_menu, "ram-menu", "a terminal's right-click opens RAM's menu");
  assert.deepEqual(JSON.parse(await read("mods/ram-menu/mod.json")), { place: "none", overlay: { width: 250, height: 300 } });
  for (const icon of ["copy", "paste"]) {
    const art = await read(`mods/ram-menu/${icon}.svg`);
    assert(/viewBox="0 0 24 24"/.test(art) && /stroke="currentColor"/.test(art) && /fill="none"/.test(art), `${icon}.svg: 24 units, tinted`);
  }
  const rm = await import(await load("mods/ram-menu/main.js"));
  const term = keysFile.terminal ?? {};
  const keyOf = action => term["cmd-c"] === action ? "\u2318C" : term["cmd-v"] === action ? "\u2318V" : "";
  const mp = { tab: "pane", target: { pane: "p0", terminal: "t1" }, overlay: "oR" };
  host.props = mp;
  const mv = new rm.default(); mv.init({}, cx);
  assert(mv.handle.is_focused(), "it takes the keyboard");
  const rows = () => flatten(mv.render(cx)).filter(n => /^ram-mi-\d+$/.test(idOf(n) ?? ""));
  const words2 = n => textOf(n).filter(x => !x.endsWith(".svg"));
  assert.deepEqual(rows().map(words2), [["Copy", keyOf("terminal.copy")], ["Paste", keyOf("terminal.paste")], ["Split right", "^b v"],
    ["Split down", "^b -"], ["Zoom", "^b z"], ["Send right-clicks to pane", ""], ["Close pane", "^b x"]], "Copy and Paste, then Herdr's items, each with its key");
  assert.deepEqual(op(rows()[0], "bg"), [host.colors.selected], "the first is chosen");
  // Copy and Paste focus the terminal right-clicked first (they act on the focused one),
  // then the menu closes (closing hands the keyboard to the focused pane).
  host.calls = []; host.closed = []; host.events = [];
  click(mv.render(cx), "ram-mi-0");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }, { name: "terminal.copy", args: {} }]);
  assert.deepEqual(host.events, ["run pane.focus", "run terminal.copy", "close oR"], "in that order: the menu closes last");
  host.calls = []; host.closed = [];
  click(mv.render(cx), "ram-mi-1");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }, { name: "terminal.paste", args: {} }]);
  host.calls = [];
  click(mv.render(cx), "ram-mi-2");
  assert.deepEqual(host.calls, [{ name: "pane.split", args: { direction: "right", pane: "p0" } }], "the others act on that pane");
  // The keyboard: down/up (or j, k) round the ends, Enter runs, Esc closes.
  const mkey = k => { host.stopped = false; withId(mv.render(cx), "ram-menu").handlers.on_key_down({ key: k }, cx); };
  mkey("up");
  assert.deepEqual(op(rows().at(-1), "bg"), [host.colors.selected], "up from the first: the last");
  mkey("j"); mkey("j");
  host.calls = []; host.closed = [];
  mkey("enter");
  assert.deepEqual([host.calls, host.closed], [[{ name: "pane.focus", args: { pane: "p0" } }, { name: "terminal.paste", args: {} }], ["oR"]], "Enter on Paste");
  host.closed = [];
  mkey("escape");
  assert.deepEqual(host.closed, ["oR"]);
  // A sub-agent can go back under its parent; one that sends right-clicks to its program says so.
  raw.push({ address: "kid", parent: "t1", state: "live", labels: { "herdr.right-click": "program" } });
  host.props = { tab: "pane", target: { pane: "p0", terminal: "kid" }, overlay: "oR" };
  const labels2 = rows().map(n => words2(n)[0]);
  assert(labels2.includes("Use Herdr right-click menu") && labels2.includes("Send back to t1"), labels2.join("|"));
  raw.pop();
  // A terminal outside a tab (a layout terminal block): no pane to split, zoom or close.
  host.props = { tab: "pane", target: { pane: "block-x", terminal: "t1" }, overlay: "oR" };
  assert.deepEqual(rows().map(n => words2(n)[0]), ["Copy", "Paste", "Send right-clicks to pane"]);
  host.calls = [];
  click(mv.render(cx), "ram-mi-0");
  assert.deepEqual(host.calls[0], { name: "pane.focus", args: { terminal: "t1" } }, "it's focused by its terminal");
  // How it writes keys.
  assert.deepEqual(["cmd-c", "ctrl-shift-c", "ctrl-b", "alt-x", "cmd-shift-k"].map(rm.pretty), ["\u2318C", "^\u21e7C", "^b", "\u2325X", "\u2318\u21e7K"]);
  host.platform = "linux";
  const linuxKeys = host.keys;
  host.keys = [{ section: "terminal", keys: "ctrl-insert", action: "terminal.copy" }, { section: "terminal", keys: "ctrl-shift-c", action: "terminal.copy" }];
  assert.equal(rm.hint("terminal.copy"), "^\u21e7C", "elsewhere: the one with a letter");
  host.platform = "macos";
  host.keys = [{ section: "terminal", keys: "alt-c", action: "terminal.copy" }, { section: "terminal", keys: "cmd-c", action: "terminal.copy" }];
  assert.equal(rm.hint("terminal.copy"), "\u2318C", "on a Mac: the cmd key");
  host.keys = linuxKeys;
  host.props = {};
}
console.log("PASS: RAM's right-click menu: Copy and Paste (on the terminal right-clicked, then it closes), then Herdr's items with their keys; the keyboard works it");

// ---- RAM's notification card (mods/ram-toast, the layout's root "toast") -----------------------
{
  assert.equal(layout.toast, "ram-toast", "the layout shows Herdr's notices with RAM's card");
  assert.deepEqual(JSON.parse(await read("mods/ram-toast/mod.json")), { place: "none" });
  const rt = await import(await load("mods/ram-toast/main.js"));
  const card = (p, overlay = "oT") => { host.props = { ...p, overlay }; host.closed = []; const v = new rt.default(); v.init({}, cx); return v; };
  const needs = { title: "Claude needs you", body: "api / 1", level: "error", action: { name: "agent.focus", args: { terminal: "t2" } } };
  // On (the default): an agent's card as Herdr draws it; a click goes there.
  host.shared.delete("ram.alerts");
  let v = card(needs);
  assert.deepEqual([host.closed, textOf(v.render(cx))], [[], ["Claude needs you", "api / 1"]], "shown, as Herdr's");
  host.calls = [];
  click(v.render(cx), "toast");
  assert.deepEqual([host.calls, host.closed], [[{ name: "agent.focus", args: { terminal: "t2" } }], ["oT"]], "a click: to the agent, and it closes");
  // Off (RAM's settings): gone before it shows, a "finished" one too.
  host.shared.set("ram.alerts", false);
  for (const p of [needs, { ...needs, title: "Claude finished", level: "info" }]) {
    v = card(p);
    assert.deepEqual([host.closed, withId(v.render(cx), "toast") ?? null], [["oT"], null], `${p.title}: closed at once, nothing drawn`);
  }
  // Every other notice still shows.
  v = card({ title: "pane.split failed", body: "no pane to split", level: "error" });
  assert.deepEqual([host.closed, textOf(v.render(cx))], [[], ["pane.split failed", "no pane to split"]], "an error: shown, off or on");
  v = card({ title: "Settings saved", body: "", level: "info", action: { name: "app.settings", args: {} } });
  assert.deepEqual([host.closed, textOf(v.render(cx))], [[], ["Settings saved"]], "a card with another action: shown");
  // Turned off while one shows: it goes too (once).
  host.shared.delete("ram.alerts");
  v = card(needs);
  host.shared.set("ram.alerts", false);
  v.render(cx); v.render(cx); await settle();
  assert.deepEqual(host.closed, ["oT"], "turned off while it showed: closed");
  host.shared.delete("ram.alerts");
  // Longer than the card: its first line, "Click to read it all", and a click
  // opens it whole (a dialog of this mod), with Copy and Close.
  const long = { title: "Terminal failed to start", body: "zsh: no such file or directory: /opt/tools/bin/thing\nsecond line", level: "error" };
  assert.deepEqual([long, { title: "Short", body: "short" }, { title: "Short", body: "one\ntwo" }, { title: "Two\nlines", body: "" },
    { title: "T".repeat(35), body: "" }, { title: "Short", body: "b".repeat(37) }, { title: "T".repeat(34), body: "b".repeat(36) }].map(rt.cutShort),
    [true, false, true, true, true, true, false], "cut short: a second line, or more than fits");
  v = card(long);
  assert.deepEqual(textOf(v.render(cx)), ["Terminal failed to start", "zsh: no such file or directory: /opt/tools/bin/thing", "Click to read it all"]);
  host.overlays = [];
  click(v.render(cx), "toast");
  assert.deepEqual([host.overlays.at(-1), host.closed], [{ mod: "ram-toast", kind: "dialog", width: 560,
    props: { notice: { title: long.title, body: long.body, level: "error" } } }, ["oT"]], "a click: the whole notice, and the card closes");
  const agentLong = card({ ...needs, body: "a long space name / a long tab name, longer than fits" });
  assert.deepEqual(textOf(agentLong.render(cx)).slice(-1),
    ["a long space name / a long tab name, longer than fits"], "an agent's card cut short goes to the agent (no \"read it all\")");
  host.overlays = []; host.calls = [];
  click(agentLong.render(cx), "toast");
  assert.deepEqual([host.overlays, host.calls, host.closed], [[], [{ name: "agent.focus", args: { terminal: "t2" } }], ["oT"]],
    "its click: to the agent only");
  const nv = card({ notice: { title: long.title, body: long.body, level: "error" } }, "oN");
  const nt = nv.render(cx);
  assert.deepEqual(textOf(nt).slice(0, 3), [long.title, "zsh: no such file or directory: /opt/tools/bin/thing", "second line"], "every line");
  assert.equal(op(withId(nt, "ram-notice-text"), "h"), undefined, "as tall as its text");
  host.clipboard = null;
  click(nt, "ram-notice-copy");
  assert.equal(host.clipboard, `${long.title}\n${long.body}`, "Copy: all of it");
  click(nv.render(cx), "ram-notice-close");
  assert.deepEqual(host.closed, ["oN"], "Close");
  const many = Array.from({ length: 21 }, (_, i) => `line ${i}`).join("\n");
  assert.deepEqual(op(withId(card({ notice: { title: "Many", body: many, level: "info" } }, "oM").render(cx), "ram-notice-text"), "h"), [400],
    "past 20 lines: a box of its own that scrolls");
  // A login notice keeps Herdr's own look: the command and Copy.
  v = card({ title: "Machine needs login", body: "box needs login; run hc machine login box", level: "warning" });
  assert.deepEqual(textOf(v.render(cx)), ["box needs a login: run", "hc machine login box", "Copy"]);
  host.props = {};
}
console.log("PASS: RAM's notification card (the layout's own, mods/ram-toast): Herdr's notices as Herdr draws them, agent cards dropped while RAM's settings turn them off, a notice cut short opened whole on a click");

// ---- Every click has a key: the new ones are bound -------------------------------------------
{
  const bar = keysFile[`mod:${BAR}`];
  const want = { "shift-c": "newmenu", "<": "tab.left", "shift-,": "tab.left", ">": "tab.right", "shift-.": "tab.right",
    "{": "space.earlier", "shift-[": "space.earlier", "}": "space.later", "shift-]": "space.later",
    e: "ram.enter", "shift-i": "ram.bp", "shift-p": "ram.peek", m: "ram.meta", i: "ram.space", r: "ram.hunk", f: "ram.follow",
    g: "lazygit", "/": "rg", d: "ram.changes", b: "layout.toggle:sidebar", w: "navigate", h: "pane.go:left", o: "ram.settings" };
  for (const [k, action] of Object.entries(want)) assert.equal(bar[k], `${BAR}.${action}`, `^b ${k}`);
  // Keys show where their buttons are: HUNK, GIT, search, STACK's row (the views' and
  // the settings button's in their hints).
  host.shared.set("ram.zoom", "space");
  const t5 = R(side, { role: "side" });
  assert(textOf(withId(t5, "ram-git-line")).includes("^b g") && textOf(withId(t5, "ram-hunk-head")).includes("^b r")
    && textOf(withId(t5, "ram-rg")).includes("/") && textOf(t5).includes("^b w"), "GIT ^b g, HUNK ^b r, search /, STACK ^b w");
}
console.log("PASS: keys: C, < >, { }, e, I, P and o are bound after ^b, with the rest; the side column shows its keys by their parts");

// ---- Credits (a click on the strip's space name, ^b R) ---------------------------------------
{
  const C = await import(await load("mods/ram/credits.js"));
  const DIALOG = { mod: "ram", kind: "dialog", width: C.CREDITS_W, props: { role: "credits" } };
  assert.equal(keysFile[`mod:${BAR}`]["shift-r"], `${BAR}.ram.credits`, "^b R: the credits (r is hunk's)");
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  host.shared.set("ram.zoom", "space");
  assert(spaces[0].active && spaces[0].tabs[0].active, "(api shows, at its first tab)");
  // The strip's space name, top left (the strip is the same in both levels): a click
  // opens them, and the press stays there (on the strip it would start a window drag).
  {
    const st = R(map, {}), name = withId(st, "ram-strip-space");
    assert.equal(tip(name), "0x01 api \u00b7 Click: credits  ^b R", "the name says what a click does");
    assert(op(name, "cursor_pointer"), "and looks clickable");
    host.overlays = []; host.stopped = false;
    name.handlers["on_mouse_down:left"]({}, cx);
    assert(host.stopped, "a press on it doesn't drag the window");
    click(st, "ram-strip-space");
    assert.deepEqual(host.overlays, [DIALOG], "the credits, a dialog with no height (Herdr fits it to what's in it)");
  }
  // ^b R: the strip's copy opens them (the key bar sends ram.credits; RAM hears "credits").
  host.waiting = [];
  view({}); await settle();
  host.overlays = [];
  host.waiting.at(-1)("credits"); await settle();
  assert.deepEqual(host.overlays, [DIALOG], "^b R opens the same dialog");
  // The dialog: what RAM is, who made it, its license and its address, nothing else
  // (NOTICE lists what it builds on).
  const props0 = { role: "credits", overlay: "oCr" };
  const cv = view(props0);
  assert(cv.creditsView.handle.is_focused(), "it takes the keyboard");
  const ct = R(cv, props0);
  assert.equal(op(withId(ct, "ram-credits"), "track_focus")?.[0], cv.creditsView.handle, "with its root, so Enter reaches it");
  assert.deepEqual(textOf(ct), ["RAM", "a Herdr layout", "Made by", "Srivatsa Kannan", "Copyright 2026 Srivatsa Kannan \u00b7 Apache License 2.0",
    "github.com/officialparacite/herdr-ram", "\u2197", "Enter", "close", "Esc", "close"], "only these, in this order");
  // Its hint line along the bottom: its key, and its close button at the end.
  assert.deepEqual(textOf(withId(ct, "ram-dialog-hint")), ["Enter", "close", "Esc", "close"]);
  assert.equal(idOf(withId(ct, "ram-dialog-hint").kids.at(-1)), "credits-close", "the close button ends the line");
  assert(op(withId(ct, "ram-dialog-hint"), "h")[0] >= op(withId(ct, "credits-close"), "h")[0] + 2 * 1.25 + 1, "and has room for it");
  assert.deepEqual(textOf(withId(ct, "credits-author")), ["Srivatsa Kannan"], "the real name");
  // As wide as its longest line, no wider: every line fits inside its padding and
  // border (nothing truncates), and the longest leaves less than 10 px.
  const inner = C.CREDITS_W - 2 - 2 * 14 * 1.25, widths = withId(ct, "ram-credits").kids.map(part => widthOf(part));
  withId(ct, "ram-credits").kids.forEach((part, k) => assert(widths[k] <= inner, `${textOf(part).join(" ")}: ${widths[k]} > ${inner}`));
  assert(inner - Math.max(...widths) < 10, `${C.CREDITS_W} wide for a longest line of ${Math.max(...widths)}`);
  assert(C.CREDITS_W < 500, `${C.CREDITS_W}: narrower than with the thanks list (625)`);
  // The address opens that page in the browser; Close, Enter and Esc close it.
  host.urls = []; host.stopped = false;
  click(ct, "credits-repo");
  assert.deepEqual(host.urls, [C.REPO], "the address opens in the browser");
  assert(host.stopped && tip(withId(ct, "credits-repo")) === "RAM's repo \u00b7 Click: open it in your browser");
  withId(ct, "credits-repo").handlers.on_hover(true, cx);
  assert.deepEqual(textOf(withId(R(cv, props0), "ram-dialog-hint")), ["RAM's repo \u00b7 Click: open it in your browser", "Esc", "close"],
    "on the address: its hint on the line, the close button still at its end");
  withId(ct, "credits-repo").handlers.on_hover(false, cx);
  assert.equal(C.REPO, "https://github.com/officialparacite/herdr-ram");
  host.closed = [];
  click(ct, "credits-close");
  assert.deepEqual(host.closed, ["oCr"], "Close closes it");
  assert.equal(tip(withId(ct, "credits-close")), "Close the credits (Enter or Esc too)");
  const keyDown = withId(ct, "ram-credits").handlers.on_key_down;
  host.closed = []; host.stopped = false;
  keyDown({ keystroke: "a", key: "a" }, cx);
  assert(!host.closed.length && !host.stopped, "other keys do nothing");
  for (const k of ["enter", "escape"]) {
    host.closed = []; host.stopped = false;
    keyDown({ keystroke: k, key: k }, cx);
    assert(host.closed.length === 1 && host.stopped, `${k} closes it`);
  }
  host.props = {};
}
console.log("PASS: credits: a click on the strip's space name or ^b R opens them (RAM, who made it, its license and its address, which opens in the browser), as wide as their longest line; Close, Enter and Esc close them");

// ---- Find: the bottom row's fourth button, Herdr's find bar in the terminal you're in -----------
{
  const UI = await import(await load("mods/ram/ui.js"));
  const keysWas = host.keys;
  if (keysFile.terminal?.["ctrl-shift-f"] === "terminal.search") assert.equal(UI.terminalKey("terminal.search"), "^\u21e7F", "the owner's ctrl-shift-f");
  // As the right-click menu writes keys: on a Mac the cmd- one, else the shortest with a letter.
  const tk = (list, platform = "macos") => {
    host.keys = list.map(keys => ({ section: "terminal", keys, action: "terminal.search" }));
    host.platform = platform;
    const k = UI.terminalKey("terminal.search");
    host.platform = "macos";
    return k;
  };
  assert.equal(tk(["alt-f", "cmd-f"]), "\u2318F", "a Mac: the cmd- one");
  assert.equal(tk(["alt-f", "cmd-f"], "linux"), "\u2325F", "elsewhere the shortest that ends in a letter");
  assert.equal(tk(["ctrl-shift-f", "alt-f"], "linux"), "\u2325F", "the shortest");
  assert.equal(tk(["f3", "ctrl-shift-f"], "linux"), "^\u21e7F", "with a letter over a shorter one without");
  assert.equal(tk(["f3"]), "f3", "else the one there is");
  assert.equal(tk([]), "", "none");
  host.keys = [{ section: "global", keys: "alt-shift-f", action: "terminal.search" }];
  assert.equal(UI.terminalKey("terminal.search"), "\u2325\u21e7F", "global keys count too");
  host.keys = [{ section: "mod:other", keys: "f", action: "terminal.search" }];
  assert.equal(UI.terminalKey("terminal.search"), "", "a mod's own keys don't");
  host.keys = [{ section: "terminal", keys: "ctrl-shift-f", action: "terminal.search" }, ...keysWas.filter(k => k.action !== "terminal.search")];
  host.shared.set("ram.zoom", "space");
  side.size = { width: 340, height: 700 };
  const row = t => flatten(t).find(n => n.kids.some(k => idOf(k) === "ram-settings"));
  let kt = R(side, { role: "side" });
  assert.deepEqual(row(kt).kids.map(idOf), ["ram-settings", "ram-keys", "ram-commands", "ram-find"], "on Settings, Keys and Commands' line, last");
  assert.deepEqual(row(kt).kids.map(tip), ["Settings: Herdr's own \u00b7 Click: open them  ^b s", "Keys: every key \u00b7 Click: the list  ^b ?",
    "Commands: every command \u00b7 Click: the palette  ^b :",
    "Find: search this terminal (its screen and scrollback) \u00b7 Click: the find bar  ^\u21e7F"]);
  assert.deepEqual(textOf(withId(kt, "ram-find")), ["mods/ram/find.svg", "^\u21e7F"], "its own icon and its key");
  // Keys opens RAM's own list (Files' keys too), as ^b ? does in RAM, not Herdr's.
  host.overlays = []; host.calls = [];
  click(kt, "ram-keys");
  assert.equal(host.overlays.at(-1)?.props?.role, "keys", "Keys: RAM's key list");
  assert(!host.calls.some(c => c.name === "app.help"), "not Herdr's help");
  assert.notEqual(textOf(withId(kt, "ram-commands"))[0], "mods/ram/find.svg", "not Commands' magnifier");
  // Each button gets an equal share of the row; the keys show while the widest fits its
  // share, else only the icons (the hints keep the keys).
  const share = w => (w - 2 - 2 * 4 * 1.25 - 3 * 2 * 1.25) / 4;
  const contentW = n => widthOf({ ...n, ops: n.ops.filter(([k]) => k !== "flex_1") });
  let shownAt = null;
  for (let w = 240; w <= 420; w += 1) {
    side.size = { width: w, height: 700 };
    const kids = row(R(side, { role: "side" })).kids, texts = kids.map(n => textOf(n).length);
    assert(texts.every(n => n === texts[0]), `${w}: all or none`);
    if (texts[0] === 2) { shownAt ??= w; assert(kids.every(n => contentW(n) <= share(w)), `${w}: each fits its share`); }
    else assert(shownAt === null, `${w}: once the keys fit they stay`);
  }
  assert(shownAt > 240 && shownAt <= 340, `the keys show from ${shownAt} px: the column's least is icons only, its usual width has them`);
  side.size = { width: 240, height: 700 };
  kt = R(side, { role: "side" });
  assert.deepEqual(textOf(row(kt)), ["mods/workspace-chrome/settings.svg", "frame/settings/keyboard.svg", "mods/workspace-chrome/search.svg", "mods/ram/find.svg"],
    "at 240 px: only the icons");
  assert.equal(hintOn(withId(kt, "ram-find")).key, "^\u21e7F", "the hint keeps the key");
  // With no key for it: its word, and the hint says what it does.
  host.keys = keysWas.filter(k => k.action !== "terminal.search");
  side.size = { width: 340, height: 700 };
  kt = R(side, { role: "side" });
  assert.deepEqual([textOf(withId(kt, "ram-find")).at(-1), tip(withId(kt, "ram-find"))],
    ["Find", "Find: search this terminal (its screen and scrollback) \u00b7 Click: the find bar"]);
  host.keys = [{ section: "terminal", keys: "ctrl-shift-f", action: "terminal.search" }, ...host.keys];
  kt = R(side, { role: "side" });
  // The terminal you're in: its find bar, whichever part has the keyboard.
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", shown: null, agent: null, cwd: null };
  host.calls = []; host.stopped = false;
  click(kt, "ram-find");
  assert.deepEqual(host.calls, [{ name: "terminal.search", args: undefined }], "Herdr's find bar in that terminal");
  assert(host.stopped);
  // The tab's focused pane is a panel: its first terminal first.
  const panesWas = host.panes;
  host.panes = [{ pane: "pM", terminal: null, mod: "files", tab: "tab0-0", title: "files", focused: true },
    { pane: "pX", terminal: "tX", tab: "tab0-1", title: "zsh", focused: false },
    { pane: "pA", terminal: "tA", tab: "tab0-0", title: "zsh", focused: false },
    { pane: "pB", terminal: "tB", tab: "tab0-0", title: "zsh", focused: false }];
  host.focused = { space: "s0", tab: "tab0-0", pane: "pM", terminal: null, shown: null, agent: null, cwd: null };
  host.calls = [];
  click(kt, "ram-find");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "pA" } }, { name: "terminal.search", args: undefined }], "a panel: the tab's first terminal");
  // Nothing focused: the shown tab's.
  host.focused = null; host.calls = [];
  click(kt, "ram-find");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "pA" } }, { name: "terminal.search", args: undefined }], "no focus: the shown tab's");
  // A tab with no terminal: Herdr's own answer (nothing to search).
  host.panes = [{ pane: "pM", terminal: null, mod: "files", tab: "tab0-0", title: "files", focused: true }];
  host.focused = { space: "s0", tab: "tab0-0", pane: "pM", terminal: null, shown: null, agent: null, cwd: null };
  host.calls = [];
  click(kt, "ram-find");
  assert.deepEqual(host.calls, [{ name: "terminal.search", args: undefined }], "no terminal: Herdr says so");
  host.panes = panesWas;
  // meta's side column (the main stick) has the same row.
  host.shared.set("ram.zoom", "meta");
  side.size = { width: 390, height: 700 };
  assert.deepEqual(row(R(side, { role: "side" })).kids.map(idOf), ["ram-settings", "ram-keys", "ram-commands", "ram-find"], "meta has it too");
  host.shared.set("ram.zoom", "space");
  side.size = { width: 300, height: 700 };
  host.keys = keysWas; host.focused = null; host.calls = [];
}
console.log("PASS: Find: the bottom row's fourth button opens Herdr's find bar in the terminal you're in (a panel: its tab's first terminal), its key as the right-click menu writes it (^\u21e7F); a narrow column shows only the icons");

// ---- Inactive window, empty state, text ---------------------------------------------------
spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
host.active = false;
host.shared.set("ram.zoom", "meta");
assert.equal(motions(R(map, {})).length, 0);
assert.equal(motions(RR()).length, 0, "the sticks' lights wait too");
assert.equal(motions(R(side, { role: "side" })).length, 0);
host.shared.set("ram.zoom", "space");
assert.equal(motions(R(map, {})).length, 0);
assert.equal(motions(R(side, { role: "side" })).length, 0);
host.active = true;
assert(motions(R(side, { role: "side" })).length > 0);
host.shared.set("ram.zoom", "meta");
assert(motions(RR()).length > 0, "active again: the sticks' lights pulse");
host.shared.set("ram.zoom", "space");
Object.assign(host, { spaces: [], panes: [], agents: [], raw: [], calls: [] });
host.storage.clear();  // no exit history: nothing retained from closed spaces
for (const role of [{}, { role: "side" }, { role: "peek" }, { role: "rams" }, { role: "lang" }, { role: "git-init" }, { role: "credits" },
  { role: "settings" }, { role: "hint" }]) {
  const v = view(role);
  assert(v.render(cx), JSON.stringify(role));
}
assert(textOf(view({ role: "side" }).render(cx)).includes("No space yet"));
assert(withId(view({}).render(cx), "ram-level-meta"));
host.shared.set("ram.zoom", "meta");
assert(textOf(view({ role: "rams" }).render(cx)).includes("No regions yet: open a space to allocate one."));
assert(textOf(view({ role: "side" }).render(cx)).includes("STACK \u2193  0"), "meta's main stick with nothing open");
await settle();
assert(!host.calls.some(c => !c.name.startsWith("layout.")), "an empty window runs nothing but sizes");
for (const file of ["mods/ram/main.js", "mods/ram/ui.js", "mods/ram/all.js", "mods/ram/hunk.js", "mods/ram/model.js", "mods/ram/git.js", "mods/ram/langs.js",
  "mods/ram/pointers.js", "mods/ram/procs.js", "mods/ram/gitinit.js", "mods/ram/credits.js", "mods/ram/settings.js", "mods/ram/files.js", "mods/ram/find.svg",
  "mods/ram/sliders.svg", "mods/ram/mod.json", "mods/ram-menu/main.js", "mods/ram-menu/mod.json", "mods/ram-menu/copy.svg", "mods/ram-menu/paste.svg",
  "mods/ram-toast/main.js", "mods/ram-toast/mod.json", "mods/ram/filekeys.js", "mods/ram/keys.js", "mods/ram/fileops.js",
  ...["folder", "file", "monitor", "trash", "terminal"].map(n => `mods/ram/icons/${n}.svg`),
  "layouts/ram.json", "layouts/ram.svg", "themes/ram.json", `mods/${BAR}/main.js`]) {
  const content = await read(file);
  assert(!/\/(?:Users|home)\/[^/\s]+/.test(content), `private home path in ${file}`);
  assert(!/[\u2013\u2014]/u.test(content), `en/em dash in ${file}`);
}
// No tooltips (the user found them irritating): the hint bar says it instead, each
// hint on one line, and no part has two hover handlers (GPUI keeps only one).
for (const file of ["main.js", "ui.js", "all.js", "hunk.js", "langs.js", "gitinit.js", "credits.js", "search.js", "settings.js", "files.js"])
  assert(!(await read(`mods/ram/${file}`)).includes(".tooltip("), `no tooltips in ${file}`);
assert(!(await read("mods/ram-toast/main.js")).includes(".tooltip("), "no tooltips in RAM's notification card either");
Object.assign(host, { spaces, panes, agents: agentList, raw });
for (const zoom of ["meta", "space"]) {
  host.shared.set("ram.zoom", zoom);
  for (const [copy, role] of [[map, {}], [side, { role: "side" }], [rams, { role: "rams" }]]) {
    const tree = R(copy, role), tips = hintsIn(tree);
    assert(!flatten(tree).some(n => n.ops.some(([k]) => k === "tooltip")), `${zoom} ${role.role ?? "map"}: no tooltips`);
    assert(tips.length > 5 && tips.every(t => !String(t).includes("\n")), `${zoom} ${role.role ?? "map"}: ${tips.find(t => String(t).includes("\n"))}`);
  }
}
assert.deepEqual(host.twoHovers ?? [], [], "no part has two hover handlers");
host.shared.set("ram.zoom", "space");
Object.assign(host, { spaces: [], panes: [], agents: [], raw: [] });
console.log("PASS: animations stop while inactive; every role builds with nothing open; no tooltips, one-line hints; no home paths or long dashes");
// ---- ⌘+ and ⌘-: every terminal's text a size bigger or smaller -----------------------
{
  const keysNow = JSON.parse(await read("keys.json"));
  // RAM's global keys are there (a home they were merged into has its own too).
  const want = { "ctrl-b": `mod.open:${BAR}`, "cmd-=": `mod.open:${BIG}`, "cmd-+": `mod.open:${BIG}`, "cmd--": `mod.open:${SMALL}` };
  assert.deepEqual(Object.fromEntries(Object.keys(want).map(k => [k, keysNow.global[k]])), want,
    "⌘= and ⌘+ (one key on a US keyboard) make it bigger, ⌘- smaller");
  for (const [section, m] of Object.entries(keysNow))
    if (section !== "global") assert(!["cmd-=", "cmd-+", "cmd--"].some(k => k in m), `${section} doesn't take ⌘+ or ⌘- back`);
  assert.equal(keysNow[`mod:${BAR}`]["+"], `${BAR}.app.zoom_in`, "^b + still zooms everything");
  // In a Herdr home kept in git with an allowlist .gitignore, both mods are tracked.
  const ignore = (await has(".gitignore")) ? await read(".gitignore") : "";
  if (ignore.includes("!/mods/")) assert(ignore.includes(`!/mods/${BIG}/\n!/mods/${SMALL}/`), "both are tracked");
  const SETTINGS = "/home/tester/.config/herdr-app/settings.json";
  const mods = {};
  for (const name of [BIG, SMALL]) {
    const spec = JSON.parse(await read(`mods/${name}/mod.json`));
    // A width or height of 1 would be the whole window ("up to 1: a share of the window").
    assert.deepEqual([spec.place, spec.overlay], ["none", { kind: "window", frame: "none" }],
      `${name}: never docked; an empty frameless window, which doesn't take the keyboard`);
    mods[name] = await import(url(swap(await read(`mods/${name}/main.js`))));
  }
  const fnOf = src => src.slice(src.indexOf("export async function step"), src.indexOf("export default class"));
  const [big, small] = await Promise.all([BIG, SMALL].map(n => read(`mods/${n}/main.js`)));
  assert.equal(fnOf(big), fnOf(small), "the twins share one step()");
  assert(big.includes("const STEP = 1;") && small.includes("const STEP = -1;"));
  const person = '{\n  "zoom": 0.8,\n  "sounds": {\n    "enabled": true\n  },\n  "font_size": 16.0,\n  "font_ligatures": false\n}\n';
  host.files = { [SETTINGS]: person }; host.writes = [];
  assert.equal(await mods[BIG].step(), 17);
  assert.deepEqual(JSON.parse(host.files[SETTINGS]), { zoom: 0.8, sounds: { enabled: true }, font_size: 17, font_ligatures: false },
    "font_size one bigger, the rest kept");
  assert.deepEqual(Object.keys(JSON.parse(host.files[SETTINGS])), ["zoom", "sounds", "font_size", "font_ligatures"], "in its order");
  assert(host.files[SETTINGS].endsWith("}\n") && host.files[SETTINGS].includes('\n  "zoom": 0.8,'), "written as Settings writes it");
  assert.equal(await mods[SMALL].step(), 16);
  assert.equal(await mods[SMALL].step(), 15);
  assert.equal(host.writes.length, 3);
  host.files[SETTINGS] = '{ "font_size": 32 }'; host.writes = [];
  assert.equal(await mods[BIG].step(), 32);
  host.files[SETTINGS] = '{ "font_size": 8 }';
  assert.equal(await mods[SMALL].step(), 8);
  assert.equal(host.writes.length, 0, "at 32 or 8 (Settings' range) nothing changes");
  host.files[SETTINGS] = '{ "zoom": 0.8 }';
  assert.equal(await mods[BIG].step(), 15, "no font_size yet: Herdr's 14, one bigger");
  host.files[SETTINGS] = null;
  assert.equal(await mods[SMALL].step(), 13, "no settings.json: one made");
  for (const broken of ["{ zoom: 0.8", "[1, 2]", "7"]) {
    host.files[SETTINGS] = broken; host.writes = [];
    assert.equal(await mods[BIG].step(), null);
    assert.deepEqual([host.writes.length, host.files[SETTINGS]], [0, broken], `${broken}: left alone`);
  }
  // Someone wrote the file between the read and the write: it reads again and builds on theirs.
  host.files[SETTINGS] = '{ "font_size": 16 }';
  host.staleOnce = '{ "font_size": 20, "zoom": 1.1 }';
  assert.equal(await mods[BIG].step(), 21);
  assert.deepEqual(JSON.parse(host.files[SETTINGS]), { font_size: 21, zoom: 1.1 });
  // Opened by its key (an overlay): one step, then it closes itself. Anywhere else, nothing.
  host.files[SETTINGS] = person; host.writes = []; host.closed = [];
  host.props = { overlay: "oT" };
  const opened = new mods[BIG].default(); opened.init({}, cx);
  await settle();
  assert.deepEqual([JSON.parse(host.files[SETTINGS]).font_size, host.closed], [17, ["oT"]]);
  assert(opened.render(cx), "it draws nothing much");
  host.props = {}; host.writes = []; host.reads = [];
  new mods[SMALL].default().init({}, cx);
  await settle();
  assert.deepEqual([host.writes.length, host.reads.length, host.closed], [0, 0, ["oT"]], "not opened by its key (herdr-app check): nothing");
  host.props = { overlay: "oU" };
  new mods[SMALL].default().init({}, cx);
  await settle();
  assert.deepEqual([JSON.parse(host.files[SETTINGS]).font_size, host.closed], [16, ["oT", "oU"]]);
  host.files = {}; host.props = {};
  for (const file of [`mods/${BIG}/main.js`, `mods/${SMALL}/main.js`, `mods/${BIG}/mod.json`, `mods/${SMALL}/mod.json`]) {
    const content = await read(file);
    assert(!/\/(?:Users|home)\/[^/\s]+/.test(content) && !/[\u2013\u2014]/u.test(content), file);
  }
}
console.log("PASS: ⌘+ and ⌘- (cmd-= cmd-+ cmd--): every terminal's text a size bigger or smaller in settings.json, as Settings does it (8 to 32, the rest kept, a broken file left alone); ^b + still zooms everything");
// ---- The ctrl-b bar ------------------------------------------------------------------
const { default: Prefix } = await import(url(swap(await read(`mods/${BAR}/main.js`))));
const cx2 = { ...cx, focus_handle: () => ({ focus() {} }), timer: { ...cx.timer, after: () => {} } };
host.props = { overlay: "o1" };
host.shared.set("layout", "ram");
const bar = new Prefix(); bar.init({}, cx2);
let barText = textOf(bar.render(cx2));
assert(barText.includes("RAM") && barText.includes("SP\u25b8") && barText.includes("hunk") && barText.includes("r"), barText);
assert(!barText.includes("meta"), "the views by their pointers' marks, not meta and space (the next check: m SP\u25b8, i BP\u25b8)");
assert(barText.includes("follow") && barText.includes("f") && barText.includes("rift") && barText.includes("d"), "f follow, d rift");
{
  // Each key right before what it does (the bar writes shift-i as I).
  const pair = (k, label) => barText.some((x, i) => x === k && barText[i + 1] === label);
  const zoomWas = host.shared.get("ram.zoom");
  host.shared.set("ram.zoom", "space");
  barText = textOf(bar.render(cx2));
  for (const [k, label] of [["e", "enter"], ["I", "BP here"], ["P", "peek"], ["C", "new\u2026"], ["<", "move \u2190"], [">", "move \u2192"],
    ["{", "move \u2191"], ["}", "move \u2193"], ["m", "SP\u25b8"], ["i", "BP\u25b8"], ["r", "hunk"], ["R", "credits"], ["o", "settings"],
    ["F", "files"], ["S", "stack"], ["d", "rift"]])
    assert(pair(k, label), `${k} ${label}`);
  // In meta, P hides the sticks under its terminal.
  host.shared.set("ram.zoom", "meta");
  barText = textOf(bar.render(cx2));
  assert(pair("P", "sticks") && !barText.includes("peek"), "meta: P sticks");
  host.shared.set("ram.zoom", zoomWas);
  barText = textOf(bar.render(cx2));
}
assert(!barText.includes("changes") && !barText.includes("diff"), "the bar says rift, as the main stick's button does");
assert(barText.includes("^b") && !barText.some(x => /ctrl-b/.test(x)), `the bar writes the prefix as ^b: ${barText}`);
assert(barText.includes("send ^b"), "even the passthrough");
assert(barText.includes("git") && barText.includes("g") && barText.includes("lazygit"), "git: g lazygit");
assert(barText.indexOf("git") < barText.indexOf("RAM"), "git before RAM's own keys");
host.shared.set("layout", "traveler");
barText = textOf(bar.render(cx2));
assert(!barText.includes("RAM") && !barText.includes("meta") && !barText.includes("BP here"), barText);
assert(barText.includes("new\u2026") && barText.includes("move \u2190"), "C, < > and { } work in every layout");
assert(barText.includes("git") && barText.includes("lazygit"), "g lazygit shows in every layout");
assert(barText.includes("^b") && !barText.some(x => /ctrl-b/.test(x)), "every layout's bar says ^b");
// ^b g outside RAM: lazygit in a new tab at the focused terminal's repo, labelled
// so ^b g finds it again; the bar stays up until git answered.
const prefixMod = await import(url(swap(await read(`mods/${BAR}/main.js`))));
Object.assign(host, { spaces, panes, agents: agentList, raw });  // the fixtures again (the empty-state check cleared them)
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/repo/api" };
host.calls = []; host.notes = []; host.closed = [];
const bar2 = new prefixMod.default(); host.props = { overlay: "o9" }; bar2.init({}, cx2);
bar2.finish("lazygit", cx2);
await settle();
const lazyArgv = ["exec", "sh", "-c", 'hc label "$HC_TERMINAL_ID" "ram.lazygit=$PWD" >/dev/null 2>&1; exec lazygit'];
assert.deepEqual(host.calls.at(-1), { name: "tab.new", args: { space: "s0", name: "lazygit api", folder: "/repo/api", argv: lazyArgv } },
  "named after the repo; it labels itself with its folder");
assert.deepEqual(host.closed, ["o9"], "then the bar closes");
assert.deepEqual(prefixMod.LAZY_ARGV, lazyArgv);
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/home/tester/notes" };
host.calls = []; host.notes = []; host.overlays = [];
await prefixMod.lazygitHere();
assert.deepEqual([host.calls.length, host.overlays.at(-1)], [0, { mod: "ram", kind: "dialog", width: 520, height: 340,
  props: { role: "git-init", space: "s0", name: "api", folder: "/home/tester/notes", machine: null } }],
  "not a repo: RAM's GIT dialog, in any layout");
assert.equal(host.notes.length, 0);
// git can't be asked (a machine that's away): lazygit there, which asks itself.
host.execHook = command => { if (command === "git") throw new Error("unreachable"); };
host.overlays = [];
await prefixMod.lazygitHere();
assert.deepEqual([host.overlays.length, host.calls.at(-1)?.args?.folder], [0, "/home/tester/notes"]);
host.execHook = null; host.calls = [];
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "" };
spaces[0].folder = ""; host.calls = [];
await prefixMod.lazygitHere();
assert.deepEqual([host.calls.length, host.notes.at(-1)?.title], [0, "Nowhere for lazygit"], "no folder at all: nowhere");
spaces[0].folder = "/repo/api";
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/repo/api" };
raw.push({ address: "tLZ", state: "live", created_ms: 9900, labels: { "ram.lazygit": "/repo/api" } });
panes.push({ pane: "pLZ", terminal: "tLZ", tab: "tab0-1", title: "lazygit", status: null, focused: false, program: { name: "lazygit" } });
host.calls = [];
await prefixMod.lazygitHere();
assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab0-1" } }, "one already open for this repo: show it");
raw.at(-1).labels = { "ram.lazygit": "/repo/web" };
await prefixMod.lazygitHere();
assert.equal(host.calls.at(-1).name, "tab.new", "the open one is another repo's: a new one");
raw.pop(); panes.pop();
host.shared.set("layout", "ram"); host.calls = [];
const bar3 = new prefixMod.default(); bar3.init({}, cx2);
bar3.finish("lazygit", cx2);
assert.deepEqual(host.calls.at(-1), { name: "ram.git", args: {} }, "in RAM, RAM opens it (its own repo choice)");
// ^b ? in RAM: RAM's own key list (it has Files' keys too, which keys.json
// doesn't know); elsewhere Herdr's.
const barHelp = new prefixMod.default(); barHelp.init({}, cx2);
barHelp.finish("app.help", cx2);
assert.deepEqual(host.calls.at(-1), { name: "ram.keys", args: {} }, "^b ? in RAM: RAM's key list");
host.shared.set("layout", "traveler");
const barHelp2 = new prefixMod.default(); barHelp2.init({}, cx2);
barHelp2.finish("app.help", cx2);
assert.deepEqual(host.calls.at(-1), { name: "app.help", args: {} }, "elsewhere: Herdr's");
// ^b / the same way: RAM's search window over the window, for the terminal you're in
// (its folder and its repo's top), in any layout; in RAM, RAM's ram.rg.
host.shared.set("layout", "traveler");
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/repo/api/src" };
host.calls = []; host.closed = []; host.overlays = [];
const bar6 = new prefixMod.default(); host.props = { overlay: "o11" }; bar6.init({}, cx2);
bar6.finish("rg", cx2);
await settle();
const so = host.overlays.at(-1);
assert.deepEqual(so, { mod: "ram", kind: "dialog", width: 0.9, height: 0.86, props: { role: "search", at: so?.props?.at, space: "s0",
  name: "api", machine: null, target: { pane: "p0", terminal: "t1" }, folder: "/repo/api/src", repo: "/repo/api" } },
  "RAM's search window (as RAM opens it), for the terminal you're in");
assert.equal(host.shared.get("ram.search.top"), so.props.at, "the newest window's mark");
assert.deepEqual(host.closed, ["o11"], "then the bar closes");
assert.equal(host.calls.filter(c => c.name === "tab.new").length, 0, "no tab");
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/home/tester/notes" };
host.overlays = [];
await prefixMod.searchHere();
assert.deepEqual([host.overlays.at(-1)?.props?.folder, host.overlays.at(-1)?.props?.repo], ["/home/tester/notes", null], "not a repo: that folder");
host.focused = { space: "s0", tab: "tab0-0", pane: "pX", terminal: null, cwd: "/home/tester/elsewhere" };
host.overlays = [];
await prefixMod.searchHere();
assert.deepEqual([host.overlays.at(-1)?.props?.folder, host.overlays.at(-1)?.props?.target], ["/repo/api", null],
  "no terminal has the keyboard: the space's folder, and picks are copied");
spaces[0].folder = ""; host.overlays = []; host.notes = [];
await prefixMod.searchHere();
assert.deepEqual([host.overlays.length, host.notes.at(-1)?.title], [0, "Nowhere to search"], "no folder at all: nowhere");
spaces[0].folder = "/repo/api";
// The key's other way in (finish without a task context: runCommand) does the same.
host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1", cwd: "/repo/api" };
host.overlays = []; host.calls = [];
const bar8 = new prefixMod.default(); bar8.init({}, cx2);
bar8.finish("rg"); await settle();
assert.equal(host.overlays.at(-1)?.props?.role, "search", "outside RAM: the window, not ram.rg");
host.shared.set("layout", "ram"); host.calls = [];
const bar7 = new prefixMod.default(); bar7.init({}, cx2);
bar7.finish("rg", cx2);
assert.deepEqual(host.calls.at(-1), { name: "ram.rg", args: {} }, "in RAM, RAM opens it");
barText = textOf(bar.render(cx2));
assert(barText.includes("search") && barText.includes("/") && !barText.includes("rg-fzf"), "search: / search");
// The bar's own commands: ^b < > move the tab, ^b { } the space, ^b C the new-tab menu;
// in RAM ^b ( ) show a space at its BP, as clicking it does.
{
  const runBar = c => { host.calls = []; host.overlays = []; const b = new prefixMod.default(); b.init({}, cx2); b.finish(c); };
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  host.shared.set("layout", "traveler");
  runBar("tab.left");
  assert.deepEqual(host.calls, [], "the first tab can't go further left");
  runBar("tab.right");
  assert.deepEqual(host.calls, [{ name: "tab.move", args: { id: "tab0-0", index: 2 } }], "^b >: one place right");
  host.focused = { space: "s0", tab: "tab0-1", pane: "p1", terminal: "t2" };
  runBar("tab.left");
  assert.deepEqual(host.calls, [{ name: "tab.move", args: { id: "tab0-1", index: 1 } }], "^b <: one place left");
  runBar("tab.right");
  assert.deepEqual(host.calls, [], "the last can't go right");
  host.focused = { space: "s1", tab: "tab1-0", pane: "p5", terminal: "t6" };
  runBar("space.earlier");
  assert.deepEqual(host.calls, [{ name: "space.move", args: { id: "s1", index: 1 } }], "^b {: one place up");
  runBar("space.later");
  assert.deepEqual(host.calls, [{ name: "space.move", args: { id: "s1", index: 3 } }], "^b }: one place down");
  runBar("newmenu");
  assert.deepEqual([host.calls, host.overlays], [[{ name: "space.select", args: { id: "s1" } }],
    [{ mod: "new-menu", kind: "popup", width: 250, height: 512 }]], "^b C: the + menu, in the space you're in");
  runBar("space.next");
  assert.deepEqual(host.calls, [{ name: "space.next", args: {} }], "outside RAM ^b ) is Herdr's");
  host.shared.set("layout", "ram");
  host.shared.set("ram.bp", { s2: "tab2-1" });
  runBar("space.next");
  assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab2-1" } }], "in RAM: the next space at its BP");
  runBar("space.prev");
  assert.deepEqual(host.calls, [{ name: "space.select", args: { id: "s0" } }], "no BP kept there yet: the space as it is");
  host.shared.set("ram.bp", { s0: "tab0-0" });
  for (const [c, cmd] of [["ram.enter", "enter"], ["ram.bp", "bp"], ["ram.peek", "peek"], ["ram.files", "files"], ["ram.stack", "stack"]]) {
    runBar(c);
    assert.deepEqual(host.calls, [{ name: c, args: {} }], `${c} goes to RAM (which hears it as ${cmd})`);
  }
  // A key's command runs before the bar closes (as RAM's right-click menu does
  // it): closing first would hand the keyboard back to a mod block that had it
  // (RAM's side column) before a move away ran, and it would take it back.
  for (const c of ["pane.go:right", "tab.next", "ram.stack", "app.settings"]) {
    host.events = []; host.props = { overlay: "oB" };
    const b = new prefixMod.default(); b.init({}, cx2); b.finish(c);
    assert.deepEqual(host.events, [`run ${c.split(":")[0]}`, "close oB"], `${c}: it runs, then the bar closes`);
  }
  // Herdr refuses a command whose arguments are wrong at once (run throws: a
  // pane given as a number, from a keys.json key such as "pane.focus:3"). The
  // bar still closes, or it would sit over the window taking every key and
  // click until Esc; the error still goes on to Herdr's log.
  host.commands = [{ name: "pane.focus", args: [{ name: "pane", required: false }, { name: "terminal", required: false }] }];
  host.events = []; host.props = { overlay: "oB" };
  const refused = new prefixMod.default(); refused.init({}, cx2);
  assert.throws(() => refused.finish("pane.focus:3"), /argument pane must be a string/, "Herdr refuses it");
  assert.deepEqual(host.events, ["close oB"], "and the bar closes all the same");
  host.commands = undefined;
  host.props = {};
  assert.equal(keysFile[`mod:${BAR}`]["shift-s"], `${BAR}.ram.stack`, "^b S: the stack");
  assert.equal(keysFile[`mod:${BAR}`]["shift-f"], `${BAR}.ram.files`, "^b F: Files");
}
host.focused = null;
console.log("PASS: the ^b bar (every layout) lists g lazygit and / search (they work everywhere), C, < > and { }, and RAM's keys under RAM only while RAM shows");
// ^b w: navigate mode, as in the Herdr TUI, each move shown at once: j/k through the
// spaces (the layout's own list marks the one it's on), h/l through that space's
// tabs, H J K L the panes; Enter stays, Esc goes back. No picker.
{
  const lastOp = (n, key) => [...(n?.ops ?? [])].reverse().find(([k]) => k === key)?.slice(1);
  // Each check finds its row first, so a "not marked" can't pass on a row that isn't there.
  const must = (tree, id) => { const n = withId(tree, id); assert(n, `no ${id}`); return n; };
  assert.equal(keysFile[`mod:${BAR}`].w, `${BAR}.navigate`, "^b w is navigate mode, not the picker");
  assert.equal(keysFile[`mod:${BAR}`].j, `${BAR}.pane.go:down`, "(j and k are pane keys after ^b: navigate mode takes them over)");
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  host.shared.set("layout", "traveler"); host.shared.delete("navigate.space");
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  const bar = () => {
    host.props = { overlay: "oN" }; host.closed = []; host.calls = [];
    const b = new prefixMod.default(); b.init({}, cx2);
    b.resolve = host.waiting.at(-1);   // its nextCommand()
    return b;
  };
  // Keys the way Herdr 0.1.14 routes them (src/keys.rs, src/window.rs): a key keys.json
  // binds in mod:prefix runs as that binding, a GPUI action handled at the window, so
  // it reaches the bar's nextCommand() as its action and never on_key_down. Esc is
  // bound in a popup (overlay.close): Herdr closes the bar. Other keys reach on_key_down.
  const deliver = async (b, action) => { b.resolve(action); await settle(); b.resolve = host.waiting.at(-1); };
  const keyDown = (b, k, c = cx2) => withId(b.render(cx2), "prefix-layer").handlers.on_key_down({ key: k, keystroke: k }, c);
  const press = async (b, k) => {
    const action = keysFile[`mod:${BAR}`][k];
    if (action) return deliver(b, action.slice(`${BAR}.`.length));
    if (k === "escape") return b.close();
    keyDown(b, k);
  };
  const on = () => host.shared.get("navigate.space")?.id ?? null;
  let nb = bar();
  const before = textOf(nb.render(cx2));
  assert(before.includes("navigate") && !before.includes("picker"), "the bar's spaces area: w navigate");
  await press(nb, "w");
  assert.equal(on(), "s0", "it starts on the space you're in");
  let nt = nb.render(cx2);
  assert.deepEqual(textOf(withId(nt, "prefix-nav")).slice(0, 3), ["navigate", "api", "1 of 4"], "the bar says which space it's on");
  for (const label of ["space", "tab", "pane", "stay", "back"]) assert(textOf(withId(nt, "prefix-nav")).includes(label), `the bar's keys: ${label}`);
  assert.deepEqual(textOf(withId(nt, "prefix-nav")).slice(3, 5), ["tab 1", "1 of 2"], "and which tab");
  assert(!textOf(nt).includes("then a key \u00b7 Esc cancels"), "one row: no hints");
  const path = [];
  for (const k of ["j", "down", "k", "up", "k", "j"]) { await press(nb, k); path.push(on()); }
  assert.deepEqual(path, ["s1", "s2", "s1", "s0", "s3", "s0"], "j/down next, k/up back, round the ends");
  assert.deepEqual(host.calls, path.map(id => ({ name: "space.select", args: { id } })), "each one shows at once (no pane.go)");
  assert.deepEqual(host.closed, [], "and the bar stays");
  // Should a Herdr hand a bound key to on_key_down as well, it still moves once.
  keyDown(nb, "j"); await deliver(nb, "pane.go:down");
  assert.equal(on(), "s1", "one move, not two");
  await press(nb, "j");
  assert.deepEqual(textOf(withId(nb.render(cx2), "prefix-nav")).slice(0, 4), ["navigate", "ops", "@remote", "3 of 4"], "ops is on another machine: it says so");
  // h/left and l/right: the tabs of the space it's on, round the ends, each shown at once.
  host.calls = [];
  for (const k of ["l", "l", "h", "right", "left"]) await press(nb, k);
  assert.deepEqual(host.calls.map(c => [c.name, c.args.id]), ["tab2-1", "tab2-0", "tab2-1", "tab2-0", "tab2-1"].map(id => ["tab.select", id]),
    "l/right the next tab, h/left the one before (h and l are pane keys after ^b: navigate takes them over)");
  assert.deepEqual(textOf(withId(nb.render(cx2), "prefix-nav")).slice(4, 6), ["tab 2", "2 of 2"], "the bar follows");
  // A settled tab is skipped, as tab.next does.
  await press(nb, "l");
  spaces[2].tabs[1].settled = true; host.calls = [];
  await press(nb, "l");
  assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab2-0" } }], "&2 is settled: l stays on &1");
  spaces[2].tabs[1].settled = false;
  // H J K L: the pane that way (outside navigate mode ^b H J K L swap panes).
  host.calls = [];
  for (const k of ["shift-h", "shift-j", "shift-k", "shift-l"]) await press(nb, k);
  keyDown(nb, "H");
  assert.deepEqual(host.calls, ["left", "down", "up", "right", "left"].map(direction => ({ name: "pane.go", args: { direction } })),
    "H J K L focus that way, as keys.json spells them or as typed");
  // Another space: its tabs start from the one it shows.
  host.calls = [];
  const docsTabs = spaces[3].tabs, after = docsTabs[(docsTabs.findIndex(x => x.active) + 1) % docsTabs.length].id;
  await press(nb, "j"); await press(nb, "l");
  assert.deepEqual(host.calls, [{ name: "space.select", args: { id: "s3" } }, { name: "tab.select", args: { id: after } }]);
  await press(nb, "k");
  assert.equal(on(), "s2");
  // In RAM a space shows at its BP, as clicking it does, and its tabs go on from there.
  {
    const bpWas = host.shared.get("ram.bp");
    host.shared.set("layout", "ram"); host.shared.set("ram.bp", { s3: "tab3-1" }); host.calls = [];
    await press(nb, "j");
    assert.deepEqual(host.calls, [{ name: "tab.select", args: { id: "tab3-1" } }], "RAM: docs at its BP (&2)");
    await press(nb, "l");
    assert.deepEqual(host.calls.at(-1), { name: "tab.select", args: { id: "tab3-0" } }, "l: the tab after its BP");
    host.calls = [];
    await press(nb, "k");
    assert.deepEqual(host.calls, [{ name: "space.select", args: { id: "s2" } }], "no BP kept for ops: the space as it is");
    assert.equal(on(), "s2");
    host.shared.set("ram.bp", bpWas); host.shared.set("layout", "traveler");
  }
  // The lists mark it: RAM's stack (space level), its main stick and sticks (meta), Traveler, Night City.
  host.shared.set("ram.zoom", "space");
  assert.deepEqual(lastOp(must(R(side, { role: "side" }), "stack-s2"), "border_color"), ["#6fe3d3"], "RAM's stack: cyan");
  assert(!lastOp(must(R(side, { role: "side" }), "stack-s1"), "border_color"), "only that one");
  host.shared.set("ram.zoom", "meta");
  assert.deepEqual(lastOp(must(AS(), "all-space-s2"), "border_color"), ["#6fe3d3"], "the main stick: cyan");
  assert.notDeepEqual(lastOp(must(AS(), "all-space-s1"), "border_color"), ["#6fe3d3"]);
  const navBox = must(RR(), "region-s2").kids[0];
  assert.notDeepEqual(op(must(RR(), "region-s1").kids[0], "border_color"), ["#6fe3d3"]);
  assert.deepEqual(op(navBox, "border_color"), ["#6fe3d3"], "its stick: a cyan outline");
  assert.deepEqual(op(withId(RR(), "region-s0").kids[0], "border_color"), ["#ffb547"], "the space you're in stays amber");
  // Traveler and Night City, where this home has them.
  let tsp = null, towerBody = null;
  if (await has("mods/traveler-spaces/main.js")) {
  const { default: Spaces } = await import(await load("mods/traveler-spaces/main.js"));
  host.props = {};
  tsp = new Spaces(); tsp.init({}, cx); await settle();
  let tt = tsp.render(cx);
  assert.deepEqual(lastOp(must(tt, "space-s2"), "border_color"), [host.colors.ansi6], "Traveler: teal (its gold marks the space you're in)");
  assert.notDeepEqual(lastOp(must(tt, "space-s1"), "border_color"), [host.colors.ansi6]);
  // Its rail (a sidebar under 160 px) marks it the same way.
  const roomy = host.layout;
  host.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "block", size: { px: 100 } }] };
  tt = tsp.render(cx);
  assert.deepEqual(op(must(tt, "space-s2"), "h"), [26], "(the rail's compact rows)");
  assert.deepEqual(lastOp(must(tt, "space-s2"), "border_color"), [host.colors.ansi6], "Traveler's rail: teal too");
  assert.notDeepEqual(lastOp(must(tt, "space-s1"), "border_color"), [host.colors.ansi6]);
  host.layout = roomy;
  }
  if (await has("mods/night-city/main.js")) {
  const { default: City } = await import(await load("mods/night-city/main.js"));
  host.props = {};
  const city = new City(); city.init({}, cx); await settle();
  towerBody = id => { const n = flatten(must(city.render(cx), `tower-${id}`)).find(n => op(n, "border_t")?.[0] === 2); assert(n, `no body for ${id}`); return n; };
  assert.deepEqual(lastOp(towerBody("s2"), "border_color"), [host.colors.ansi15], "Night City: a white outline");
  assert.notDeepEqual(lastOp(towerBody("s1"), "border_color"), [host.colors.ansi15]);
  }
  // In a short stack the one it's on stays in view (with the space you're in).
  host.shared.set("ram.zoom", "space");
  const shortSide = view({ role: "side" }); shortSide.size = { width: 300, height: 350 + SWITCH };
  host.shared.set("navigate.space", { id: "s3", at: Date.now() });
  const shownIds = flatten(R(shortSide, { role: "side" })).map(idOf).filter(id => /^stack-/.test(id ?? ""));
  assert.deepEqual(shownIds, ["stack-s0", "stack-s3"], "two rows fit: the space you're in and the one it's on");
  host.shared.set("navigate.space", { id: "s2", at: Date.now() });
  // Enter: you're already there, so it only closes the bar.
  host.props = { overlay: "oN" }; host.calls = [];
  await press(nb, "enter");
  assert.deepEqual(host.calls, [], "nothing more to show");
  assert.deepEqual(host.closed, ["oN"]);
  assert.equal(on(), null, "and nothing is marked any more");
  assert(!lastOp(must(R(side, { role: "side" }), "stack-s2"), "border_color"));
  // Esc (Herdr closes the popup; or on_key_down, should one get it): back to the space,
  // tab and pane it started on.
  const home = [{ name: "space.select", args: { id: "s0" } }, { name: "tab.select", args: { id: "tab0-0" } },
    { name: "pane.focus", args: { pane: "p0" } }];
  for (const k of ["escape", "escape-key"]) {
    nb = bar(); await press(nb, "w"); await press(nb, "j"); await press(nb, "l"); await press(nb, "shift-l");
    host.calls = [];
    if (k === "escape-key") keyDown(nb, "escape"); else await press(nb, k);
    assert.deepEqual([host.calls, on()], [home, null], `${k}: back where it started`);
    assert.deepEqual(host.closed, k === "escape" ? [] : ["oN"], `${k}: the bar goes`);
  }
  // Only a pane moved: back to that pane too.
  nb = bar(); await press(nb, "w"); await press(nb, "shift-j"); host.calls = [];
  await press(nb, "escape");
  assert.deepEqual(host.calls, home);
  // Esc before any move: nothing to undo.
  nb = bar(); await press(nb, "w"); await press(nb, "escape");
  assert.deepEqual([host.calls, on()], [[], null], "nothing moved: nothing to undo");
  // What it started on has gone: back to what's left of it.
  nb = bar(); await press(nb, "w"); await press(nb, "j");
  const gone = spaces[0].tabs.splice(0, 1)[0]; host.calls = [];
  await press(nb, "escape");
  assert.deepEqual(host.calls, [home[0], home[2]], "its tab closed: the space and pane only");
  spaces[0].tabs.splice(0, 0, gone);
  // Enter or any other key, bound (x is pane.close, w again) or not (q): you stay where
  // you are, and that key does nothing else.
  for (const k of ["enter", "x", "w", "q"]) {
    nb = bar(); await press(nb, "w"); await press(nb, "j");
    assert.equal(on(), "s1");
    host.calls = [];
    await press(nb, k);
    assert.deepEqual([host.calls, host.closed, on()], [[], ["oN"], null], `${k}: you stay`);
  }
  // A click outside the bar stays too; the bar going any other way clears the mark.
  nb = bar(); await press(nb, "w"); await press(nb, "j"); host.calls = [];
  withId(nb.render(cx2), "prefix-layer").handlers["on_mouse_down:left"]({}, cx2);
  assert.deepEqual([host.calls, host.closed, on()], [[], ["oN"], null]);
  nb = bar(); await press(nb, "w"); await press(nb, "j");
  await nb.close();
  assert.equal(on(), null);
  // on_key_down's fallback for a bound key (150 ms on, should Herdr not deliver it):
  // after the delivery started navigate mode it does nothing (it would cancel);
  // with no delivery it starts it.
  const later = [];
  const cxT = { ...cx2, timer: { ...cx2.timer, after: (_ms, fn) => later.push(fn) } };
  nb = bar(); keyDown(nb, "w", cxT); await deliver(nb, "navigate");
  later.splice(0).forEach(fn => fn(cxT));
  assert.deepEqual([on(), host.closed], ["s0", []], "w by both ways starts it once");
  await press(nb, "escape");
  nb = bar(); keyDown(nb, "w", cxT);
  assert.equal(on(), null, "not before the fallback");
  later.splice(0).forEach(fn => fn(cxT));
  assert.equal(on(), "s0", "the fallback starts it");
  await press(nb, "j");
  assert.equal(on(), "s1");
  await press(nb, "escape");
  // It starts on the space you're in wherever that is in the list; with no focus, the shown one.
  host.focused = { space: "s1", tab: "tab1-0", pane: "p2", terminal: "t3" };
  nb = bar(); await press(nb, "w");
  assert.equal(on(), "s1", "focus in the second space: it starts there");
  await press(nb, "escape");
  host.focused = null;
  nb = bar(); await press(nb, "w");
  assert.equal(on(), spaces.find(s => s.active).id, "no focus: the shown space");
  await press(nb, "escape");
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  // No spaces: nothing to navigate.
  Object.assign(host, { spaces: [] });
  nb = bar(); await press(nb, "w");
  assert.deepEqual([on(), host.closed], [null, ["oN"]]);
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  // A mark left behind (the bar never closed cleanly) fades after 5 minutes.
  host.shared.set("navigate.space", { id: "s2", at: Date.now() - 5 * 60000 - 1 });
  assert(!lastOp(must(R(side, { role: "side" }), "stack-s2"), "border_color"), "RAM ignores an old one");
  if (tsp) assert.notDeepEqual(lastOp(must(tsp.render(cx), "space-s2"), "border_color"), [host.colors.ansi6], "so does Traveler");
  if (towerBody) assert.notDeepEqual(lastOp(towerBody("s2"), "border_color"), [host.colors.ansi15], "and Night City");
  host.shared.delete("navigate.space");
  host.focused = null; host.props = {};
  host.shared.set("ram.zoom", "space"); host.shared.set("layout", "ram");
}
console.log("PASS: ^b w is navigate mode, each move shown at once: j/k the spaces, h/l the tabs, H J K L the panes (they come as their keys.json actions); Enter or any other key stays, Esc goes back; RAM, Traveler and Night City mark the space it's on, the bar names it and the tab");
// Night City's footer writes its keys the same way.
if (await has("mods/night-city/main.js"))
  assert((await read("mods/night-city/main.js")).includes('shortcut(command).replace(/\\bctrl-/g, "^")'), "Night City shows ^b too");

// ---- RAM's settings window (settings.js: the settings button, ^b o) -----------------------------
{
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  const saved = new Map(host.shared);
  host.layout = JSON.parse(JSON.stringify(layout));
  const sidebarNode = () => walk(host.layout).find(n => n.id === "sidebar");
  host.shared.set("ram.zoom", "space");
  for (const k of ["ram.side.hidden", "ram.sticks", "ram.peek", "ram.follow", "ram.enter", "ram.alerts"]) host.shared.delete(k);
  // ^b o: the strip's copy opens it (the bar sends ram.settings; RAM hears "settings").
  assert.equal(keysFile[`mod:${BAR}`].o, `${BAR}.ram.settings`, "^b o");
  host.waiting = [];
  view({}); await settle();
  host.overlays = [];
  host.waiting.at(-1)("settings"); await settle();
  const at = host.shared.get("ram.settings.top");
  assert.deepEqual(host.overlays, [{ mod: "ram", kind: "dialog", width: 0.9, height: 0.86, props: { role: "settings", at } }],
    "the settings window, as big as the search window (room for the settings to come)");
  const P = { role: "settings", at, overlay: "oSet" };
  const sv = view(P), SW = () => R(sv, P);
  assert(sv.settingsView.handle.is_focused(), "it takes the keyboard");
  let t = SW();
  assert.equal(op(withId(t, "ram-settings"), "track_focus")?.[0], sv.settingsView.handle, "its root has the keys");
  // As Herdr's own Settings: what it is and the sections on the left, each with its
  // icon (the shown one raised, its icon amber), the section's settings on the right.
  assert.deepEqual(textOf(withId(t, "settings-sections")), ["Settings", "RAM", "mods/ram/view.svg", "View", "mods/ram/behavior.svg", "Behavior",
    "frame/settings/bell.svg", "Notifications"]);
  assert.deepEqual([op(withId(t, "settings-section-0"), "bg")[0], op(withId(t, "settings-section-1"), "bg")[0]], [host.colors.raised, "#00000000"]);
  assert.equal(op(withId(t, "settings-page"), "max_w")[0], 700 * 1.25, "its rows keep to a width that reads well");
  // View: each view's group, the one you're in marked; a row each, with what it
  // does, its key and its box (ticked: Herdr's check icon).
  const page = () => textOf(withId(SW(), "settings-page"));
  assert.deepEqual(page(), ["View", "What each view shows. Each view keeps its own; ^b b and ^b P change the view you're in.",
    "SP VIEW", "Side column", "The main stick: every space's changed files, agents and commands.", "^b b", CHECK_ICON,
    "Sticks", "Every space as a stick of memory, under the terminal.", "^b P", CHECK_ICON,
    "BP VIEW", "current", "Side column", "The space you work in: its stack, heap, machines, git, reviews and languages.", "^b b", CHECK_ICON,
    "Peek strip", "SP's tab under the terminal; under a review, the tab you came from.", "^b P", CHECK_ICON],
    "everything shows to start with");
  const row = id => withId(SW(), `settings-row-${id}`), on = id => textOf(withId(SW(), `settings-${id}`)).includes(CHECK_ICON);
  const IDS = ["side-meta", "sticks", "side-space", "peek", "follow", "enter", "alerts"];
  const outlined = () => IDS.filter(id => row(id)?.kids.some(k => typeof k === "object" && op(k, "absolute") && op(k, "border_color")?.[0] === "#6fe3d3"));
  assert.deepEqual(outlined(), ["side-meta"], "the keyboard starts on the first row (outlined in cyan)");
  assert.deepEqual([op(row("sticks"), "border_b")[0], op(row("sticks"), "border_color")[0]], [1, "#00000000"], "a group's last row has no line under it");
  assert.equal(op(row("side-meta"), "border_color")[0], host.colors.border, "the others are parted by a line");
  assert.deepEqual([hintOn(row("sticks")).key, hintOn(row("peek")).key], ["", "^b P"], "in the BP view ^b P is the peek strip's, not the sticks'");
  // The keys: up/down (j k) go through the rows, Enter or Space ticks the outlined one.
  const key = (k, keystroke = k) => { host.stopped = false; withId(SW(), "ram-settings").handlers.on_key_down({ key: k, keystroke }, cx); };
  key("down"); key("j");
  assert.deepEqual(outlined(), ["side-space"]);
  key("k");
  assert.deepEqual(outlined(), ["sticks"]);
  assert(host.stopped, "the keys stay in the window");
  key("j");
  host.calls = [];
  key("enter");
  assert.deepEqual(host.calls, [{ name: "layout.toggle", args: { id: "sidebar" } }], "the BP view's column, in the BP view: as ^b b");
  assert.equal(sidebarNode().hidden, true);
  assert(!on("side-space") && on("side-meta"), "hidden in the BP view only");
  // The other view's column: kept for that view, nothing changes on screen now.
  host.calls = []; host.stopped = false;
  assert.deepEqual([op(withId(SW(), "settings-side-meta"), "bg")?.[0], op(withId(SW(), "settings-side-space"), "bg")?.[0]], ["#ffb547", undefined],
    "a ticked box is amber, an unticked one empty");
  click(SW(), "settings-row-side-meta");
  assert(host.stopped, "the click stays on the row");
  assert.deepEqual([host.calls, host.shared.get("ram.side.hidden")], [[], { meta: true }], "the SP view's, hidden for when you go there");
  assert.deepEqual(outlined(), ["side-meta"], "the keyboard goes where you clicked");
  assert(!on("side-meta"));
  assert.equal(tip(row("side-meta")), "Side column in the SP view: hidden \u00b7 Click: show it");
  click(SW(), "settings-row-side-meta");
  assert.deepEqual(host.shared.get("ram.side.hidden"), {}, "and shown again");
  // b, P, f and e: what that ctrl-b key changes in the view you're in.
  key("b");
  assert.equal(sidebarNode().hidden, false, "b: the BP view's column back");
  key("p", "shift-p");
  assert.deepEqual([host.shared.get("ram.peek"), host.shared.get("ram.sticks")], [false, undefined], "P in the BP view: its peek strip");
  host.shared.set("ram.zoom", "meta");
  assert(page().indexOf("current") === page().indexOf("SP VIEW") + 1, "in the SP view, its group is the current one");
  key("p", "shift-p");
  assert.equal(host.shared.get("ram.sticks"), false, "P in the SP view: its sticks");
  assert.equal(tip(row("sticks")), "Sticks in the SP view: hidden \u00b7 Click: show them  ^b P", "its key, as it acts in the SP view");
  assert.equal(tip(row("peek")), "Peek strip in the BP view: hidden \u00b7 Click: show it",
    "(the peek strip is the BP view's: in the SP view ^b P doesn't change it)");
  key("f"); key("e");
  assert.deepEqual([host.shared.get("ram.follow"), host.shared.get("ram.enter")], [true, true], "f and e");
  host.stopped = false;
  key("x");
  assert(!host.stopped, "other keys pass by");
  // Right and left (l h): the sections, each from its first row. Behavior: Follow
  // mode and Open tools in the BP view, both the SP view's.
  key("j");
  assert.deepEqual(outlined(), ["sticks"]);
  key("l");
  assert.deepEqual(page(), ["Behavior", "Where RAM takes you, and when.", "SP VIEW", "current",
    "Follow mode", "When an agent needs you, SP jumps to it (the one waiting longest first), then back once you've answered.", "^b f", CHECK_ICON,
    "Open tools in the BP view", "lazygit, hunk and BP here (^b I) take you to the BP view. Off: they open here, in the SP view.", "^b e", CHECK_ICON]);
  assert.deepEqual(outlined(), ["follow"], "a new section starts at its first row");
  key("j"); key("enter");
  assert.equal(host.shared.get("ram.enter"), false, "Enter ticks e off");
  key("space", "space");
  assert.equal(host.shared.get("ram.enter"), true, "Space ticks it too");
  key("enter");
  // Notifications: agent notifications (both views), on to start with.
  key("right");
  assert.deepEqual(page(), ["Notifications", "What pops up to tell you something.", "BOTH VIEWS",
    "Agent notifications", "A card at the bottom right when an agent needs you or finishes; a click on it goes there. Off: no card"
      + " (the stack and the sticks still show who needs you). Other notices, such as errors, always show.", CHECK_ICON],
    "one row for both views: no key, no view marked current");
  assert.deepEqual(outlined(), ["alerts"]);
  key("enter");
  assert.deepEqual([host.shared.get("ram.alerts"), on("alerts")], [false, false], "Enter turns them off");
  assert.equal(tip(row("alerts")), "Agent notifications: off \u00b7 Click: turn it on", "(no key in its hint)");
  click(SW(), "settings-row-alerts");
  assert.deepEqual([host.shared.get("ram.alerts"), on("alerts")], [true, true], "a click turns them on again");
  key("right");
  assert.deepEqual(page()[0], "Notifications", "the last section stays");
  key("h");
  assert.deepEqual([page()[0], outlined()], ["Behavior", ["follow"]], "back a section, at its first row");
  key("j");
  assert.deepEqual(outlined(), ["enter"]);
  key("h");
  assert.deepEqual([page()[0], outlined()], ["View", ["side-meta"]], "back at its first row");
  key("left");
  assert.equal(page()[0], "View", "the first section stays too");
  click(SW(), "settings-section-1");
  assert.deepEqual(page()[0], "Behavior", "a click on a section shows it");
  assert.equal(tip(withId(SW(), "settings-section-0")), "View \u00b7 Click: show its settings  \u2190\u2192");
  // Its hint line: its keys, or what the row under the pointer is and does, in gray.
  assert.deepEqual(textOf(withId(SW(), "ram-dialog-hint")), ["\u2191\u2193", "move", "\u2190\u2192", "section", "Enter", "tick", "Esc", "close"]);
  row("follow").handlers.on_hover(true, cx);
  assert.deepEqual(textOf(withId(SW(), "ram-dialog-hint")), ["Follow mode: on \u00b7 Click: turn it off", "^b f"]);
  const said = flatten(withId(SW(), "ram-dialog-hint")).find(n => n.kids.includes("Follow mode: on \u00b7 Click: turn it off"));
  assert.equal(op(said, "text_color")[0], host.colors.muted, "gray, not the bright text color");
  row("follow").handlers.on_hover(false, cx);
  // Its ✕ (top right) closes it; so does a newer window (the settings button or ^b o again).
  assert.deepEqual([textOf(withId(SW(), "settings-close")), tip(withId(SW(), "settings-close"))], [["mods/pane/close.svg"], "Close the settings  Esc"]);
  host.closed = [];
  click(SW(), "settings-close");
  assert.deepEqual(host.closed, ["oSet"]);
  const sv2 = view(P);
  host.closed = [];
  host.shared.set("ram.settings.top", at + 1);
  R(sv2, P); await settle();
  assert.deepEqual(host.closed, ["oSet"], "a newer window closes this one");
  R(sv2, P); await settle();
  assert.deepEqual(host.closed, ["oSet"], "once");
  host.layout = null; host.props = {};
  host.shared.clear(); for (const [k, v] of saved) host.shared.set(k, v);
}
console.log("PASS: settings window (the settings button, ^b o), laid out as Herdr's Settings: View has each view's side column (b) and what's under its terminal (P), Behavior follow mode (f) and e, Notifications agent notifications (both views), each a row with what it does, its key and its box; a click or Enter ticks, the keys move, b P f e tick what they change in the view you're in, the other view's column is kept for it; its hint line; its close button; a newer window closes it");

// ---- The hint bar (role "hint", along the bottom; ui.js hint()) ---------------------------------
{
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  const saved = new Map(host.shared);
  host.shared.set("ram.zoom", "space");
  // It starts with no hint left over from before (the shared state is kept on disk).
  host.shared.set("ram.hint", [{ id: "old", text: "left over", key: "", depth: 0, overlay: null, from: "@" }]);
  const hb = view({ role: "hint" });
  assert.deepEqual(host.shared.get("ram.hint"), [], "a fresh start: none");
  host.shared.set("ram.menu.hint", { text: "left over", key: "x" });
  view({ role: "hint" });
  assert.equal(host.shared.get("ram.menu.hint"), null, "a menu's words left from before (a reload) go with it");
  const HB = () => textOf(R(hb, { role: "hint" }));
  // With the pointer on nothing: the main keys of the view you're in, as many as fit.
  hb.size = { width: 1600, height: 22 };
  assert.deepEqual(HB(), ["^b m", "SP view", "^b h", "side column", "^b w", "navigate", "^b /", "search", "^b F", "files", "^b g", "lazygit",
    "^b r", "hunk", "^b o", "settings", "^b ?", "all keys"], "the BP view's");
  host.shared.set("ram.zoom", "meta");
  assert.deepEqual(HB(), ["^b i", "BP view", "^b f", "follow", "^b I", "BP here", "^b d", "rift", "^b /", "search",
    "^b w", "navigate", "^b o", "settings", "^b ?", "all keys"], "the SP view's: its own panel is Rift");
  host.shared.set("ram.rift.on", { meta: true });
  assert.deepEqual(HB().slice(6, 8), ["^b S", "stack"], "Rift shown: the key that brings the main stick back, in its place");
  host.shared.set("ram.rift.on", {});
  host.shared.set("ram.zoom", "space");
  host.shared.set("ram.files.on", { space: true });
  assert.deepEqual(HB().slice(8, 10), ["^b S", "stack"], "and in the BP view, Files shown: the same");
  host.shared.set("ram.files.on", {});
  host.shared.set("ram.zoom", "space");
  const keysWas = host.keys;
  host.keys = keysWas.filter(k => k.action !== `${BAR}.ram.settings`);
  assert(!HB().includes("settings"), "a key keys.json doesn't have: left out");
  host.keys = keysWas;
  hb.size = { width: 300, height: 22 };
  assert.deepEqual(HB(), ["^b m", "SP view", "^b h", "side column"], "narrow: the ones that fit");
  const bar = R(hb, { role: "hint" });
  assert.equal(op(withId(bar, "ram-hint"), "overflow_hidden") !== undefined, true, "nothing runs past its edge");
  hb.size = { width: 1600, height: 22 };
  // The pointer on a part: what it is, what a click does, and its key on the right.
  let st = R(map, {});
  withId(st, "ram-level-meta").handlers.on_hover(true, cx);
  assert.deepEqual(HB(), ["SP view: every space at once, at SP (the pointer that jumps) \u00b7 Click: go there", "^b m"]);
  {
    const bar = R(hb, { role: "hint" }), said = flatten(bar).find(n => n.kids.includes(HB()[0])), keyEl = flatten(bar).find(n => n.kids.includes("^b m"));
    assert.deepEqual([op(said, "text_color")[0], op(said, "text_size")[0]], [host.colors.muted, 11 * 1.25], "the words in a quiet gray, 11 * U");
    assert.deepEqual([op(keyEl, "text_color")[0], op(keyEl, "text_size")[0]], ["#ffb547", 11 * 1.25], "the key in amber");
  }
  // Onto a tab chip (the level button never said it was left): the chip's.
  withId(st, "tabchip-tab0-1").handlers.on_hover(true, cx);
  assert.equal(host.shared.get("ram.hint").length, 1, "the part it came from is dropped");
  assert.equal(HB()[0], "api / &2 Claude \u00b7 Click: show it \u00b7 Double-click: rename \u00b7 Drag: move \u00b7 Right-click: its menu");
  assert.equal(HB()[1], "^b 2", "a tab's key: ^b and its number");
  // Its x, inside it: the x's, the deepest; off the x, the chip's again.
  st = R(map, {});
  withId(st, "tabx-tab0-1").handlers.on_hover(true, cx);
  assert.deepEqual(HB(), ["Close this tab \u00b7 Click: close it (Herdr asks first only for a space's last tab)", "^b X"]);
  withId(st, "tabx-tab0-1").handlers.on_hover(false, cx);
  assert(HB()[0].startsWith("api / &2 Claude"), "back on the chip");
  // A part that goes away under the pointer (it never says it was left): its hint goes
  // with it, once the copy that drew it draws without it.
  const gone = spaces[0].tabs.splice(1, 1)[0];
  st = R(map, {}); await settle();
  assert.deepEqual(host.shared.get("ram.hint"), [], "the tab closed: no hint left on it");
  assert.equal(HB()[0], "^b m", "the keys again");
  spaces[0].tabs.splice(1, 0, gone);
  // A part whose words change while the pointer is on it says the new ones.
  st = R(map, {});
  withId(st, "ram-level-space").handlers.on_hover(true, cx);
  assert.equal(HB()[0], "BP view (you're in it): api, at its BP (your work tab)");
  spaces[0].name = "apiX";
  R(map, {}); await settle();
  assert.equal(HB()[0], "BP view (you're in it): apiX, at its BP (your work tab)");
  spaces[0].name = "api";
  R(map, {}); await settle();
  withId(st, "ram-level-space").handlers.on_hover(false, cx);
  // Another copy's parts: the side column's show on the same bar; a dialog's stay in it.
  host.shared.set("ram.hint", [{ id: "x", text: "in a dialog", key: "", depth: 0, overlay: "oD", from: "lang@oD" }]);
  assert.equal(HB()[0], "^b m", "a dialog's hint isn't the bar's");
  const sd = R(side, { role: "side" });
  withId(sd, "stack-s1").handlers.on_hover(true, cx);
  assert.deepEqual(HB(), ["0x02 web \u00b7 Click: show it, at its BP \u00b7 Double-click: rename \u00b7 Drag: move it \u00b7 Right-click: its menu"]);
  assert.deepEqual(host.shared.get("ram.hint").map(x => x.id), ["stack-s1"], "and the dialog's left over goes");
  // Its badges sit inside it, one deeper: FAULT n and +n.
  assert(withId(sd, "stackdone-s2"), "(ops has a finished agent)");
  assert.equal(tip(withId(sd, "stackdone-s2")), "+1: one finished while you weren't looking");
  assert(withId(sd, "stackfault-s0"), "(api's row has its FAULT badge)");
  host.shared.set("ram.hint", [...host.shared.get("ram.hint"), { id: "y", text: "in a dialog", key: "", depth: 0, overlay: "oD", from: "lang@oD" }]);
  withId(sd, "stackfault-s0").handlers.on_hover(true, cx);
  assert.deepEqual(HB(), ["FAULT 2: 2 agents need you"], "the badge's, inside the row");
  assert.deepEqual(host.shared.get("ram.hint").map(x => x.id), ["stack-s1", "stackfault-s0"], "the row stays under it; a dialog's left over goes");
  host.shared.set("ram.hint", []);
  host.shared.clear(); for (const [k, v] of saved) host.shared.set(k, v);
}
console.log("PASS: hint bar: with the pointer on nothing, the main keys of the view you're in (as many as fit); on a part, what it is, what a click does and its key; the deepest part's; it follows parts that go away or change; a dialog's stay in the dialog's own line");
// ---- Files: the side column's file manager (fileops.js, filekeys.js, files.js) -----------------
{
  const O = await import(await load("mods/ram/fileops.js"));
  const K = await import(await load("mods/ram/filekeys.js"));
  // LIST's two answers: a Mac's stat lines (then the links that point at folders), GNU find's records.
  const bsdOut = "bsd\nDirectory\t64\t1700000000\t/w/src\nRegular File\t1536\t1700000001\t/w/notes.md\n"
    + "Symbolic Link\t3\t1700000002\t/w/lnk\nSymbolic Link\t5\t1700000003\t/w/flink\nRegular File\t0\t1700000004\t/w/two\nlines\n\u0001\n/w/lnk\n";
  assert.deepEqual(O.parseList(bsdOut), [
    { name: "src", dir: true, link: false, size: 64, mtime: 1700000000000 },
    { name: "notes.md", dir: false, link: false, size: 1536, mtime: 1700000001000 },
    { name: "lnk", dir: true, link: true, size: 3, mtime: 1700000002000 },
    { name: "flink", dir: false, link: true, size: 5, mtime: 1700000003000 },
    { name: "two\nlines", dir: false, link: false, size: 0, mtime: 1700000004000 }],
  "a Mac's listing: a link to a folder counts as a folder, a name with a newline stays whole");
  assert.deepEqual(O.parseList("bsd\nDirectory\t64\t1\t/bin\n\u0001\n").map(e => e.name), ["bin"], "at the top, /bin is bin");
  assert.deepEqual(O.parseList("bsd\n\u0001\n"), [], "an empty folder");
  const gnuOut = "gnu\0dd\t4096\t1700000000.5\tsrc\0ff\t10\t1700000001.0\tnotes.md\0ld\t3\t1700000002\tlnk\0lN\t4\t1700000003\tgone\0";
  assert.deepEqual(O.parseList(gnuOut).map(e => [e.name, e.dir, e.link, e.size, e.mtime]),
    [["src", true, false, 4096, 1700000000500], ["notes.md", false, false, 10, 1700000001000], ["lnk", true, true, 3, 1700000002000],
      ["gone", false, true, 4, 1700000003000]], "GNU's records; a broken link isn't a folder");
  assert.deepEqual(O.parseList("ls: oops"), [], "anything else: nothing");
  for (const want of ["stat -f %z /", "find -H \"$d\" -mindepth 1 -maxdepth 1 -exec stat -f '%HT%t%z%t%m%t%N' {} +",
    "find -H \"$d\" -mindepth 1 -maxdepth 1 -type l -exec test -d {} \\; -print", "-printf '%y%Y\\t%s\\t%T@\\t%f\\000'",
    'echo "No such folder" >&2; exit 3', 'echo "Not a folder" >&2; exit 3', 'echo "Permission denied" >&2; exit 3'])
    assert(O.LIST.includes(want), want);
  // The scripts' guard rails: a taken name gets _1 (never overwritten), the
  // Trash is the system's, and each says where things went (undo reads that).
  for (const want of ['i=1; while [ -e "$dest/${base}_$i$ext" ]', 'if [ "$force" = 1 ]', 'trash_one "$target"',
    'cannot go inside itself', "printf 'put\\t%s\\t%s\\n'"]) assert(O.PUT.includes(want), `PUT: ${want}`);
  assert(O.TRASH.includes("/usr/bin/trash") && O.TRASH.includes("$HOME/.Trash") && O.TRASH.includes("$T/files")
    && O.TRASH.includes(".trashinfo") && O.TRASH.includes("$RAM_TRASH"), "the Trash: macOS' own, else the standard folder");
  assert(O.RENAME.includes('[ "$force" = 1 ] || { printf \'%s is there already\\n\''), "a rename never overwrites unless asked");
  assert(O.CREATE.includes("is there already") && O.CREATE.includes("mkdir -p"), "create never overwrites");
  assert(O.BACK.includes("is in the way") && O.BACK.includes(".trashinfo"), "undo never overwrites, and tidies the Trash's info");
  // Sorting (yazi's , keys): folders first; name by value, letter by letter, size, date, extension.
  const es = [["b10", 5, 3, ".txt"], ["b2", 50, 1, ".md"], ["A1", 7, 2, ".zz"]]
    .map(([name, size, mtime, ext]) => ({ name: name + ext, dir: false, size, mtime }));
  const sorted = sort => O.sortEntries([...es, { name: "zdir", dir: true, size: 0, mtime: 0 }], sort).map(e => e.name);
  assert.deepEqual(sorted({ key: "natural" }), ["zdir", "A1.zz", "b2.md", "b10.txt"], "name: numbers by value");
  assert.deepEqual(sorted({ key: "natural", desc: true }), ["zdir", "b10.txt", "b2.md", "A1.zz"]);
  assert.deepEqual(sorted({ key: "alpha" }), ["zdir", "A1.zz", "b10.txt", "b2.md"], "letter by letter: b10 before b2");
  assert.deepEqual(sorted({ key: "size", desc: true }), ["zdir", "b2.md", "A1.zz", "b10.txt"]);
  assert.deepEqual(sorted({ key: "date", desc: true }), ["zdir", "b10.txt", "A1.zz", "b2.md"]);
  assert.deepEqual(sorted({ key: "ext" }), ["zdir", "b2.md", "b10.txt", "A1.zz"], "by extension: md, txt, zz");
  assert.deepEqual(sorted({ key: "name" }), ["zdir", "A1.zz", "b2.md", "b10.txt"], "\"name\" is the natural one (step 1's sort is kept)");
  assert.deepEqual(O.sortEntries([{ name: "b", dir: true, size: 1, mtime: 0 }, { name: "a", dir: true, size: 9, mtime: 0 }], { key: "size" })
    .map(e => e.name), ["a", "b"], "folders by size: by name (a folder's size says nothing)");
  assert(O.natural("file2", "file10") < 0 && O.natural("a", "a1") < 0 && O.natural("B", "a") > 0);
  assert.deepEqual([0, 999, 1000, 1536, 10 * 1024, 5 * 1024 ** 2, 3.5 * 1024 ** 3, -1].map(O.bytes),
    ["0 B", "999 B", "1.0 KB", "1.5 KB", "10 KB", "5.0 MB", "3.5 GB", ""], "sizes in steps of 1024");
  const nowMs = new Date(2026, 10, 24, 15, 30).getTime();
  assert.deepEqual([new Date(2026, 10, 24, 9, 5), new Date(2026, 10, 22, 9), new Date(2026, 1, 3), new Date(2024, 10, 12)]
    .map(d => O.dateText(d.getTime(), nowMs)), ["09:05", "Sun", "3 Feb", "12 Nov 24"], "today, this week, this year, before");
  assert.deepEqual([O.dateText(0), O.fullDate(new Date(2026, 10, 12, 14, 5).getTime())], ["", "12 Nov 2026, 14:05"]);
  assert.deepEqual(["src", "a.PNG", "x.tar.gz", "README.md", "Makefile", "main.rs", "data.bin", ".zshrc", "LICENSE", "Dockerfile.dev"]
    .map((n, i) => O.kindOf(n, i === 0)), ["folder", "image", "archive", "doc", "code", "code", "file", "file", "doc", "code"]);
  assert.deepEqual([O.iconOf("src", true), O.iconOf("a.js", false)], ["mods/ram/icons/folder.svg", "mods/ram/icons/file-code.svg"]);
  assert.deepEqual([O.q("plain-1.txt"), O.q("my file"), O.q("it's"), O.q("")], ["plain-1.txt", "'my file'", "'it'\\''s'", "''"]);
  assert.deepEqual([O.stemOf("a.tar.gz"), O.stemOf(".zshrc"), O.stemOf("plain"), O.stemOf("my.dir", true)],
    ["a.tar", ".zshrc", "plain", "my.dir"], "the name without its extension (a folder's whole name)");
  assert.deepEqual([O.relPath("/a/b", "/a/b/c/d"), O.relPath("/a/b/c", "/a/x"), O.relPath("/a", "/a")], ["c/d", "../../x", "."]);
  assert.deepEqual(O.crumbParts("/home/tester/projects/api", "/home/tester"), [{ label: "~", path: "/home/tester" },
    { label: "projects", path: "/home/tester/projects" }, { label: "api", path: "/home/tester/projects/api" }]);
  assert.deepEqual([O.crumbParts("/usr/local", "/home/tester").map(x => x.path), O.crumbParts("/", "/home/tester").map(x => x.label)],
    [["/", "/usr", "/usr/local"], ["/"]]);
  assert.deepEqual([O.shownPath("/w/a", "/w", "/h"), O.shownPath("/w/", "/w", "/h"), O.shownPath("/h/x/y", "/w", "/h"),
    O.shownPath("/h", null, "/h"), O.shownPath("/etc/x", "/w", "/h")], ["a", ".", "~/x/y", "~", "/etc/x"]);
  assert.deepEqual([O.typedPath("~", "/w", "/h"), O.typedPath("~/x", "/w", "/h"), O.typedPath("sub/", "/w", "/h"),
    O.typedPath("/etc", "/w", "/h"), O.typedPath("  ", "/w", "/h")], ["/h", "/h/x", "/w/sub", "/etc", ""], "a path you type");
  assert.deepEqual([O.matcher("api")("my-API"), O.matcher("API")("my-API"), O.matcher("API")("my-api"), O.matcher("")("x")],
    [true, true, false, false], "yazi's smart case: a capital means it matters");
  assert.deepEqual([O.splitMatches("ReadMe.md", "me"), O.splitMatches("ReadMe.md", "ME"), O.splitMatches("aXaXa", "a"),
    O.splitMatches("plain", ""), O.splitMatches("plain", "zz")],
  [[["Read", false], ["Me", true], [".md", false]], [["ReadMe.md", false]], [["a", true], ["X", false], ["a", true], ["X", false], ["a", true]],
    [["plain", false]], [["plain", false]]], "a find's lit parts: the same smart case, every match");
  assert.deepEqual(["text/plain", "inode/x-empty\n", "application/json", "image/png", ""].map(O.isText), [true, true, true, false, false]);
}
// ---- Files' keys: yazi's, plus RAM's own and Finder's ⌘ ones (filekeys.js) ---------------------
{
  const K = await import(await load("mods/ram/filekeys.js"));
  // No key does two things, and a two-key command's first key isn't a command itself.
  const all = new Map();
  for (const [keys, action] of K.FILE_KEYS) for (const k of keys) {
    assert(!all.has(k), `${k} is ${all.get(k)} and ${action}`);
    all.set(k, action);
  }
  for (const p of Object.keys(K.CHORDS)) assert(!all.has(p), `${p} starts a two-key command and is one`);
  assert(all.size > 80 && new Set(K.FILE_KEYS.map(x => x[1])).size > 60, `${all.size} keys`);
  assert.equal(K.entryOf("~")?.[2], "Files' keys (^b ? has every key)", "~ says whose keys it lists, and that ^b ? has them all");
  assert.deepEqual([K.barKeys({}).find(([k]) => k === "~"), K.barKeys({ find: true }).find(([k]) => k === "~")],
    [["~", "Files' keys"], ["~", "Files' keys"]], "the hint bar: ~ is Files' keys");
  // Yazi's own (its default keymap), each doing what it does there.
  for (const [k, action] of [["j", "next"], ["k", "prev"], ["h", "leave"], ["l", "enter"], ["H", "back"], ["L", "forward"],
    ["g g", "top"], ["G", "bottom"], ["ctrl-u", "halfup"], ["ctrl-d", "halfdown"], ["space", "toggle"], ["v", "visual"],
    ["V", "unset"], ["ctrl-a", "all"], ["ctrl-r", "invert"], ["o", "open"], ["O", "openwith"], ["enter", "open"], ["tab", "preview"],
    ["y", "yank"], ["x", "cut"], ["p", "paste"], ["P", "pasteover"], ["Y", "unyank"], ["X", "unyank"], ["-", "link"], ["_", "linkrel"],
    ["c c", "copypath"], ["c d", "copydir"], ["c f", "copyname"], ["c n", "copystem"], ["a", "create"], ["r", "rename"],
    ["d", "trash"], ["D", "delete"], [";", "shell"], [":", "shelltab"], [".", "hidden"], ["/", "find"], ["?", "findback"],
    ["n", "findnext"], ["N", "findprev"], ["f", "filter"], ["s", "searchnames"], ["S", "searchtext"], ["z", "fzf"], ["Z", "zoxide"],
    ["g h", "go:home"], ["g c", "go:config"], ["g d", "go:downloads"], ["g t", "go:trash"], ["g space", "goto"], ["g f", "follow"],
    [", m", "sort:date"], [", M", "sort:date:desc"], [", s", "sort:size"], [", a", "sort:alpha"], [", n", "sort:natural"], [", e", "sort:ext"],
    ["escape", "escape"], ["q", "quit"], ["~", "keys"], ["f1", "keys"]])
    assert.equal(K.entryOf(k)?.[1], action, `${k} is ${action} in yazi`);
  // RAM's own, and Finder's keys beside yazi's (the user's "aight"); on Linux,
  // what Omarchy sends a terminal app for Super-C, Super-V and Super-X too.
  for (const [k, action] of [["u", "undo"], ["@", "machines"], ["t t", "terminal"], ["t s", "space"], ["g s", "go:space"],
    ["cmd-c", "yank"], ["cmd-x", "cut"], ["cmd-v", "paste"], ["cmd-a", "all"], ["cmd-z", "undo"], ["cmd-backspace", "trash"],
    ["ctrl-insert", "yank"], ["shift-insert", "paste"], ["ctrl-x", "cut"]])
    assert.equal(K.entryOf(k)?.[1], action, `${k} is ${action}`);
  assert.deepEqual([...K.LINUX_ONLY].sort(), ["ctrl-insert", "ctrl-x", "shift-insert"], "the Linux-only spellings");
  assert.deepEqual([K.spell({ key: "insert", modifiers: { control: true } }), K.spell({ key: "insert", modifiers: { shift: true } }),
    K.spell({ key: "x", modifiers: { control: true }, key_char: "x" })], ["ctrl-insert", "shift-insert", "ctrl-x"], "as the keys arrive");
  assert.equal(K.entryOf("ctrl-b"), null, "ctrl-b is RAM's prefix key: Files never takes it");
  // The second keys of each two-key command, for the which-key box.
  assert.deepEqual(K.chordKeys("c").map(x => x[0]), ["c", "d", "f", "n"]);
  assert.deepEqual(K.chordKeys("t").map(x => x[0]), ["t", "s"]);
  assert.deepEqual(K.chordKeys("g").map(x => x[0]), ["g", "h", "s", "c", "d", "t", "space", "f"]);
  assert.equal(K.chordKeys(",").length, 10, "five sorts, each way round");
  assert(K.chordKeys("c").every(([, what]) => what.length > 3), "each says what it does");
  assert.deepEqual(K.chordKeys("x"), [], "x starts nothing");
  // A key event's spelling: the character typed wins, so shift-slash is "?".
  const ev = (key, mods = {}, ch) => K.spell({ key, modifiers: mods, key_char: ch });
  assert.deepEqual([ev("j", {}, "j"), ev("g", { shift: true }, "G"), ev("slash", {}, "?"), ev("slash", {}, "/"), ev("d", { control: true }),
    ev("c", { platform: true }), ev("space", {}, " "), ev("enter", {}, "\n"), ev("escape"), ev("tab", {}, "\t"), ev("1", {}, "~"),
    ev("comma", {}, ","), ev("minus", { shift: true }, "_"), ev("semicolon", { shift: true }, ":"), ev("2", {}, "@"), ev("up"), ev("f1"),
    ev("d", { shift: true }), ev("pageup", { shift: true })],
  ["j", "G", "?", "/", "ctrl-d", "cmd-c", "space", "enter", "escape", "tab", "~", ",", "_", ":", "@", "up", "f1", "D", "shift-pageup"],
  "(no character with it: a shifted letter is its capital)");
  assert.deepEqual([K.keyWord("g g"), K.keyWord("ctrl-d"), K.keyWord("cmd-c"), K.keyWord("space"), K.keyWord("enter"),
    K.keyWord("cmd-backspace"), K.keyWord(", M"), K.keyWord("shift-pageup")], ["g g", "^d", "\u2318C", "Space", "\u23ce",
    "\u2318\u232b", ", M", "\u21e7PgUp"], "how a key is written");
  // The hint bar's keys, by what's going on.
  const bar = s => K.barKeys(s).map(x => x[0]);
  assert(bar({}).includes("j k") && bar({}).includes("d") && bar({}).includes("q"), bar({}).join(" "));
  assert.deepEqual(bar({ typing: true }), ["\u23ce", "Esc"], "while you type a line: only those");
  assert.deepEqual(bar({ chord: "g" })[0], "g", "after a first key: that key, and what it starts");
  assert(K.barKeys({ chord: "g" })[0][1].includes("go"), K.barKeys({ chord: "g" })[0][1]);
  assert(bar({ visual: "set" }).includes("y") && K.barKeys({ visual: "unset" })[0][1].includes("unmark"), "visual mode's own");
}
// ---- Files in the side column: the switch, the rows, the mouse (files.js) ----------------------
{
  const O = await import(await load("mods/ram/fileops.js"));
  const K = await import(await load("mods/ram/filekeys.js"));
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  const savedShared = new Map(host.shared), wasFolder = spaces[0].folder, wasFiles = host.files;
  spaces[0].folder = "/repo/api"; show("s0", "tab0-0"); host.shared.set("ram.zoom", "space");
  const T = 1732000000;
  const listing = (dir, rows, links = []) => "bsd\n" + rows.map(([type, size, name]) => `${type}\t${size}\t${T}\t${dir}/${name}\n`).join("")
    + "\u0001\n" + links.map(n => `${dir}/${n}\n`).join("");
  const apiRows = [["Directory", 96, "src"], ["Directory", 64, "docs"], ["Regular File", 2048, "README.md"], ["Regular File", 300, "notes.txt"],
    ["Regular File", 90000, "logo.png"], ["Regular File", 12, ".env"], ["Symbolic Link", 3, "lib"]];
  host.fs = { "/repo/api": listing("/repo/api", apiRows, ["lib"]), "/repo/api/src": listing("/repo/api/src", [["Regular File", 10, "main.rs"]]),
    "/repo/api/docs": listing("/repo/api/docs", [["Regular File", 10, "guide.md"]]),
    "/repo": listing("/repo", [["Directory", 96, "api"], ["Directory", 96, "web"]]),
    "/home/tester": listing("/home/tester", [["Directory", 96, "Desktop"], ["Directory", 96, "Downloads"], ["Regular File", 5, "todo.txt"]]),
    "/home/tester/.config": listing("/home/tester/.config", [["Directory", 96, "herdr-app"]]),
    "/home/tester/Downloads": listing("/home/tester/Downloads", [["Regular File", 7, "got.zip"]]),
    "/home/tester/.Trash": listing("/home/tester/.Trash", [["Regular File", 1, "gone.txt"]]),
    "/home": listing("/home", [["Directory", 96, "tester"]]),
    "/srv/box": "gnu\0dd\t4096\t1732000000\tprojects\0ff\t20\t1732000000\tremote.txt\0ff\t900\t1732000000\tpic.png\0" };
  host.mimes = { "/repo/api/logo.png": "image/png", "/srv/box/pic.png": "image/png" };
  // Every command Files runs, and what the scripts answer (they say where
  // things went, which is what undo reads).
  host.ran = [];
  const trashed = p => `${host.homes ?? "/home/tester"}/.Trash/${O.baseName(p)}`;
  host.execHook = (command, args, opts) => {
    if (command === "sh" && args[1] === O.LIST) {
      const out = host.fs[args[3]];
      return out !== undefined ? { code: 0, stdout: out, stderr: "" } : { code: 3, stdout: "", stderr: "No such folder\n" };
    }
    if (command === "sh" && args[1] === 'printf "%s" "$HOME"') return { code: 0, stdout: opts?.on ? "/srv/box" : "/home/tester", stderr: "" };
    if (command === "file") return { code: 0, stdout: args.slice(4).map(p => host.mimes[p] ?? "text/plain").join("\n") + "\n", stderr: "" };
    if (command === "sh" && args[1].includes("ram-files")) return { code: 0, stdout: `/tmp/t/ram-files/${args[3]}`, stderr: "" };
    // g t asks the machine where its Trash is.
    if (command === "sh" && args[1].includes('"$HOME/.Trash"')) return { code: 0, stdout: "/home/tester/.Trash", stderr: "" };
    // g f asks where a link points.
    if (command === "sh" && args[1].includes("pwd -P")) return { code: 0, stdout: `${O.parentOf(args[3])}/src`, stderr: "" };
    if (command === "sh" && args[1].includes("zoxide add")) { (host.learned ??= []).push(args[3]); return { code: 0, stdout: "", stderr: "" }; }
    const script = command === "sh" ? args[1] : null;
    const kind = script === O.PUT ? "put" : script === O.TRASH ? "trash" : script === O.RENAME ? "rename" : script === O.CREATE ? "create"
      : script === O.BACK ? "back" : script === O.NAMES ? "names" : script === O.LINK ? "link" : null;
    // ; runs the command itself: sh -c "<what you typed>", nothing else.
    const shell = command === "sh" && args.length === 2 ? "shell" : null;
    if (!kind && !shell && !["rm", "scp", "open", "xdg-open"].includes(command)) return null;
    host.ran.push({ command, kind: kind ?? shell, args, on: opts?.on ?? null, cwd: opts?.cwd ?? null });
    if (host.failNext) { host.failNext = false; return { code: 1, stdout: "", stderr: `${command}: it went wrong\n` }; }
    if (host.takenNext) { host.takenNext = false; return { code: 4, stdout: "", stderr: "notes.txt is there already\n" }; }
    // What each script says it did (the shapes fileops.js writes). Every one
    // runs as sh -c SCRIPT sh ARG...: args[0] is -c, args[1] the script,
    // args[2] the "sh" that becomes $0, so the arguments start at args[3].
    const a = args.slice(3);
    if (kind === "trash") return { code: 0, stdout: a.map(p => `${p}\t${trashed(p)}`).join("\n") + "\n", stderr: "" };
    if (kind === "put") {
      const dest = a[2], srcs = a.slice(3);
      return { code: 0, stdout: srcs.map(p => `put\t${p}\t${dest}/${O.baseName(p)}`).join("\n") + "\n", stderr: "" };
    }
    if (kind === "rename") return { code: 0, stdout: `put\t${a[0]}\t${a[1]}\n`, stderr: "" };
    if (kind === "create") return { code: 0, stdout: `${a[0]}/${String(a[1]).replace(/\/.*$/, "")}\n`, stderr: "" };
    if (kind === "names") {
      const dest = a[1], rest = a.slice(2), out = [];
      for (let i = 0; i + 1 < rest.length; i += 2) out.push(`to\t${dest}/${rest[i + 1]}`);
      return { code: 0, stdout: out.join("\n") + "\n", stderr: "" };
    }
    if (kind === "link") {
      const dest = a[0], rest = a.slice(1), out = [];
      for (let i = 0; i + 1 < rest.length; i += 2) out.push(`put\t${rest[i]}\t${dest}/${rest[i + 1]}`);
      return { code: 0, stdout: out.join("\n") + "\n", stderr: "" };
    }
    return { code: 0, stdout: "", stderr: "" };
  };
  const timersAt = host.timers.length;
  const fv = view({ role: "side" });
  const fvWait = host.waiting.at(-1);  // its nextCommand() ("focus", "stack")
  const fvTick = host.timers[timersAt].fn;
  fv.size = { width: 340, height: 900 };
  const FV = () => R(fv, { role: "side" });
  const rowIds = t => flatten(withId(t, "files-list")).map(idOf).filter(id => id?.startsWith("file:"));
  const lists = () => host.execs.filter(e => e.command === "sh" && e.args[1] === O.LIST);
  const ranKinds = () => host.ran.map(r => r.kind ?? r.command);
  let ft = FV();
  // The switch at the column's top: Stack (what the column always had) | Files.
  assert.deepEqual(textOf(withId(ft, "ram-side-switch")), ["Stack", "Files"]);
  assert(withId(ft, "ram-stack") && !withId(ft, "ram-files"), "the stack to start with");
  assert.deepEqual([tip(withId(ft, "ram-side-stack")), tip(withId(ft, "ram-side-files"))],
    ["Stack: shown  ^b S", "Files \u00b7 Click: show the files here, with the keys  ^b F"], "each with its own key");
  click(ft, "ram-side-files");
  assert.deepEqual(host.shared.get("ram.files.on"), { space: true }, "the BP view's own");
  ft = FV(); await settle(); ft = FV();
  assert(withId(ft, "ram-files") && !withId(ft, "ram-stack") && withId(ft, "ram-side-switch"), "Files instead of the stack");
  assert.equal(tip(withId(ft, "ram-side-stack")), "Stack \u00b7 Click: show the stack again  ^b S");
  // It starts in the space's folder, read with LIST, watched, and zoxide learns it.
  assert.deepEqual(lists().at(-1), { command: "sh", args: ["-c", O.LIST, "sh", "/repo/api"], opts: { on: null, timeout: 20000 } });
  assert.equal(host.watches?.at(-1), "/repo/api", "this machine's folder is watched");
  assert.deepEqual(rowIds(ft), ["file:docs", "file:lib", "file:src", "file:logo.png", "file:notes.txt", "file:README.md"],
    "folders first (a link to one too), then by name; hidden files hidden");
  assert.deepEqual(textOf(withId(ft, "file:README.md")), ["mods/ram/icons/file-text.svg", "README.md", "2.0 KB", O.dateText(T * 1000)]);
  assert.deepEqual(textOf(withId(ft, "file:lib")).slice(0, 3), ["mods/ram/icons/folder.svg", "lib", "@"], "a link: a dim @");
  assert.deepEqual(textOf(withId(ft, "files-status")), ["6 items \u00b7 90 KB \u00b7 1 hidden"]);
  for (const id of ["files-top", "files-machine", "files-up", "files-home", "files-new", "files-hidden", "files-crumbs",
    "files-head", "files-list", "files-foot", "files-status", "files-ran"]) assert(withId(ft, id), id);
  assert(!withId(ft, "files-which"), "no which-key box until a first key is pressed");
  const filesH = op(withId(ft, "ram-files"), "h")[0];
  assert.equal(filesH, 900 - 2 - SWITCH - (1 + 2 * 3 * 1.25 + 28 * 1.25), "it fills the column between the switch and the keys");
  assert(withId(ft, "ram-settings"), "the column's own bottom row stays (its keys are on the window's bar now)");
  // The mouse: a click marks (⌘ adds, shift a range), and gives Files the
  // keyboard as ctrl-b h does (the user's ask, once ⌘C after a mouse pick
  // went to the terminal): Herdr moves it here (pane.go left), so it knows
  // where the keys are and gives them back after a window of Files' closes.
  const down = (id, ev = {}) => withId(FV(), id).handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 }, ...ev }, cx);
  host.keyboard = null; fv.kb = null; host.calls = [];
  down("file:notes.txt");
  assert.deepEqual([[...fv.files.marks], host.calls], [["notes.txt"], [{ name: "pane.go", args: { direction: "left" } }]],
    "a click marks it and asks Herdr for the keyboard");
  assert(!fv.files.keyboard(), "(Files has it once Herdr hands it over: \"focus\")");
  ft = FV();
  assert.deepEqual([op(withId(ft, "file:notes.txt"), "bg"), op(flatten(withId(ft, "file:notes.txt")).find(n => op(n, "w")?.[0] === 3 * 1.25), "bg")],
    [[host.colors.selected], ["#ffb547"]], "marked: the theme's selection and an amber bar at the left");
  assert(withId(ft, "file-open:notes.txt"), "a marked file has its \u2197");
  down("file:README.md", { modifiers: { platform: true } });
  assert.deepEqual([...fv.files.marks], ["notes.txt", "README.md"], "\u2318-click adds");
  down("file:README.md", { modifiers: { platform: true } });
  assert.deepEqual([...fv.files.marks], ["notes.txt"], "again: takes it away");
  down("file:notes.txt");
  down("file:docs", { modifiers: { shift: true } });
  assert.deepEqual([...fv.files.marks], ["docs", "lib", "src", "logo.png", "notes.txt"], "shift-click: the range");
  assert.deepEqual(textOf(withId(FV(), "files-status")), ["6 items \u00b7 5 marked \u00b7 88 KB \u00b7 1 hidden"]);
  assert.equal(tip(withId(FV(), "file:notes.txt")),
    `notes.txt \u00b7 300 B, marked \u00b7 ${O.fullDate(T * 1000)} \u00b7 Click: pick \u00b7 Double-click: rename \u00b7 Drag: onto a folder moves it, onto a terminal types its path \u00b7 Right-click: its menu`);
  // ctrl-b h: the column takes the keyboard, and the window's bar says FILES.
  // (The bar is another copy; its init clears a row left from before, so it
  // starts before Files shares one.)
  host.shared.set("ram.files.bar", { badge: "FILES", keys: [["j k", "move"]] });
  const hb = view({ role: "hint" });
  assert.equal(host.shared.get("ram.files.bar"), null, "a row left from before (a reload) goes when the bar starts");
  hb.size = { width: 1600, height: 26 };
  const HB = () => textOf(R(hb, { role: "hint" }));
  let kNext = fvWait;
  const take = async c => { const w = kNext, before = host.waiting.length; w(c); await settle(); kNext = host.waiting.slice(before).at(-1); };
  await take("focus");
  assert(fv.handle.is_focused() && fv.files.keyboard(), "\"focus\" (ctrl-b h) gives Files the keyboard");
  FV(); await settle();
  const barNow = () => host.shared.get("ram.files.bar");
  assert.equal(barNow()?.badge, "FILES");
  assert(barNow().keys.some(([k, what]) => k === "j k" && what === "move"), JSON.stringify(barNow().keys));
  assert.deepEqual(HB().slice(0, 5), ["FILES", "j k", "move", "h l", "out/in"], "the window's bar: the badge, then Files' keys");
  assert(HB().includes("all keys") && HB().includes("^b ?"), "and ^b ? (every key) at the end");
  hb.size = { width: 420, height: 26 };
  assert(HB().includes("\u2026") && HB().includes("all keys"), "narrow: the rest give way to \u2026, ^b ? stays");
  hb.size = { width: 1600, height: 26 };
  assert(!HB().includes("\u2026"), "(wide: no \u2026)");
  const barObj = barNow();
  FV(); await settle(); FV(); await settle();
  assert.equal(barNow(), barObj, "the row is written only when it changes (each write redraws every copy)");
  assert(!withId(FV(), "ram-kb-keys") && withId(FV(), "ram-settings"),
    "the column's own bottom row stays as it was (Files' keys are on the window's bar)");
  // A part under the pointer still says what it is, in place of Files' keys.
  withId(FV(), "files-status").handlers.on_hover(true, cx);
  assert(!HB().includes("FILES") && HB()[0].includes("on This Mac"), `the part's own words: ${HB()[0]}`);
  withId(FV(), "files-status").handlers.on_hover(false, cx);
  assert.equal(HB()[0], "FILES", "then Files' keys again");
  // The keyboard taken elsewhere (a click on the terminal, which needn't
  // redraw the column): the column's timer takes its keys off the bar.
  host.keyboard = null; fv.kb = null;
  fvTick(cx); await settle();
  assert.equal(barNow(), null, "Files without the keyboard: its keys leave the window's bar");
  await take("focus"); FV(); await settle();
  assert.equal(barNow()?.badge, "FILES", "(ctrl-b h again)");
  // The keys: yazi's. j k move, Space marks and moves on, v marks as you go.
  // (In the window a key's cx.notify() redraws; here the redraw is explicit,
  // which is also when Files shares its row for the bar.)
  const kd = (key, ch = key, mods = {}) => { host.stopped = false;
    withId(FV(), "ram-side").handlers.on_key_down({ key, keystroke: key, key_char: ch, modifiers: mods }, cx); FV(); };
  const cursorRow = () => { const t2 = FV(); return flatten(withId(t2, "files-list"))
    .filter(n => n.kids.some(k => typeof k === "object" && k && op(k, "absolute") && op(k, "border_color")?.[0] === "#6fe3d3")).map(idOf)[0]; };
  fv.files.marks = new Set();
  kd("home");
  assert.equal(cursorRow(), "file:docs", "the row the keyboard is on has a cyan outline");
  kd("j"); kd("down");
  assert.deepEqual([cursorRow(), host.stopped], ["file:src", true], "j and down move (and keep the key)");
  kd("k"); assert.equal(cursorRow(), "file:lib");
  kd("G"); assert.equal(cursorRow(), "file:README.md", "G: the last");
  kd("g"); 
  assert.deepEqual(textOf(withId(FV(), "files-which")).slice(0, 3), ["g\u2026", "g", "to the top"], "after g: the which-key box");
  assert.equal(barNow().badge, "g\u2026", "and the bar says so");
  kd("g"); assert.equal(cursorRow(), "file:docs", "g g: the top");
  assert(!withId(FV(), "files-which"), "the box goes once the second key is pressed");
  kd("g"); kd("escape");
  assert(!withId(FV(), "files-which") && fv.files.keyboard(), "Esc after a first key: only the box goes");
  kd("space");
  assert.deepEqual([[...fv.files.marks], cursorRow()], [["docs"], "file:lib"], "Space marks it, then moves down (yazi's)");
  kd("space");
  assert.deepEqual([...fv.files.marks], ["docs", "lib"]);
  kd("v");
  assert.equal(barNow().badge, "VISUAL", "v: visual mode");
  assert.equal(textOf(withId(FV(), "files-status"))[0], "VISUAL");
  kd("j"); kd("j");
  assert.deepEqual([...fv.files.marks], ["docs", "lib", "src", "logo.png", "notes.txt"],
    "v marks the row it starts on and every row it passes");
  kd("v");
  assert.equal(barNow().badge, "FILES", "v again: out of visual mode");
  kd("V"); kd("k");
  assert.deepEqual([...fv.files.marks], ["docs", "lib", "src"], "V unmarks as you move");
  kd("escape");
  assert.equal(barNow().badge, "FILES", "Esc: out of visual mode first");
  fv.files.marks = new Set(); kd("home"); kd("v"); kd("G");
  assert.equal(fv.files.marks.size, 6, "v then G: every row on the way, not just where it lands");
  kd("escape");
  kd("a", "a", { control: true });
  assert.equal(fv.files.marks.size, 6, "ctrl-a: every row");
  kd("r", "r", { control: true });
  assert.equal(fv.files.marks.size, 0, "ctrl-r: the other way round");
  kd("a", "a", { platform: true });
  assert.equal(fv.files.marks.size, 6, "\u2318A too");
  // Esc takes one thing off at a time, then hands the keyboard back; q always does.
  kd("escape");
  assert.deepEqual([fv.files.marks.size, fv.files.keyboard()], [0, true], "Esc: the marks go, Files keeps the keyboard");
  host.calls = [];
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  kd("escape");
  assert.deepEqual([host.calls, fv.kb, barNow()], [[{ name: "pane.focus", args: { pane: "p0" } }], null, null],
    "Esc again: back to the terminal it came from, and the bar's row goes");
  await take("focus");
  host.calls = [];
  kd("q");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }], "q always goes back");
  host.focused = null;
  await take("focus");
  // Moving between folders: l goes in, h out (with the folder you came from
  // marked), H back and L forward again; zoxide learns each one.
  host.learned = [];
  kd("home"); kd("l"); await settle();
  assert.deepEqual([fv.files.dirNow(), rowIds(FV())], ["/repo/api/docs", ["file:guide.md"]], "l: into the folder");
  assert.deepEqual(host.shared.get("ram.files.where"), { "space:s0": { machine: null, dir: "/repo/api/docs" } }, "kept as this space's place");
  assert.deepEqual(host.learned, ["/repo/api/docs"], "zoxide learns it (the user's ask)");
  kd("h"); await settle();
  assert.deepEqual([fv.files.dirNow(), [...fv.files.marks], cursorRow()], ["/repo/api", [], "file:docs"],
    "h: out, the cursor on the folder you came from, nothing marked (so a d then acts on that row alone)");
  kd("H"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api/docs", "H: back to the last folder");
  kd("L"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "L: forward again");
  kd("L");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "Nowhere forward");
  kd("H"); await settle(); kd("H"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "H H: two back");
  kd("L"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api/docs", "L: one forward again");
  kd("h"); await settle(); kd("h"); await settle(); kd("L");
  assert.deepEqual([fv.files.dirNow(), textOf(withId(FV(), "files-ran"))[0]], ["/repo", "Nowhere forward"],
    "going somewhere new forgets the way forward (as a browser does)");
  // g h, g c, g d, g t: home, ~/.config, ~/Downloads, the Trash.
  for (const [second, dir] of [["h", "/home/tester"], ["c", "/home/tester/.config"], ["d", "/home/tester/Downloads"]]) {
    kd("g"); kd(second); await settle();
    assert.equal(fv.files.dirNow(), dir, `g ${second}`);
  }
  kd("g"); kd("t"); await settle();
  assert.equal(fv.files.dirNow(), "/home/tester/.Trash", "g t: the Trash");
  // g Space: a path you type (~ and a relative one too).
  kd("g"); kd("space");
  assert.equal(barNow().badge, "GO TO", "the bar says what you're typing");
  assert(withId(FV(), "files-typing"), "the line is in the footer");
  host.inputs.at(-1).set_value("~/Downloads");
  host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.equal(fv.files.dirNow(), "/home/tester/Downloads");
  fv.files.go("/repo/api", cx); await settle();
  // a: a name you type, / for a folder; r renames, the cursor before the extension.
  host.ran = [];
  kd("a");
  assert.equal(barNow().badge, "NEW FILE (END WITH / FOR A FOLDER)");
  host.inputs.at(-1).set_value("plan.md");
  const apiBefore = host.fs["/repo/api"];
  host.fs["/repo/api"] = listing("/repo/api", [...apiRows, ["Regular File", 0, "plan.md"]], ["lib"]);
  host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)], ["create", ["/repo/api", "plan.md"]], "one script: it never overwrites");
  assert.deepEqual([fv.files.typing, fv.files.cursorEntry()?.name, [...fv.files.marks]], [null, "plan.md", []],
    "the name was typed already: no rename line after it; the cursor on it, nothing marked");
  host.fs["/repo/api"] = apiBefore;
  fv.files.load(cx); await settle();
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ touch plan.md", "the footer says the command");
  kd("a"); host.inputs.at(-1).set_value("sub/deep/"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual(host.ran.at(-1).args.slice(4), ["sub/deep/"], "a name ending with / is a folder");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ mkdir -p sub/deep/");
  host.takenNext = true;
  kd("a"); host.inputs.at(-1).set_value("notes.txt"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual([textOf(withId(FV(), "files-ran"))[0], op(withId(FV(), "files-ran"), "text_color")],
    ["notes.txt is there already", ["#ff5f6d"]], "a name that's taken: said in red, nothing written");
  fv.files.marks = new Set(["docs", "lib"]);
  kd("end"); kd("r");
  const box = host.inputs.at(-1);
  assert.deepEqual([box.value(), box.range, barNow().badge], ["README.md", { start: 6, end: 6 }, "RENAME"],
    "the cursor sits before the extension (yazi's); with two marked, r renames the row the keyboard is on");
  assert(withId(FV(), "files-line"), "the box is in its row");
  assert.equal(op(withId(FV(), "file:README.md"), "drag_paths"), undefined, "a row being renamed doesn't drag (its box takes the mouse)");
  box.set_value("GUIDE.md"); box.handlers.submit({}, cx); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)],
    ["rename", ["/repo/api/README.md", "/repo/api/GUIDE.md", "0"]], "a rename asks the script not to overwrite");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ mv README.md GUIDE.md");
  // A rename onto a name that's taken asks first, then replaces (force 1).
  host.takenNext = true;
  kd("r"); host.inputs.at(-1).set_value("notes.txt"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  const askSpec = host.overlays.at(-1);
  assert.deepEqual([askSpec.props.role, askSpec.props.kind, askSpec.props.text, askSpec.props.items],
    ["file-ask", "rename", "notes.txt is there already. Replace it?", ["notes.txt"]]);
  const av = view({ ...askSpec.props, overlay: "oA" });
  const AV = () => R(av, { ...askSpec.props, overlay: "oA" });
  let at2 = AV();
  assert(textOf(at2).includes("notes.txt is there already. Replace it?") && textOf(at2).includes("The old notes.txt goes to the Trash."));
  assert.deepEqual(textOf(withId(at2, "file-ask-yes")), ["Yes", "y"]);
  host.closed = [];
  withId(AV(), "ram-file-ask").handlers.on_key_down({ key: "y", key_char: "y", modifiers: {} }, cx);
  assert.deepEqual([host.shared.get("ram.files.do").action, host.closed], ["yes", ["oA"]], "y: yes, and the box closes");
  FV(); await settle();
  assert.deepEqual(host.ran.at(-1).args.slice(3), ["/repo/api/README.md", "/repo/api/notes.txt", "1"], "now it may replace it");
  assert.equal(host.ran.at(-1).kind, "rename");
  // y then p: cp -R through the script, which gives a taken name _1 instead
  // of overwriting. P asks first, then replaces. Nothing is ever lost quietly.
  fv.files.go("/repo/api", cx); await settle();
  host.ran = [];
  kd("home"); kd("j"); kd("j"); kd("j");
  kd("y");
  assert.deepEqual([host.clipboard, fv.files.clip.mode], ["/repo/api/logo.png", "copy"]);
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "Copied logo.png: p pastes it where you go");
  // On a Mac the file itself goes on the clipboard too (CLIP_FILES on the
  // clipboard itself, BOARD ""), its path as the words: ⌘V in Slack attaches
  // it, a terminal types it. Elsewhere only the words.
  await settle();
  const clips = () => host.execs.filter(x => x.command === "osascript");
  assert.deepEqual(clips().at(-1)?.args, ["-l", "JavaScript", "-e", O.CLIP_FILES, "", "/repo/api/logo.png", "/repo/api/logo.png"],
    "the file on the Mac's clipboard, with its path as the words");
  host.platform = "linux";
  const clipsBefore = clips().length;
  kd("y"); await settle();
  assert.deepEqual([clips().length, host.clipboard], [clipsBefore, "/repo/api/logo.png"], "elsewhere: the path alone, as before");
  host.platform = "macos";
  // One script at a time, the newest copy last (two at once could finish out
  // of order and leave the older files on it): a copy made while one runs
  // waits, and of those that waited only the newest goes.
  const hookY = host.execHook, slowClips = [];
  host.execHook = (command, args, opts) => command === "osascript" ? new Promise(r => slowClips.push(r)) : hookY?.(command, args, opts);
  const clipsAt = clips().length, clipped = () => clips().slice(clipsAt).map(x => x.args.at(-1));
  kd("y"); kd("k"); kd("y"); kd("k"); kd("y"); await settle();
  assert.deepEqual(clipped(), ["/repo/api/logo.png"], "one runs; the copies made meanwhile wait");
  slowClips.shift()({ code: 0, stdout: "ok", stderr: "" }); await settle();
  assert.deepEqual(clipped(), ["/repo/api/logo.png", "/repo/api/lib"], "then only the newest (src's, between them, never runs)");
  slowClips.shift()({ code: 0, stdout: "ok", stderr: "" }); await settle();
  assert.equal(clipped().length, 2, "and nothing after it");
  host.execHook = hookY;
  kd("j"); kd("j"); kd("y"); await settle();
  assert.deepEqual([clipped(), fv.files.clip.names], [["/repo/api/logo.png", "/repo/api/lib", "/repo/api/logo.png"], ["logo.png"]],
    "a later copy runs at once (logo.png copied again)");
  // A drag carries the row's path for Herdr (drag_paths): a terminal it's
  // dropped on types it. One of several marked carries them all.
  ft = FV();
  assert.deepEqual(op(withId(ft, "file:logo.png"), "drag_paths"), [["/repo/api/logo.png"], { on: null }], "a row drags its own path");
  fv.files.marks = new Set(["notes.txt", "README.md"]);
  ft = FV();
  const markedInOrder = fv.files.list().filter(e => fv.files.marks.has(e.name)).map(e => `/repo/api/${e.name}`);
  assert.deepEqual([markedInOrder.length, op(withId(ft, "file:notes.txt"), "drag_paths")], [2, [markedInOrder, { on: null }]],
    "one of several marked: all of them, in the list's order");
  assert.deepEqual(op(withId(ft, "file:logo.png"), "drag_paths"), [["/repo/api/logo.png"], { on: null }], "an unmarked one: its own");
  assert.deepEqual(op(withId(ft, "file:src"), "drag_paths"), [["/repo/api/src"], { on: null }], "folders too");
  fv.files.marks = new Set();
  ft = FV();
  assert.deepEqual([textOf(withId(ft, "files-clip")), op(withId(ft, "files-clip"), "text_color")], [["1 to paste"], ["#7dff9b"]],
    "what's copied: green");
  assert.deepEqual(op(flatten(withId(ft, "file:logo.png")).find(n => op(n, "w")?.[0] === 3 * 1.25), "bg"), ["#7dff9b"], "its bar too");
  fv.files.go("/repo/api/docs", cx); await settle();
  kd("p"); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)],
    ["put", ["cp", "0", "/repo/api/docs", "/repo/api/logo.png"]], "cp, and force 0: a taken name gets _1");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ cp -R ~/../repo/api/logo.png .".replace("~/../", "/"), "the footer says it");
  host.overlays = [];
  kd("P");
  const pasteAsk = host.overlays.at(-1).props;
  assert.deepEqual([pasteAsk.kind, pasteAsk.text, pasteAsk.items], ["pasteover", "Paste 1 item over what's there?", ["logo.png"]]);
  assert(pasteAsk.note.includes("Trash"), pasteAsk.note);
  host.shared.set("ram.files.do", { at: Date.now(), action: "yes", arg: null });
  FV(); await settle();
  assert.deepEqual(host.ran.at(-1).args.slice(3), ["cp", "1", "/repo/api/docs", "/repo/api/logo.png"], "yes: force 1");
  // A question said no to does nothing at all.
  fv.files.go("/repo/api", cx); await settle();
  host.ran = [];
  kd("end"); kd("d");
  assert.equal(host.overlays.at(-1).props.kind, "trash");
  host.shared.set("ram.files.do", { at: Date.now(), action: "no", arg: null });
  FV(); await settle();
  assert.deepEqual([host.ran, fv.files.asking], [[], null], "no: nothing ran");
  kd("d");
  const escSpec = host.overlays.at(-1).props;
  const ev2 = view({ ...escSpec, overlay: "oE" });
  host.props = { ...escSpec, overlay: "oE" };
  await ev2.close();
  assert.equal(host.shared.get("ram.files.do").action, "no", "Esc (Herdr closes the dialog): no");
  FV(); await settle();
  assert.deepEqual([host.ran, fv.files.asking], [[], null], "and nothing ran");
  // x then p: mv (a cut row is red and dimmed until it's pasted).
  kd("x");
  ft = FV();
  assert.deepEqual([op(withId(ft, "file:README.md"), "opacity"), op(withId(ft, "files-clip"), "text_color")], [[0.45], ["#ff5f6d"]],
    "cut: dimmed, and red");
  fv.files.go("/repo/api/src", cx); await settle();
  kd("p"); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)], ["put", ["mv", "0", "/repo/api/src", "/repo/api/README.md"]]);
  assert.equal(fv.files.clip, null, "a cut is pasted once");
  // Y (and X) forgets what was copied.
  kd("y"); kd("Y");
  assert.deepEqual([fv.files.clip, textOf(withId(FV(), "files-ran"))[0]], [null, "Forgotten: nothing to paste"]);
  // - and _: a link here, by its whole path or a relative one.
  fv.files.go("/repo/api", cx); await settle();
  kd("home"); kd("j"); kd("j"); kd("y");
  fv.files.go("/repo/api/docs", cx); await settle();
  host.ran = [];
  kd("-"); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)], ["link", ["/repo/api/docs", "/repo/api/src", "src"]],
    "- links to its whole path");
  kd("_"); await settle();
  assert.deepEqual(host.ran.at(-1).args.slice(4), ["../src", "src"], "_ links by a relative path");
  // d: to the Trash, after asking; u puts it back. D: gone for good, and it says so.
  fv.files.go("/repo/api", cx); await settle();
  host.ran = []; host.overlays = [];
  kd("home"); kd("space"); kd("space");
  kd("d");
  const trashAsk = host.overlays.at(-1).props;
  assert.deepEqual([trashAsk.kind, trashAsk.text, trashAsk.items, trashAsk.danger],
    ["trash", "Move 2 items to the Trash?", ["docs", "lib"], false]);
  assert(trashAsk.note.includes("u puts them back"), trashAsk.note);
  fv.files.undos = [];
  host.shared.set("ram.files.do", { at: Date.now(), action: "yes", arg: null });
  FV(); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)], ["trash", ["/repo/api/docs", "/repo/api/lib"]],
    "the Trash, never rm");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ trash docs lib");
  assert.equal(fv.files.undos.length, 1, "and it can be undone");
  host.ran = [];
  kd("u"); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)],
    ["back", ["/home/tester/.Trash/docs", "/repo/api/docs", "/home/tester/.Trash/lib", "/repo/api/lib"]], "u moves them back");
  assert.deepEqual([textOf(withId(FV(), "files-ran"))[0], fv.files.undos.length], ["Undone: Trash 2 items", 0]);
  kd("u");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "Nothing to undo");
  // u also takes away what a copy or a new file made.
  host.ran = [];
  kd("a"); host.inputs.at(-1).set_value("fresh.txt"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  kd("u"); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3)], ["trash", ["/repo/api/fresh.txt"]],
    "what it made goes to the Trash (never deleted)");
  host.overlays = [];
  kd("escape"); kd("end"); kd("D");
  const delAsk = host.overlays.at(-1).props;
  assert.deepEqual([delAsk.kind, delAsk.text, delAsk.note, delAsk.danger],
    ["delete", "Delete 1 item for good?", "This cannot be undone.", true]);
  const dv = view({ ...delAsk.props ?? delAsk, overlay: "oD" });
  assert.deepEqual(textOf(withId(R(dv, { ...delAsk, overlay: "oD" }), "file-ask-yes")), ["Delete", "y"], "its button says Delete");
  host.ran = []; host.shared.set("ram.files.do", { at: Date.now(), action: "yes", arg: null });
  FV(); await settle();
  assert.equal(host.ran.at(-1).command, "rm", "D is a real rm");
  assert.equal(fv.files.undos.length, 0, "and it can't be undone");
  // c c, c d, c f, c n: a path or a name on the clipboard (the which-key box
  // lists them, so they needn't be remembered).
  fv.files.go("/repo/api", cx); await settle();
  kd("escape"); kd("end");
  kd("c");
  assert.deepEqual(textOf(withId(FV(), "files-which")),
    ["c\u2026", "c", "copy its path", "d", "copy its folder's path", "f", "copy its name", "n", "copy its name without the extension"],
  "every second key is listed, on as many rows as they need");
  assert(flatten(withId(FV(), "files-which")).filter(n => /^files-which-\d+$/.test(idOf(n) ?? "")).length > 1, "so a narrow column wraps them");
  kd("c");
  assert.deepEqual([host.clipboard, textOf(withId(FV(), "files-ran"))[0]], ["/repo/api/README.md", "Copied ~/../repo/api/README.md".replace("~/../", "/")]);
  kd("c"); kd("d");
  assert.equal(host.clipboard, "/repo/api");
  kd("c"); kd("f");
  assert.equal(host.clipboard, "README.md");
  kd("c"); kd("n");
  assert.equal(host.clipboard, "README", "without the extension");
  kd("c"); kd("q");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "c q does nothing", "a second key that means nothing says so");
  // t t and t s: a terminal here, and this folder as a new space.
  host.calls = [];
  kd("t"); kd("t");
  kd("t"); kd("s");
  assert.deepEqual(host.calls, [{ name: "tab.new", args: { space: "s0", folder: "/repo/api" } },
    { name: "space.new", args: { name: "api", folder: "/repo/api" } }]);
  // . hidden files; , then a letter sorts; the column headers do it too.
  kd(".");
  assert.deepEqual([host.shared.get("ram.files.hidden"), rowIds(FV()).includes("file:.env")], [true, true]);
  click(FV(), "files-hidden");
  assert.equal(host.shared.get("ram.files.hidden"), false);
  kd(","); 
  assert.equal(textOf(withId(FV(), "files-which"))[0], ",\u2026");
  assert(flatten(withId(FV(), "files-which")).filter(n => /^files-which-\d+$/.test(idOf(n) ?? "")).length <= 4,
    "the box never takes more than four rows of the column");
  assert(textOf(withId(FV(), "files-which")).includes("by size"), textOf(withId(FV(), "files-which")).join("|"));
  fv.size = { width: 220, height: 900 };
  const narrowWhich = textOf(withId(FV(), "files-which")), more = narrowWhich.find(s => /^\+\d+ more \(~\)$/.test(s));
  assert(more, `what doesn't fit says how many more, and ~ for them all: ${narrowWhich.join("|")}`);
  assert.equal(Number(more.slice(1).split(" ")[0]) + (narrowWhich.length - 2) / 2, 10, "the count is right");
  fv.size = { width: 340, height: 900 };
  kd("s");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "size", desc: false }, ", s: by size");
  kd(","); kd("S");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "size", desc: true }, ", S: the other way");
  kd(","); kd("m");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "date", desc: false });
  kd(","); kd("e");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "ext", desc: false });
  kd(","); kd("a");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "alpha", desc: false });
  kd(","); kd("n");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "natural", desc: false });
  click(FV(), "files-sort-size");
  assert.deepEqual(host.shared.get("ram.files.sort"), { key: "size", desc: true }, "a header sorts by it too");
  click(FV(), "files-sort-natural");
  assert.deepEqual([host.shared.get("ram.files.sort"), tip(withId(FV(), "files-sort-natural"))],
    [{ key: "natural", desc: false }, "Sorted by name, A to Z \u00b7 Click: the other way  , n"]);
  assert.deepEqual(textOf(withId(FV(), "files-head")), ["Name", "\u25b4", "Size", "Modified"]);
  // f and / work as you type, as yazi's do: each change filters the rows, or
  // moves the cursor to the first match from where it was, every match lit.
  const typeLine = text => { const st = host.inputs.at(-1); st.set_value(text); st.handlers.change({}, cx); };
  kd("end"); kd("f");
  typeLine("o");
  assert.deepEqual(rowIds(FV()), ["file:docs", "file:logo.png", "file:notes.txt"], "f: filtered at the first letter");
  assert.equal(cursorRow(), "file:docs", "the cursor's row (README.md) went: the cursor to the top");
  typeLine("ot");
  assert.deepEqual(rowIds(FV()), ["file:notes.txt"], "narrower as it grows");
  typeLine("");
  assert.equal(rowIds(FV()).length, 6, "emptied: every row again");
  typeLine("lo"); kd("escape");
  assert.deepEqual([fv.files.typing, fv.files.filter, rowIds(FV())], [null, "lo", ["file:logo.png"]],
    "Esc while typing stops typing and keeps the filter (yazi's)");
  kd("escape");
  assert.deepEqual([fv.files.filter, fv.files.keyboard()], ["", true], "Esc again clears it");
  kd("home"); kd("/");
  assert.equal(barNow().badge, "FIND");
  assert.deepEqual(barNow().keys, [["\u23ce", "keep it (n N: next, previous)"], ["Esc", "stop typing"]], "the bar: keep it, or stop typing");
  typeLine("no");
  assert.deepEqual([cursorRow(), fv.files.find?.text], ["file:notes.txt", "no"], "/: the cursor at the first match as you type");
  const litParts = name => flatten(withId(FV(), `file:${name}`)).filter(n => new RegExp(`^file-part:${name}:`).test(idOf(n) ?? ""))
    .map(n => [textOf(n)[0], op(n, "text_color")?.[0] ?? null]);
  assert.deepEqual(litParts("notes.txt"), [["no", "#ffb547"], ["tes.txt", null]], "what matches is lit in amber");
  assert(textOf(withId(FV(), "files-status"))[0].startsWith("find no: 1 match"), textOf(withId(FV(), "files-status"))[0]);
  typeLine("nozz");
  assert.equal(cursorRow(), "file:docs", "nothing matches: back where it started");
  typeLine("RE");
  assert.equal(cursorRow(), "file:README.md", "smart case: a capital must match (README, not ...re...)");
  host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual([fv.files.typing, fv.files.find?.text, cursorRow()], [null, "RE", "file:README.md"], "Enter keeps the find");
  kd("escape");
  assert.deepEqual([fv.files.find, fv.files.keyboard()], [null, true], "Esc: the find's lights go first");
  kd("end"); kd("?"); typeLine("o");
  assert.equal(cursorRow(), "file:notes.txt", "? as you type: upwards from the row (/ would go round to docs)");
  kd("escape"); kd("escape");
  // A blur that lasts (a click on the terminal) ends the line, the keyboard
  // left where it went; the window going to the back doesn't.
  kd("/"); typeLine("lo");
  host.active = false; host.inputs.at(-1).handlers.blur({}, cx);
  await new Promise(r => setTimeout(r, 120)); await settle();
  assert.equal(fv.files.typing?.kind, "find", "the window went to the back: still typing");
  host.active = true; host.inputs.at(-1).handlers.focus({}, cx);
  // A blur and a focus straight after (the window coming back): still typing.
  host.inputs.at(-1).handlers.blur({}, cx); host.inputs.at(-1).handlers.focus({}, cx);
  await new Promise(r => setTimeout(r, 120)); await settle();
  assert.equal(fv.files.typing?.kind, "find", "a blur that doesn't last: still typing");
  host.keyboard = null;
  host.inputs.at(-1).handlers.blur({}, cx);
  await new Promise(r => setTimeout(r, 120)); await settle();
  assert.deepEqual([fv.files.typing, host.keyboard], [null, null], "a click elsewhere: the line ends, the keyboard stays there");
  fv.files.find = null;
  fv.kbTake();
  // The place changing while a line is typed (another space shown): the line
  // just stops, from render, where nothing may be redrawn or let go.
  kd("f"); typeLine("o");
  const typedState = host.inputs.at(-1);
  fv.files.key0 = "space:elsewhere";
  FV(); await settle();
  assert.deepEqual([fv.files.typing, fv.files.filter], [null, ""], "the line stopped, the filter with it (a fresh folder)");
  fv.files.tick(cx);
  assert(typedState.released, "its input let go at the next tick, outside render");
  fv.kbTake();
  // An exec that throws (a machine gone): the footer's job ends all the same.
  const hookBefore = host.execHook;
  host.execHook = (c, a, o) => { if (c === "sh" && a[1] === "printf hi") throw new Error("lost the machine"); return hookBefore(c, a, o); };
  fv.files.runShell("printf hi", false, cx); await settle();
  assert.deepEqual([fv.files.job, fv.files.ran?.err], [null, "lost the machine"], "a command that throws: no job left, the error said");
  host.execHook = hookBefore;
  // f filters; / and ? find, n and N go on; Esc clears the filter.
  kd("f");
  assert.equal(barNow().badge, "FILTER");
  host.inputs.at(-1).set_value("o"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual(rowIds(FV()), ["file:docs", "file:logo.png", "file:notes.txt"], "only the names that match");
  assert(textOf(withId(FV(), "files-status"))[0].includes("filter o"), textOf(withId(FV(), "files-status"))[0]);
  kd("escape");
  assert.deepEqual([fv.files.filter, rowIds(FV()).length], ["", 6], "Esc clears the filter first");
  kd("f"); host.inputs.at(-1).set_value("o"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  kd("f"); host.inputs.at(-1).set_value(""); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual([fv.files.filter, rowIds(FV()).length], ["", 6], "and so does an empty one");
  kd("home");
  kd("/"); host.inputs.at(-1).set_value("o"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.equal(cursorRow(), "file:docs", "the row you're on counts: the find starts there");
  kd("home");
  kd("/"); host.inputs.at(-1).set_value("log"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.equal(cursorRow(), "file:logo.png", "/ goes to the first match");
  kd("/"); host.inputs.at(-1).set_value("s"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  const firstS = cursorRow();
  kd("n");
  assert.notEqual(cursorRow(), firstS, "n: the next match");
  kd("N");
  assert.equal(cursorRow(), firstS, "N: back");
  kd("?"); host.inputs.at(-1).set_value("zzz"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "Nothing matches zzz");
  // s and S: RAM's search window, by name or by contents.
  host.overlays = [];
  kd("s"); await settle();
  assert.deepEqual([host.overlays.at(-1).props.role, host.overlays.at(-1).props.mode, host.overlays.at(-1).props.folder],
    ["search", "filename", "/repo/api"], "s searches names");
  kd("S"); await settle();
  assert.equal(host.overlays.at(-1).props.mode, "content", "S searches contents");
  // ; runs a command here; : runs it in a new tab.
  host.ran = [];
  kd(";"); host.inputs.at(-1).set_value("ls -la"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual([host.ran.at(-1).command, host.ran.at(-1).args, host.ran.at(-1).cwd], ["sh", ["-c", "ls -la"], "/repo/api"]);
  host.calls = [];
  kd(":"); host.inputs.at(-1).set_value("make test"); host.inputs.at(-1).handlers.submit({}, cx); await settle();
  assert.deepEqual(host.calls.at(-1), { name: "tab.new", args: { space: "s0", folder: "/repo/api", name: "make", argv: ["sh", "-c", "make test"] } });
  // g f: where a link points.
  kd("home"); kd("j");
  assert.equal(cursorRow(), "file:lib", "(the link)");
  kd("g"); kd("f"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api/src", "g f follows it");
  fv.files.go("/repo/api", cx); await settle();
  kd("home");
  kd("g"); kd("f");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "g f follows a link", "on something else it says so");
  // Enter (and o): a folder goes in; a text file opens in $EDITOR in a new
  // tab; anything else with its app. O: the ways to open it. Tab previews.
  const EDIT_ARGV = p => ["exec", "sh", "-c", 'exec ${VISUAL:-${EDITOR:-vi}} "$1"', "sh", p];
  fv.files.go("/repo/api", cx); await settle();
  host.calls = []; host.ran = [];
  kd("end"); kd("enter"); await settle();
  assert.deepEqual(host.calls, [{ name: "tab.new", args: { space: "s0", folder: "/repo/api", name: "README.md", argv: EDIT_ARGV("/repo/api/README.md") } }]);
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ $EDITOR README.md");
  kd("home"); kd("enter"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api/docs", "Enter on a folder goes in");
  kd("h"); await settle();
  assert.deepEqual([[...fv.files.marks], cursorRow()], [[], "file:docs"], "h puts the cursor on the folder you came from, marking nothing");
  kd("home"); kd("j"); kd("j"); kd("j");
  assert.equal(cursorRow(), "file:logo.png", "(the picture)");
  host.ran = [];
  kd("o"); await settle();
  assert.deepEqual(host.ran.at(-1), { command: "open", kind: null, args: ["--", "/repo/api/logo.png"], on: null, cwd: "/repo/api" },
    "a picture: its app");
  host.overlays = [];
  kd("O");
  const withSpec = host.overlays.at(-1).props;
  assert.deepEqual([withSpec.role, withSpec.mode, withSpec.name], ["file-menu", "openwith", "logo.png"]);
  const ov = view({ ...withSpec, overlay: "oW" });
  const OV = () => R(ov, { ...withSpec, overlay: "oW" });
  assert.deepEqual(flatten(OV()).map(idOf).filter(id => id?.startsWith("file-mi-")).length, 4, "its app, Quick Look, $EDITOR, Finder");
  assert.deepEqual(textOf(withId(OV(), "file-mi-1")).slice(1), ["Quick Look", "Tab"]);
  host.ran = [];
  click(OV(), "file-mi-1");
  FV(); await settle(); await settle();
  assert(host.execs.some(e => String(e.args[1] ?? "").includes("qlmanage -p")), "Quick Look");
  host.calls = [];
  click(OV(), "file-mi-2");
  FV(); await settle();
  assert.equal(host.calls.at(-1)?.args?.name, "logo.png", "$EDITOR, even for a picture, when you ask for it");
  {
    // O's menu is placed as every menu is (menuAt): at the pointer, moved up
    // so it ends above Files' bottom edge, never over the hint bar under it.
    const was = { pointer: fv.files.pointer, bottom: fv.files.bottom };
    fv.files.pointer = { x: 50, y: 590 }; fv.files.bottom = 600; host.overlays = [];
    kd("O");
    const o = host.overlays.at(-1);
    assert.deepEqual([o.props.mode, o.at?.x, o.at && o.at.y + o.height <= 600 - 8 + 0.01, o.at?.y < 590],
      ["openwith", 50, true, true], `Open with\u2026 above the bar: ${JSON.stringify({ at: o.at, height: o.height })}`);
    Object.assign(fv.files, was); host.overlays = []; fv.kbTake();
  }
  // Tab on a text file: RAM's preview window.
  host.overlays = [];
  // Tab never comes as a key (the UI kit's root takes it): the column binds
  // it in its own key context and gets it as an action.
  assert(host.bindings.some(b => b.keystroke === "tab" && b.action === "ram_side.tab" && b.context === "RamSide"),
    JSON.stringify(host.bindings));
  assert.deepEqual(op(withId(FV(), "ram-side"), "key_context"), ["RamSide"]);
  kd("j"); withId(FV(), "ram-side").handlers["on_action:ram_side.tab"]({}, cx); await settle();
  const pspec = host.overlays.at(-1);
  assert.deepEqual([pspec.props.role, pspec.props.name, pspec.width], ["file-preview", "notes.txt", 0.8]);
  const wasFiles2 = host.files;
  host.files = { "/repo/api/notes.txt": "hello\nworld\n" };
  const pv = view({ ...pspec.props, overlay: "oP" }); await settle();
  const PT = () => R(pv, { ...pspec.props, overlay: "oP" });
  assert(flatten(PT()).some(n => n.kind === "editor") && host.editors.at(-1).opts.readonly, "the text, read-only");
  host.closed = [];
  assert(host.bindings.some(b => b.keystroke === "tab" && b.action === "ram_preview.tab" && b.context === "RamFilePreview"));
  withId(PT(), "ram-file-preview").handlers["on_action:ram_preview.tab"]({}, cx);
  assert.deepEqual(host.closed, ["oP"], "Tab closes it again (yazi's spot)");
  host.props = { ...pspec.props, overlay: "oP" };
  await pv.close();
  host.files = wasFiles2;
  // z and Z: the jump windows, drawn here, with fd, zoxide and fzf doing the work.
  host.overlays = [];
  kd("z");
  const zspec = host.overlays.at(-1);
  assert.deepEqual([zspec.props.role, zspec.props.kind, zspec.props.dir, zspec.width], ["file-jump", "fzf", "/repo/api", 0.7]);
  host.fdOut = "/repo/api/src/\n/repo/api/src/main.rs\n/repo/api/notes.txt\n";
  host.fzfOut = "/repo/api/src/main.rs\n/repo/api/src/\n";
  const hookWas = host.execHook;
  host.execHook = (c, a, o) => {
    if (c === "sh" && a[1].includes("command -v fd")) return { code: 0, stdout: `/tmp/t/ram-jump.AAA\n${host.fdOut}`, stderr: "" };
    if (c === "sh" && a[1].includes("zoxide query --list")) return { code: 0, stdout: "/tmp/t/ram-jump.BBB\n/home/tester/Repos/rg-fzf\n/repo/api\n", stderr: "" };
    if (c === "sh" && a[1].includes("fzf --filter")) return host.fzfSlow ?? (host.noFzf ? { code: 97, stdout: "", stderr: "" } : { code: 0, stdout: host.fzfOut, stderr: "" });
    return hookWas(c, a, o);
  };
  const zv = view({ ...zspec.props, overlay: "oZ" }); await settle();
  const ZV = () => R(zv, { ...zspec.props, overlay: "oZ" });
  let zt = ZV();
  assert.deepEqual(flatten(zt).map(idOf).filter(id => id?.startsWith("file-jump-") && /\d$/.test(id)).length, 3, "fd's list");
  assert(textOf(zt).includes("src") && textOf(zt).includes("notes.txt"), textOf(zt).join("|"));
  assert(textOf(zt).includes("3 of 3"), "it says how many");
  // Typing goes through the input's own change event, as in the window (its
  // cx is gone once fzf answers: the list must redraw from a task of its own).
  const typeJump = text => { zv.jumpView.input.set_value(text); zv.jumpView.input.handlers.change({}, cx); };
  typeJump("main"); await settle();
  zt = ZV();
  assert.deepEqual(zv.jumpView.rows, ["/repo/api/src/main.rs", "/repo/api/src/"], "fzf ranks them as you type (its own order, kept)");
  assert(textOf(zt).includes("2 of 3"), "and it says how many");
  // A slow answer for what was typed before never covers a newer one.
  let answer;
  host.fzfSlow = new Promise(r => { answer = r; });
  typeJump("ma");
  host.fzfSlow = null;
  typeJump("main"); await settle();
  answer({ code: 0, stdout: "/repo/api/notes.txt\n", stderr: "" });
  await settle();
  assert.deepEqual(zv.jumpView.rows, ["/repo/api/src/main.rs", "/repo/api/src/"], "a slower answer to what was typed before doesn't win");
  host.shared.set("ram.files.do", null);
  withId(ZV(), "ram-file-jump").handlers.on_key_down({ key: "enter", modifiers: {} }, cx);
  assert.deepEqual(host.shared.get("ram.files.do").arg, { machine: null, dir: "/repo/api/src", name: "main.rs" },
    "Enter on a file: its folder, with the cursor on it");
  FV(); await settle();
  assert.deepEqual([fv.files.dirNow(), [...fv.files.marks], fv.files.cursorEntry()?.name], ["/repo/api/src", [], "main.rs"],
    "nothing marked (a d then acts on main.rs alone)");
  // Without fzf there, the window filters the lines itself.
  host.noFzf = true;
  typeJump("notes"); await settle();
  assert.deepEqual(zv.jumpView.rows, ["/repo/api/notes.txt"], "the lines that contain it");
  host.noFzf = false;
  host.props = { ...zspec.props, overlay: "oZ" };
  await zv.close(); await settle();
  assert(host.execs.some(e => e.command === "rm" && e.args.includes("/tmp/t/ram-jump.AAA")), "its list's file goes with it");
  // Z: zoxide's folders.
  fv.files.go("/repo/api", cx); await settle();
  host.overlays = [];
  kd("Z");
  const Zspec = host.overlays.at(-1);
  assert.equal(Zspec.props.kind, "zoxide");
  const Zv = view({ ...Zspec.props, overlay: "oZ2" }); await settle();
  assert.deepEqual(Zv.jumpView.rows, ["/home/tester/Repos/rg-fzf", "/repo/api"], "most used first, as zoxide gives them");
  host.shared.set("ram.files.do", null);
  withId(R(Zv, { ...Zspec.props, overlay: "oZ2" }), "ram-file-jump").handlers.on_key_down({ key: "enter", modifiers: {} }, cx);
  assert.deepEqual(host.shared.get("ram.files.do").arg, { machine: null, dir: "/home/tester/Repos/rg-fzf", name: null }, "Enter: that folder");
  host.props = { ...Zspec.props, overlay: "oZ2" };
  await Zv.close();
  host.execHook = hookWas;
  host.fs["/home/tester/Repos/rg-fzf"] = listing("/home/tester/Repos/rg-fzf", [["Regular File", 9, "rg-fzf"]]);
  FV(); await settle();
  assert.equal(fv.files.dirNow(), "/home/tester/Repos/rg-fzf", "the column goes there");
  // A drag onto a folder: mv through the script, so a taken name gets _1.
  host.shared.set("ram.files.sort", { key: "natural", desc: false });
  host.shared.set("ram.files.hidden", false);
  fv.files.go("/repo/api", cx); await settle();
  kd("escape");
  assert.deepEqual(rowIds(FV()), ["file:docs", "file:lib", "file:src", "file:logo.png", "file:notes.txt", "file:README.md"],
    "(back to the plain list)");
  host.ran = [];
  const mvTo = (id, ev) => withId(FV(), id).handlers.on_mouse_move({ position: { x: 0, y: 0 }, pressed_button: "left", ...ev }, cx);
  down("file:notes.txt", { position: { x: 10, y: 10 } });
  mvTo("file:notes.txt", { position: { x: 11, y: 12 } });
  assert.equal(fv.drag, null, "a few px isn't a drag yet");
  mvTo("file:README.md", { position: { x: 10, y: 60 }, pressed_button: null });
  assert.equal(fv.drag, null, "the button let go somewhere else (over the terminal): moving later is no drag");
  down("file:notes.txt", { position: { x: 10, y: 10 } });
  mvTo("file:README.md", { position: { x: 10, y: 40 } });
  assert.deepEqual(fv.drag, { kind: "files", names: ["notes.txt"], over: null, machine: null, dir: "/repo/api" });
  mvTo("file:docs");
  ft = FV();
  assert.deepEqual([op(withId(ft, "file:docs"), "border_color"), op(withId(ft, "file:notes.txt"), "opacity")], [["#ffb547"], [0.45]],
    "the folder it would land in: amber; what's dragged: dimmed");
  mvTo("file:logo.png");
  assert.equal(fv.drag.over, null, "a file isn't somewhere to land");
  mvTo("file:docs");
  withId(FV(), "file:docs").handlers["on_mouse_up:left"]({}, cx); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).args.slice(3), fv.drag],
    ["put", ["mv", "0", "/repo/api/docs", "/repo/api/notes.txt"], null]);
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ mv notes.txt docs/");
  assert.equal(fv.files.undos.length, 1, "a drag can be undone too");
  // A click that slid a little: Herdr's file drag starts after 2 px and then
  // no click comes, so a folder let go under Files' own 5 px still goes in.
  // (A clean click goes in itself and stops the release from running.)
  fv.files.go("/repo/api", cx); await settle();
  const upOn = (id, ev) => withId(FV(), id).handlers["on_mouse_up:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 }, ...ev }, cx);
  down("file:src", { position: { x: 10, y: 10 } });
  withId(FV(), "file:src").handlers.on_click({ click_count: 1, modifiers: {} }, cx); await settle();
  assert.deepEqual([fv.files.dirNow(), fv.files.press], ["/repo/api/src", null],
    "a clean click goes in itself, its press done with (no later release takes it up)");
  fv.files.go("/repo/api", cx); await settle();
  down("file:src", { position: { x: 10, y: 10 } });
  upOn("file:src", { position: { x: 13, y: 11 } }); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api/src", "3 px off and let go on it: in, as a click");
  fv.files.go("/repo/api", cx); await settle();
  down("file:src", { position: { x: 10, y: 10 } });
  upOn("file:src", { position: { x: 16, y: 10 } }); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "6 px off: a drag let go, not a click");
  down("file:src", { position: { x: 10, y: 10 } });
  upOn("file:docs", { position: { x: 12, y: 10 } }); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "let go on another row: no click");
  down("file:src", { position: { x: 10, y: 10 } });
  upOn("file:src", { position: { x: 12, y: 10 }, modifiers: { platform: true } }); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "with ⌘ it only marks, as its click does");
  down("file:notes.txt", { position: { x: 10, y: 10 } });
  upOn("file:notes.txt", { position: { x: 12, y: 10 } }); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "a file stays picked (its click only picks)");
  // Herdr's file drag starts first (2 px), and while it lasts every part
  // reads the pointer as gone: the column's hover-out leaves Files' drag on,
  // which ends when the button goes up anywhere in the window, just after the
  // part let go on has acted on it.
  fv.files.marks = new Set();
  const winMove = ev => withId(FV(), "ram-files").handlers.on_window_mouse_move({ pressed_button: "left",
    local_position: { x: 10, y: 10 }, bounds: { x: 0, y: 0, width: 300, height: 600 }, ...ev }, cx);
  const winUp = () => withId(FV(), "ram-files").handlers["on_window_mouse_up:left"]({ click_count: 1, modifiers: {} }, cx);
  const dragOn = () => {
    down("file:notes.txt", { position: { x: 10, y: 10 } });
    mvTo("file:README.md", { position: { x: 10, y: 40 } });
    mvTo("file:docs");
  };
  const puts = () => host.ran.filter(r => r.kind === "put").length;
  dragOn();
  withId(FV(), "ram-side").handlers.on_hover(false, cx);
  assert.deepEqual([fv.drag?.kind, fv.drag?.over], ["files", "file:docs"], "the column's hover-out (Herdr's drag) leaves it on");
  winMove({});
  assert.equal(fv.drag.over, "file:docs", "a move in Files: the folder under it stays lit");
  for (const at of [{ x: 320, y: 10 }, { x: -5, y: 10 }, { x: 10, y: -5 }, { x: 10, y: 650 }]) {
    fv.drag.over = "file:docs";
    winMove({ local_position: at });
    assert.equal(fv.drag.over, null, `out of Files (${at.x}, ${at.y}), over a terminal, say: nothing in it lights`);
  }
  host.ran = [];
  winUp();
  assert.equal(fv.drag?.kind, "files", "the window hears the release before the part under it");
  await settle();
  assert.deepEqual([fv.drag, op(withId(FV(), "file:notes.txt"), "opacity")], [null, undefined],
    "let go over a terminal (it types the path): over, nothing dimmed");
  mvTo("file:docs", { pressed_button: null });
  down("file:docs", { position: { x: 10, y: 10 }, modifiers: { platform: true } });
  upOn("file:docs", { position: { x: 10, y: 10 }, modifiers: { platform: true } }); await settle();
  assert.equal(puts(), 0, "a ⌘-click on a folder after it moves nothing");
  fv.files.marks = new Set();
  dragOn();
  winUp();
  withId(FV(), "file:docs").handlers["on_mouse_up:left"]({}, cx); await settle();
  assert.deepEqual([puts(), fv.drag], [1, null], "let go on a folder: the row still moves it, once");
  dragOn();
  winMove({ pressed_button: undefined });
  assert.equal(fv.drag, null, "let go outside the window: the next move without the button ends it");
  fv.files.marks = new Set();
  // A plain click on one of several marked files picks it alone, as Finder
  // does; the press keeps them all marked, so a drag from it takes them all.
  fv.files.marks = new Set(["notes.txt", "README.md", "logo.png"]);
  down("file:notes.txt", { position: { x: 10, y: 10 } });
  assert.equal(fv.files.marks.size, 3, "the press keeps the marks (a drag would take all three)");
  upOn("file:notes.txt", { position: { x: 11, y: 10 } });
  assert.deepEqual([...fv.files.marks], ["notes.txt"], "let go there: that one alone");
  fv.files.marks = new Set(["notes.txt", "README.md"]);
  down("file:notes.txt", { position: { x: 10, y: 10 }, modifiers: { platform: true } });
  upOn("file:notes.txt", { position: { x: 10, y: 10 }, modifiers: { platform: true } });
  assert.deepEqual([...fv.files.marks], ["README.md"], "with \u2318 it only takes that one off");
  fv.files.marks = new Set(["notes.txt", "README.md"]);
  down("file:notes.txt", { position: { x: 10, y: 10 } });
  mvTo("file:README.md", { position: { x: 10, y: 40 } });
  assert.deepEqual([...fv.drag.names].sort(), ["README.md", "notes.txt"], "a drag from it: both");
  winUp(); withId(FV(), "file:README.md").handlers["on_mouse_up:left"]({}, cx); await settle();
  assert.equal(fv.files.marks.size, 2, "a drag let go keeps them marked");
  fv.files.marks = new Set();
  // A press anywhere in Files asks for the keyboard (claim()): the parts that
  // keep their press to themselves (buttons, path, headings, the machine) and
  // the rest through Files' own root (the footer); not while a line is being
  // typed (it has the keys), and not once Files has them.
  const leftGo = { name: "pane.go", args: { direction: "left" } };
  const pressOn = (id, button = "left") => withId(FV(), id).handlers[`on_mouse_down:${button}`]({ click_count: 1, modifiers: {},
    position: { x: 0, y: 0 } }, cx);
  for (const id of ["files-up", "files-home", "files-space", "files-new", "files-hidden", "files-machine", "files-crumb-0",
    "files-sort-natural", "file:notes.txt", "ram-files"]) {
    fv.kb = null; host.keyboard = null; host.calls = []; host.stopped = false;
    pressOn(id);
    assert.deepEqual([host.calls, host.stopped], [[leftGo], id !== "ram-files"],
      `a press on ${id} asks for the keyboard${id === "ram-files" ? "" : " (once: the press stops there)"}`);
  }
  fv.files.marks = new Set(); fv.files.press = null; fv.files.downName = null;
  fv.kb = null; host.keyboard = null; host.calls = [];
  pressOn("ram-files", "right");
  assert.deepEqual(host.calls, [leftGo], "a right-press on the footer too");
  // A right-click's menu opens first: Herdr then keeps the keyboard with the
  // menu as it moves it to the column, and hands it to Files when it closes.
  host.events = [];
  withId(FV(), "file:README.md").handlers["on_mouse_down:right"]({}, cx);
  assert.deepEqual(host.events, ["open file-menu", "run pane.go"], "a file's menu, then the keyboard");
  host.events = [];
  withId(FV(), "files-list").handlers["on_mouse_down:right"]({}, cx);
  assert.deepEqual(host.events, ["open file-menu", "run pane.go"], "the folder's menu too");
  await take("focus"); kd("/");
  assert(fv.files.typing, "(a find being typed)");
  fv.kb = null; host.calls = [];
  pressOn("files-up");
  assert.deepEqual(host.calls.filter(c => c.name === "pane.go"), [], "a press while a line is typed asks nothing");
  kd("escape"); kd("escape");
  await take("focus"); host.calls = [];
  pressOn("ram-files");
  assert.deepEqual(host.calls, [], "Files has the keys: nothing to ask");
  fv.files.marks = new Set();
  // The space's folder (g s, or the button after home): where Files starts in
  // the space shown (its repo here, not the space's own folder), on its
  // machine; with no space open, this computer's home. There already: the
  // button is dim, and g s says so.
  const ownFolder = spaces[0].folder;
  spaces[0].folder = "/home/tester/elsewhere";
  fv.spaceFolder = s => s.id === spaces[0].id ? "/repo/api" : Object.getPrototypeOf(fv).spaceFolder.call(fv, s);
  fv.files.go("/repo/api/docs", cx); await settle();
  assert.equal(tip(withId(FV(), "files-space")), "Back to api's folder: /repo/api  g s");
  click(FV(), "files-space"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "the button: back to the space's folder");
  ft = FV();
  assert.deepEqual([tip(withId(ft, "files-space")), op(withId(ft, "files-space"), "text_color")[0]],
    ["api's folder: you're here (/repo/api)  g s", host.colors.dim], "there: dim, and it says so");
  fv.files.go("/repo/api/src", cx); await settle();
  kd("g"); kd("s"); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "g s too");
  kd("g"); kd("s");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "This is the space's folder", "g s there: it says so");
  spaces[0].folder = ownFolder; delete fv.spaceFolder;
  const spacesWas = host.spaces, goWas = fv.files.go, went = [];
  fv.files.go = (dir, _cx, machine) => went.push([dir, machine]);
  const ops = { id: "sR", name: "ops", index: 1, machine: "remote", active: true, folder: "/srv/ops", tabs: [{ id: "tR", active: true }] };
  host.spaces = [ops];
  assert.equal(tip(fv.files.spaceButton()), "Back to ops's folder: /srv/ops on remote  g s", "another machine's space: its folder there");
  host.spaces = [{ ...ops, folder: "/repo/api" }];
  assert.equal(tip(fv.files.spaceButton()), "Back to ops's folder: /repo/api on remote  g s",
    "the same path on another machine isn't here");
  host.spaces = [ops];
  fv.files.goSpace(cx);
  host.spaces = [{ ...ops, folder: "" }];
  fv.files.goSpace(cx);
  host.spaces = [];
  assert.equal(tip(fv.files.spaceButton()), "No space open \u00b7 Click: home (~)  g s");
  const locWas = fv.files.loc;
  fv.files.loc = { machine: "remote", dir: "/srv/ops" };
  fv.files.goSpace(cx);
  fv.files.loc = locWas;
  fv.files.go = goWas; host.spaces = spacesWas;
  assert.deepEqual(went, [["/srv/ops", "remote"], ["", "remote"], ["", null]],
    "another machine's space: there; one with no folder: that machine's home; none open: home here");
  FV(); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "(back in api)");
  // With no space open Files shows this computer's home (gone to as "",
  // the home it stands for): there already, the button is dim and g s says so.
  host.spaces = [];
  FV(); await settle(); ft = FV();
  assert.deepEqual([fv.files.loc.dir, fv.files.dirNow(), tip(withId(ft, "files-space")), op(withId(ft, "files-space"), "text_color")[0]],
    ["", "/home/tester", "No space open: this is home (~)  g s", host.colors.dim], "no space open, at home: dim, and it says so");
  host.execs = [];
  kd("g"); kd("s"); await settle();
  assert.deepEqual([textOf(withId(FV(), "files-ran"))[0], lists()], ["This is home (no space is open)", []], "g s there: it says so (no reload)");
  host.spaces = spacesWas;
  FV(); await settle();
  assert.equal(fv.files.dirNow(), "/repo/api", "(back in api again)");
  // The menu: what's marked, the folder, the machines.
  host.overlays = [];
  withId(FV(), "file:README.md").handlers["on_mouse_down:right"]({}, cx);
  const ms = host.overlays.at(-1);
  assert.deepEqual(ms.props, { role: "file-menu", mode: "items", count: 1, files: 1, clip: 0, local: true, hidden: false });
  const mv2 = view({ ...ms.props, overlay: "oM" });
  const MT = () => R(mv2, { ...ms.props, overlay: "oM" });
  let mt = MT();
  const labels = flatten(mt).filter(n => /^file-mi-\d+$/.test(idOf(n) ?? "")).map(n => textOf(n).slice(1));
  assert.deepEqual(labels.map(x => x[0]), ["Open", "Open with\u2026", "Preview", "Rename", "Copy", "Cut", "Paste", "Copy path",
    "Show in Finder", "Open a terminal here", "Open as a space", "Search here", "Move to the Trash", "Delete for good"]);
  assert.deepEqual(labels.map(x => x[1]), ["\u23ce", "O", "Tab", "r", "y", "x", "p", "c c", "", "t t", "t s", "S", "d", "D"],
    "each says its key, the two-key ones included");
  assert.deepEqual(op(withId(mt, "file-mi-13"), "text_color"), ["#ff5f6d"], "Delete for good: red");
  assert.deepEqual(op(withId(mt, "file-mi-6"), "text_color"), [host.colors.dim], "Paste, with nothing copied: dim");
  host.closed = [];
  withId(MT(), "ram-file-menu").handlers.on_key_down({ key: "d", keystroke: "d", key_char: "d", modifiers: {} }, cx);
  assert.deepEqual([host.shared.get("ram.files.do").action, host.closed], ["trash", ["oM"]], "an item's key picks it");
  host.overlays = [];
  FV(); await settle();
  assert.equal(host.overlays.at(-1)?.props?.kind, "trash", "and the column asks first, as the key does");
  host.shared.set("ram.files.do", { at: Date.now(), action: "no", arg: null });
  FV(); await settle();
  withId(FV(), "files-list").handlers["on_mouse_down:right"]({}, cx);
  assert.deepEqual(host.overlays.at(-1).props.mode, "folder", "empty space: the folder's menu");
  const fm = host.overlays.at(-1).props, fmv = view({ ...fm, overlay: "oF" });
  assert.deepEqual(flatten(R(fmv, { ...fm, overlay: "oF" })).filter(n => /^file-mi-\d+$/.test(idOf(n) ?? "")).map(n => textOf(n)[1]),
    ["New file or folder", "Paste", "Copy path", "Show in Finder", "Open a terminal here", "Open as a space", "Search here", "Show hidden files"]);
  // Without the keyboard there's no cursor to act on: only what's marked.
  fv.files.marks = new Set(); host.keyboard = null; fv.kb = null; host.overlays = [];
  host.shared.set("ram.files.do", { at: Math.max(Date.now(), (host.shared.get("ram.files.do")?.at ?? 0) + 1), action: "trash", arg: null });
  FV(); await settle();
  assert.deepEqual([host.overlays.length, textOf(withId(FV(), "files-ran"))[0]], [0, "Put the cursor on something to delete"],
    "nothing marked and the keyboard elsewhere: nothing is picked");
  // RAM's key list (^b ?, or ~ in Files): Herdr's keys and Files' own, in words.
  const KV = await import(await load("mods/ram/keys.js"));
  const rows = KV.keyRows(host.keys, "", "files", true);
  assert.equal(rows[0].name, "Files", "asked from Files, its keys come first");
  // keys.json's terminal keys: this repo's own on private; the package's
  // keys.json has none, so the same ones are added for these checks.
  const TERM = [["ctrl-[", "send:\u001b"], ["ctrl-backspace", "send:\u0017"], ["cmd-c", "terminal.copy"],
    ["ctrl-insert", "terminal.copy"], ["ctrl-shift-c", "terminal.copy"]].map(([keys, action]) => ({ section: "terminal", keys, action }));
  const withTerm = host.keys.some(k => k.section === "terminal") ? host.keys : [...host.keys, ...TERM];
  assert.deepEqual(KV.keyRows(withTerm, "", null, true).map(g => g.name),
    ["RAM", "Spaces", "Tabs", "Panes", "Agents", "Terminal", "Window", "Files", "Rift"],
    "else RAM's first, then the panels'");
  assert.equal(KV.keyRows(host.keys, "", "rift", true)[0].name, "Rift", "asked from Rift, its keys come first");
  const riftRows = KV.keyRows(host.keys, "", "rift", true)[0].rows;
  assert(riftRows.length > 15 && riftRows.every(r => r.where === "in Rift (a click in it, ^b d or ^b h)" && r.sub),
    `${riftRows.length} Rift keys, each saying where it works and its kind`);
  assert.equal(riftRows.find(r => r.what === "down").keys, "j  \u2193", "its keys read as Files' do");
  assert.equal(riftRows.find(r => r.what.startsWith("mark every line")).keys, "^a  \u2318A");
  const fileRows = rows.find(g => g.name === "Files").rows;
  assert(fileRows.length > 60, `${fileRows.length} Files keys`);
  assert.deepEqual(fileRows.find(r => r.what === "copy").keys, "y  \u2318C", "a key's spellings together (on a Mac, not the Linux-only ones)");
  assert(fileRows.every(r => r.where === "in Files (a click in it, ^b F or ^b h)" && r.sub),
    "each says where it works, and its kind (Move, Select, ...)");
  const linuxFiles = KV.keyRows(host.keys, "", "files", false).find(g => g.name === "Files").rows;
  assert.deepEqual(["copy", "paste", "cut"].map(w => linuxFiles.find(r => r.what.startsWith(w)).keys),
    ["y  Super-C  ^Insert", "p  Super-V  \u21e7Insert", "x  Super-X  ^x"], "on Linux: Super, and what Omarchy sends for it");
  assert.equal(linuxFiles.find(r => r.what === "the space's folder (home with no space open)")?.keys, "g s", "g s: the space's folder");
  const ramRows = rows.find(g => g.name === "RAM").rows;
  assert(ramRows.some(r => r.keys === "^b F" && r.what === "Files in the side column, with the keys"), JSON.stringify(ramRows.slice(0, 3)));
  assert(ramRows.some(r => r.keys === "^b S" && r.what === "the stack in the side column"), "^b S: the stack");
  assert(ramRows.some(r => r.keys === "^b d" && r.what === "Rift in the side column: what changed, with the keys"), "^b d: Rift");
  assert(ramRows.some(r => r.keys === "^b y" && r.what === "the clipboard in $EDITOR (saved, it goes back on the clipboard)"),
    "^b y: the clipboard, in words");
  assert(ramRows.every(r => r.keys.startsWith("^b ")), "RAM's are all ^b keys");
  // The ^b keys are found by what the bar is (the global key that opens a
  // mod keys.json has a section for), whatever order keys() lists them in:
  // in the real app the bar's key wasn't first, and every ^b key read as a
  // bare "(" or "+" with words like "prefix space prev".
  for (const order of [withTerm, [...withTerm].reverse()]) {
    const all = KV.keyRows(order, "", null, true).flatMap(g => g.rows.map(r => ({ ...r, group: g.name })));
    const spaces = all.filter(r => r.group === "Spaces");
    assert(spaces.some(r => r.keys === "^b (" && r.what === "the space before"), JSON.stringify(spaces.slice(0, 4)));
    assert(!all.some(r => /prefix /.test(r.what) || /^\(|^\+/.test(r.keys)), "no bare ^b keys, no action names");
    assert.equal(all.filter(r => r.what === "move this tab left").length, 1, "one row per action");
    assert.equal(all.find(r => r.what === "move this tab left").keys, "^b <", "a shifted sign once (shift-, is <)");
    const keysOf = what => all.find(r => r.what === what)?.keys.split("  ").sort();
    assert.deepEqual(keysOf("bigger terminal text"), ["\u2318+", "\u2318="].sort(), "\u2318+ is the text, not the key bar");
    assert.equal(all.find(r => r.what === "the key bar: then one of its keys").keys, "^b");
    assert.equal(all.find(r => r.keys === "^b h")?.what, "the pane to the left (in RAM: the side column)", "an action with its argument, in words");
    assert.equal(all.find(r => r.keys === "^b 1")?.what, "tab 1");
    assert.equal(all.find(r => r.what === "Esc (for vi mode in the shell)").keys, "^[", "a send: key in words");
    assert.equal(all.find(r => r.what === "delete the word before the cursor").keys, "^\u232b");
    assert.deepEqual(keysOf("copy the selection"), ["\u2318C", "^Insert", "^\u21e7C"].sort());
  }
  assert.deepEqual(["ctrl-shift-c", "cmd--", "shift-insert", "ctrl-[", "shift-g", "alt-f", "f1"].map(k => KV.keyText(k, true)),
    ["^\u21e7C", "\u2318-", "\u21e7Insert", "^[", "G", "\u2325f", "F1"], "how keys are written on a Mac");
  assert.deepEqual(["cmd-c", "alt-f"].map(k => KV.keyText(k, false)), ["Super-C", "Alt-f"], "and elsewhere");
  assert.deepEqual(KV.keyRows(host.keys, "zoxide", null, true).map(g => g.name), ["Files"], "typing filters them");
  assert.deepEqual(KV.keyRows(host.keys, "space before", null, true).map(g => g.name), ["Spaces"]);
  assert.equal(KV.keyRows(host.keys, "zzzz", null, true).length, 0);
  host.overlays = [];
  fv.kbTake();   // (the menus above took the keyboard; ctrl-b h gives it back)
  kd("~");
  assert.deepEqual([host.overlays.at(-1).props.role, host.overlays.at(-1).props.first, host.overlays.at(-1).props.only], ["keys", "files", "files"],
    "~ opens Files' own keys from Files");
  const kv = view({ ...host.overlays.at(-1).props, overlay: "oK" });
  const KT = () => R(kv, { ...host.overlays.at(-1).props, overlay: "oK" });
  let kt = KT();
  assert(textOf(kt).includes("Files' keys") && textOf(kt).includes("FILES") && textOf(kt).includes("copy"), "the window lists them");
  assert.deepEqual(kv.keysView.items().filter(x => x.kind === "group").map(x => x.text), ["Files"], "only Files' (^b ? has every key)");
  assert(withId(kt, "keys-field") && withId(kt, "keys-close"));
  assert.deepEqual(op(withId(kt, "keys-list"), "virtual").slice(0, 1), [kv.keysView.items().length],
    "only the rows on screen are drawn (a virtual list), so the pointer's highlight keeps up");
  const litText = () => { const n = flatten(KT()).find(x => op(x, "bg")?.[0] === host.colors.selected && /^keys-r:/.test(idOf(x) ?? "")); return n ? textOf(n)[1] : null; };
  assert.equal(litText(), null, "no row lit to start with");
  const keyDown = k => withId(KT(), "ram-keys").handlers.on_key_down({ key: k, keystroke: k, modifiers: {} }, cx);
  keyDown("down");
  const first = litText();
  assert.equal(first, "down", "\u2193 lights the first row (Files' j, from Files)");
  keyDown("down");
  assert.notEqual(litText(), first, "\u2193 again: the next row");
  keyDown("up");
  assert.equal(litText(), first, "\u2191 back");
  keyDown("up");
  assert.equal(litText(), first, "\u2191 at the top stays there");
  const moveRows = fileRows.filter(r => r.sub === "Move").length;
  for (let n = 0; n < moveRows; n++) keyDown("down");
  assert.equal(litText(), fileRows.find(r => r.sub !== "Move").what, "\u2193 steps over a kind's name to its first row");
  kv.keysView.input.set_value("e"); kv.keysView.input.handlers.change({}, cx);
  assert.equal(litText(), KV.keyRows(host.keys, "e", "files", true)[0].rows[0].what, "typing lights the first row it leaves");
  kv.keysView.input.set_value("undo"); kv.keysView.input.handlers.change({}, cx);
  assert.equal(litText(), "undo", "typing filters, the first row lit");
  // Files' undo (Rift's own is in Rift's list, and in ^b ?'s).
  assert.deepEqual(textOf(withId(KT(), "keys-count")), ["1 key"]);
  host.closed = [];
  click(KT(), "keys-close");
  assert.deepEqual(host.closed, ["oK"], "\u2715 closes it");
  host.props = { ...host.overlays.at(-1).props, overlay: "oK" };
  await kv.close();
  assert(kv.keysView.input.released, "its input is let go (Esc is Herdr's: it closes the dialog and close() runs)");
  // ^b ? asks RAM for it (the key bar), not Herdr's own list.
  const fmap2 = view({});
  const barCmd = host.waiting.at(-1);
  host.overlays = [];
  barCmd("keys"); await settle();
  assert.deepEqual([host.overlays.at(-1)?.props?.role, host.overlays.at(-1)?.props?.first, host.overlays.at(-1)?.props?.only],
    ["keys", null, null], "every key");
  {
    const kp = host.overlays.at(-1).props, ka = view({ ...kp, overlay: "oKA" }), kat = R(ka, { ...kp, overlay: "oKA" });
    assert(textOf(kat).includes("Keys") && !textOf(kat).includes("Files' keys") && !textOf(kat).includes("Rift's keys"), "titled Keys: every section");
    assert(ka.keysView.items().filter(x => x.kind === "group").length > 2, "every section");
    host.props = { ...kp, overlay: "oKA" };
    await ka.close();
  }
  void fmap2;
  // Another machine: its files, its own commands, and copying between machines
  // by scp. A cut between machines never deletes: the originals go to the Trash.
  host.machines = [{ name: "remote", state: "connected", target: "me@box" }, { name: "pc", state: "connected", host: "pc.lan" },
    { name: "old", state: "not_connected" }];
  fv.refreshMachines(cx); await settle();
  host.overlays = [];
  click(FV(), "files-machine");
  const mach = host.overlays.at(-1).props;
  assert.deepEqual(mach, { role: "file-menu", mode: "machines", machine: null,
    machines: [{ name: "remote", state: "connected" }, { name: "pc", state: "connected" }, { name: "old", state: "not_connected" }] });
  const mmv = view({ ...mach, overlay: "oX" });
  const MM = () => R(mmv, { ...mach, overlay: "oX" });
  assert.deepEqual(textOf(withId(MM(), "file-mi-0")), ["mods/ram/icons/monitor.svg", "This Mac", "mods/ram/icons/check.svg", ""],
    "the one shown: ticked");
  assert.deepEqual(op(withId(MM(), "file-mi-1"), "text_color"), ["#b68cff"], "other machines in ROM's purple");
  const doBefore = host.shared.get("ram.files.do");
  click(MM(), "file-mi-3");
  assert.equal(host.shared.get("ram.files.do"), doBefore, "one that isn't connected can't be picked");
  click(MM(), "file-mi-1");
  FV(); await settle(); await settle();
  assert.deepEqual([fv.files.loc, fv.files.dirNow(), lists().at(-1).opts], [{ machine: "remote", dir: "" }, "/srv/box", { on: "remote", timeout: 20000 }],
    "its home, asked of it, then its files");
  fv.kbTake();
  ft = FV();
  assert.deepEqual([rowIds(ft), textOf(withId(ft, "files-machine"))[1]], [["file:projects", "file:pic.png", "file:remote.txt"], "remote"],
    "GNU's listing, and the machine's name");
  host.ran = [];
  kd("end"); kd("d");
  host.shared.set("ram.files.do", { at: Date.now(), action: "yes", arg: null });
  FV(); await settle();
  assert.deepEqual([host.ran.at(-1).kind, host.ran.at(-1).on, host.ran.at(-1).args.slice(3)], ["trash", "remote", ["/srv/box/remote.txt"]],
    "its Trash, on that machine");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "remote $ trash remote.txt", "the footer says where it ran");
  kd("end"); kd("y");
  assert.equal(host.clipboard, "/srv/box/remote.txt");
  await settle();
  assert.equal(host.execs.filter(x => x.command === "osascript" && x.args.includes("/srv/box/remote.txt")).length, 0,
    "another machine's file: only its path (a copy here would give a terminal there the copy's path)");
  assert.deepEqual(op(withId(FV(), "file:remote.txt"), "drag_paths"), [["/srv/box/remote.txt"], { on: "remote" }],
    "its drag says which machine it's on, so Herdr drops it only into a terminal there");
  const pickMachine = async m => { host.shared.set("ram.files.do", { at: Date.now() + Math.random(), action: "machine", arg: { machine: m } });
    FV(); await settle(); await settle(); };
  await pickMachine(null);
  assert.equal(fv.files.dirNow(), "/repo/api", "back on this Mac: where you were");
  host.ran = [];
  fv.kbTake(); kd("p"); await settle(); await settle();
  assert.deepEqual(host.ran.map(r => [r.kind ?? r.command, r.on]), [["names", null], ["scp", null]],
    "the names are worked out here first (nothing overwritten), then scp");
  assert.deepEqual(host.ran[0].args.slice(3), ["0", "/repo/api", "f", "remote.txt"], "NAMES: force 0");
  assert.deepEqual(host.ran[1].args, ["-r", "-o", "BatchMode=yes", "--", "me@box:/srv/box/remote.txt", "/repo/api/remote.txt"],
    "one scp per file, each to the name it was given");
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "$ scp -r me@box:~/remote.txt .");
  // A cut from here to another machine: scp, then the originals to the Trash here.
  kd("home"); kd("x");
  await pickMachine("remote");
  host.ran = [];
  fv.kbTake(); kd("p"); await settle(); await settle();
  assert.deepEqual(host.ran.map(r => [r.kind ?? r.command, r.on]), [["names", "remote"], ["scp", null], ["trash", null]],
    "scp there, then the Trash here (never rm)");
  // (AutoSDE's find: the kind came from the folder shown, never the copy's.)
  assert.deepEqual(host.ran[0].args.slice(3), ["0", "/srv/box", "d", "docs"],
    "a folder goes to NAMES as a folder (d), as the list showed it, so a taken name gets name_1 there");
  assert.equal(fv.files.clip, null);
  // Between two other machines: scp -3, through here.
  kd("end"); kd("y");
  await pickMachine("pc");
  host.ran = [];
  fv.kbTake(); kd("p"); await settle(); await settle();
  assert(host.ran.some(r => r.command === "scp" && r.args[0] === "-3"), JSON.stringify(host.ran.map(r => r.args?.[0])));
  // Opening a file from another machine: a copy is fetched here first.
  await pickMachine("remote");
  fv.kbTake();
  host.ran = [];
  kd("home"); kd("j"); kd("o"); await settle(); await settle();
  assert.deepEqual(host.ran.map(r => [r.command, r.on]), [["scp", null], ["open", null]], "fetched here, then opened");
  assert.deepEqual(host.ran[0].args.slice(-2), ["me@box:/srv/box/pic.png", "/tmp/t/ram-files/remote/"]);
  fv.files.reveal(cx);
  assert.equal(textOf(withId(FV(), "files-ran"))[0], "Show in Finder works on This Mac only",
    "the menu's Show in Finder, on another machine");
  await pickMachine(null);
  host.machines = [];
  // Off again: the stack, nothing watched, and the bar's row goes.
  fv.kbTake(); FV(); await settle();
  click(FV(), "ram-side-stack");
  assert.deepEqual(host.shared.get("ram.files.on"), { space: false });
  ft = FV();
  assert(withId(ft, "ram-stack") && !withId(ft, "ram-files") && fv.files.watching === null && fv.files.shown === false);
  assert.equal(host.shared.get("ram.files.bar"), null, "its keys leave the window's bar");
  assert.deepEqual(HB().slice(0, 2), ["^b m", "SP view"], "which shows the view's own keys again");
  // Files is the BP view's panel and Rift the SP view's, so ^b F (the strip
  // hears "files") takes you to the BP view and shows Files there, with the
  // keyboard: the side column's copy asks Herdr for it once it draws Files
  // (FILES_CLAIM). ^b F again leaves Files shown; ^b S (the strip hears
  // "stack") brings the stack back and asks for nothing.
  host.shared.set("ram.zoom", "meta");
  host.shared.set("ram.files.on", {});
  FV();
  assert(withId(FV(), "ram-all"), "the main stick (the SP view's stack)");
  let stripNext = host.waiting.at(-1);
  const strip = async c => { const w = stripNext, before = host.waiting.length; w(c); await settle(); stripNext = host.waiting.slice(before).at(-1); };
  const lefts = () => host.calls.filter(c => c.name === "pane.go");
  fv.kb = null; host.keyboard = null; host.calls = [];
  await strip("files");
  assert.deepEqual([host.shared.get("ram.zoom"), host.shared.get("ram.files.on")], ["space", { space: true }],
    "^b F from the SP view: the BP view, with Files");
  FV();
  assert.deepEqual(lefts(), [], "not while it draws (Herdr's pane.go finds the column once it's drawn)");
  await settle(); FV(); await settle();
  assert.deepEqual([fv.files.dirNow(), textOf(withId(FV(), "files-crumbs")).filter(x => x !== "\u203a")],
    ["/repo/api", ["/", "repo", "api"]], "the BP view's Files starts at the space's folder");
  assert.deepEqual(lefts(), [{ name: "pane.go", args: { direction: "left" } }], "with the keyboard: asked for once, as Files shows");
  const claimed = host.shared.get("ram.files.claim"), realNow = Date.now;
  Date.now = () => claimed;
  await strip("files");
  Date.now = realNow;
  FV(); await settle();
  assert.deepEqual([host.shared.get("ram.files.on").space, host.shared.get("ram.files.claim") > claimed, lefts().length], [true, true, 2],
    "^b F again: Files stays (no toggle), and asks for the keyboard again (a new time, even in the same millisecond)");
  host.calls = [];
  const claimBefore = host.shared.get("ram.files.claim");
  await strip("stack"); FV(); await settle();
  assert.deepEqual([host.shared.get("ram.files.on").space, Boolean(withId(FV(), "ram-stack")), lefts(), host.shared.get("ram.files.claim")],
    [false, true, [], claimBefore], "^b S: the stack again, and nothing asked (no claim left for Files to find later)");
  // ^b d is the same for Rift, in the SP view: it takes you there.
  host.calls = [];
  await strip("changes");
  FV(); await settle(); FV(); await settle();
  assert.deepEqual([host.shared.get("ram.zoom"), host.shared.get("ram.rift.on")], ["meta", { meta: true }],
    "^b d from the BP view: the SP view, with Rift");
  assert(withId(FV(), "ram-rift") && !withId(FV(), "ram-all"), "Rift in the column, in the main stick's place");
  assert.deepEqual(lefts(), [{ name: "pane.go", args: { direction: "left" } }], "with the keyboard too");
  host.calls = [];
  await strip("stack"); FV(); await settle();
  assert.deepEqual([host.shared.get("ram.rift.on").meta, Boolean(withId(FV(), "ram-all"))], [false, true],
    "^b S in the SP view: the main stick back");
  host.shared.set("ram.zoom", "space");
  // Hidden in this view, the side column shows with either key (kept shown for it).
  host.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "block", hidden: true }] };
  host.shared.set("ram.side.hidden", { space: true });
  host.calls = [];
  await strip("files");
  assert.deepEqual([host.calls.filter(c => c.name.startsWith("layout.")), host.shared.get("ram.side.hidden")],
    [[{ name: "layout.show", args: { id: "sidebar" } }], {}], "^b F with the column hidden: it shows, and stays shown in this view");
  host.layout = null;
  // Hidden since Herdr opened, the column had no copy yet: Herdr starts one
  // as it shows, just after ^b F, and that copy takes the keyboard too.
  const fresh = view({ role: "side" });
  fresh.size = { width: 340, height: 900 };
  host.calls = [];
  R(fresh, { role: "side" }); await settle(); R(fresh, { role: "side" }); await settle();
  assert.deepEqual(lefts(), [{ name: "pane.go", args: { direction: "left" } }], "a copy started just after ^b F: the keyboard, asked for once");
  // An old ^b F (3 s ago or more) asks for nothing.
  host.shared.set("ram.files.claim", Date.now() - 5000); fv.claimSeen = 0; host.calls = [];
  FV(); await settle();
  assert.deepEqual(lefts(), [], "a ^b F from 5 s ago is let be");
  // The switch: Files comes with the keyboard; the stack, with the column
  // holding the keys, gives them back to the terminal.
  fv.kb = null; host.keyboard = null; host.calls = [];
  click(FV(), "ram-side-files");
  assert.deepEqual(lefts(), [{ name: "pane.go", args: { direction: "left" } }], "a click on Files (shown already): the keyboard");
  await take("focus"); host.calls = [];
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  click(FV(), "ram-side-stack");
  assert.deepEqual([host.shared.get("ram.files.on").space, host.calls], [false, [{ name: "pane.focus", args: { pane: "p0" } }]],
    "a click on Stack: the stack, the keys back to the terminal");
  click(FV(), "ram-side-files");
  fv.kb = null; host.keyboard = null; host.calls = [];
  click(FV(), "ram-side-stack");
  assert.deepEqual([host.shared.get("ram.files.on").space, host.calls], [false, []], "a click on Stack, the keys in the terminal: they stay there");
  // Each view's switch offers its own panel: Stack | Files in the BP view,
  // Stack | Rift in the SP view.
  assert.deepEqual(textOf(withId(FV(), "ram-side-switch")), ["Stack", "Files"]);
  host.shared.set("ram.zoom", "meta");
  assert.deepEqual(textOf(withId(FV(), "ram-side-switch")), ["Stack", "Rift"], "the SP view's");
  assert.deepEqual([tip(withId(FV(), "ram-side-stack")), tip(withId(FV(), "ram-side-rift"))],
    ["Stack: shown  ^b S", "Rift \u00b7 Click: show the diffs here, with the keys  ^b d"], "each with its own key");
  fv.kb = null; host.keyboard = null; host.calls = [];
  click(FV(), "ram-side-rift");
  assert.deepEqual([host.shared.get("ram.rift.on"), lefts()], [{ meta: true }, [{ name: "pane.go", args: { direction: "left" } }]],
    "a click on Rift: it shows, with the keyboard");
  assert.equal(tip(withId(FV(), "ram-side-stack")), "Stack \u00b7 Click: show the stack again  ^b S");
  host.shared.set("ram.rift.on", {});
  host.shared.set("ram.zoom", "space");
  host.focused = null;
  host.shared.set("ram.zoom", "space");
  // ---- 16, 17 in Files: its own ? button, and its menus at the pointer, off the hint bar ----
  {
    const F = await import(await load("mods/ram/files.js"));
    host.shared.set("ram.files.on", { space: true });
    fv.kb = null; host.keyboard = null;
    await take("focus");
    FV(); await settle(); FV(); await settle();
    let ft2 = FV();
    assert(withId(ft2, "ram-files") && fv.files.dirNow() === "/repo/api", "(Files shows, at the space's folder)");
    assert(withId(ft2, "file:README.md"), `its rows: ${flatten(ft2).map(idOf).filter(id => id?.startsWith("file:")).join(", ")}`);
    // The ? box in Files' top row: Files' own keys, as ~ and F1 open them.
    assert.deepEqual([textOf(withId(ft2, "files-keys")), tip(withId(ft2, "files-keys"))],
      [["?"], "Files' keys \u00b7 Click: the list (^b ? has every key)  ~"]);
    host.overlays = [];
    withId(ft2, "files-keys").handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
    withId(ft2, "files-keys").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
    const keysProps = () => { const p = host.overlays.at(-1)?.props ?? {}; return [p.role, p.first, p.only]; };
    assert.deepEqual(keysProps(), ["keys", "files", "files"], "the ? box: only Files' keys");
    fv.kbTake(); host.overlays = [];
    kd("f1");
    assert.deepEqual(keysProps(), ["keys", "files", "files"], "F1 too");
    fv.kbTake(); host.overlays = [];
    // A press on the ? asks for the keyboard, as any press in Files does.
    host.keyboard = null; fv.kb = null; host.calls = [];
    withId(FV(), "files-keys").handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
    assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "left" } }], "a press on ? asks for the keyboard, as any press in Files");
    fv.kbTake(); host.overlays = [];
    // Its menus open at the pointer (noted on every move), kept above Files'
    // bottom edge, and scroll when taller than the room there; the lit item's
    // words go to the window's hint bar.
    const moveTo = (x, y, h) => withId(FV(), "ram-files").handlers.on_window_mouse_move({ position: { x, y }, local_position: { x, y: y - 24 },
      bounds: { x: 0, y: 24, width: 340, height: h }, pressed_button: null, modifiers: {} }, cx);
    moveTo(120, 500, 900);
    assert.deepEqual([fv.files.pointer, fv.files.bottom], [{ x: 120, y: 500 }, 924]);
    withId(FV(), "file:README.md").handlers["on_mouse_down:right"]({ button: "right", click_count: 1, modifiers: {} }, cx);
    let fm = host.overlays.at(-1);
    const fmItems = F.menuItems(fm.props), fmH = F.menuHeight(fmItems);
    assert.equal(fmH, 10 + 14 * 31 + 3 * 9, "(14 rows, 3 dividers)");
    assert.deepEqual([fm.kind, fm.width, fm.height, fm.at, fm.props.scroll], ["popup", 250, fmH, { x: 120, y: 924 - 8 - fmH }, undefined],
      "a file's menu: at the pointer, moved up to end above Files' bottom edge");
    {
      const mv3 = view({ ...fm.props, overlay: "oFM" }), mt3 = R(mv3, { ...fm.props, overlay: "oFM" });
      assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Open", key: "\u23ce" }, "the first item lit: its words for the bar");
      withId(mt3, "file-mi-3").handlers.on_hover(true, cx);
      R(mv3, { ...fm.props, overlay: "oFM" });
      assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Rename", key: "r" }, "the pointer's item is the lit one");
      // The bar says the menu's words even while the pointer rests on a part under it.
      withId(FV(), "files-status").handlers.on_hover(true, cx);
      assert.deepEqual(HB(), ["Rename", "r"], "a menu open: its lit item's words on the bar, not the part under it");
      withId(FV(), "files-status").handlers.on_hover(false, cx);
      {
        // An item that's off (Paste with nothing copied) doesn't light under the pointer.
        const clipWas = fv.files.clip;
        fv.files.clip = null; host.overlays = [];
        withId(FV(), "file:README.md").handlers["on_mouse_down:right"]({ button: "right", click_count: 1, modifiers: {} }, cx);
        const fmo = host.overlays.at(-1), ito = F.menuItems(fmo.props), off = ito.findIndex(x => x.off);
        assert.equal(ito[off]?.id, "paste", "(Paste is off with nothing copied)");
        const mvo = view({ ...fmo.props, overlay: "oFMo" }), mto = R(mvo, { ...fmo.props, overlay: "oFMo" });
        withId(mto, `file-mi-${off}`).handlers.on_hover(true, cx);
        R(mvo, { ...fmo.props, overlay: "oFMo" });
        assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Open", key: "\u23ce" }, "an item that's off doesn't light under the pointer");
        host.props = { ...fmo.props, overlay: "oFMo" };
        await mvo.close();
        fv.files.clip = clipWas; fv.kbTake();
      }
      assert.equal(op(withId(R(mv3, { ...fm.props, overlay: "oFM" }), "file-mi-3"), "bg")?.[0], host.colors.selected);
      // The keys move the lit item and scroll it into view.
      host.scrolls = []; host.props = { ...fm.props, overlay: "oFM" };
      withId(mt3, "ram-file-menu").handlers.on_key_down({ key: "j", keystroke: "j", key_char: "j", modifiers: {} }, cx);
      assert.deepEqual([mv3.fileMenu.at, host.scrolls], [4, [4]], "j: the next item, scrolled into view");
      host.props = { ...fm.props, overlay: "oFM" };
      withId(mt3, "ram-file-menu").handlers.on_key_down({ key: "escape", keystroke: "escape", key_char: null, modifiers: {} }, cx);
      assert.equal(host.shared.get("ram.menu.hint"), null, "Esc: the words go");
    }
    fv.kbTake();
    // Near the bottom: as tall as the room, scrolling.
    moveTo(120, 280, 300);
    assert.equal(fv.files.bottom, 324);
    host.overlays = [];
    withId(FV(), "file:README.md").handlers["on_mouse_down:right"]({ button: "right", click_count: 1, modifiers: {} }, cx);
    fm = host.overlays.at(-1);
    assert.deepEqual([fm.height, fm.at, fm.props.scroll, fm.props.menuH], [308, { x: 120, y: 8 }, true, 308]);
    {
      const mt3 = R(view({ ...fm.props, overlay: "oFM2" }), { ...fm.props, overlay: "oFM2" });
      const root = withId(mt3, "ram-file-menu");
      assert.deepEqual([op(root, "h")?.[0], Boolean(op(root, "overflow_y_scroll")), Boolean(op(root, "track_scroll"))], [308, true, true]);
    }
    fv.kbTake();
    // A pick, and Herdr closing it (a click outside: close()), take its words
    // off the bar too.
    {
      const fp3 = { ...fm.props, overlay: "oFM3" }, mv5 = view(fp3);
      let mt5 = R(mv5, fp3);
      assert(host.shared.get("ram.menu.hint"), "(open: its lit item's words on the bar)");
      const i = F.menuItems(fp3).findIndex(x => x.id === "copypath");
      host.props = fp3; host.closed = [];
      withId(mt5, `file-mi-${i}`).handlers["on_mouse_down:left"]?.({ button: "left", click_count: 1, modifiers: {} }, cx);
      withId(mt5, `file-mi-${i}`).handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
      assert.deepEqual([host.shared.get("ram.menu.hint"), host.closed], [null, ["oFM3"]], "a pick: closed, its words gone");
      fv.kbTake(); FV(); await settle(); FV();
      mt5 = R(mv5, fp3);
      assert(host.shared.get("ram.menu.hint"), "(drawn again: lit)");
      host.props = fp3;
      await mv5.close();
      assert.equal(host.shared.get("ram.menu.hint"), null, "close(): its words gone");
    }
    fv.kbTake();
    host.shared.set("ram.menu.hint", null);
    fv.files.marks = new Set();
    host.shared.set("ram.files.on", { space: false });
  }
  // Back to the fixture as it was.
  host.execHook = null; host.fs = null; host.mimes = null; host.files = wasFiles; host.keyboard = null; host.machines = [];
  spaces[0].folder = wasFolder;
  host.shared.clear(); for (const [k, v] of savedShared) host.shared.set(k, v);
}
console.log("PASS: files: yazi's keys (two-key commands with a which-key box, visual marking, jumps with fzf and zoxide), its keys on the window's hint bar, guard rails (the Trash and a question first, nothing overwritten, 20 undos), and every action as the command it runs, here or on another machine");

// ---- Rift in the side column: the tree, a file's diff, its keys (rift.js) -----------------
{
  const savedShared = new Map(host.shared), wasFolders = spaces.map(s => s.folder);
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  show("s0", "tab0-0");
  spaces[0].folder = "/repo/api"; spaces[1].folder = "/repo/web"; spaces[2].folder = "";
  host.shared.set("ram.zoom", "meta");
  host.shared.set("ram.rift.on", { meta: true });
  for (const k of ["ram.rift.links", "ram.rift.source", "ram.rift.wrap", "ram.rift.split", "ram.rift.do", "ram.rift.open",
    "ram.rift.bar", "ram.rift.claim", "ram.clip.drag", "ram.menu.hint"]) host.shared.delete(k);
  // Rift shows the space whose tab the SP view shows (SP: shared ram.sp,
  // which pointers.js live() keeps while its tab is there), then the spaces
  // linked to it (shared ram.rift.links).
  const SP_API = { space: "s0", tab: "tab0-0", pane: "p0" }, SP_WEB = { space: "s1", tab: "tab1-0", pane: "p5" };
  host.shared.set("ram.sp", SP_API);
  // What the rift program answers. It is asked `rift scan --root ... --json`
  // once per machine (with --source todo, or --source show --rev REV, for the
  // other views), and `rift diff --root R --path P --json` for each file
  // whose diff is open; RIFT holds what each answer says. Reviewed is staged:
  // each changed file says whether some of it is staged, whether some of it
  // isn't (todo), and how many of its changed lines there are and are staged.
  const apiFiles = [
    { path: "notes.md", old_path: null, status: "A", add: 2, del: 0, binary: false, untracked: true, conflict: false,
      staged: false, todo: true, changed: 2, reviewed: 0 },
    { path: "old.txt", old_path: null, status: "D", add: 0, del: 40, binary: false, untracked: false, conflict: false,
      staged: false, todo: true, changed: 40, reviewed: 0 },
    { path: "src/app.ts", old_path: null, status: "M", add: 12, del: 3, binary: false, untracked: false, conflict: false,
      staged: false, todo: true, changed: 15, reviewed: 0 },
  ];
  const apiFile = path => apiFiles.find(f => f.path === path);
  const repoOf = (name, top) => ({ name, top, branch: "feat-x", detached: false, initial: false, upstream: true,
    ahead: 2, behind: 1, head: "abc1234" });
  const part = (text, cls = null, word = false) => ({ text, class: cls, word });
  // A changed line says whether it's reviewed (staged); an unchanged one says nothing.
  const appHunks = () => [{ header: "@@ -1,3 +1,4 @@ run", section: "run", old_start: 1, old_lines: 3, new_start: 1, new_lines: 4,
    lines: [
      { kind: " ", old: 1, new: 1, text: "const one = 1;", cut: false, reviewed: null,
        parts: [part("const", "keyword"), part(" one = "), part("1", "number"), part(";")] },
      { kind: "-", old: 2, new: null, text: "  let x = 1;", cut: false, reviewed: false,
        parts: [part("  "), part("let", "keyword"), part(" x = "), part("1", "number", true), part(";")] },
      { kind: "+", old: null, new: 2, text: "  let x = 2;", cut: false, reviewed: false,
        parts: [part("  "), part("let", "keyword"), part(" x = "), part("2", "number", true), part(";")] },
      { kind: "+", old: null, new: 3, text: "  // added", cut: false, reviewed: false,
        parts: [part("  "), part("// added", "comment")] },
      { kind: " ", old: 3, new: 4, text: "}", cut: false, reviewed: null, parts: [part("}")] },
    ] }];
  const RIFT = {
    installed: new Set(["", "remote"]),
    // Every call, kept for the whole section (host.riftCalls is cleared as it goes).
    log: [],
    scans: {
      "/repo/api": { root: "/repo/api", ok: true, repo: repoOf("herdr", "/repo/api"), files: apiFiles, add: 14, del: 43, error: null },
      "/repo/web": { root: "/repo/web", ok: true, repo: repoOf("web", "/repo/web"), files: [], add: 0, del: 0, error: null },
      "/srv/ops": { root: "/srv/ops", ok: false, repo: null, files: [], add: 0, del: 0,
        error: { rift: 1, kind: "error", code: "no_folder", message: "no such folder: /srv/ops", help: "it was there a moment ago", at: null } },
    },
    diff: { rift: 1, kind: "diff", root: "/repo/api", repo: repoOf("herdr", "/repo/api"), file: apiFile("src/app.ts"),
      language: "TypeScript", binary: false, truncated: false, error: null, hunks: appHunks() },
    // Other files' hunks, by path (none: no change inside), and more of a
    // file's answer (binary, truncated).
    hunks: {},
    more: {},
    stages: 0,
    discards: 0,
  };
  // A whole change, as `rift patch` reads one (a diff pasted, a message).
  const PATCHED = {
    rift: 1, kind: "patch", root: "/repo/api", lands: true, why: null, error: null,
    patch: "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,1 +1,1 @@\n-const one = 1;\n+const ONE = 1;\n"
      + "--- a/notes.md\n+++ b/notes.md\n@@ -1,1 +1,1 @@\n-old\n+new\n",
    files: [
      { path: "src/app.ts", add: 1, del: 1, hunks: [{ header: "@@ -1,1 +1,1 @@", section: "", old_start: 1, old_lines: 1,
        new_start: 1, new_lines: 1, lines: [
          { kind: "-", old: 1, new: null, text: "const one = 1;", cut: false, parts: [{ text: "const one = 1;", class: null, word: false }] },
          { kind: "+", old: null, new: 1, text: "const ONE = 1;", cut: false, parts: [{ text: "const ONE = 1;", class: null, word: false }] }] }] },
      { path: "notes.md", add: 1, del: 1, hunks: [{ header: "@@ -1,1 +1,1 @@", section: "", old_start: 1, old_lines: 1,
        new_start: 1, new_lines: 1, lines: [
          { kind: "-", old: 1, new: null, text: "old", cut: false, parts: [{ text: "old", class: null, word: false }] },
          { kind: "+", old: null, new: 1, text: "new", cut: false, parts: [{ text: "new", class: null, word: false }] }] }] },
    ],
  };
  const argOf = (args, k) => args.includes(k) ? args[args.indexOf(k) + 1] : null;
  const argsOf = (args, k) => args.filter((_a, i) => args[i - 1] === k);
  // What `--lines` names (+N an added line, -N a removed one, A:B a run).
  const inSpec = (spec, l) => String(spec).split(",").some(p => {
    const m = p.match(/^([+-])(\d+)(?::(\d+))?$/);
    if (!m || m[1] !== l.kind) return false;
    const n = l.kind === "-" ? l.old : l.new;
    return n >= Number(m[2]) && n <= Number(m[3] ?? m[2]);
  });
  // `rift stage` as git would: the file's (or the lines') review in the
  // index, so the next scan and diff say so.
  const stageIn = (root, path, spec, back) => {
    const f = (RIFT.scans[root]?.files ?? []).find(x => x.path === path);
    if (!f) return;
    const lines = root === "/repo/api" && path === "src/app.ts"
      ? RIFT.diff.hunks.flatMap(h => h.lines).filter(l => l.kind === "+" || l.kind === "-") : [];
    const hit = spec ? lines.filter(l => inSpec(spec, l)) : lines;
    for (const l of hit) l.reviewed = !back;
    if (f.binary) { f.staged = !back; f.todo = back; return; }
    f.reviewed = spec ? Math.max(0, Math.min(f.changed, f.reviewed + (back ? -hit.length : hit.length))) : back ? 0 : f.changed;
    f.staged = f.reviewed > 0;
    f.todo = f.reviewed < f.changed;
  };
  // Nothing reviewed again.
  const unreview = () => {
    for (const f of apiFiles) Object.assign(f, { staged: false, todo: true, reviewed: 0 });
    for (const l of RIFT.diff.hunks.flatMap(h => h.lines)) if (l.kind === "+" || l.kind === "-") l.reviewed = false;
  };
  host.riftCalls = []; host.riftWrites = [];
  host.execHook = (command, args, opts) => {
    // Rift's own folder under /tmp, and the files it writes there.
    if (command === "sh" && String(args[1]).includes("rift-out")) return { code: 0, stdout: "/tmp/rift-out", stderr: "" };
    // The writer, as the real one: the same text under its name is that
    // file again (nothing written); other text under it (an agent changed
    // the file) is kept, and this text gets the name with -2 on it.
    if (command === "sh" && String(args[1]).includes('while [ -e "$p" ]')) {
      const [text, dir, name] = args.slice(3);
      const dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
      host.riftFiles ??= new Map();
      let path = `${dir}/${name}`, n = 1;
      while (host.riftFiles.has(path) && host.riftFiles.get(path) !== text) { n++; path = `${dir}/${stem}-${n}${ext}`; }
      host.riftFiles.set(path, text);
      host.riftWrites.push({ path, text });
      return { code: 0, stdout: path, stderr: "" };
    }
    if (command === "sh" && args[1] === 'cat -- "$1"') {
      const text = RIFT.catFiles?.[args[3]];
      return text === undefined ? { code: 1, stdout: "", stderr: `cat: ${args[3]}: No such file or directory` } : { code: 0, stdout: text, stderr: "" };
    }
    if (!/(^|\/)rift$/.test(command)) return null;
    const on = opts?.on ?? null;
    host.riftCalls.push({ command, args, on });
    RIFT.log.push({ command, args, on });
    if (!RIFT.installed.has(on ?? "")) return { code: 127, stdout: "", stderr: `${command}: command not found\n` };
    const json = (x, code = 0) => ({ code, stdout: JSON.stringify(x), stderr: "" });
    const root = argOf(args, "--root"), src = argOf(args, "--source") ?? "diff";
    switch (args[0]) {
      case "version": return json({ rift: 1, kind: "version", version: "0.2.0" });
      case "scan": {
        if (RIFT.scanFails) return json(RIFT.scanFails, 1);
        const rev = argOf(args, "--rev");
        return json({ rift: 1, kind: "scan", roots: argsOf(args, "--root").map(r => {
          // Each answer names the --root it is for, as it was given (the
          // root is the real path, which may be spelled otherwise).
          const got = { ...(RIFT.scans[r] ?? { root: r, ok: true, repo: null, files: [], add: 0, del: 0, error: null }), given: r };
          if (!got.repo) return got;
          // todo: what isn't staged (a file all staged isn't in it); show: a
          // commit's own change, which nothing reviews, and which commit it is.
          if (src === "todo") return { ...got, files: got.files.filter(f => f.todo !== false) };
          if (src === "show") return { ...got, files: got.files.map(f => ({ ...f, staged: false, todo: false, changed: null, reviewed: null })),
            commit: { id: "1a2b3c4d", short: "1a2b3c4", subject: `the subject of ${rev}`, author: "Ada", when: "2026-11-30T10:00:00Z" } };
          return got;
        }) });
      }
      case "diff": {
        if (RIFT.diffFails) return json(RIFT.diffFails, 1);
        const path = argOf(args, "--path");
        const answer = () => {
          const own = path === "src/app.ts" ? RIFT.diff.hunks : RIFT.hunks[path] ?? [];
          // diff: each changed line says whether it's staged; todo shows only
          // what isn't; a commit's (show) lines say nothing.
          const hunks = own.map(h => ({ ...h, lines: h.lines.map(l => ({ ...l, reviewed: l.kind !== "+" && l.kind !== "-" ? null
            : src === "show" ? null : src === "todo" ? false : l.reviewed === true })) }));
          // The diff itself comes with it, as the program sends it.
          const patch = path === "src/app.ts"
            ? RIFT.appPatch ?? "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,3 +1,4 @@ run\n const one = 1;\n-  let x = 1;\n+  let x = 2;\n+  // added\n }\n"
            : `--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-old\n+new\n`;
          const file = (RIFT.scans[root]?.files ?? []).find(f => f.path === path) ?? RIFT.diff.file;
          return json({ ...RIFT.diff, ...(RIFT.more[path] ?? {}), root, file, hunks, patch });
        };
        // A read that takes its time (RIFT.diffHold[path], a promise).
        const hold = RIFT.diffHold?.[path];
        return hold ? hold.then(answer) : answer();
      }
      case "show": {
        // The file as it is now, around the lines asked for: every line
        // unchanged, numbered on both sides.
        const path = argOf(args, "--path");
        const all = RIFT.files[path] ?? [];
        const [a, b] = argOf(args, "--lines").split("-").map(Number);
        const around = Number(argOf(args, "--context") ?? 3);
        const from = Math.max(1, a - around), to = Math.min(all.length, b + around);
        const lines = all.slice(from - 1, to).map((text, k) => ({ kind: " ", old: from + k, new: from + k, text, cut: false,
          reviewed: null, parts: [{ text, class: null, word: false }] }));
        return json({ rift: 1, kind: "show", root, path,
          file: { path, old_path: null, status: " ", add: 0, del: 0, binary: false }, language: "TypeScript", lines: all.length,
          binary: false, truncated: false, patch: null, error: null,
          hunks: lines.length ? [{ header: "", section: "", old_start: from, old_lines: lines.length, new_start: from,
            new_lines: lines.length, lines }] : [] });
      }
      case "grep": {
        // The lines the changes add that have TEXT (smart case), as places.
        const text = argOf(args, "--find");
        const answer = () => json({ rift: 1, kind: "places", what: `\u201c${text}\u201d`, places: RIFT.grep?.[text] ?? [], more: false, error: null });
        const hold = RIFT.grepHold?.[text];
        return hold ? hold.then(answer) : answer();
      }
      case "places": return json(RIFT.placesOut ?? { rift: 1, kind: "places", places: [], error: null });
      case "patch": return json(RIFT.patchOut ?? PATCHED);
      case "apply":
        if (RIFT.applyFails) return json(RIFT.applyFails, 1);
        return json({ rift: 1, kind: "applied", root: "/repo/api", files: ["src/app.ts"], undo: "/tmp/rift-undo/undo-1.diff", error: null });
      case "stage": {
        if (RIFT.stageFails) return json(RIFT.stageFails, 1);
        const paths = argsOf(args, "--path"), back = args.includes("--unstage");
        for (const p of paths) stageIn(root, p, argOf(args, "--lines"), back);
        return json({ rift: 1, kind: back ? "unstaged" : "staged", root, files: paths,
          undo: `/tmp/rift-undo/stage-${++RIFT.stages}.json`, error: null });
      }
      case "discard":
        if (RIFT.discardFails && (!RIFT.discardFails.only || RIFT.discardFails.only === root)) return json(RIFT.discardFails, 1);
        return json({ rift: 1, kind: "discarded", root, files: argsOf(args, "--path"),
          undo: `/tmp/rift-undo/discard-${++RIFT.discards}.json`, error: null });
      case "undo":
        if (RIFT.undoFails && (!RIFT.undoFails.only || RIFT.undoFails.only === root)) return json(RIFT.undoFails, 1);
        return json({ rift: 1, kind: "undone", root, files: ["src/app.ts"], error: null });
    }
    // (No `rift why` or `rift seen` any more: those are gone from the program.)
    return { code: 2, stdout: "", stderr: `rift: no such command: ${args[0]}\n` };
  };
  RIFT.files = {
    "src/app.ts": ["const one = 1;", "  let x = 2;", "  // added", "}"],
    "README.md": ["# herdr", "", "words"],
  };
  const timersAt = host.timers.length;
  const rv = view({ role: "side" });
  const rvWait = host.waiting.at(-1);   // its nextCommand() ("focus")
  const rvTick = host.timers[timersAt].fn;
  rv.size = { width: 390, height: 600 };
  // git.js has its own tests; here what it knows is set by hand, so its
  // polling can't wipe the fixture while Rift is being checked.
  rv.gitInfo.tick = () => {};
  rv.gitInfo.git[JSON.stringify([null, "/repo/api"])] = { name: "herdr", branch: "feat-x", ahead: 2, behind: 1, dirty: 3,
    upstream: true, top: "/repo/api", repo: JSON.stringify([null, "/repo/api/.git"]), files: apiFiles.map(f => ({ ...f, xy: f.status })) };
  rv.gitInfo.git[JSON.stringify([null, "/repo/web"])] = { name: "web", branch: "main", ahead: 0, behind: 0, dirty: 0,
    upstream: true, top: "/repo/web", repo: JSON.stringify([null, "/repo/web/.git"]), files: [] };
  const RV = () => R(rv, { role: "side" });
  const rowIds = t2 => flatten(withId(t2, "rift-list")).map(idOf).filter(id => id?.startsWith("rift-r"));
  // Waits for what a task does (its programs answer a few awaits later),
  // instead of a fixed number of turns; untilR draws as it waits (a draw is
  // what notices a new SP, new links, a new source, a menu's answer).
  const until = async (fn, what = "it never happened") => {
    for (let i = 0; i < 300 && !fn(); i++) await new Promise(r => setTimeout(r, 1));
    assert(fn(), what);
    RV();
  };
  const untilR = (fn, what) => until(() => { RV(); return fn(); }, what);
  const scans = () => host.riftCalls.filter(c => c.args[0] === "scan");
  const diffs = () => host.riftCalls.filter(c => c.args[0] === "diff");
  const runs = what => host.riftCalls.filter(c => c.args[0] === what).map(c => c.args);
  const APP = "rf:s0\u0000/repo/api\u0000src/app.ts", NOTES = "rf:s0\u0000/repo/api\u0000notes.md", OLD = "rf:s0\u0000/repo/api\u0000old.txt";
  // An open diff's own number, in its rows' ids (rl:<n>:<hunk>:<line>).
  const nOf = key => { const e = rv.rift.opened.get(key); assert(e, `${key.replace(/\u0000/g, " ")} is open`); return e.n; };
  const LID = (key, hi, li) => `rl:${nOf(key)}:${hi}:${li}`;
  // A menu's or a window's answer goes through shared RIFT_DO, taken once
  // per time: each a moment after the one before.
  const later = () => new Promise(res => setTimeout(res, 3));
  const doIt = async (action, arg = null) => { await later(); host.shared.set("ram.rift.do", { at: Date.now(), action, arg }); };
  // GPUI's order: a click is the press (on_mouse_down), then on_click on the
  // same part as the button comes up without a drag; a drag is the press
  // alone (after 2 px it's a drag, and no click comes).
  const EV = { button: "left", click_count: 1, modifiers: {}, position: { x: 0, y: 0 } };
  const down = (id, ev = {}, tree = RV()) => { const n = withId(tree, id); assert(n, `no ${id}`);
    assert(n.handlers["on_mouse_down:left"], `${id} takes no press`); n.handlers["on_mouse_down:left"]({ ...EV, ...ev }, cx); };
  const press = (id, ev = {}) => { down(id, ev); const n = withId(RV(), id); assert(n?.handlers.on_click, `${id} takes no click`);
    n.handlers.on_click({ ...EV, ...ev }, cx); };
  const tap = (tree, id) => { const n = withId(tree, id); assert(n, `no ${id}`);
    n.handlers["on_mouse_down:left"]?.({ ...EV }, cx); n.handlers.on_click({ ...EV }, cx); };
  const rightOn = (id, ev = {}) => { const n = withId(RV(), id); assert(n?.handlers["on_mouse_down:right"], `no menu on ${id}`);
    n.handlers["on_mouse_down:right"]({ button: "right", click_count: 1, modifiers: {}, ...ev }, cx); };
  const menuItems = t2 => flatten(t2).filter(n => /^rift-mi-\d+$/.test(idOf(n) ?? "")).map(n => textOf(n)[1]);
  const RM = await import(await load("mods/ram/rift.js"));
  const kd = (key, ch = key, mods = {}) => { host.stopped = false;
    withId(RV(), "ram-side").handlers.on_key_down({ key, keystroke: key, key_char: ch, modifiers: mods }, cx); RV(); };
  // The row the keyboard is on is lit as Files lights it (the theme's
  // selected background, whether or not Rift has the keyboard); so are the
  // marked rows, and nothing else.
  const litRows = t2 => flatten(withId(t2, "rift-list")).filter(n => /^rift-r[a-z]+:/.test(idOf(n) ?? "")
    && !/-(left|right)$/.test(idOf(n)) && op(n, "bg")?.[0] === host.colors.selected).map(idOf);
  const cursor = () => {
    const t2 = RV(), id = rv.rift.row()?.id ?? null;
    if (!id || !withId(t2, `rift-${id}`)) return undefined;
    assert.equal(op(withId(t2, `rift-${id}`), "bg")?.[0], host.colors.selected, `the cursor's row ${id} is lit`);
    const others = litRows(t2).filter(x => x !== `rift-${id}` && !rv.rift.marks.has(x.slice(5)));
    assert.deepEqual(others, [], "no other row is lit but the marked ones");
    return `rift-${id}`;
  };
  let kNext = rvWait;
  const take2 = async c => { const w = kNext, before = host.waiting.length; w(c); await settle(); kNext = host.waiting.slice(before).at(-1); };
  let rt = RV();
  await settle();
  rt = RV();
  // The program is found once per machine, then asked for every folder of
  // that machine in one run.
  assert.deepEqual(host.riftCalls[0].args, ["version"], "it asks the program who it is first");
  // ---- 1. The spaces shown: the SP view's, then the ones linked to it --------------
  assert.deepEqual(scans().at(-1).args, ["scan", "--root", "/repo/api", "--json"], "one scan, of SP's space's folder only");
  assert.deepEqual(rowIds(rt), ["rift-rs:s0", `rift-${NOTES}`, `rift-${OLD}`, `rift-${APP}`],
    "by default only the space the SP view shows: api and its files, no other space");
  assert.deepEqual(rv.rift.shownSpaces().map(s => s.id), ["s0"]);
  // Nothing linked: the top row's link button is dim, with no count.
  assert.deepEqual([op(withId(rt, "rift-links"), "border_color")?.[0], op(withId(rt, "rift-links"), "bg"),
    op(withId(rt, "rift-links"), "text_color")?.[0], textOf(withId(rt, "rift-links"))],
    [host.colors.input, undefined, host.colors.muted, ["mods/ram/icons/link.svg"]], "nothing linked: the link button dim, no count");
  assert.equal(tip(withId(rt, "rift-links")), "Only this space's changes \u00b7 Click: pick the spaces Rift shows beside it  @");
  assert.deepEqual(textOf(withId(rt, "rift-top")), ["RIFT", "diff", "mods/ram/icons/link.svg", "3 files", "+14", "\u221243",
    "mods/ram/icons/search.svg", "?", "w", "\u2016"]);
  // SP in another space: Rift shows that one.
  host.shared.set("ram.sp", SP_WEB);
  await untilR(() => !rv.rift.loading && rv.rift.spaces[0]?.s.id === "s1", "web's scan");
  rt = RV();
  assert.deepEqual(scans().at(-1).args, ["scan", "--root", "/repo/web", "--json"], "SP in web: web's folder");
  assert.deepEqual(rowIds(rt), ["rift-rs:s1"], "web, with nothing changed: just its row");
  // SP's tab gone: the space on screen.
  host.shared.set("ram.sp", { space: "s9", tab: "tab9-9", pane: null });
  assert.equal(rv.rift.here(), "s0", "SP's tab gone: the space on screen (api)");
  show("s1", "tab1-0");
  assert.deepEqual([rv.rift.here(), rv.rift.shownSpaces().map(s => s.id)], ["s1", ["s1"]], "whichever space is on screen (web now)");
  show("s0", "tab0-0");
  // SP is where its tab is now (pointers.js live()): its tab moved to web, web.
  host.shared.set("ram.sp", { space: "s0", tab: "tab1-1", pane: "p1" });
  assert.equal(rv.rift.here(), "s1", "SP's tab is in web now: web");
  host.shared.set("ram.sp", SP_API);
  await untilR(() => !rv.rift.loading && rv.rift.spaces[0]?.s.id === "s0" && rv.rift.spaces.length === 1, "api again");
  // Linked spaces show under it, each once, in the order they were linked.
  host.riftCalls = [];
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
  rt = RV();
  assert.deepEqual(scans().at(-1).args.filter(a => a !== "--json"),
    ["scan", "--root", "/repo/api", "--root", "/repo/web"], "then one scan with every folder of this machine");
  assert.equal(scans().length, 1, "one run, not one per folder");
  // ---- 2. The tree: a space with nothing changed is just its row ----------------------
  assert.deepEqual(rowIds(rt), ["rift-rs:s0", `rift-${NOTES}`, `rift-${OLD}`, `rift-${APP}`, "rift-rs:s1"],
    "api's files by name, then web, linked to it: nothing changed there, so no rows under it");
  assert.deepEqual(textOf(withId(rt, "rift-rs:s0")), ["\u25be", "0x01", "api", "\u21912", "\u21931", "\u00b13"],
    "a space as the main stick draws it: its fold arrow, its address, its name and its git marks");
  assert.deepEqual(textOf(withId(rt, "rift-rs:s1")), ["", "0x02", "mods/ram/icons/link.svg", "web", "\u2713"],
    "a linked space: no fold arrow (nothing to fold), its address, a link before its name, its git marks (clean)");
  assert(!flatten(withId(rt, "rift-rs:s0")).some(n => n.kind === "svg"), "SP's own space has no link");
  {
    // In the main stick's colours: the space on screen amber, another's
    // address cyan; its git marks as ui.js marks(sum, 10*U) draws them.
    const colorIn = (id, text) => op(flatten(withId(rt, id)).find(n => n.kids.includes(text)), "text_color")?.[0];
    assert.deepEqual([colorIn("rift-rs:s0", "0x01"), colorIn("rift-rs:s0", "api"), colorIn("rift-rs:s1", "0x02"), colorIn("rift-rs:s1", "web")],
      ["#ffb547", "#ffb547", "#6fe3d3", host.colors.foreground], "the space on screen amber, the other's address cyan");
    assert.deepEqual(["\u21912", "\u21931", "\u00b13"].map(m => op(flatten(withId(rt, "rift-rs:s0")).find(n => n.kids.includes(m)), "text_size")?.[0]),
      [10 * 1.25, 10 * 1.25, 10 * 1.25], "its git marks at 10*U");
  }
  for (const gone of ["Nothing changed here", "Not a repository", "No changed file here has", "Since its first review"])
    assert(!textOf(withId(rt, "rift-list")).some(x => x.startsWith(gone)), `no \u201c${gone}\u2026\u201d row`);
  assert.deepEqual(textOf(withId(rt, `rift-${APP}`)), ["\u25b8", "M", "src/", "app.ts", "+12", "\u22123"],
    "a file: \u25b8, its letter, folder/ name, +added \u2212removed");
  assert.deepEqual(textOf(withId(rt, "rift-top")), ["RIFT", "diff", "mods/ram/icons/link.svg", "1", "3 files", "+14", "\u221243",
    "mods/ram/icons/search.svg", "?", "w", "\u2016"],
    "what's compared (a button: b), the spaces shown (@, how many linked), how many files, then find, keys, w and \u2016");
  assert.equal(tip(withId(rt, `rift-${NOTES}`)),
    "notes.md: new file, not reviewed \u00b7 Click: its diff \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu");
  // A space's own hint says what a click does (it folds), and its git in words.
  assert.equal(tip(withId(rt, "rift-rs:s0")), "0x01 api: 3 changed files \u00b7 herdr \u00b7 feat-x: 2 commits to push, 1 commit to pull,"
    + " 3 uncommitted files \u00b7 Click: fold it \u00b7 Right-click: its menu");
  assert.equal(tip(withId(rt, "rift-rs:s1")), "0x02 web: nothing changed \u00b7 web \u00b7 main: clean \u00b7 shown beside this one (@)"
    + " \u00b7 Right-click: its menu", "nothing to fold: no click words");
  // The link button: lit amber while this space shows others, with how many.
  assert.deepEqual([op(withId(rt, "rift-links"), "border_color")?.[0], op(withId(rt, "rift-links"), "bg")?.[0]], ["#ffb547", "#ffb5471f"]);
  assert.deepEqual(flatten(withId(rt, "rift-links")).filter(n => n.kind === "svg").map(n => n.kids[0]), ["mods/ram/icons/link.svg"]);
  assert.equal(tip(withId(rt, "rift-links")), "Shown with api: web \u00b7 Click: pick the spaces Rift shows beside it  @");
  // Links are one-way, and each space has its own.
  host.shared.set("ram.sp", SP_WEB);
  assert.deepEqual(rv.rift.shownSpaces().map(s => s.id), ["s1"], "api shows web; web doesn't show api");
  host.shared.set("ram.rift.links", { s0: ["s1"], s1: ["s3", "s1", "s3"] });
  assert.deepEqual(rv.rift.shownSpaces().map(s => s.id), ["s1", "s3"], "web's own: docs (each once, never itself twice)");
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  host.shared.set("ram.sp", SP_API);
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
  // A folder that isn't a repository has nothing to list: its space is just its row.
  spaces[3].folder = "/plain";
  host.shared.set("ram.rift.links", { s0: ["s1", "s3"] });
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 3, "and docs");
  rt = RV();
  assert.deepEqual(rowIds(rt).slice(-2), ["rift-rs:s1", "rift-rs:s3"], "docs (a plain folder): its row, nothing under it");
  assert.deepEqual(textOf(withId(rt, "rift-rs:s3")), ["", "0x04", "mods/ram/icons/link.svg", "docs"]);
  spaces[3].folder = "";
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
  // @ (and the link button) pick the spaces shown beside this one: every
  // other space, ticked while it's linked; a pick toggles it and the menu
  // stays open, so several can be picked.
  await take2("focus");
  assert(rv.rift.keyboard(), "\"focus\" (^b d, ^b h) gives Rift the keyboard");
  host.overlays = [];
  kd("@");
  const lp = host.overlays.at(-1);
  assert.deepEqual([lp?.kind, lp?.width, lp?.height, lp?.props], ["popup", 280, 10 + 3 * 31, { role: "rift-menu", links: true, sp: "s0" }],
    "@: the spaces menu, for the space SP is in");
  assert.deepEqual(RM.riftMenuItems(lp.props).map(x => [x.id, x.label, x.arg, x.on, x.stay, x.keys]),
    [["link", "web", { sp: "s0", id: "s1" }, true, true, ["1"]], ["link", "ops @remote", { sp: "s0", id: "s2" }, false, true, ["2"]],
      ["link", "docs", { sp: "s0", id: "s3" }, false, true, ["3"]]],
    "one item per other space: its name, ticked when linked, picked by 1-9, and picking doesn't close the menu");
  const lv = view({ ...lp.props, overlay: "oLk" });
  const LT = () => R(lv, { ...lp.props, overlay: "oLk" });
  const ticks = () => flatten(LT()).filter(n => /^rift-mi-\d+$/.test(idOf(n) ?? "")).map(n => textOf(n).slice(1));
  assert.deepEqual(ticks(), [["web", "\u2713", "1"], ["ops @remote", "", "2"], ["docs", "", "3"]], "each with its tick box and key");
  host.closed = [];
  await later();
  withId(LT(), "ram-rift-menu").handlers.on_key_down({ key: "2", keystroke: "2", key_char: "2", modifiers: {} }, cx);
  assert.deepEqual([host.shared.get("ram.rift.do")?.action, host.shared.get("ram.rift.do")?.arg, host.closed], ["link", { sp: "s0", id: "s2" }, []],
    "2: ops, and the menu stays open");
  await untilR(() => host.shared.get("ram.rift.links")?.s0?.length === 2, "linked");
  assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s1", "s2"] }, "the column links it (kept in the shared state)");
  assert.deepEqual(ticks()[1], ["ops @remote", "\u2713", "2"], "ticked now");
  await later(); tap(LT(), "rift-mi-0");
  await untilR(() => host.shared.get("ram.rift.links")?.s0?.length === 1, "unlinked");
  assert.deepEqual([host.shared.get("ram.rift.links"), host.closed], [{ s0: ["s2"] }, []], "a click on web takes it out; still open");
  {
    // The SP view moving meanwhile (follow, say): a tick is for the space
    // the menu was opened for, not the one SP went to.
    host.shared.set("ram.sp", SP_WEB);
    await later(); tap(LT(), "rift-mi-0");
    await untilR(() => host.shared.get("ram.rift.links")?.s0?.includes("s1"), "linked to api");
    assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s2", "s1"] }, "api's links, though SP shows web now");
    host.shared.set("ram.sp", SP_API);
    await later(); tap(LT(), "rift-mi-0");
    await untilR(() => !host.shared.get("ram.rift.links")?.s0?.includes("s1") && !rv.rift.loading, "as it was");
  }
  // The pointer's item is the lit one, and Space or Enter picks it.
  withId(LT(), "rift-mi-2").handlers.on_hover(true, cx);
  assert.equal(op(withId(LT(), "rift-mi-2"), "bg")?.[0], host.colors.selected, "the item under the pointer is lit");
  assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Not shown beside api \u00b7 Click: show its changes too", key: "3" },
    "and its words are the window's hint bar's");
  await later();
  withId(LT(), "ram-rift-menu").handlers.on_key_down({ key: "space", keystroke: "space", key_char: " ", modifiers: {} }, cx);
  await untilR(() => host.shared.get("ram.rift.links")?.s0?.length === 2, "linked");
  assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s2", "s3"] }, "Space: docs");
  await later();
  withId(LT(), "ram-rift-menu").handlers.on_key_down({ key: "enter", keystroke: "enter", key_char: "\n", modifiers: {} }, cx);
  await untilR(() => host.shared.get("ram.rift.links")?.s0?.length === 1, "unlinked");
  assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s2"] }, "Enter: docs out again");
  withId(LT(), "ram-rift-menu").handlers.on_key_down({ key: "escape", keystroke: "escape", key_char: null, modifiers: {} }, cx);
  assert.deepEqual([host.closed, host.shared.get("ram.menu.hint")], [["oLk"], null], "Esc closes it, and the hint bar's words go");
  rv.kbTake();
  // Spaces that are gone take their links with them.
  host.shared.set("ram.rift.links", { s0: ["s1"], s9: ["s1"], s1: ["s8"] });
  rv.rift.toggleLink("s3", cx);
  assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s1", "s3"] }, "a link to or from a space that's gone goes");
  rv.rift.toggleLink("s3", cx);
  assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s1"] });
  // A linked space closed meanwhile (its id still in the shared links): skipped, and the column still draws.
  host.shared.set("ram.rift.links", { s0: ["s1", "s9"] });
  assert.deepEqual(rv.rift.shownSpaces().map(s => s.id), ["s0", "s1"], "a link to a space that's gone is skipped");
  assert.doesNotThrow(() => RV(), "and the column still draws");
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  // The link button opens the same menu.
  host.overlays = [];
  tap(RV(), "rift-links");
  assert.deepEqual(host.overlays.at(-1)?.props, { role: "rift-menu", links: true, sp: "s0" }, "the link button: the same menu");
  {
    // The button's own click carries the button's box (at the top): the menu
    // still opens at the pointer, with Rift's own edge below it.
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ position: { x: 300, y: 40 }, local_position: { x: 300, y: 16 },
      bounds: { x: 0, y: 24, width: 390, height: 600 }, pressed_button: null, modifiers: {} }, cx);
    host.overlays = [];
    withId(RV(), "rift-links").handlers.on_click({ button: "left", click_count: 1, modifiers: {}, position: { x: 300, y: 40 },
      local_position: { x: 4, y: 8 }, bounds: { x: 296, y: 32, width: 20, height: 18 } }, cx);
    const lk = host.overlays.at(-1);
    assert.deepEqual([lk?.props?.links, lk?.at], [true, { x: 300, y: 40 }], "the link button's menu: at the pointer, Rift's edge below it");
    rv.kbTake();
  }
  {
    // With no other space, the menu says so: one dim item, which no key picks.
    const allWas = host.spaces, hintWas = host.shared.get("ram.menu.hint") ?? null, keyWas = host.keyboard;
    host.spaces = [spaces[0]];
    const np = { role: "rift-menu", links: true, sp: "s0" };
    assert.deepEqual(RM.riftMenuItems(np).map(x => [x.id, x.label, x.off, x.keys]),
      [["none", "No other space to show beside this one", true, []]], "one space only: the menu says there's no other to show");
    const nv = view({ ...np, overlay: "oN" }), nt = R(nv, { ...np, overlay: "oN" });
    assert.deepEqual([menuItems(nt), op(withId(nt, "rift-mi-0"), "text_color")?.[0]],
      [["No other space to show beside this one"], host.colors.dim], "drawn dim");
    // Enter and Space (this menu's tick) pick the lit item, and the only one
    // here is dim: nothing is sent, and the menu stays open.
    const doWas = host.shared.get("ram.rift.do") ?? null, closedWas = host.closed;
    host.closed = [];
    for (const key of ["enter", "space"]) {
      withId(R(nv, { ...np, overlay: "oN" }), "ram-rift-menu").handlers.on_key_down(
        { key, keystroke: key, key_char: key === "space" ? " " : "", modifiers: {} }, cx);
    }
    assert.deepEqual([host.shared.get("ram.rift.do") ?? null, host.closed], [doWas, []],
      "Enter or Space on the dim item: nothing sent, and the menu stays open");
    host.closed = closedWas;
    host.spaces = allWas;
    host.shared.set("ram.menu.hint", hintWas); host.keyboard = keyWas;
  }
  rv.kbTake();
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
  rt = RV();
  // A folder that can't be read says why on its own row, in red, and the others still show.
  spaces[2].folder = "/srv/ops";
  rv.gitInfo.git[JSON.stringify(["remote", "/srv/ops"])] = { name: "ops", branch: "main", dirty: 0, top: "/srv/ops",
    repo: JSON.stringify(["remote", "/srv/ops/.git"]), files: [] };
  host.shared.set("ram.rift.links", { s0: ["s1", "s2"] });
  await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "re:s2:/srv/ops"), "ops' row");
  rt = RV();
  assert.equal(textOf(withId(rt, "rift-re:s2:/srv/ops"))[0], "ops: no such folder: /srv/ops", "its row says why");
  assert.equal(op(withId(rt, "rift-re:s2:/srv/ops"), "text_color")?.[0], "#ff5f6d", "in red");
  assert(withId(rt, "rift-rs:s0") && withId(rt, `rift-${APP}`), "and the rest of the tree is there");
  assert.deepEqual(scans().map(c => c.on).slice(-2), [null, "remote"], "one scan per machine");
  // Another machine's folders are read again every few seconds while the window is active.
  {
    rv.rift.gitSeen = rv.rift.gitMark();
    rv.rift.loadedAt = Date.now() - 6000;
    host.riftCalls = [];
    rvTick(cx); await settle();
    assert.deepEqual(scans().map(c => c.on), [null, "remote"], "5 s on: the other machine is asked again (one run per machine)");
    await untilR(() => !rv.rift.loading, "read");
  }
  // A file on another machine: its diff is read there.
  {
    const wasOps = RIFT.scans["/srv/ops"], OPSF = "rf:s2\u0000/srv/ops\u0000deploy.sh";
    RIFT.scans["/srv/ops"] = { root: "/srv/ops", ok: true, repo: repoOf("ops", "/srv/ops"), add: 1, del: 0, error: null,
      files: [{ path: "deploy.sh", old_path: null, status: "M", add: 1, del: 0, binary: false, untracked: false, conflict: false,
        staged: false, todo: true, changed: 1, reviewed: 0 }] };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === OPSF), "ops' file");
    host.riftCalls = [];
    press(`rift-${OPSF}`); await until(() => rv.rift.opened.get(OPSF)?.diff, "its diff");
    assert.deepEqual([diffs().at(-1).on, diffs().at(-1).args.slice(0, 5)], ["remote", ["diff", "--root", "/srv/ops", "--path", "deploy.sh"]],
      "a file on another machine: its diff is read there");
    press(`rift-${OPSF}`);
    RIFT.scans["/srv/ops"] = wasOps;
  }
  spaces[2].folder = "";
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
  // Several repositories in a space: a row each, but only for the ones with
  // something changed.
  {
    const p0 = panes.find(p => p.pane === "p0"), p1 = panes.find(p => p.pane === "p1");
    p0.cwd = "/repo/api"; p1.cwd = "/repo/lib";
    RIFT.scans["/repo/lib"] = { root: "/repo/lib", ok: true, repo: repoOf("lib", "/repo/lib"), files: [], add: 0, del: 0, error: null };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.roots.some(r => r.root === "/repo/lib"), "lib's scan");
    rt = RV();
    assert.deepEqual(scans().at(-1).args.filter(a => a !== "--json"), ["scan", "--root", "/repo/api", "--root", "/repo/lib", "--root", "/repo/web"]);
    assert.deepEqual(rowIds(rt).slice(0, 3), ["rift-rs:s0", "rift-rr:s0:/repo/api", `rift-${NOTES}`], "api's repository: a row, it has files");
    assert.deepEqual(textOf(withId(rt, "rift-rr:s0:/repo/api")), ["herdr \u00b7 feat-x"]);
    {
      // The repository's row is a row like any: a press only takes the
      // keyboard (the marks stay), a click puts the cursor there, lit.
      rv.rift.marks = new Set([NOTES]);
      host.stopped = false;
      withId(rt, "rift-rr:s0:/repo/api").handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
      withId(rt, "rift-rr:s0:/repo/api").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
      const lit = RV();
      assert.deepEqual([[...rv.rift.marks], host.stopped, rv.rift.row()?.id, op(withId(lit, "rift-rr:s0:/repo/api"), "bg")?.[0]],
        [[NOTES], true, "rr:s0:/repo/api", host.colors.selected], "a click on the repository's row: the cursor there, lit, the marks kept");
      rv.rift.marks = new Set(); rv.rift.moveTo(0, cx); rt = RV();
    }
    assert(!rowIds(rt).includes("rift-rr:s0:/repo/lib"), "lib, with nothing changed: no row");
    RIFT.scans["/repo/lib"].files = [{ path: "lib.rs", old_path: null, status: "M", add: 1, del: 0, binary: false, untracked: false,
      conflict: false, staged: false, todo: true, changed: 1, reviewed: 0 }];
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "rr:s0:/repo/lib"), "lib's row");
    assert(rowIds(RV()).includes("rift-rf:s0\u0000/repo/lib\u0000lib.rs"), "once it has a change: its row and its file");
    RIFT.scans["/repo/lib"].files = [];
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    await untilR(() => !rv.rift.loading && rv.rift.roots.every(r => !r.repo || r.commit), "show");
    rt = RV();
    assert.deepEqual(rowIds(rt).filter(id => /^rift-r[rk]:s0:/.test(id)), ["rift-rr:s0:/repo/api", "rift-rk:s0:/repo/api", "rift-rr:s0:/repo/lib", "rift-rk:s0:/repo/lib"],
      "a commit shown: each repository's row, with the commit's own row under it, files or not");
    // Cut short in the panel, they say it all on the hint bar.
    assert.deepEqual([tip(withId(rt, "rift-rk:s0:/repo/api")), tip(withId(rt, "rift-rr:s0:/repo/api"))],
      ["1a2b3c4 the subject of HEAD \u00b7 Ada", "herdr \u00b7 feat-x \u00b7 /repo/api"], "the commit's and the repository's words, in full");
    host.shared.delete("ram.rift.source");
    await untilR(() => !rv.rift.loading && rv.rift.source().kind === "diff" && rv.rift.roots.every(r => !r.commit), "diff");
    p0.cwd = null; p1.cwd = null;
    delete RIFT.scans["/repo/lib"];
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.roots.some(r => r.root === "/repo/lib"), "lib gone");
  }
  // ---- 3. Diffs: a click on a file opens its diff right there, under it; several stay open -----
  host.riftCalls = [];
  press(`rift-${APP}`);
  await settle();
  rt = RV();
  assert.deepEqual(diffs().at(-1).args.filter(a => a !== "--json"),
    ["diff", "--root", "/repo/api", "--path", "src/app.ts"], "it asks for that file's diff");
  assert(rv.rift.opened instanceof Map, "the open diffs: a Map, by their file row's id");
  const appE = rv.rift.opened.get(APP);
  assert.deepEqual([appE?.key, appE?.kind, appE?.space, appE?.root, appE?.top, appE?.path, appE?.machine, appE?.src, appE?.loading,
    appE?.failed, typeof appE?.n, typeof appE?.seq, Boolean(appE?.diff)],
    [APP, "file", "s0", "/repo/api", "/repo/api", "src/app.ts", null, [], false, false, "number", "number", true], "its entry");
  for (const m of ["openEntry", "closeEntry", "closeAll", "closeSpots", "loadEntry", "loadDiffs", "entryOf", "ownerOf"])
    assert.equal(typeof rv.rift[m], "function", m);
  assert.deepEqual([rv.rift.open, rv.rift.diff, rv.rift.close, rv.rift.openRow], [undefined, undefined, undefined, undefined],
    "no single open diff any more");
  const n1 = appE.n;
  let ids = rowIds(rt);
  assert.equal(ids[ids.indexOf(`rift-${APP}`) + 1], `rift-rh:${n1}:0`, "the diff comes right under the file");
  assert.deepEqual(textOf(withId(rt, `rift-rh:${n1}:0`)), ["@@ 1,4", "run"], "the hunk says where it is and in what");
  assert(rv.rift.rows.filter(r => r.id.startsWith(`rl:${n1}:`) || r.id.startsWith(`rh:${n1}:`)).every(r => r.e === appE),
    "its rows carry their entry");
  assert.equal(rv.rift.ownerOf(rv.rift.rows.find(r => r.id === `rl:${n1}:0:2`))?.id, APP, "and know whose they are");
  const lineText = i => textOf(withId(rt, `rift-rl:${n1}:0:${i}`));
  assert.deepEqual(lineText(0), ["1", "", "const", " one = ", "1", ";"], "an unchanged line: its new number, no sign");
  assert.deepEqual(lineText(1), ["2", "-", "  ", "let", " x = ", "1", ";"], "a removed line: its old number and a -");
  assert.deepEqual(lineText(2), ["2", "+", "  ", "let", " x = ", "2", ";"]);
  assert.deepEqual(lineText(3), ["3", "+", "  ", "// added"]);
  // The open file's row: \u25be in amber, its name amber; the main stick lights it.
  {
    const row = withId(rt, `rift-${APP}`);
    assert.deepEqual(textOf(row), ["\u25be", "M", "src/", "app.ts", "+12", "\u22123"]);
    const colorOf = text => op(flatten(row).find(n => n.kids.includes(text)), "text_color")?.[0];
    assert.deepEqual([colorOf("\u25be"), colorOf("app.ts"), colorOf("src/")], ["#ffb547", "#ffb547", host.colors.dim],
      "\u25be and its name amber, its folder dim");
    assert.equal(tip(row), "src/app.ts: +12 \u22123, not reviewed \u00b7 Click: close its diff \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu");
    assert.deepEqual(host.shared.get("ram.rift.open"), [{ root: "/repo/api", path: "src/app.ts" }], "shared: the files open");
  }
  // The colours: what each piece is, in the theme's own colours, and a
  // brighter wash on the words that changed.
  {
    const added = withId(rt, `rift-rl:${n1}:0:2`);
    assert.deepEqual(op(added, "bg"), ["#0d2e18"], "an added line's wash");
    assert.deepEqual(op(withId(rt, `rift-rl:${n1}:0:1`), "bg"), ["#3a1016"], "a removed line's");
    assert.equal(op(withId(rt, `rift-rl:${n1}:0:0`), "bg"), undefined, "an unchanged line has none");
    const pieces = flatten(added).filter(n => n.kids.some(k => typeof k === "string"));
    const colored = pieces.map(n => [textOf(n)[0], op(n, "text_color")?.[0], op(n, "bg")?.[0] ?? null]);
    assert(colored.some(([text, color]) => text === "let" && color === host.colors.ansi5), `keyword: ${JSON.stringify(colored)}`);
    // The word that changed, and only it, is lit brighter (the line number
    // and the sign are their own columns, not pieces of the text).
    const lit = pieces.filter(n => op(n, "bg"));
    assert.deepEqual(lit.map(n => [textOf(n)[0], op(n, "bg")[0], op(n, "text_color")[0]]), [["2", "#1d6f36", host.colors.ansi1]],
      `lit: ${JSON.stringify(colored)}`);
    const comment = flatten(withId(rt, `rift-rl:${n1}:0:3`)).filter(n => textOf(n)[0] === "// added");
    assert.equal(op(comment[0], "text_color")[0], host.colors.dim, "a comment is dim");
    // Not reviewed: the sign in full green (red), the text not dimmed.
    const sign = flatten(added).find(n => n.kids.includes("+"));
    assert.equal(op(sign, "text_color")?.[0], "#7dff9b");
    assert.equal(op(flatten(withId(rt, `rift-rl:${n1}:0:1`)).find(n => n.kids.includes("-")), "text_color")?.[0], "#ff5f6d");
    assert(!flatten(added).some(n => op(n, "opacity")), "nothing dimmed");
    assert.deepEqual(textOf(withId(rt, "rift-foot")), ["src/app.ts \u00b7 TypeScript"],
      "the cursor on an open file: the bottom line says its path and its language");
    assert.equal(tip(added), "added line 2, not reviewed yet \u00b7 Click: mark it \u00b7 \u2318-click: one more \u00b7 Shift-click: a range"
      + " \u00b7 Drag: what's marked to a terminal (\u21e7: just the code)");
  }
  // Another file opens beside it: several diffs at once.
  press(`rift-${NOTES}`); await settle(); rt = RV();
  assert.equal(diffs().at(-1).args[4], "notes.md", "another file: its diff");
  const n2 = nOf(NOTES);
  assert.deepEqual([rv.rift.opened.size, Boolean(withId(rt, `rift-rh:${n1}:0`)), n2 > n1], [2, true, true],
    "and the first stays open, each with its own number");
  assert.equal(textOf(withId(rt, `rift-rd:${n2}:empty`))[0], "No change inside", "nothing to show says so");
  rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === `rd:${n2}:empty`), cx);
  assert.equal(cursor(), `rift-rd:${n2}:empty`, "the cursor on a note row lights it, as on any row");
  rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === NOTES), cx);
  assert.deepEqual(host.shared.get("ram.rift.open"), [{ root: "/repo/api", path: "src/app.ts" }, { root: "/repo/api", path: "notes.md" }],
    "shared ram.rift.open lists each");
  // The main stick (the SP view's stack) lights each.
  host.shared.set("ram.rift.on", { meta: false });
  {
    const st = RV(), lit = id => { const n = withId(st, id); assert(n, `no ${id}`); return op(n, "bg")?.[0] === host.colors.selected; };
    assert.deepEqual([lit("all-file-s0:src/app.ts"), lit("all-file-s0:notes.md"), lit("all-file-s0:old.txt")], [true, true, false],
      "the main stick lights every file Rift has open");
    const nameEl = id => flatten(withId(st, id)).find(n => n.kids.some(k => typeof k === "string" && /\.(ts|md|txt)$/.test(k)));
    assert.deepEqual([op(nameEl("all-file-s0:src/app.ts"), "text_color")?.[0], op(nameEl("all-file-s0:old.txt"), "text_color")?.[0]],
      ["#ffb547", host.colors.foreground], "an open file's name in amber, the others' as ever");
    // The same path in another repo isn't it.
    host.shared.set("ram.rift.open", [{ root: "/repo/other", path: "src/app.ts" }, { root: "/repo/api", path: "notes.md" }]);
    const st2 = RV(), lit2 = id => op(withId(st2, id), "bg")?.[0] === host.colors.selected;
    assert.deepEqual([lit2("all-file-s0:src/app.ts"), lit2("all-file-s0:notes.md")], [false, true], "lit by repo and path: the same path in another repo isn't it");
    host.shared.set("ram.rift.open", [{ root: "/repo/api", path: "src/app.ts" }, { root: "/repo/api", path: "notes.md" }]);
  }
  host.shared.set("ram.rift.on", { meta: true });
  rt = RV();
  // The same file again closes its diff, and only its.
  press(`rift-${NOTES}`); rt = RV();
  assert.deepEqual([rv.rift.opened.has(NOTES), rv.rift.opened.has(APP)], [false, true], "a second click closes that one only");
  assert(!rowIds(rt).some(id => id.startsWith(`rift-rd:${n2}:`)));
  press(`rift-${APP}`); rt = RV();
  assert(!withId(rt, `rift-rh:${n1}:0`) && !withId(rt, `rift-rl:${n1}:0:0`), "a second click closes it");
  assert.equal(host.shared.get("ram.rift.open"), null, "nothing open: null");
  // While a diff is read its row says so; a binary file and a cut one say so too.
  {
    let release;
    RIFT.diffHold = { "old.txt": new Promise(r => { release = r; }) };
    press(`rift-${OLD}`); rt = RV();
    const n3 = nOf(OLD);
    assert.deepEqual([textOf(withId(rt, `rift-rd:${n3}:loading`)), rv.rift.opened.get(OLD).loading], [["Reading the diff\u2026"], true],
      "while it's read");
    release(); RIFT.diffHold = null;
    await until(() => rv.rift.opened.get(OLD)?.diff, "read");
    assert(withId(RV(), `rift-rd:${n3}:empty`) && !withId(RV(), `rift-rd:${n3}:loading`));
    RIFT.more["old.txt"] = { binary: true };
    rv.rift.loadEntry(rv.rift.opened.get(OLD), cx); await until(() => rv.rift.opened.get(OLD)?.diff?.binary, "read again");
    assert.deepEqual(textOf(withId(RV(), `rift-rd:${n3}:binary`)), ["A binary file: nothing to show"]);
    RIFT.more["old.txt"] = { truncated: true };
    RIFT.hunks["old.txt"] = [{ header: "@@ -1,1 +0,0 @@", section: "", old_start: 1, old_lines: 1, new_start: 0, new_lines: 0,
      lines: [{ kind: "-", old: 1, new: null, text: "gone", cut: false, reviewed: false, parts: [part("gone")] }] }];
    rv.rift.loadEntry(rv.rift.opened.get(OLD), cx); await until(() => rv.rift.opened.get(OLD)?.diff?.truncated, "read again");
    ids = rowIds(RV());
    assert.deepEqual(ids.slice(ids.indexOf(`rift-${OLD}`) + 1, ids.indexOf(`rift-${OLD}`) + 3), [`rift-rd:${n3}:cut`, `rift-rh:${n3}:0`],
      "a diff too long to send whole says so at its top");
    assert.deepEqual(textOf(withId(RV(), `rift-rd:${n3}:cut`)), ["Only the first part of this diff: it's very long"]);
    RIFT.more = {}; RIFT.hunks = {};
    press(`rift-${OLD}`);
    assert.equal(rv.rift.opened.size, 0);
  }
  {
    // The column hidden while a diff is being read (the switch to Stack): the
    // read is dropped, and done again once the column shows Rift again.
    let release;
    RIFT.diffHold = { "old.txt": new Promise(r => { release = r; }) };
    press(`rift-${OLD}`); RV();
    rv.rift.hide();
    release(); RIFT.diffHold = null;
    await settle();
    assert.deepEqual([rv.rift.opened.get(OLD)?.diff, rv.rift.opened.get(OLD)?.loading], [null, false], "hidden meanwhile: the read was dropped");
    RV(); await until(() => rv.rift.opened.get(OLD)?.diff, "shown again: read again");
    press(`rift-${OLD}`);
    assert.equal(rv.rift.opened.size, 0);
  }
  press(`rift-${APP}`); await settle(); rt = RV();
  // ---- Rift's keys: Files' wherever they do the same thing ----------------------------
  await take2("focus");
  kd("home");
  assert.equal(cursor(), "rift-rs:s0", "the row the keyboard is on is lit, as Files lights it");
  kd("j"); kd("down");
  assert.deepEqual([cursor(), host.stopped], [`rift-${OLD}`, true], "j and down move (and keep the key)");
  kd("k"); assert.equal(cursor(), `rift-${NOTES}`);
  kd("G"); assert.equal(cursor(), rowIds(RV()).at(-1), "G: the last row");
  kd("g"); assert.equal(textOf(withId(RV(), "rift-which"))[0], "g\u2026", "after g: the box of second keys");
  assert.deepEqual(textOf(withId(RV(), "rift-which")), ["g\u2026", "g", "to the top"], "the box: each second key, then what it does");
  kd("g"); assert.equal(cursor(), "rift-rs:s0", "g g: the top");
  // ---- 5. The cursor as Files draws it: lit whether or not Rift has the keyboard; no outline ----
  {
    const outlines = t2 => flatten(t2).filter(n => op(n, "absolute") && op(n, "border_color")?.[0] === "#6fe3d3").map(n => idOf(n) ?? n.kind);
    assert.deepEqual(outlines(RV()), [], "no cyan outline anywhere in the column");
    const kbWas = rv.kb, keyWas = host.keyboard;
    rv.kb = null; host.keyboard = null;
    assert.equal(cursor(), "rift-rs:s0", "the cursor's row stays lit while the terminal has the keyboard");
    rv.kb = kbWas; host.keyboard = keyWas;
    rv.kbTake();
  }
  // l opens the file the keyboard is on, h closes it; h again goes to its space.
  rv.rift.closeAll(cx); RV();
  host.riftCalls = [];
  kd("g"); kd("g");
  kd("j"); kd("j"); kd("j");
  assert.equal(cursor(), `rift-${APP}`);
  kd("l"); await settle(); RV();
  assert(withId(RV(), `rift-${LID(APP, 0, 0)}`), "l opens its diff");
  kd("enter");
  assert(!rv.rift.opened.has(APP), "Enter (nothing waiting) closes it, as l does");
  kd("enter"); await settle(); RV();
  assert(rv.rift.opened.has(APP), "and opens it again");
  kd("h");
  assert(!rv.rift.opened.has(APP) && !rowIds(RV()).some(id => id.startsWith("rift-rl:")), "h closes it");
  kd("h");
  assert.equal(cursor(), "rift-rs:s0", "h again: up to its space");
  kd("h");
  assert(!withId(RV(), `rift-${APP}`), "h on a space folds it");
  kd("l");
  assert(withId(RV(), `rift-${APP}`), "l unfolds it");
  tap(RV(), "rift-rs:s0");
  assert(!withId(RV(), `rift-${APP}`), "a click on a space's row folds it");
  tap(RV(), "rift-rs:s0");
  assert(withId(RV(), `rift-${APP}`), "and again unfolds it");
  // h on a line of an open diff closes that diff, back on its file's row.
  kd("j"); kd("j"); kd("j"); kd("l"); await settle(); RV();
  kd("j"); kd("j");
  assert.equal(cursor(), `rift-${LID(APP, 0, 0)}`, "into the diff's lines");
  kd("h");
  assert.deepEqual([rv.rift.opened.has(APP), cursor()], [false, `rift-${APP}`], "h on a line: its diff closes, the cursor on its file");
  kd("l"); await settle(); RV();
  rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === `rh:${nOf(APP)}:0`), cx);
  kd("h");
  assert.deepEqual([rv.rift.opened.has(APP), cursor()], [false, `rift-${APP}`], "h on a change's header: the same");
  // Marks: Space marks a line and moves on, v marks as you move, ^a all,
  // Esc takes them off.
  kd("l"); await settle(); RV();
  assert.equal(cursor(), `rift-${APP}`);
  kd("j"); kd("j");
  assert.equal(cursor(), `rift-${LID(APP, 0, 0)}`, "into the diff's lines");
  kd("space");
  assert.deepEqual([[...rv.rift.marks], cursor()], [[LID(APP, 0, 0)], `rift-${LID(APP, 0, 1)}`],
    "Space marks the line, then moves down (yazi's)");
  kd("space");
  assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 0), LID(APP, 0, 1)]);
  assert.equal(textOf(withId(RV(), "rift-foot"))[0], "2 lines marked", "the bottom line counts them");
  // A marked row is lit too, with the amber bar down its left edge (as Files marks a row).
  {
    const t2 = RV(), row = withId(t2, `rift-${LID(APP, 0, 0)}`);
    assert.equal(op(row, "bg")?.[0], host.colors.selected, "a marked line is lit, its wash gone");
    const bar = row.kids.find(k => typeof k === "object" && k && op(k, "absolute") && op(k, "left")?.[0] === 0);
    assert.deepEqual([op(bar, "w")?.[0], op(bar, "bg")?.[0]], [3 * 1.25, "#ffb547"], "the mark bar: amber, 3 px wide");
  }
  kd("v");
  assert.equal(host.shared.get("ram.rift.bar").badge, "VISUAL", "v: visual mode, on the window's bar");
  kd("j"); kd("j");
  assert.equal(rv.rift.marks.size, 5, "v marks the row it starts on and every row it passes");
  kd("v");
  assert.equal(host.shared.get("ram.rift.bar").badge, "RIFT", "v again: out of it");
  // V unmarks as you move, and the window's bar says so.
  kd("V"); kd("k");
  assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 0), LID(APP, 0, 1), LID(APP, 0, 2)],
    "V: the row it starts on and the rows it passes lose their marks");
  assert.equal(host.shared.get("ram.rift.bar").badge, "UNMARK", "V: unmark mode, on the window's bar");
  kd("V");
  assert.deepEqual([rv.rift.visual, host.shared.get("ram.rift.bar").badge], [null, "RIFT"], "V again: out of it");
  rv.rift.marks = new Set([0, 1, 2, 3, 4].map(li => LID(APP, 0, li)));
  rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === LID(APP, 0, 4)), cx); RV();
  kd("escape");
  assert.deepEqual([rv.rift.marks.size, rv.rift.keyboard()], [0, true], "Esc: the marks go, Rift keeps the keyboard");
  // v up onto a change's header: nothing marks there (only lines and files take a mark).
  rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === LID(APP, 0, 0)), cx);
  kd("v"); kd("k");
  assert.deepEqual([[...rv.rift.marks], rv.rift.row()?.id], [[LID(APP, 0, 0)], `rh:${nOf(APP)}:0`], "v over the change's header: the header isn't marked");
  kd("escape"); kd("escape");
  assert.equal(rv.rift.marks.size, 0);
  kd("a", "a", { control: true });
  assert.equal(rv.rift.marks.size, 5, "^a: every line of the diff");
  kd("escape");
  kd("escape");
  assert(!rowIds(RV()).some(id => id.startsWith("rift-rl:")), "Esc again: the diff closes");
  kd("a", "a", { control: true });
  assert.deepEqual([...rv.rift.marks], [NOTES, OLD, APP], "^a with no diff open: every file");
  // ^r flips the marks: the marked files aren't, the others are.
  rv.rift.marks = new Set([NOTES]);
  kd("r", "r", { control: true });
  assert.deepEqual([...rv.rift.marks], [OLD, APP], "^r: the marks flipped");
  kd("r", "r", { control: true });
  assert.deepEqual([...rv.rift.marks], [NOTES], "^r again: flipped back");
  rv.rift.marks = new Set([NOTES, OLD, APP]); RV();
  kd("escape");
  host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" };
  host.calls = [];
  kd("escape");
  assert.deepEqual([host.calls, host.shared.get("ram.rift.bar")], [[{ name: "pane.focus", args: { pane: "p0" } }], null],
    "and once more: back to the terminal, its row off the bar");
  await take2("focus");
  host.calls = [];
  kd("q");
  assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }], "q always goes back");
  host.focused = null;
  await take2("focus");
  // ---- 4. A press only takes the keyboard; the click (let go without a drag) acts ----------
  {
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); RV();
    rv.kb = null; host.keyboard = null; host.calls = []; host.stopped = false;
    down(`rift-${APP}`);
    assert.deepEqual([rv.rift.opened.has(APP), rv.rift.marks.size, host.calls, host.stopped],
      [false, 0, [{ name: "pane.go", args: { direction: "left" } }], true],
      "a press on a file only asks for the keyboard (and keeps the press from the rows behind it)");
    withId(RV(), `rift-${APP}`).handlers.on_click({ ...EV }, cx);
    assert(rv.rift.opened.has(APP), "the click opens its diff");
    await take2("focus"); await settle(); RV();
    // A press on an open file to drag it leaves it open (a drag brings no click).
    down(`rift-${APP}`);
    assert(rv.rift.opened.has(APP), "a press to drag it doesn't close it");
    // A double click is one click.
    press(`rift-${APP}`, { click_count: 2 });
    assert(rv.rift.opened.has(APP), "the second click of a double click does nothing");
    // \u2318-click (or ctrl-click) marks a file, shift-click marks from the first marked one.
    press(`rift-${NOTES}`, { modifiers: { platform: true } });
    assert.deepEqual([[...rv.rift.marks], rv.rift.opened.has(NOTES), rv.rift.row()?.id], [[NOTES], false, NOTES], "\u2318-click: marked, not opened");
    {
      const row = withId(RV(), `rift-${NOTES}`), bar = row.kids.find(k => typeof k === "object" && k && op(k, "w")?.[0] === 3 * 1.25);
      assert.deepEqual([op(bar, "bg")?.[0], op(row, "bg")?.[0]], ["#ffb547", host.colors.selected], "a marked file: the amber bar down its left edge, the row lit");
      const barOf = id => op(withId(RV(), `rift-${id}`).kids.find(k => typeof k === "object" && k && op(k, "w")?.[0] === 3 * 1.25), "bg")?.[0];
      assert.equal(barOf(OLD), "#00000000", "an unmarked file: none");
      rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === APP), cx);
      assert.equal(op(withId(RV(), `rift-${NOTES}`), "bg")?.[0], host.colors.selected, "a marked file stays lit with the cursor elsewhere");
    }
    press(`rift-${NOTES}`, { modifiers: { control: true } });
    assert.deepEqual([...rv.rift.marks], [], "ctrl-click again: unmarked");
    press(`rift-${NOTES}`, { modifiers: { platform: true } });
    press(`rift-${APP}`, { modifiers: { shift: true } });
    assert.deepEqual([...rv.rift.marks].sort(), [APP, NOTES, OLD].sort(), "shift-click: the files from the first marked one to here");
    rv.rift.marks = new Set(); RV();
    // A line: a click marks it alone, \u2318 one more, shift a range.
    press(`rift-${LID(APP, 0, 2)}`);
    assert.deepEqual([[...rv.rift.marks], rv.rift.row()?.id], [[LID(APP, 0, 2)], LID(APP, 0, 2)], "a click on a line marks it alone");
    press(`rift-${LID(APP, 0, 3)}`, { modifiers: { platform: true } });
    assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 2), LID(APP, 0, 3)], "\u2318-click: one more");
    // A press on one of two marked lines keeps both: a drag then carries both.
    down(`rift-${LID(APP, 0, 2)}`);
    assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 2), LID(APP, 0, 3)], "a press on a marked line keeps every mark");
    RV(); await settle(); RV(); await settle();
    {
      const drag = op(withId(RV(), `rift-${LID(APP, 0, 2)}`), "drag_paths");
      assert(drag, "the pressed line drags");
      const msg = JSON.parse(host.riftFiles.get(drag[0][0]));
      assert.deepEqual(msg.places.map(p => p.lines), [[2, 3]], "the JSON of both lines");
    }
    // A press on a line that isn't marked picks it for a drag, as Files does:
    // the cursor goes there and the marks go (its click would then mark it).
    {
      rv.kb = null; host.keyboard = null; host.calls = []; host.stopped = false;
      down(`rift-${LID(APP, 0, 4)}`);
      assert.deepEqual([[...rv.rift.marks], rv.rift.row()?.id, host.stopped, host.calls],
        [[], LID(APP, 0, 4), true, [{ name: "pane.go", args: { direction: "left" } }]],
        "a press on an unmarked line: it's the pick now (the cursor there, no marks), the keyboard asked for");
      RV(); await settle(); RV(); await settle();
      const drag = op(withId(RV(), `rift-${LID(APP, 0, 4)}`), "drag_paths");
      assert(drag, "so a drag from it carries it");
      assert.deepEqual(JSON.parse(host.riftFiles.get(drag[0][0])).places.map(p => p.lines), [[4, 4]], "that line's JSON");
      await take2("focus");
    }
    {
      // The same for a file that isn't picked: pressed, it's the pick (its
      // diff stays as it was), and a drag carries its change.
      rv.kb = null; host.keyboard = null;
      down(`rift-${OLD}`);
      assert.deepEqual([rv.rift.row()?.id, rv.rift.marks.size, rv.rift.opened.has(OLD)], [OLD, 0, false],
        "a press on a file: the cursor there, nothing opened");
      RV(); await settle(); RV(); await settle();
      assert(op(withId(RV(), `rift-${OLD}`), "drag_paths"), "and a drag from it carries its change");
      await take2("focus");
    }
    // (The two marked lines again, for what follows.)
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(APP, 0, 3)]); rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === LID(APP, 0, 2)), cx); RV();
    press(`rift-${LID(APP, 0, 3)}`, { modifiers: { platform: true } });
    assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 2)], "\u2318-click on a marked line: unmarked");
    press(`rift-${LID(APP, 0, 0)}`);
    press(`rift-${LID(APP, 0, 4)}`, { modifiers: { shift: true } });
    assert.equal(rv.rift.marks.size, 5, "shift-click: every line from the first marked one");
    press(`rift-${LID(APP, 0, 1)}`);
    assert.deepEqual([...rv.rift.marks], [LID(APP, 0, 1)], "a plain click: that one alone again");
    // A marked file isn't where a shift-click's range of lines starts.
    rv.rift.marks = new Set([NOTES]);
    press(`rift-${LID(APP, 0, 2)}`, { modifiers: { shift: true } });
    assert.deepEqual([...rv.rift.marks].sort(), [NOTES, LID(APP, 0, 2)].sort(), "shift-click with only a file marked: that line alone joins it");
    // A click on a change's header puts the cursor on it.
    tap(RV(), `rift-rh:${nOf(APP)}:0`);
    assert.equal(rv.rift.row()?.id, `rh:${nOf(APP)}:0`, "a click on a change's header puts the cursor on it");
    rv.rift.marks = new Set(); rv.rift.closeAll(cx); RV();
  }
  // w wraps long lines, | puts the diff side by side; both have a box of
  // their own, and a key (the user's rule: a key for every click).
  press(`rift-${APP}`); await settle(); rt = RV();
  assert.equal(host.shared.get("ram.rift.wrap"), undefined);
  kd("w");
  assert.equal(host.shared.get("ram.rift.wrap"), true, "w wraps");
  assert.deepEqual(op(withId(RV(), "rift-wrap"), "border_color"), ["#ffb547"], "its box is lit");
  tap(RV(), "rift-wrap");
  assert.equal(host.shared.get("ram.rift.wrap"), false, "its box turns it off again");
  rv.size = { width: 600, height: 600 };
  kd("|");
  rt = RV();
  assert.equal(host.shared.get("ram.rift.split"), true, "| side by side");
  assert(withId(rt, `rift-rp:${nOf(APP)}:0:0`) && !withId(rt, `rift-${LID(APP, 0, 0)}`), "each row is now a pair of lines");
  {
    const pid = `rift-rp:${nOf(APP)}:0:1`, pair = withId(rt, pid);
    const left = textOf(withId(pair, `${pid}-left`)).join(""), right = textOf(withId(pair, `${pid}-right`)).join("");
    // Each side leads with its own number (the old line's left, the new
    // one's right), then its text.
    assert(left.startsWith("2") && left.includes("let") && left.endsWith("x = 1;"), `left: ${left}`);
    assert(right.startsWith("2") && right.includes("let") && right.endsWith("x = 2;"), `right: ${right}`);
    assert.deepEqual([op(withId(pair, `${pid}-left`), "bg"), op(withId(pair, `${pid}-right`), "bg")],
      [["#3a1016"], ["#0d2e18"]], "removed left, added right, each with its own wash");
  }
  kd("|");
  rv.size = { width: 390, height: 600 };
  assert(withId(RV(), `rift-${LID(APP, 0, 0)}`), "| again: one column");
  // A narrow column says side by side needs more room, and leaves it off.
  assert.equal(host.shared.get("ram.rift.split"), false);
  // A change git saw reads the tree again by itself, and every open diff
  // too (there's no R: Rift rescans on every git change, staging included).
  press(`rift-${NOTES}`); await settle(); RV();
  // (What git said since the first look, caught up with first.)
  rvTick(cx); await untilR(() => !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), "caught up");
  host.riftCalls = [];
  kd("R"); await settle();
  assert.deepEqual([scans().length, diffs().length], [0, 0], "R: nothing (read again is gone)");
  rvTick(cx); await settle();
  assert.deepEqual(scans(), [], "nothing changed: it doesn't read again");
  rv.gitInfo.git[JSON.stringify([null, "/repo/api"])].dirty = 4;
  rvTick(cx); await settle();
  assert.equal(scans().length, 1, "a change git saw: it reads again by itself");
  assert.deepEqual(diffs().map(c => c.args[4]).sort(), ["notes.md", "src/app.ts"], "and each open diff, each with its own read");
  await untilR(() => !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), "read");
  // Staging in lazygit changes git's letters, not the counts: Rift reads again for that too.
  {
    const g = rv.gitInfo.git[JSON.stringify([null, "/repo/api"])];
    g.files = g.files.map(f => f.path === "src/app.ts" ? { ...f, xy: "M " } : f);
    host.riftCalls = [];
    rvTick(cx); await settle();
    assert.equal(scans().length, 1, "a file's git letters changed (staged elsewhere): it reads again");
    await untilR(() => !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), "read");
  }
  // A change git saw while a scan was running: Rift reads again after it.
  {
    const hookWas = host.execHook;
    let release, held = false;
    const hold = new Promise(r => { release = r; });
    host.execHook = (command, args, opts) => { const out = hookWas(command, args, opts);
      if (args[0] === "scan" && !held) { held = true; return hold.then(() => out); } return out; };
    host.riftCalls = [];
    rv.rift.load(cx);
    await until(() => scans().length === 1 && rv.rift.loading, "a scan under way");
    rv.gitInfo.git[JSON.stringify([null, "/repo/api"])].dirty = 5;
    rvTick(cx);
    assert.equal(scans().length, 1, "(the change came while the scan ran: no second scan yet)");
    release();
    await until(() => scans().length === 2 && !rv.rift.loading, "a second scan, for the change that came meanwhile");
    host.execHook = hookWas;
    await untilR(() => !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), "read");
  }
  press(`rift-${NOTES}`); RV();
  assert.equal(typeof rv.rift.tick, "function");
  assert.equal(typeof rv.rift.tickFile, "function", "the tick box has a name of its own (one tick() swallowed the other)");
  // The window's hint bar says RIFT and shows its keys.
  {
    const hb2 = view({ role: "hint" });
    hb2.size = { width: 1600, height: 26 };
    const HB2 = () => textOf(R(hb2, { role: "hint" }));
    RV();
    assert.equal(HB2()[0], "RIFT", "the badge");
    assert(HB2().includes("j k") && HB2().includes("Space") && HB2().includes("review") && HB2().includes("all keys"), HB2().join("|"));
  }
  // ---- 16. ~, F1 and the top row's ? open Rift's own keys; ^b ? and Keys every key ----------
  {
    const rift = { role: "keys", first: "rift", only: "rift" };
    const keysProps = () => { const p = host.overlays.at(-1)?.props ?? {}; return { role: p.role, first: p.first, only: p.only }; };
    host.overlays = [];
    kd("~");
    assert.deepEqual(keysProps(), rift, "~ opens Rift's own keys");
    rv.kbTake(); host.overlays = [];
    kd("f1");
    assert.deepEqual(keysProps(), rift, "and so does F1");
    rv.kbTake(); host.overlays = [];
    assert.equal(tip(withId(RV(), "rift-keys")), "Rift's keys \u00b7 Click: the list (^b ? has every key)  ~");
    assert.deepEqual(textOf(withId(RV(), "rift-keys")), ["?"]);
    tap(RV(), "rift-keys");
    assert.deepEqual(keysProps(), rift, "the top row's ? too");
    const kp = host.overlays.at(-1).props, kv = view({ ...kp, overlay: "oRK" }), kt = R(kv, { ...kp, overlay: "oRK" });
    assert(textOf(kt).includes("Rift's keys"), "titled Rift's keys");
    assert.deepEqual(kv.keysView.items().filter(x => x.kind === "group").map(x => x.text), ["Rift"], "only Rift's");
    rv.kbTake(); host.overlays = [];
    tap(RV(), "ram-keys");
    assert.deepEqual(keysProps(), { role: "keys", first: null, only: null }, "the side column's Keys button: every key");
    rv.kbTake();
  }
  // ---- 21. A click on a file in the main stick: Rift opens it (openPath), only opens ----------
  {
    rv.rift.closeAll(cx); RV();
    press(`rift-${APP}`); await settle(); RV();
    rv.rift.moveTo(0, cx);
    rv.rift.openPath({ space: "s0", root: "/repo/api", path: "src/app.ts", machine: null }, cx);
    assert.deepEqual([rv.rift.opened.has(APP), rv.rift.row()?.id, rv.rift.waiting], [true, APP, null],
      "a file already open stays open, the cursor on it");
    rv.rift.openPath({ space: "s0", root: "/repo/api", path: "old.txt", machine: null }, cx);
    await settle(); RV();
    assert.deepEqual([rv.rift.opened.has(OLD), rv.rift.opened.has(APP), rv.rift.row()?.id, rv.rift.waiting], [true, true, OLD, null],
      "another opens beside it, the cursor on it");
    // A filter that hides it is cleared.
    rv.rift.closeEntry(OLD, cx); rv.rift.filter = "notes"; rv.rift.settle(cx); RV();
    assert(!rv.rift.rows.some(r => r.id === OLD), "(the filter hides old.txt)");
    rv.rift.openPath({ space: "s0", root: "/repo/api", path: "old.txt", machine: null }, cx);
    RV();
    assert.deepEqual([rv.rift.filter, rv.rift.opened.has(OLD), rv.rift.row()?.id], ["", true, OLD], "the filter goes, it opens");
    // One Rift hasn't seen yet waits for the next scan; then, if it isn't
    // there, it's said and dropped.
    rv.rift.openPath({ space: "s0", root: "/repo/api", path: "not-there.txt", machine: null }, cx);
    assert.equal(rv.rift.waiting?.path, "not-there.txt", "a file it hasn't seen yet: it keeps waiting");
    rv.rift.note = null;
    await until(() => !rv.rift.waiting && !rv.rift.loading, "dropped");
    assert.equal(rv.rift.note?.text, "not-there.txt has nothing that isn't committed", "not in what Rift compares: said, once a later scan landed");
    rv.rift.note = null;
    rv.rift.openPath({ space: "s3", root: "/repo/docs", path: "guide.md", machine: null }, cx);
    await until(() => !rv.rift.waiting && !rv.rift.loading, "dropped");
    assert.equal(rv.rift.note?.text, "guide.md is in a space Rift doesn't show: @ links it to this one");
    // In todo (or show) the words say so, and that b shows another view.
    host.shared.set("ram.rift.source", { kind: "todo", back: 0 });
    await untilR(() => !rv.rift.loading && rv.rift.srcSeen === JSON.stringify({ kind: "todo", back: 0 }), "todo");
    rv.rift.note = null;
    rv.rift.openPath({ space: "s0", root: "/repo/api", path: "not-there.txt", machine: null }, cx);
    await until(() => !rv.rift.waiting && !rv.rift.loading, "dropped");
    assert.equal(rv.rift.note?.text, "not-there.txt has nothing left to review (b shows another view)", "in todo: its words, and that b shows another view");
    host.shared.delete("ram.rift.source");
    await untilR(() => !rv.rift.loading && rv.rift.srcSeen === JSON.stringify({ kind: "diff", back: 0 }), "diff");
    rv.rift.closeAll(cx); rv.rift.note = null; RV();
  }
  // What the program refuses shows as one red line, and a click opens all of it.
  RIFT.diffFails = { rift: 1, kind: "error", code: "no_such_file", message: "nothing changed in src/app.ts",
    help: "rift scan lists the files that did", at: "/repo/api" };
  press(`rift-${APP}`); await settle(); rt = RV();
  assert.deepEqual([textOf(withId(rt, "rift-foot"))[0], op(withId(rt, "rift-said"), "text_color")[0]],
    ["nothing changed in src/app.ts", "#ff5f6d"], "the bottom line, in red");
  assert.deepEqual([textOf(withId(rt, `rift-rd:${nOf(APP)}:loading`)), op(withId(rt, `rift-rd:${nOf(APP)}:loading`), "text_color")?.[0]],
    [["Rift couldn't read it: the line at the bottom says why"], "#ff5f6d"], "and the diff's own row");
  assert.equal(tip(withId(rt, "rift-foot")),
    "nothing changed in src/app.ts \u00b7 rift scan lists the files that did \u00b7 Click: the whole thing");
  host.overlays = [];
  withId(rt, "rift-foot").handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {} }, cx);
  assert.equal(host.overlays.length, 0, "a press alone opens nothing (the click does)");
  withId(rt, "rift-foot").handlers.on_click({ click_count: 1, modifiers: {} }, cx);
  const errProps = host.overlays.at(-1)?.props;
  assert.deepEqual([errProps?.role, errProps?.code, errProps?.message], ["rift-error", "no_such_file", "nothing changed in src/app.ts"]);
  {
    // The window: what it is, in words, and Copy puts all of it on the clipboard.
    const ev = view({ ...errProps, overlay: "oE" });
    const et = R(ev, { ...errProps, overlay: "oE" });
    const said = textOf(et);
    assert(said.includes("Rift couldn't do that") && said.includes("nothing changed in src/app.ts")
      && said.includes("rift scan lists the files that did") && said.includes("no_such_file"), said.join("|"));
    host.clipboard = null;
    tap(et, "rift-error-copy");
    assert.equal(host.clipboard, "rift: nothing changed in src/app.ts\ncode: no_such_file\n"
      + "help: rift scan lists the files that did\nin: /repo/api", "Copy: the whole thing, ready to paste to an agent");
    assert.equal(textOf(R(ev, { ...errProps, overlay: "oE" })).includes("Copied"), true, "and it says so");
    // y copies it too, as the button does.
    host.clipboard = null;
    withId(R(ev, { ...errProps, overlay: "oE" }), "ram-rift-error").handlers.on_key_down({ key: "y", keystroke: "y", key_char: "y", modifiers: {} }, cx);
    assert.equal(host.clipboard, "rift: nothing changed in src/app.ts\ncode: no_such_file\n"
      + "help: rift scan lists the files that did\nin: /repo/api", "y: the whole thing, as Copy does");
    host.closed = [];
    R(ev, { ...errProps, overlay: "oE" });
    ev.riftError.key({ key: "escape" }, cx);
    assert.deepEqual(host.closed, ["oE"], "Esc closes it");
  }
  rv.kbTake();
  RIFT.diffFails = null;
  rv.rift.error = null;
  rv.rift.closeAll(cx);
  // The program missing on a machine is said once, with how to get it.
  RIFT.installed = new Set([]);
  rv.rift.bins = {}; rv.rift.missing = new Set();
  rv.rift.load(cx); await settle(); rt = RV();
  assert.equal(textOf(withId(rt, "rift-foot"))[0], "rift isn't installed on this machine");
  assert(tip(withId(rt, "rift-foot")).includes("cargo install --git https://github.com/officialparacite/rift"), "and says how to get it");
  assert(host.riftCalls.some(c => c.command === "/home/tester/.cargo/bin/rift"), "after looking where cargo puts it, too");
  RIFT.installed = new Set(["", "remote"]);
  rv.rift.bins = {}; rv.rift.missing = new Set(); rv.rift.error = null;
  rv.rift.load(cx); await settle();
  // A long tree only draws the rows that fit, and keeps the keyboard's row on
  // screen; the wheel scrolls it.
  {
    RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"],
      files: Array.from({ length: 80 }, (_, i) => ({ path: `src/f${String(i).padStart(2, "0")}.ts`, old_path: null,
        status: "M", add: 1, del: 1, binary: false, untracked: false, conflict: false, staged: false, todo: true, changed: 2, reviewed: 0 })) };
    rv.rift.load(cx); await settle(); rt = RV();
    const shown = rowIds(rt).length;
    assert(shown > 5 && shown < 80, `${shown} rows drawn of 82`);
    assert(withId(rt, "rift-scrollbar"), "with a scrollbar to say there's more");
    withId(rt, "rift-list").handlers.on_scroll_wheel({ delta: { x: 0, y: -200 }, delta_lines: { x: 0, y: -8 } }, cx);
    rt = RV();
    assert(rv.rift.top > 0 && !withId(rt, "rift-rs:s0"), "the wheel scrolls it");
    kd("g"); kd("g");
    assert.equal(rv.rift.top, 0, "g g comes back to the top");
    kd("G");
    assert(rv.rift.top > 0, "G scrolls to the last row");
    assert.equal(cursor(), rowIds(RV()).at(-1), "which is on screen");
  }
  // ---- Sending code out, and bringing changes back in ----------------------------
  // The program's second half: a folder in /tmp, the files written into it,
  // what a change would do (patch) and making it (apply).
  host.riftWrites = [];
  const writes = () => host.riftWrites;
  const applies = () => host.riftCalls.filter(c => c.args[0] === "apply");
  const onRow = id => { const i = rv.rift.rows.findIndex(r => r.id === id); assert(i >= 0, `no row ${id.replace(/\u0000/g, " ")}`); rv.rift.moveTo(i, cx); RV(); };
  // Its diff open (a click on an open file's row would close it).
  const openApp = async () => { if (!rv.rift.opened.has(APP)) press(`rift-${APP}`); await until(() => rv.rift.opened.get(APP)?.diff, "the diff"); RV(); };
  // Back to the three files of the fixture (the last part made 80), and to
  // one file's diff with two of its lines marked.
  RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"], files: apiFiles, add: 14, del: 43 };
  rv.rift.closeAll(cx);
  rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
  rv.rift.top = 0; rv.rift.at = 0;
  RV();
  await openApp(); rt = RV();
  rv.rift.marks = new Set([LID(APP, 0, 1), LID(APP, 0, 2)]);
  await settle(); rt = RV(); await settle();
  // y copies the code of what's marked; the c keys the rest. The marks are
  // a removed line and the added one after it: what's sent is the code as
  // the file has it (the removed line isn't in it any more, so no answer
  // could replace it), numbered as the file is.
  host.clipboard = null;
  kd("y");
  assert.equal(host.clipboard, "  let x = 2;", "y: the marked lines' own text, as the file has it");
  assert.equal(textOf(withId(RV(), "rift-foot"))[0], "Copied the code");
  kd("c"); kd("j");
  const sent = JSON.parse(host.clipboard);
  assert.deepEqual(sent, { rift: 1, places: [{ file: "src/app.ts", lines: [2, 2], code: "  let x = 2;", reviewed: false,
    replace_with: null, note: null }] }, "c j: the JSON (no kind), whether it's reviewed, with room for an answer");
  kd("c"); kd("c");
  assert.equal(host.clipboard, "/repo/api/src/app.ts", "c c: the file's path, as in Files");
  kd("c"); kd("f");
  assert.equal(host.clipboard, "app.ts", "c f: its name");
  kd("c"); kd("d");
  assert.equal(host.clipboard, "/repo/api/src", "c d: its folder");
  kd("c"); kd("m");
  assert.equal(host.clipboard, rv.rift.out.path, "c m: the path of the file the JSON is in");
  assert.match(host.clipboard, /^\/tmp\/rift-out\/rift-[0-9a-f]{8}\.json$/, host.clipboard);
  kd("c"); kd("y");
  assert.equal(host.clipboard, rv.rift.out.codePath, "c y: the path of the file the code is in");
  // Those files are written as the picks change, named after what's in them.
  {
    const msg = writes().find(w => w.path === rv.rift.out.path);
    const code = writes().find(w => w.path === rv.rift.out.codePath);
    assert.deepEqual(JSON.parse(msg.text), sent, "the message's file holds the message");
    assert.equal(code.text, "  let x = 2;\n", "the code's file holds just the code");
    assert.match(code.path, /\/rift-[0-9a-f]{8}\.ts$/, "named after what's in it, with the file's own extension");
    const before = writes().length;
    RV(); await settle(); RV();
    assert.equal(writes().length, before, "the same pick isn't written again");
  }
  // ---- 12. A marked row drags that file; with \u21e7 held first, the one holding the code ----
  {
    const row = withId(RV(), `rift-${LID(APP, 0, 1)}`);
    assert.deepEqual(op(row, "drag_paths"), [[rv.rift.out.path], { on: null }], "the marked line drags the message's file");
    assert(!op(withId(RV(), `rift-${LID(APP, 0, 0)}`), "drag_paths"), "a line that isn't picked drags nothing");
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ modifiers: { shift: true }, pressed_button: null }, cx);
    assert.equal(rv.rift.shift, true, "\u21e7 is watched on every pointer move");
    {
      // \u21e7 pressed or let go redraws, so the rows carry the right file before a drag starts.
      const notifyWas = cx.notify; let redraws = 0;
      cx.notify = function () { redraws++; return notifyWas.call(this); };
      withId(RV(), "ram-rift").handlers.on_window_mouse_move({ modifiers: { shift: false }, pressed_button: null }, cx);
      cx.notify = notifyWas;
      assert.deepEqual([rv.rift.shift, redraws], [false, 1], "\u21e7 let go: one redraw");
      withId(RV(), "ram-rift").handlers.on_window_mouse_move({ modifiers: { shift: true }, pressed_button: null }, cx);
    }
    assert.deepEqual(op(withId(RV(), `rift-${LID(APP, 0, 1)}`), "drag_paths"), [[rv.rift.out.codePath], { on: null }],
      "with \u21e7: the file holding just the code");
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ modifiers: { alt: true }, pressed_button: null }, cx);
    assert.deepEqual([rv.rift.shift, op(withId(RV(), `rift-${LID(APP, 0, 1)}`), "drag_paths")?.[0]], [false, [rv.rift.out.path]],
      "\u2325 means nothing now (OmniWM moves the window with it)");
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ modifiers: {}, pressed_button: null }, cx);
  }
  // ---- 10. The JSON: one place per run of lines that follow on, per file --------------
  {
    rv.rift.marks = new Set([LID(APP, 0, 0), LID(APP, 0, 3), LID(APP, 0, 4)]); RV();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard), { rift: 1, places: [
      { file: "src/app.ts", lines: [1, 1], code: "const one = 1;", reviewed: false, replace_with: null, note: null },
      { file: "src/app.ts", lines: [3, 4], code: "  // added\n}", reviewed: false, replace_with: null, note: null }] },
      "two runs of lines: two places (a run with no change in it isn't reviewed either)");
    // Reviewed: the run has changed lines, and every one of them is reviewed.
    RIFT.diff.hunks[0].lines[2].reviewed = true; RIFT.diff.hunks[0].lines[3].reviewed = true;
    rv.rift.loadEntry(rv.rift.opened.get(APP), cx);
    await until(() => rv.rift.opened.get(APP)?.diff?.hunks?.[0]?.lines?.[2]?.reviewed === true, "read again");
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(APP, 0, 3), LID(APP, 0, 4)]); RV();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard).places.map(p => [p.lines, p.reviewed]), [[[2, 4], true]], "every changed line reviewed: reviewed");
    rv.rift.marks = new Set([LID(APP, 0, 1), LID(APP, 0, 2)]); RV();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard).places.map(p => [p.lines, p.reviewed]), [[[2, 2], true]],
      "the removed line isn't in the file: the place is the added one's, which is reviewed");
    rv.rift.marks = new Set([LID(APP, 0, 1)]); RV();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard).places.map(p => [p.lines, p.code, p.reviewed]), [[[2, 2], "  let x = 1;", false]],
      "a removed line alone: its old number, its text; not reviewed");
    unreview();
    rv.rift.loadEntry(rv.rift.opened.get(APP), cx);
    await until(() => rv.rift.opened.get(APP)?.diff?.hunks?.[0]?.lines?.[2]?.reviewed === false, "read again");
    // Lines of several files: places from each, in the list's order.
    RIFT.hunks["notes.md"] = [{ header: "@@ -0,0 +1,2 @@", section: "", old_start: 0, old_lines: 0, new_start: 1, new_lines: 2,
      lines: [{ kind: "+", old: null, new: 1, text: "# notes", cut: false, reviewed: false, parts: [part("# notes")] },
        { kind: "+", old: null, new: 2, text: "- one", cut: false, reviewed: false, parts: [part("- one")] }] }];
    press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff, "notes' diff"); RV();
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(NOTES, 0, 0)]); RV();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard), { rift: 1, places: [
      { file: "notes.md", lines: [1, 1], code: "# notes", reviewed: false, replace_with: null, note: null },
      { file: "src/app.ts", lines: [2, 2], code: "  let x = 2;", reviewed: false, replace_with: null, note: null }] },
      "lines from two files: each file's places");
    // y takes the same lines' code: each file's on lines of its own, in the list's order.
    kd("y");
    assert.equal(host.clipboard, "# notes\n  let x = 2;", "y: lines from two files, each file's code on its own line");
    // Picked files: one change, as a diff of them all.
    rv.rift.marks = new Set([NOTES, APP]); RV(); await settle(); RV(); await settle();
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard), { rift: 1, from: "you", root: "/repo/api", base: "abc1234",
      diff: "--- a/notes.md\n+++ b/notes.md\n@@ -1 +1 @@\n-old\n+new\n"
        + "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,3 +1,4 @@ run\n const one = 1;\n-  let x = 1;\n+  let x = 2;\n+  // added\n }\n" },
      "files: their change, as one diff, from you (no kind, no space, no note)");
    // A marked file's row drags the file holding their change; a file that isn't marked drags nothing.
    assert.deepEqual(op(withId(RV(), `rift-${APP}`), "drag_paths"), [[rv.rift.out.path], { on: null }], "a marked file drags the message's file");
    assert.equal(op(withId(RV(), `rift-${OLD}`), "drag_paths"), undefined, "a file that isn't marked drags nothing");
    press(`rift-${NOTES}`);
    RIFT.hunks = {};
    rv.rift.marks = new Set(); RV();
  }
  {
    // A scan (a change git saw) forgets each file's diff, so the next c j
    // reads it again: the change as it is now, not as it was.
    rv.rift.closeAll(cx);
    rv.rift.marks = new Set([APP]); RV(); await settle(); RV(); await settle();
    assert(rv.rift.patchOf(rv.rift.rows.find(r => r.id === APP))?.includes("let x = 2;"), "(its diff read for the pick)");
    RIFT.appPatch = "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,1 +1,1 @@\n-const one = 1;\n+const one = 2;\n";
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read again");
    await untilR(() => rv.rift.patchOf(rv.rift.rows.find(r => r.id === APP)) === RIFT.appPatch, "the file's diff read again after the scan");
    kd("c"); kd("j");
    assert.equal(JSON.parse(host.clipboard).diff, RIFT.appPatch, "c j after a change: the change as it is now");
    RIFT.appPatch = null; rv.rift.marks = new Set(); RV();
  }
  // p pastes code onto a line: it waits there until Enter, and J K move it.
  host.clipboard = "  const added = true;\n  done();";
  // Onto the first line of the diff (nothing marked, so the cursor alone
  // says where).
  await openApp();
  kd("g"); kd("g");
  while (cursor() !== `rift-${LID(APP, 0, 0)}` && rv.rift.at < rv.rift.rows.length - 1) kd("j");
  assert.equal(cursor(), `rift-${LID(APP, 0, 0)}`, "on the diff's first line");
  kd("p");
  rt = RV();
  assert.equal(rv.rift.pending?.mode, "below", "pasted below the line the keyboard is on");
  assert.deepEqual(rv.rift.pending.lines, ["const added = true;", "done();"],
    "the chat's own left margin comes off, so it lines up where it lands");
  assert.deepEqual([rv.rift.pending.key, rv.rift.pending.path, rv.rift.pending.root, rv.rift.pending.machine, rv.rift.pending.at,
    rv.rift.pending.anchor, rv.rift.pending.lost], [APP, "src/app.ts", "/repo/api", null, 1, "const one = 1;", false]);
  assert(withId(rt, "rift-rk:head") && withId(rt, "rift-rk:0:0") && withId(rt, "rift-rk:0:1"), "it shows where it would go");
  assert.deepEqual(textOf(withId(rt, "rift-rk:head")).slice(0, 2), ["WAITING", "2 lines to put below line 1"]);
  assert.equal(textOf(withId(rt, "rift-foot"))[0], "2 lines waiting \u00b7 Enter keeps them");
  assert.equal(host.shared.get("ram.rift.bar").keys[0][1], "keep it", "the window's bar says so too");
  {
    // It sits under the line it will follow, and J moves it a line down.
    const ids2 = rowIds(RV());
    assert.equal(ids2[ids2.indexOf(`rift-${LID(APP, 0, 0)}`) + 1], "rift-rk:head", "right under that line");
    kd("J");
    assert.equal(rv.rift.pending.at, 2);
    const after = rowIds(RV());
    assert.equal(after[after.indexOf(`rift-${LID(APP, 0, 2)}`) + 1], "rift-rk:head", "J: a line down");
    kd("K");
    assert.equal(rv.rift.pending.at, 1, "K: back up");
  }
  // Esc drops it and nothing was touched.
  host.riftCalls = [];
  kd("escape");
  assert.deepEqual([rv.rift.pending, applies()], [null, []], "Esc: dropped, nothing run");
  // Enter keeps it: the program is asked to make the change, and what it
  // kept is the undo.
  kd("p");
  kd("enter"); await settle();
  {
    const put = writes().find(w => w.path.includes("rift-put-"));
    const msg = JSON.parse(put.text);
    assert.equal(msg.places[0].file, "src/app.ts");
    assert.equal(msg.places[0].replace_with, "const one = 1;\nconst added = true;\ndone();\n",
      "the line it lands after, then the pasted code, at that line's own indent");
    assert.deepEqual(applies().at(-1).args.filter(a => a !== "--json"),
      ["apply", "--root", "/repo/api", "--message", put.path]);
    assert.equal(rv.rift.pending, null, "it's in, so nothing is waiting");
    assert.deepEqual(rv.rift.undos.at(-1), { kind: "apply", what: "2 lines in src/app.ts",
      parts: [{ root: "/repo/api", machine: null, undo: "/tmp/rift-undo/undo-1.diff" }] }, "and Rift remembers how to put it back");
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "Put those 2 lines in");
  }
  // Pasted beside an indented line, the code takes that indent (the chat's
  // own margin came off, so without this it would sit at the left edge).
  host.riftWrites = [];
  host.clipboard = "const added = true;";
  await until(() => !rv.rift.loading && rv.rift.opened.get(APP)?.diff && !rv.rift.opened.get(APP).loading, "read again");
  while (cursor() !== `rift-${LID(APP, 0, 2)}` && rv.rift.at < rv.rift.rows.length - 1) kd("j");
  kd("p");
  kd("enter"); await settle();
  {
    const put = writes().filter(w => w.path.includes("rift-put-")).at(-1);
    assert.equal(JSON.parse(put.text).places[0].replace_with, "  let x = 2;\n  const added = true;\n",
      "two spaces, as the line it follows has");
  }
  kd("u"); await settle();
  // u puts it back, through the same patch applied backwards.
  host.riftCalls = [];
  kd("u"); await settle();
  assert.deepEqual(applies().at(-1).args.filter(a => a !== "--json"),
    ["apply", "--root", "/repo/api", "--patch", "/tmp/rift-undo/undo-1.diff", "--reverse"], "u: backwards");
  assert.deepEqual(rv.rift.undos, [], "and there's nothing left to undo");
  kd("u");
  assert.equal(textOf(withId(RV(), "rift-foot"))[0], "Nothing of Rift's to undo");
  // \u2318Z is u: the last change Rift made, put back.
  {
    const clipWas = host.clipboard, noteWas = rv.rift.note;
    host.clipboard = "x();"; kd("p"); kd("enter");
    await until(() => !rv.rift.pending && !rv.rift.busy && rv.rift.undos.length === 1, "kept");
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    host.riftCalls = [];
    kd("z", "z", { platform: true });
    assert.deepEqual([host.stopped, rv.rift.busy], [true, true], "\u2318Z: Rift's key, and the undo runs");
    await until(() => !rv.rift.busy && !rv.rift.undos.length, "put back");
    assert.deepEqual(applies().map(c => c.args.filter(a => a !== "--json")),
      [["apply", "--root", "/repo/api", "--patch", "/tmp/rift-undo/undo-1.diff", "--reverse"]], "\u2318Z: the change's patch backwards, as u");
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    host.clipboard = clipWas; rv.rift.note = noteWas;
  }
  // A diff pasted anywhere is a whole change: its files come with tick boxes,
  // Space leaves one out, and Enter applies the rest.
  host.riftCalls = []; host.riftWrites = [];
  host.clipboard = PATCHED.patch;
  kd("p"); await settle();
  rt = RV();
  {
    const kept = writes().find(w => w.path.endsWith(".diff"));
    assert.equal(kept.text, PATCHED.patch, "the diff goes to a file of its own first");
    assert.deepEqual(host.riftCalls.at(-1).args.filter(a => a !== "--json"),
      ["patch", "--root", "/repo/api", "--patch", kept.path], "and the program says what it would change");
    assert.equal(rowIds(rt)[0], "rift-rx:head", "the waiting change comes first in the list");
    assert.equal(rv.rift.row()?.id, "rx:head", "and the cursor goes to it (it was on a line of app.ts)");
    assert(!rowIds(rt).some(id => /^rift-rx:note:\d+$/.test(id)), "a change with nothing said about it: no note row");
    assert.deepEqual(textOf(withId(rt, "rift-rx:head")).slice(0, 2), ["WAITING", "2 files in herdr"],
      "with several repositories on the list, it says which one the change is for");
    assert.deepEqual(textOf(withId(rt, "rift-keep")), ["\u2713 keep"], "a \u2713 to keep it");
    assert.deepEqual(textOf(withId(rt, "rift-drop")), ["\u2715 drop"], "and a \u2715 to drop it");
    assert(withId(rt, "rift-rx:src/app.ts") && withId(rt, "rift-rx:notes.md"), "a row per file");
    assert.deepEqual(textOf(withId(rt, "rift-rx:src/app.ts")), ["\u2713", "src/app.ts", "+1", "\u22121"], "ticked to start with");
    assert(withId(rt, "rift-rxl:src/app.ts:0:1"), "and its diff under it");
    // A click on a file's row leaves it out; its diff goes with it. The
    // press alone does nothing (it acts on the click, as every row does).
    down("rift-rx:notes.md");
    assert(rv.rift.change.ticked.has("notes.md"), "a press alone: still in");
    withId(RV(), "rift-rx:notes.md").handlers.on_click({ ...EV }, cx);
    rt = RV();
    assert.equal(textOf(withId(rt, "rift-rx:notes.md"))[0], "", "unticked: the box is empty");
    assert(!withId(rt, "rift-rxl:notes.md:0:1"), "and its lines aren't shown");
    assert.equal(textOf(withId(rt, "rift-foot"))[0], "1 file ticked \u00b7 Enter keeps them");
    {
      // Every file left out: Enter keeps nothing, and says how to tick one.
      press("rift-rx:src/app.ts");
      assert.equal(rv.rift.change.ticked.size, 0, "(nothing ticked)");
      host.riftCalls = []; rv.rift.note = null;
      kd("enter"); await settle();
      assert.deepEqual([applies(), rv.rift.note?.text, Boolean(rv.rift.change)], [[], "Nothing ticked: Space ticks a file", true],
        "nothing ticked: Enter applies nothing, says so, and the change still waits");
      // (Back as it was: app.ts ticked, the cursor on notes.md.)
      press("rift-rx:src/app.ts"); onRow("rx:notes.md");
      assert.deepEqual([...rv.rift.change.ticked], ["src/app.ts"]);
    }
    host.riftCalls = [];
    kd("enter"); await settle();
    assert.deepEqual(applies().at(-1).args.filter(a => a !== "--json"),
      ["apply", "--root", "/repo/api", "--patch", kept.path, "--only", "src/app.ts"], "only the ticked one");
    assert.equal(rv.rift.change, null);
    assert.equal(rv.rift.undos.at(-1).what, "src/app.ts");
    assert.equal(rv.rift.note?.text, "Changed src/app.ts", "and it says what it changed");
  }
  // A rift message pasted does the same, and the program checks it.
  host.riftCalls = []; host.riftWrites = [];
  host.clipboard = JSON.stringify({ rift: 1, from: "Kiro", root: "/repo/api", diff: PATCHED.patch });
  kd("p"); await settle();
  {
    const kept = writes().find(w => w.path.includes("rift-in-") && w.path.endsWith(".json"));
    assert.deepEqual(host.riftCalls.at(-1).args.filter(a => a !== "--json"),
      ["patch", "--root", "/repo/api", "--message", kept.path], "a message goes in as a message");
    assert.equal(rv.rift.change.files.length, 2);
    kd("escape");
  }
  // A path on the clipboard (what a drag types) is read as the file it names.
  host.riftCalls = [];
  host.clipboard = "/tmp/rift-out/rift-12345678.json";
  kd("p"); await settle();
  assert.deepEqual(host.riftCalls.at(-1).args.filter(a => a !== "--json"),
    ["patch", "--root", "/repo/api", "--message", "/tmp/rift-out/rift-12345678.json"], "the file a drag named");
  {
    // A .patch file's path is a change too, as a .diff's is (the cursor is on a line: not code to put there).
    kd("escape");
    host.riftCalls = [];
    host.clipboard = "/Users/x/fix.patch";
    kd("p"); await settle();
    assert.deepEqual([host.riftCalls.find(c => c.args[0] === "patch")?.args.filter(a => a !== "--json"), Boolean(rv.rift.change), rv.rift.pending],
      [["patch", "--root", "/repo/api", "--patch", "/Users/x/fix.patch"], true, null], "a .patch file's path: the change it holds, waiting");
    // (It waits, for the Esc below.)
    host.clipboard = "/tmp/rift-out/rift-12345678.json";
  }
  kd("escape");
  // What the program refuses is said, and nothing waits.
  RIFT.patchOut = { rift: 1, kind: "error", code: "bad_message", message: "this message has no places and no diff",
    help: "places for code, a diff for a change", at: null };
  host.clipboard = '{"rift":1}';
  kd("p"); await settle();
  assert.deepEqual([rv.rift.change, textOf(withId(RV(), "rift-foot"))[0]], [null, "this message has no places and no diff"]);
  {
    // A change that touches no file here is said, and nothing waits.
    const refused = RIFT.patchOut, errWas = rv.rift.error;
    RIFT.patchOut = { ...PATCHED, files: [] }; rv.rift.error = null; rv.rift.note = null;
    host.clipboard = PATCHED.patch;
    kd("p"); await settle();
    assert.deepEqual([rv.rift.change, rv.rift.note?.text, textOf(withId(RV(), "rift-foot"))[0]],
      [null, "That change touches no file here", "That change touches no file here"], "a change with no file in it: said, nothing waits");
    RIFT.patchOut = refused; rv.rift.error = errWas; host.clipboard = '{"rift":1}';
  }
  RIFT.patchOut = null;
  rv.rift.error = null;
  // A change that wouldn't fit says so before you keep it.
  RIFT.patchOut = { ...PATCHED, lands: false, why: { rift: 1, kind: "error", code: "apply_failed",
    message: "those lines changed since", help: "read the file again", at: "/repo/api" } };
  host.clipboard = PATCHED.patch;
  kd("p"); await settle();
  rt = RV();
  assert.equal(textOf(withId(rt, "rift-rx:head"))[0], "WON'T FIT", "the waiting change says so");
  assert.equal(textOf(withId(rt, "rift-foot"))[0], "those lines changed since");
  {
    // Its menu: Keep it is off (dim), so the menu opens on Drop it, j and k
    // pass over Keep it, and a click on it does nothing.
    const overlaysWas = host.overlays;
    host.overlays = [];
    rv.rift.menu(cx);
    const wp = host.overlays.at(-1).props;
    assert.deepEqual([wp.waiting, wp.bad], [true, true]);
    assert.deepEqual(RM.riftMenuItems(wp).map(x => [x.id, Boolean(x.off)]), [["keep", true], ["drop", false], ["undo", false]],
      "a change that won't fit: Keep it is off");
    const wv = view({ ...wp, overlay: "oWF" }), WT = () => R(wv, { ...wp, overlay: "oWF" });
    let wt = WT();
    assert.deepEqual([wv.riftMenu.at, op(withId(wt, "rift-mi-0"), "text_color")?.[0], op(withId(wt, "rift-mi-1"), "bg")?.[0],
      host.shared.get("ram.menu.hint")], [1, host.colors.dim, host.colors.selected, { text: "Drop it: nothing changes", key: "Esc" }],
      "it opens on Drop it: the first item that's on is the lit one");
    withId(wt, "ram-rift-menu").handlers.on_key_down({ key: "k", keystroke: "k", key_char: "k", modifiers: {} }, cx);
    wt = WT();
    assert.deepEqual([wv.riftMenu.at, op(withId(wt, "rift-mi-2"), "bg")?.[0]], [2, host.colors.selected],
      "k from Drop it: past Keep it, round to Undo");
    withId(wt, "ram-rift-menu").handlers.on_key_down({ key: "j", keystroke: "j", key_char: "j", modifiers: {} }, cx);
    assert.equal(wv.riftMenu.at, 1, "j from Undo: round past Keep it, to Drop it");
    const doWas = host.shared.get("ram.rift.do"), closedWas = host.closed;
    host.closed = [];
    tap(WT(), "rift-mi-0");
    assert.deepEqual([host.shared.get("ram.rift.do"), host.closed], [doWas, []], "a click on Keep it, dim: nothing, and the menu stays open");
    wt = WT();
    assert.deepEqual([wv.riftMenu.at, host.shared.get("ram.menu.hint")], [1, { text: "Drop it: nothing changes", key: "Esc" }],
      "and Drop it stays the lit one: a dim item's words never reach the bar");
    host.closed = closedWas; host.overlays = overlaysWas;
    host.props = { ...wp, overlay: "oWF" }; await wv.close();
    rv.kbTake(); RV();
  }
  {
    // Esc drops it, and the red line about it goes with it.
    kd("escape");
    assert.deepEqual([rv.rift.change, rv.rift.error], [null, null], "Esc: the change and the line saying it won't fit both go");
    // Its ✕ does the same with a click, which is no key: nothing else
    // would take that line off.
    kd("p"); await settle();
    assert(rv.rift.change && rv.rift.error?.code === "apply_failed", "(waiting, and saying it won't fit)");
    tap(RV(), "rift-drop");
    assert.deepEqual([rv.rift.change, rv.rift.error, textOf(withId(RV(), "rift-foot"))[0] === "those lines changed since"],
      [null, null, false], "\u2715: the change and the line saying it won't fit both go");
    // (It waits again, for the Esc below.)
    kd("p"); await settle();
    assert(rv.rift.change && rv.rift.error?.code === "apply_failed", "(waiting again)");
  }
  kd("escape");
  RIFT.patchOut = null;
  rv.rift.error = null;
  // What isn't a change at all is read for file:line places first (an
  // agent's reply names them); with none, it is said, not guessed at.
  host.clipboard = "just some words";
  rv.rift.closeAll(cx); RV();
  // Where the cursor is decides whose folders: api's space here.
  onRow("rs:s0");
  host.riftCalls = [];
  kd("p"); await settle();
  {
    const call = host.riftCalls.find(c => c.args[0] === "places");
    const args = call.args.filter(a => a !== "--json");
    const text = args[args.indexOf("--text") + 1];
    assert(args.includes("/repo/api") && /^\/tmp\/rift-out\/rift-text-[0-9a-f]{8}\.txt$/.test(text), JSON.stringify(args));
    assert(!args.includes("/srv/ops"), "a folder that can't be read isn't asked about");
    assert.equal(writes().find(w => w.path === text)?.text, "just some words", "the text, written to Rift's folder in /tmp");
  }
  assert.equal(textOf(withId(RV(), "rift-foot"))[0],
    "That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere");
  // On web's row, web's folder, not api's.
  onRow("rs:s1");
  host.riftCalls = [];
  kd("p"); await settle();
  {
    const args = host.riftCalls.find(c => c.args[0] === "places").args;
    assert(args.includes("/repo/web") && !args.includes("/repo/api"), JSON.stringify(args));
  }
  onRow("rs:s0");
  // A space whose only folder can't be read isn't asked for places.
  spaces[2].folder = "/srv/ops";
  host.shared.set("ram.rift.links", { s0: ["s1", "s2"] });
  await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "rs:s2"), "the ops space");
  onRow("rs:s2");
  assert.equal(rv.rift.row()?.id, "rs:s2");
  host.riftCalls = [];
  host.clipboard = "just some words";
  kd("p"); await settle(); await settle();
  assert(!host.riftCalls.some(c => c.args[0] === "places"), "a space whose only folder can't be read isn't asked");
  assert.equal(textOf(withId(RV(), "rift-foot"))[0], "That isn't a change: paste code on a file's lines, or a diff anywhere");
  spaces[2].folder = "";
  host.shared.set("ram.rift.links", { s0: ["s1"] });
  await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === "rs:s2"), "back to two spaces");
  rv.rift.moveTo(0, cx);
  host.clipboard = "";
  kd("p");
  assert.equal(textOf(withId(RV(), "rift-foot"))[0], "Nothing on the clipboard");
  {
    // Nothing picked (the cursor on a space's row, nothing marked): y and c j say what to pick, and copy nothing.
    const noteWas = rv.rift.note;
    host.clipboard = "kept"; rv.rift.marks = new Set();
    for (const keys of [["y"], ["c", "j"]]) {
      rv.rift.note = null;
      for (const k of keys) kd(k);
      assert.deepEqual([rv.rift.note?.text, host.clipboard], ["Mark a line or put the cursor on a file first", "kept"],
        `${keys.join(" ")} with nothing picked: said, nothing copied`);
    }
    host.clipboard = ""; rv.rift.note = noteWas;
  }

  // ---- Places: a reply's file:line places, and a review's notes ----------------
  {
    RIFT.placesOut = { rift: 1, kind: "places", error: null, places: [
      { root: "/repo/api", top: "/repo/api", file: "src/app.ts", lines: [2, 3], note: "these two could be one" },
      { root: "/repo/api", top: "/repo/api", file: "README.md", lines: [1, 1], note: null }] };
    host.clipboard = "- src/app.ts:2-3 these two could be one\n- README.md:1";
    host.riftCalls = [];
    kd("p"); await settle(); rt = RV(); await settle(); rt = RV();
    assert.deepEqual(textOf(withId(rt, "rift-rq:head")), ["PLACES", "2 places in that text", "\u2715"]);
    const shows = () => host.riftCalls.filter(c => c.args[0] === "show").map(c => c.args.filter(a => a !== "--json"));
    assert.deepEqual(shows().at(-1), ["show", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "2-3", "--context", "6"],
      "the first place opens, as the file is now, with lines around it");
    assert.equal(rv.rift.opened.get("rq:0")?.kind, "spot", "a place's lines: an entry of their own (rq:<i>)");
    assert.equal(host.shared.get("ram.rift.open"), null, "a place's lines aren't an open file: the main stick lights none");
    // Its own lines are marked and the keyboard is on the first, so y, c j
    // and a drag take them straight away.
    assert.deepEqual([...rv.rift.marks].sort(), [LID("rq:0", 0, 1), LID("rq:0", 0, 2)]);
    assert.equal(rv.rift.row()?.id, LID("rq:0", 0, 1));
    ids = rowIds(rt);
    assert.equal(ids[ids.indexOf("rift-rq:0") + 1], `rift-rh:${nOf("rq:0")}:0`, "its lines right under its row");
    assert.equal(ids[ids.indexOf(`rift-${LID("rq:0", 0, 2)}`) + 1], "rift-rqn:0:0", "and its note under its last line, as a review's");
    assert.deepEqual(textOf(withId(rt, "rift-rqn:0:0")), ["these two could be one"]);
    assert.deepEqual(textOf(withId(rt, `rift-rh:${nOf("rq:0")}:0`)), ["lines 1\u20134 of 4", "as the file is now"]);
    assert(!flatten(rt).some(n => idOf(n)?.startsWith("rift-rp:")), "a file as it is is never side by side");
    {
      // Side by side on: a place's lines still come one under the other.
      rv.size = { width: 600, height: 600 }; host.shared.set("ram.rift.split", true);
      const st = RV();
      assert(!flatten(st).some(n => idOf(n)?.startsWith("rift-rp:")) && withId(st, `rift-${LID("rq:0", 0, 1)}`),
        "side by side turned on: a place's lines are never pairs");
      host.shared.set("ram.rift.split", false); rv.size = { width: 390, height: 600 }; RV();
    }
    // Its lines read again (a git change): they don't mark themselves again, and the cursor stays.
    rv.rift.marks = new Set(); rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === "rq:head"), cx);
    rv.rift.loadDiffs(cx); await until(() => !rv.rift.opened.get("rq:0")?.loading, "read again"); RV();
    assert.deepEqual([rv.rift.marks.size, rv.rift.row()?.id], [0, "rq:head"], "a place read again keeps your marks and the cursor as they are");
    rv.rift.marks = new Set([LID("rq:0", 0, 1), LID("rq:0", 0, 2)]); rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === LID("rq:0", 0, 1)), cx);
    host.clipboard = null;
    kd("y");
    assert.equal(host.clipboard, "  let x = 2;\n  // added", "y: those lines' code");
    kd("c"); kd("j");
    assert.deepEqual(JSON.parse(host.clipboard).places, [{ file: "src/app.ts", lines: [2, 3],
      code: "  let x = 2;\n  // added", reviewed: false, replace_with: null, note: null }], "c j: the JSON, ready to go back to the agent");
    // h closes the place's lines and goes back to its row; the second place
    // opens with Enter on its row.
    kd("h"); rt = RV();
    assert.deepEqual([rv.rift.opened.has("rq:0"), rv.rift.row()?.id], [false, "rq:0"]);
    kd("j"); kd("enter"); await settle(); rt = RV();
    assert.deepEqual(shows().at(-1).slice(0, 7), ["show", "--root", "/repo/api", "--path", "README.md", "--lines", "1-1"]);
    assert.deepEqual([...rv.rift.marks], [LID("rq:1", 0, 0)]);
    // c c on a place's row copies its file's path.
    kd("h"); kd("c"); kd("c");
    assert.equal(host.clipboard, "/repo/api/README.md");
    // The menu on a place's row offers to show it, and to put them away.
    host.overlays = [];
    rightOn("rift-rq:1");
    {
      const mp = host.overlays.at(-1).props;
      assert.deepEqual([mp.spot, mp.places], [true, true]);
      const mt = R(view({ ...mp, overlay: "oP" }), { ...mp, overlay: "oP" });
      assert.deepEqual(menuItems(mt), ["Show its lines", "Copy the file's path", "Copy its folder's path", "Copy its name",
        "Put the places away", "Compare: todo", "Spaces shown here\u2026", "Undo the last thing Rift did"]);
      assert.deepEqual(RM.riftMenuItems(mp).map(x => x.id), ["place", "path", "dir", "name", "noplaces", "base", "links", "undo"], "by id");
    }
    rv.kbTake();   // (the menu took the keyboard; ^b h gives it back)
    // Esc: the marks, then the list (its open lines go with it).
    kd("enter"); await settle();
    kd("escape");
    assert.deepEqual([rv.rift.marks.size, Boolean(rv.rift.spots), rv.rift.opened.has("rq:1")], [0, true, true], "one Esc at a time");
    {
      // With nothing else to say, the bottom line counts the places and says Enter shows one.
      const noteWas = rv.rift.note;
      rv.rift.note = null;
      const t3 = RV();
      assert.deepEqual([textOf(withId(t3, "rift-foot"))[0], op(withId(t3, "rift-said"), "text_color")?.[0], tip(withId(t3, "rift-foot"))],
        ["2 places \u00b7 Enter shows one", "#6fe3d3", "2 places \u00b7 Enter shows one \u00b7 Esc puts the list away"],
        "the places' bottom line: how many, and Enter shows one");
      rv.rift.note = noteWas;
    }
    kd("escape"); rt = RV();
    assert.deepEqual([rv.rift.spots, [...rv.rift.opened.keys()].filter(k => k.startsWith("rq:"))], [null, []], "the list goes, its lines too");
    assert(!rowIds(rt).some(id => id.startsWith("rift-rq")), "the list is gone");
    RIFT.placesOut = null;
  }
  {
    // A message that only points (an agent's review: notes, no code) opens
    // its places, each where its code is now.
    RIFT.patchOut = { rift: 1, kind: "patch", root: "/repo/api", top: "/repo/api", from: null, note: null, base: null,
      files: [], patch: "", lands: false, why: null, error: null, notes: [], places: [
        { file: "src/app.ts", lines: [9, 9], at: [2, 2], state: "moved", note: "name it", answered: false },
        { file: "src/app.ts", lines: [3, 3], at: null, state: "changed", note: "this went", answered: false },
        { file: "src/app.ts", lines: [1, 1], at: null, state: "twice", note: null, answered: false },
        { file: "gone.ts", lines: [1, 1], at: null, state: "missing", note: null, answered: false }] };
    host.clipboard = JSON.stringify({ rift: 1, places: [] });
    host.riftCalls = [];
    onRow("rs:s0");
    kd("p"); await settle(); rt = RV(); await settle(); rt = RV();
    assert.deepEqual(textOf(withId(rt, "rift-rq:head")), ["PLACES", "4 places in the message", "\u2715"]);
    assert(textOf(withId(rt, "rift-rq:0")).includes("moved from line 9"), "where it was");
    assert(textOf(withId(rt, "rift-rq:0")).includes(":2"), "and where it is");
    assert(textOf(withId(rt, "rift-rq:1")).includes("changed"));
    assert(textOf(withId(rt, "rift-rq:2")).includes("in it twice"));
    assert(textOf(withId(rt, "rift-rq:3")).includes("no such file"));
    assert.deepEqual(host.riftCalls.filter(c => c.args[0] === "show").at(-1).args.slice(5, 7), ["--lines", "2-2"],
      "a moved place opens where it is now");
    // A changed one opens at the lines the message named, and says so first.
    // A press on its row alone opens nothing: the click does.
    down("rift-rq:1");
    assert(!rv.rift.opened.has("rq:1"), "a press alone: nothing opens");
    withId(RV(), "rift-rq:1").handlers.on_click({ ...EV }, cx); await settle(); rt = RV();
    const ids2 = rowIds(rt);
    const under = ids2.slice(ids2.indexOf("rift-rq:1") + 1);
    const warn = under.filter(id => id.startsWith("rift-rqw:1:"));
    assert.deepEqual(under.slice(0, warn.length + 1), [...warn, "rift-rqn:1:0"], "the warning, then the note, then the lines");
    assert.equal(warn.map(id => textOf(withId(rt, id))[0]).join(" "),
      "The code here changed since the message was made: these are the lines it named");
    assert(rv.rift.opened.has("rq:0") && rv.rift.opened.has("rq:1"), "two places open at once");
    // A missing one doesn't open.
    press("rift-rq:3"); rt = RV();
    assert.equal(textOf(withId(rt, "rift-foot"))[0], "gone.ts isn't in api");
    kd("escape"); kd("escape");
    assert.equal(rv.rift.spots, null);
    RIFT.patchOut = null;
  }
  {
    // The first place that is there opens, not one that isn't; its row
    // clicked again hides its lines, and once more shows them.
    RIFT.patchOut = { rift: 1, kind: "patch", root: "/repo/api", top: "/repo/api", from: null, note: null, base: null,
      files: [], patch: "", lands: false, why: null, error: null, notes: [], places: [
        { file: "gone.ts", lines: [1, 1], at: null, state: "missing", note: null, answered: false },
        { file: "src/app.ts", lines: [2, 2], at: [2, 2], state: "here", note: "two", answered: false }] };
    host.clipboard = JSON.stringify({ rift: 1, places: [] });
    rv.rift.closeAll(cx); rv.rift.note = null; onRow("rs:s0");
    kd("p"); await until(() => rv.rift.spots && rv.rift.opened.get("rq:1")?.diff, "the places open");
    assert.deepEqual([rv.rift.opened.has("rq:0"), rv.rift.opened.has("rq:1"), rv.rift.row()?.id?.startsWith(`rl:${nOf("rq:1")}:`)],
      [false, true, true], "the first place that's there opens (the second): the cursor on its lines");
    RIFT.patchOut = null;
    press("rift-rq:1"); RV();
    assert.equal(rv.rift.opened.has("rq:1"), false, "a second click hides them");
    assert(!rowIds(RV()).some(id => id.startsWith("rift-rqn:1:")), "its note too");
    press("rift-rq:1"); await until(() => rv.rift.opened.get("rq:1")?.diff, "shown again");
    assert(withId(RV(), `rift-rh:${nOf("rq:1")}:0`), "once more shows them");
    kd("escape"); kd("escape");
    assert.equal(rv.rift.spots, null);
  }
  {
    // A change's own words: who it's from and what it's for at the top, a
    // remark under the file it's about, and one about a file it doesn't
    // touch at the top too.
    RIFT.patchOut = { ...PATCHED, from: "Kiro", note: "make it louder", base: null, places: [], notes: [
      { file: "src/app.ts", lines: [1, 1], note: "this one", state: "here" },
      { file: "other.md", lines: [4, 4], note: "and a remark elsewhere", state: "here" }] };
    host.clipboard = PATCHED.patch;
    // (The cursor on web's row: the change is against web.)
    onRow("rs:s1");
    kd("p"); await settle(); rt = RV();
    assert.deepEqual(textOf(withId(rt, "rift-rx:head")).slice(0, 2), ["WAITING", "2 files from Kiro in web"]);
    const ids2 = rowIds(rt);
    assert.deepEqual(ids2.slice(0, 5), ["rift-rx:head", "rift-rx:note:0", "rift-rxo:1:0", "rift-rx:src/app.ts", "rift-rxn:src/app.ts:0:0"]);
    assert.deepEqual(textOf(withId(rt, "rift-rx:note:0")), ["make it louder"]);
    assert.deepEqual(textOf(withId(rt, "rift-rxo:1:0")), ["other.md line 4: and a remark elsewhere"]);
    assert.deepEqual(textOf(withId(rt, "rift-rxn:src/app.ts:0:0")), ["line 1: this one"]);
    // A long note wraps to the column instead of being cut.
    rv.rift.change.note = "word ".repeat(60).trim();
    rt = RV();
    assert(rowIds(rt).filter(id => id.startsWith("rift-rx:note:")).length >= 3, "several rows");
    assert.equal(rowIds(rt).filter(id => id.startsWith("rift-rx:note:")).map(id => textOf(withId(rt, id))[0]).join(" "),
      rv.rift.change.note, "and nothing lost");
    kd("escape");
    RIFT.patchOut = null;
  }
  {
    // One change of a file left out: each change has its own tick box.
    const first = PATCHED.files[0];
    const TWO = { ...PATCHED, places: [], notes: [], files: [{ ...first, hunks: [first.hunks[0],
      { ...first.hunks[0], header: "@@ -9,1 +9,1 @@", old_start: 9, new_start: 9 }] }, PATCHED.files[1]] };
    RIFT.patchOut = TWO;
    host.clipboard = PATCHED.patch;
    kd("p"); await until(() => rv.rift.change, "the change waits"); rt = RV();
    down("rift-rxh:src/app.ts:1");
    assert.equal(rv.rift.hunkOn("src/app.ts", 1), true, "a press alone: still in");
    withId(RV(), "rift-rxh:src/app.ts:1").handlers.on_click({ ...EV }, cx); rt = RV();
    assert.deepEqual([rv.rift.hunkOn("src/app.ts", 0), rv.rift.hunkOn("src/app.ts", 1)], [true, false]);
    assert(!rowIds(rt).some(id => id.startsWith("rift-rxl:src/app.ts:1:")), "its lines leave the preview");
    assert(rowIds(rt).some(id => id.startsWith("rift-rxl:src/app.ts:0:")), "the other's stay");
    kd("enter"); await until(() => !rv.rift.change && !rv.rift.busy, "kept");
    assert.deepEqual(applies().at(-1).args.filter(a => a !== "--json").slice(5), ["--only", "src/app.ts@1", "--only", "notes.md"],
      "the change by its number, the other file whole");
    // The last change of a file taken out takes the file out; ticking the
    // file back in brings it back whole. Space does what a click does.
    kd("p"); await until(() => rv.rift.change, "the change waits again"); rt = RV();
    press("rift-rxh:src/app.ts:0"); press("rift-rxh:src/app.ts:1");
    assert.equal(rv.rift.change.ticked.has("src/app.ts"), false);
    press("rift-rx:src/app.ts");
    assert.deepEqual([rv.rift.hunkOn("src/app.ts", 0), rv.rift.hunkOn("src/app.ts", 1)], [true, true]);
    RV();
    onRow("rxh:src/app.ts:1");
    assert.equal(rv.rift.row()?.id, "rxh:src/app.ts:1");
    kd("space");
    assert.equal(rv.rift.hunkOn("src/app.ts", 1), false);
    kd("escape");
    RIFT.patchOut = null;
  }
  // Files from Finder: a diff or a message goes in as a change; anything
  // else is said.
  {
    onRow("rs:s0");
    host.riftCalls = [];
    withId(RV(), "ram-rift").handlers.on_drop({ paths: ["/Users/x/Downloads/fix.diff"] }, cx);
    await until(() => rv.rift.change, "it waits, as a pasted diff does");
    assert.deepEqual(host.riftCalls.find(c => c.args[0] === "patch")?.args.filter(a => a !== "--json"),
      ["patch", "--root", "/repo/api", "--patch", "/Users/x/Downloads/fix.diff"]);
    kd("escape");
    assert.equal(rv.rift.change, null);
    rv.rift.note = null;
    withId(RV(), "ram-rift").handlers.on_drop({ paths: ["/Users/x/a.png"] }, cx);
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "Drop a .diff, a .patch or a Rift .json here");
    // A drop asks for the keyboard, so Enter keeps what it brought, here.
    rv.kb = null; host.keyboard = null; host.calls = [];
    withId(RV(), "ram-rift").handlers.on_drop({ paths: ["/Users/x/Downloads/fix.diff"] }, cx);
    await until(() => rv.rift.change, "it waits");
    assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "left" } }], "a drop from Finder asks for the keyboard");
    await take2("focus");
    assert(rv.kbOn(), "and Herdr hands it over");
    kd("escape");
    assert.equal(rv.rift.change, null);
    rv.rift.note = null;
  }
  {
    // ---- 9. What Rift compares: diff (not committed), todo (not reviewed), show (a commit) ----
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; RV();
    const sourceOf = () => scans().at(-1).args.filter(a => a !== "--json");
    await openApp();
    host.riftCalls = [];
    kd("b"); await untilR(() => !rv.rift.loading && scans().length, "read again");
    assert.deepEqual(sourceOf(), ["scan", "--source", "todo", "--root", "/repo/api", "--root", "/repo/web"], "b: todo, what isn't reviewed yet");
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "todo", back: 0 });
    assert.deepEqual([rv.rift.opened.size, rv.rift.note?.text], [0, "todo: what's left to review: what isn't staged"],
      "the diffs close, and it says what it shows");
    let t3 = RV();
    assert.deepEqual([textOf(withId(t3, "rift-base"))[0], op(withId(t3, "rift-base"), "border_color")?.[0], op(withId(t3, "rift-base"), "text_color")?.[0]],
      ["todo", "#6fe3d3", "#6fe3d3"], "the button says todo, lit cyan (anything but diff is)");
    assert.equal(tip(withId(t3, "rift-base")), "todo: what's left to review: what isn't staged \u00b7 Click: show (a commit's own change)  b");
    // A file opened in todo: what of it isn't staged.
    host.riftCalls = [];
    await openApp();
    assert.deepEqual(diffs().at(-1).args.filter(a => a !== "--json"), ["diff", "--root", "/repo/api", "--path", "src/app.ts", "--source", "todo"]);
    host.riftCalls = [];
    kd("b"); await untilR(() => !rv.rift.loading && scans().length, "read again");
    assert.deepEqual(sourceOf(), ["scan", "--source", "show", "--rev", "HEAD", "--root", "/repo/api", "--root", "/repo/web"],
      "b again: show, the last commit's own change");
    assert.deepEqual([host.shared.get("ram.rift.source"), rv.rift.note?.text],
      [{ kind: "show", back: 0 }, "show: the last commit's own change \u00b7 H older, L newer"]);
    t3 = RV();
    assert.equal(textOf(withId(t3, "rift-base"))[0], "show");
    // ---- 2. A commit says which it is, on a row of its own -------------------------
    assert.deepEqual(textOf(withId(t3, "rift-rk:s0:/repo/api")), ["1a2b3c4 the subject of HEAD \u00b7 Ada"], "short id, subject, author");
    ids = rowIds(t3);
    assert.equal(ids[ids.indexOf("rift-rs:s0") + 1], "rift-rk:s0:/repo/api", "right under its space");
    assert(ids.includes("rift-rk:s1:/repo/web"), "web's commit has its row too");
    // In show nothing is reviewed: no words about it.
    assert(!tip(withId(t3, `rift-${APP}`)).includes("reviewed"), tip(withId(t3, `rift-${APP}`)));
    host.riftCalls = [];
    kd("H"); await untilR(() => !rv.rift.loading && scans().length, "read again");
    assert.deepEqual(sourceOf().slice(0, 5), ["scan", "--source", "show", "--rev", "HEAD~1"], "H: one older");
    assert.deepEqual([textOf(withId(RV(), "rift-base"))[0], host.shared.get("ram.rift.source")], ["show~1", { kind: "show", back: 1 }]);
    host.riftCalls = [];
    kd("H"); await untilR(() => !rv.rift.loading && scans().length, "read again");
    assert.deepEqual([sourceOf().slice(3, 5), textOf(withId(RV(), "rift-base"))[0]], [["--rev", "HEAD~2"], "show~2"], "two back: show~2");
    assert.equal(tip(withId(RV(), "rift-base")),
      "show~2: the commit 2 before the last: its own change (H older, L newer) \u00b7 Click: diff (everything not committed yet)  b");
    // The diff of a file opened there is that commit's.
    host.riftCalls = [];
    await openApp();
    assert.deepEqual(diffs().at(-1).args.filter(a => a !== "--json").slice(-4), ["--source", "show", "--rev", "HEAD~2"]);
    kd("L"); await untilR(() => !rv.rift.loading, "read again");
    kd("L"); await untilR(() => !rv.rift.loading, "read again");
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "show", back: 0 });
    kd("L");
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "That's the last commit: there is none newer");
    // m and d are for what isn't committed yet, not for a commit.
    onRow(rv.rift.rows.find(r => r.kind === "file").id);
    rv.rift.note = null; kd("m");
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "A commit is already made: m reviews what isn't committed yet");
    rv.rift.note = null; kd("d");
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "A commit can't be thrown away here: that's for git (lazygit, ^b g)");
    // A click on the button goes round too: back to diff.
    host.riftCalls = [];
    tap(RV(), "rift-base"); await untilR(() => !rv.rift.loading && scans().length, "read again");
    assert.deepEqual(sourceOf(), ["scan", "--root", "/repo/api", "--root", "/repo/web"], "diff has no --source");
    assert.deepEqual([textOf(withId(RV(), "rift-base"))[0], op(withId(RV(), "rift-base"), "border_color")?.[0], host.shared.get("ram.rift.source")],
      ["diff", host.colors.input, { kind: "diff", back: 0 }]);
    // H and L are show's; elsewhere they say so.
    rv.rift.note = null; kd("H");
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "H and L step through commits: b shows them (show)");
    kd("b"); await untilR(() => !rv.rift.loading, "read again");
    rv.rift.note = null; kd("L");
    assert.equal(rv.rift.note?.text, "H and L step through commits: b shows them (show)", "in todo too");
    kd("b"); await untilR(() => !rv.rift.loading, "read again");
    kd("b"); await untilR(() => !rv.rift.loading, "read again");
    assert.equal(rv.rift.source().kind, "diff");
  }
  {
    // b takes the marks with it: another view has other files and lines.
    await openApp(); rv.rift.marks = new Set([NOTES, LID(APP, 0, 2)]); RV();
    kd("b"); await untilR(() => !rv.rift.loading, "todo");
    assert.deepEqual([rv.rift.marks.size, rv.rift.opened.size], [0, 0], "b: the marks and the diffs go");
    kd("b"); await untilR(() => !rv.rift.loading, "show");
    kd("b"); await untilR(() => !rv.rift.loading, "diff");
  }
  {
    // ---- 6. m: reviewed is staged (the program stages; u unstages) ----------------
    unreview();
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.error = null;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
    const stages = () => runs("stage");
    const settled = what => untilR(() => !rv.rift.busy && !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), what);
    // A file: staged whole; m again takes the review back.
    onRow(APP); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--json"]], "m on a file: staged whole");
    assert.deepEqual(rv.rift.undos.at(-1), { kind: "review", what: "reviewing src/app.ts",
      parts: [{ root: "/repo/api", machine: null, undo: "/tmp/rift-undo/stage-1.json" }] }, "the undo the program kept, for u");
    assert.equal(rv.rift.note?.text, "Reviewed src/app.ts");
    assert(scans().length > 0, "the list is read again");
    // ---- 7. Reviewed colours: a file all reviewed has a green \u2713 ----------------------------
    let t3 = RV();
    assert.deepEqual([textOf(withId(t3, `rift-seen-${APP}`)), op(withId(t3, `rift-seen-${APP}`), "text_color")?.[0]], [["\u2713"], "#7dff9b"],
      "all of it reviewed: a green \u2713");
    assert.deepEqual(textOf(withId(t3, `rift-${APP}`)), ["\u25b8", "M", "src/", "app.ts", "\u2713", "+12", "\u22123"],
      "the row: \u25b8, its letter, folder and name, the review mark, +added \u2212removed");
    assert.equal(op(flatten(withId(t3, `rift-${APP}`)).find(n => n.kids.includes("app.ts")), "text_color")?.[0], host.colors.dim, "its name dims");
    assert.equal(tip(withId(t3, `rift-${APP}`)),
      "src/app.ts: +12 \u22123, reviewed \u00b7 Click: its diff \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu");
    host.riftCalls = [];
    kd("m"); await until(() => stages().length, "unstaged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--unstage", "--json"]], "m again: the review taken back");
    assert.deepEqual([rv.rift.note?.text, rv.rift.undos.at(-1).what], ["Took the review back: src/app.ts", "the review of src/app.ts"]);
    assert(!withId(RV(), `rift-seen-${APP}`) && !withId(RV(), `rift-pct-${APP}`), "none of it reviewed: no mark");
    // Lines: the change (hunk) the cursor's line is in.
    await openApp();
    onRow(LID(APP, 0, 2)); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2,+2:3", "--json"]],
      "m on a line: the change it's in, its changed lines (removed first, runs as A:B)");
    assert.equal(rv.rift.note?.text, "Reviewed 3 lines of src/app.ts");
    assert(diffs().some(c => c.args.includes("src/app.ts")), "and the open diff is read again");
    // Reviewed lines: darker, their text dimmed; the change's header a \u2713; the file a percentage.
    onRow(APP); t3 = RV();
    {
      const plus = withId(t3, `rift-${LID(APP, 0, 2)}`), minusRow = withId(t3, `rift-${LID(APP, 0, 1)}`);
      assert.deepEqual([op(plus, "bg")?.[0], op(minusRow, "bg")?.[0]], ["#0a1c11", "#210c10"], "a reviewed line's darker wash");
      const textBox = row => flatten(row).find(n => op(n, "opacity"));
      assert.deepEqual([op(textBox(plus), "opacity")?.[0], op(textBox(minusRow), "opacity")?.[0]], [0.62, 0.62], "its text dimmed");
      const signOf = (row, s) => op(flatten(row).find(n => n.kids.includes(s)), "text_color")?.[0];
      assert.deepEqual([signOf(plus, "+"), signOf(minusRow, "-")], ["#7dff9b80", "#ff5f6d80"], "its sign half bright");
      const wordOf = row => flatten(row).filter(n => op(n, "bg") && n !== row).map(n => op(n, "bg")[0]);
      assert.deepEqual([wordOf(plus), wordOf(minusRow)], [["#15442a"], ["#531720"]], "the changed words' wash, darker too");
      assert(tip(plus).startsWith("added line 2, reviewed \u00b7"), tip(plus));
      assert.deepEqual(textOf(withId(t3, `rift-rh:${nOf(APP)}:0`)), ["@@ 1,4", "run", "\u2713"], "the change all reviewed: \u2713 on its header");
      assert.equal(op(flatten(withId(t3, `rift-rh:${nOf(APP)}:0`)).find(n => n.kids.includes("\u2713")), "text_color")?.[0], "#7dff9b");
      assert.equal(tip(withId(t3, `rift-rh:${nOf(APP)}:0`)),
        "Change 1: lines 1\u20134, reviewed \u00b7 m reviews it, d throws away what isn't reviewed");
      assert.deepEqual([textOf(withId(t3, `rift-pct-${APP}`)), op(withId(t3, `rift-pct-${APP}`), "text_color")?.[0]], [["20%"], "#7dff9bb0"],
        "3 of its 15 changed lines: 20%");
      assert.deepEqual(textOf(withId(t3, `rift-${APP}`)), ["\u25be", "M", "src/", "app.ts", "20%", "+12", "\u22123"], "the percentage where the \u2713 goes");
      assert(tip(withId(t3, `rift-${APP}`)).includes(", 20% reviewed (3 of 15 lines)"), tip(withId(t3, `rift-${APP}`)));
      // The cursor (or a mark) lights a reviewed line as any other.
      onRow(LID(APP, 0, 2));
      assert.equal(op(withId(RV(), `rift-${LID(APP, 0, 2)}`), "bg")?.[0], host.colors.selected, "the cursor's light, not the wash");
    }
    // On the change's header: the same lines; all reviewed, so m takes them back.
    onRow(`rh:${nOf(APP)}:0`); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "unstaged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2,+2:3", "--unstage", "--json"]],
      "every one reviewed: unstaged, all of them");
    assert.equal(rv.rift.note?.text, "Took the review back: 3 lines of src/app.ts");
    assert.deepEqual(op(withId(RV(), `rift-${LID(APP, 0, 1)}`), "bg"), ["#3a1016"], "not reviewed: the usual wash again");
    // Marked lines: those only, and the marks go.
    rv.rift.marks = new Set([LID(APP, 0, 2)]); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "+2", "--json"]]);
    assert.equal(rv.rift.marks.size, 0, "the marks go");
    // Some reviewed, some not: the ones not reviewed yet are staged.
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(APP, 0, 3)]); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "+3", "--json"]]);
    assert.equal(rv.rift.note?.text, "Reviewed 1 line of src/app.ts");
    assert.deepEqual(textOf(withId(RV(), `rift-pct-${APP}`)), ["13%"], "2 of 15: 13%");
    {
      // Partly reviewed is never 0% or 100%: 1 to 99.
      const f = apiFile("src/app.ts"), was = { changed: f.changed, reviewed: f.reviewed };
      const counted = (c, r) => untilR(() => !rv.rift.loading && rv.rift.rows.find(x => x.id === APP)?.f.changed === c
        && rv.rift.rows.find(x => x.id === APP)?.f.reviewed === r, "read");
      Object.assign(f, { changed: 300, reviewed: 1 });
      rv.rift.load(cx); await counted(300, 1);
      assert.deepEqual(textOf(withId(RV(), `rift-pct-${APP}`)), ["1%"], "1 of 300: 1%, not 0%");
      Object.assign(f, { reviewed: 299 });
      rv.rift.load(cx); await counted(300, 299);
      assert.deepEqual([textOf(withId(RV(), `rift-pct-${APP}`)), Boolean(withId(RV(), `rift-seen-${APP}`))], [["99%"], false], "299 of 300: 99%, not 100%");
      assert(tip(withId(RV(), `rift-${APP}`)).includes(", 99% reviewed (299 of 300 lines)"), tip(withId(RV(), `rift-${APP}`)));
      Object.assign(f, was);
      rv.rift.load(cx); await counted(was.changed, was.reviewed);
    }
    // In todo the lines are numbered from what's staged: the program is told.
    kd("b"); await untilR(() => !rv.rift.loading, "todo");
    await openApp();
    rv.rift.marks = new Set([LID(APP, 0, 1)]); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2", "--source", "todo", "--json"]]);
    kd("b"); await untilR(() => !rv.rift.loading, "show");
    kd("b"); await untilR(() => !rv.rift.loading, "diff");
    // A space's row: every changed file of it, in one run per repository.
    onRow("rs:s0"); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "notes.md", "--path", "old.txt", "--path", "src/app.ts", "--json"]]);
    assert.equal(rv.rift.note?.text, "Reviewed 3 files");
    assert(withId(RV(), `rift-seen-${NOTES}`) && withId(RV(), `rift-seen-${OLD}`) && withId(RV(), `rift-seen-${APP}`), "each all reviewed now");
    onRow("rs:s0"); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "unstaged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "notes.md", "--path", "old.txt", "--path", "src/app.ts",
      "--unstage", "--json"]], "all of them reviewed: the review of each taken back");
    assert.equal(rv.rift.note?.text, "Took the review back: 3 files");
    // In visual mode, m stages the lines marked so far, and the mode goes with the marks.
    await openApp();
    onRow(LID(APP, 0, 2)); kd("v"); kd("j"); host.riftCalls = [];
    assert.equal(host.shared.get("ram.rift.bar")?.badge, "VISUAL");
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual([stages(), rv.rift.visual, rv.rift.marks.size, host.shared.get("ram.rift.bar")?.badge],
      [[["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "+2:3", "--json"]], null, 0, "RIFT"],
      "m in visual mode: the lines marked so far; the marks and the mode go");
    unreview(); rv.rift.closeAll(cx);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
    // Marked lines in two files: a run for each file, with its own lines;
    // every open diff is read again.
    RIFT.hunks["notes.md"] = [{ header: "@@ -0,0 +1,2 @@", section: "", old_start: 0, old_lines: 0, new_start: 1, new_lines: 2,
      lines: [{ kind: "+", old: null, new: 1, text: "# notes", cut: false, reviewed: false, parts: [part("# notes")] },
        { kind: "+", old: null, new: 2, text: "- one", cut: false, reviewed: false, parts: [part("- one")] }] }];
    await openApp();
    press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff?.hunks?.length, "notes' diff"); RV();
    onRow("rs:s0");
    rv.rift.marks = new Set([LID(NOTES, 0, 1), LID(APP, 0, 3)]); host.riftCalls = [];
    kd("m"); await until(() => stages().length === 2, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "notes.md", "--lines", "+2", "--json"],
      ["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "+3", "--json"]], "lines in two files: one run per file, each its own lines");
    assert.deepEqual([rv.rift.note?.text, rv.rift.marks.size], ["Reviewed 2 lines", 0]);
    assert.deepEqual([rv.rift.undos.at(-1).kind, rv.rift.undos.at(-1).what, rv.rift.undos.at(-1).parts.map(u => [u.root, u.undo])],
      ["review", "reviewing 2 lines", [["/repo/api", `/tmp/rift-undo/stage-${RIFT.stages - 1}.json`],
        ["/repo/api", `/tmp/rift-undo/stage-${RIFT.stages}.json`]]], "one undo, with a part for each run");
    assert.deepEqual(diffs().map(c => argOf(c.args, "--path")).sort(), ["notes.md", "src/app.ts"], "both open diffs read again");
    rv.rift.closeAll(cx); RIFT.hunks = {};
    unreview();
    // Marked files, one of them all reviewed: only the other is staged.
    stageIn("/repo/api", "src/app.ts", null, false);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === APP)?.f.todo === false, "read");
    onRow("rs:s0");
    rv.rift.marks = new Set([NOTES, APP]); host.riftCalls = [];
    kd("m"); await until(() => stages().length, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "notes.md", "--json"]], "only the file with something left to review");
    assert.equal(rv.rift.note?.text, "Reviewed notes.md");
    unreview();
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === APP)?.f.todo === true, "read");
    // Marked files in two repositories: one run each.
    const WEBF = "rf:s1\u0000/repo/web\u0000index.html";
    RIFT.scans["/repo/web"].files = [{ path: "index.html", old_path: null, status: "M", add: 1, del: 1, binary: false, untracked: false,
      conflict: false, staged: false, todo: true, changed: 2, reviewed: 0 }];
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === WEBF), "web's file");
    rv.rift.marks = new Set([NOTES, WEBF]); host.riftCalls = [];
    kd("m"); await until(() => stages().length === 2, "staged"); await settled("read again");
    assert.deepEqual(stages(), [["stage", "--root", "/repo/api", "--path", "notes.md", "--json"],
      ["stage", "--root", "/repo/web", "--path", "index.html", "--json"]], "marked files: one run per repository");
    assert.deepEqual([rv.rift.note?.text, rv.rift.marks.size], ["Reviewed 2 files", 0]);
    // u: the last review put back, by the program.
    host.riftCalls = [];
    const undosWere = rv.rift.undos.length, lastOne = rv.rift.undos.at(-1), [apiPart, webPart] = lastOne.parts;
    assert.deepEqual([lastOne.kind, lastOne.what, apiPart.root, webPart.root], ["review", "reviewing 2 files", "/repo/api", "/repo/web"],
      "one review in two repositories: one undo, a part for each");
    kd("u"); await until(() => runs("undo").length === 2 && !rv.rift.busy, "put back"); await settled("read again");
    assert.deepEqual(runs("undo"), [["undo", "--root", "/repo/web", "--undo", webPart.undo, "--json"],
      ["undo", "--root", "/repo/api", "--undo", apiPart.undo, "--json"]], "u puts both back, the last done first");
    assert.match(webPart.undo, /^\/tmp\/rift-undo\/stage-\d+\.json$/);
    assert.deepEqual([rv.rift.note?.text, rv.rift.undos.length], ["Put back reviewing 2 files", undosWere - 1]);
    // What moved on since can't be undone: the program refuses, and it's said.
    RIFT.undoFails = { rift: 1, kind: "error", code: "changed", message: "src/app.ts changed since: it can't go back",
      help: "the file or what's staged moved on", at: "/repo/api" };
    host.riftCalls = [];
    kd("u"); await until(() => runs("undo").length && !rv.rift.busy, "refused");
    assert.deepEqual([textOf(withId(RV(), "rift-foot"))[0], rv.rift.undos.length], ["src/app.ts changed since: it can't go back", undosWere - 1],
      "said, and the undo is kept");
    RIFT.undoFails = null; rv.rift.error = null;
    {
      // With a diff open, the refusal still stays while that diff is read again.
      await openApp();
      rv.rift.undos.push({ kind: "review", what: "reviewing notes.md", parts: [{ root: "/repo/api", machine: null, undo: "/tmp/u-notes.json" }] });
      RIFT.undoFails = { rift: 1, kind: "error", code: "changed", message: "notes.md moved on since", help: "it can't go back", at: "/repo/api" };
      host.riftCalls = []; rv.rift.error = null;
      kd("u"); await until(() => runs("undo").length && !rv.rift.busy, "refused");
      await untilR(() => diffs().length && [...rv.rift.opened.values()].every(e => !e.loading), "read again");
      assert.deepEqual([rv.rift.error?.code, textOf(withId(RV(), "rift-foot"))[0]], ["changed", "notes.md moved on since"],
        "the refusal stays while the open diff is read again");
      RIFT.undoFails = null; rv.rift.error = null; rv.rift.undos.pop();
      rv.rift.closeAll(cx);
    }
    {
      // One undo in two repositories, the first part refused: the part that
      // went back is gone from it, the refused one stays for the next u.
      const n0 = rv.rift.undos.length;
      rv.rift.undos.push({ kind: "review", what: "reviewing 2 files", parts: [{ root: "/repo/api", machine: null, undo: "/tmp/u-api.json" },
        { root: "/repo/web", machine: null, undo: "/tmp/u-web.json" }] });
      RIFT.undoFails = { rift: 1, kind: "error", code: "changed", message: "notes.md was staged or unstaged since",
        help: "Rift won't undo over that", at: "/repo/api", only: "/repo/api" };
      host.riftCalls = [];
      kd("u"); await until(() => runs("undo").length === 2 && !rv.rift.busy, "tried both");
      assert.deepEqual(runs("undo").map(a => a[2]), ["/repo/web", "/repo/api"], "the last part first, then the one before");
      assert.deepEqual([rv.rift.undos.length, rv.rift.undos.at(-1).parts.map(x => x.root), textOf(withId(RV(), "rift-foot"))[0]],
        [n0 + 1, ["/repo/api"], "notes.md was staged or unstaged since"], "web's went back; api's refused part stays, and why is said");
      RIFT.undoFails = null; rv.rift.error = null; host.riftCalls = [];
      kd("u"); await until(() => runs("undo").length === 1 && !rv.rift.busy, "the rest");
      assert.deepEqual([runs("undo")[0][2], rv.rift.undos.length, rv.rift.note?.text], ["/repo/api", n0, "Put back reviewing 2 files"],
        "the next u puts the rest back, and only then is it done");
    }
    {
      // A review the program refuses is said, and stays said while the open
      // diffs are read again (a diff read again clears that line otherwise).
      await openApp();
      RIFT.stageFails = { rift: 1, kind: "error", code: "conflict", message: "src/app.ts is in a merge conflict",
        help: "git settles that first", at: "/repo/api" };
      onRow(APP); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.error = null; host.riftCalls = [];
      const undosWere = rv.rift.undos.length;
      kd("m"); await until(() => stages().length && !rv.rift.busy, "refused"); await settled("read again");
      assert(diffs().length >= 1, "the open diff was read again");
      assert.deepEqual([rv.rift.error?.code, textOf(withId(RV(), "rift-foot"))[0], rv.rift.note, rv.rift.undos.length],
        ["conflict", "src/app.ts is in a merge conflict", null, undosWere], "the refusal stays; nothing says it was reviewed; nothing to undo");
      RIFT.stageFails = null; rv.rift.error = null;
      rv.rift.closeAll(cx);
    }
    // Nothing to review there, a merge conflict: said, nothing staged.
    RIFT.scans["/repo/web"].files = [];
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === WEBF), "web's file gone");
    onRow("rs:s1"); rv.rift.note = null; host.riftCalls = [];
    kd("m");
    assert.equal(rv.rift.note?.text, "m reviews: put the cursor on a file, a line or a change");
    apiFile("src/app.ts").conflict = true;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
    onRow(APP); rv.rift.note = null;
    kd("m");
    assert.equal(rv.rift.note?.text, "src/app.ts is in a merge conflict: git settles that (lazygit, ^b g)");
    rv.rift.note = null; host.overlays = [];
    kd("d");
    assert.deepEqual([rv.rift.note?.text, host.overlays.length], ["src/app.ts is in a merge conflict: git settles that (lazygit, ^b g)", 0]);
    assert.deepEqual(stages(), [], "nothing staged");
    apiFile("src/app.ts").conflict = false;
    // The lines' spec, as the program reads it: removed first, then added, runs as A:B.
    assert.equal(RM.specOf([{ kind: "+", new: 5 }, { kind: "+", new: 3 }, { kind: "-", old: 9 }, { kind: "+", new: 4 }, { kind: "-", old: 2 },
      { kind: "-", old: 3 }, { kind: " ", old: 7, new: 7 }, { kind: "+", new: 4 }]), "-2:3,-9,+3:5");
    unreview();
    rv.rift.closeAll(cx);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
  }
  {
    // A binary file: \u2713 once it's all staged (it has no lines to count).
    apiFiles.push({ path: "logo.png", old_path: null, status: "M", add: 0, del: 0, binary: true, untracked: false, conflict: false,
      staged: true, todo: false, changed: null, reviewed: null });
    const LOGO = "rf:s0\u0000/repo/api\u0000logo.png";
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === LOGO), "the image");
    assert.deepEqual(textOf(withId(RV(), `rift-seen-${LOGO}`)), ["\u2713"], "staged, nothing left: reviewed");
    assert(tip(withId(RV(), `rift-${LOGO}`)).startsWith("logo.png: binary, reviewed"), tip(withId(RV(), `rift-${LOGO}`)));
    apiFiles.at(-1).todo = true;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !withId(RV(), `rift-seen-${LOGO}`), "read");
    assert(tip(withId(RV(), `rift-${LOGO}`)).startsWith("logo.png: binary, not reviewed"), "some of it isn't staged: not reviewed");
    // Its diff says it's binary.
    press(`rift-${LOGO}`); await until(() => rv.rift.opened.get(LOGO)?.diff, "its diff");
    assert.deepEqual(textOf(withId(RV(), `rift-rd:${nOf(LOGO)}:binary`)), ["A binary file: nothing to show"]);
    rv.rift.closeAll(cx);
    apiFiles.pop();
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === LOGO), "read");
  }
  {
    // ---- 18. Who made each change: a small bot and the agents' names, when agents did ----
    // RAM's git watch says what each file's change is now; Herdr says which
    // agents are working where. A change that shows up is theirs.
    // (What Rift changed, and who was working, earlier in this test is long done.)
    rv.rift.mine.clear();
    rv.rift.working.clear();
    const gkey = JSON.stringify([null, "/repo/api"]);
    const gitWas = rv.gitInfo.git[gkey];
    const agentsWas = host.agents;
    const change = by => { rv.gitInfo.git[gkey] = { ...gitWas, files: gitWas.files.map(f => f.path === "src/app.ts" ? { ...f, add: f.add + by } : f) }; };
    const API = { root: "/repo/api", repo: { top: "/repo/api" } };
    host.agents = [];
    rv.rift.tick(cx);
    assert.deepEqual(rv.rift.whoOf(API, { path: "src/app.ts" }), { names: [], at: 0 }, "what was changed before Rift watched has no name");
    assert(!withId(RV(), `rift-who-${APP}`), "and nothing shows");
    host.agents = [{ address: "kiro", space: "s0", status: "working", app: null, program: { key: "kiro", name: "Kiro", agent: true } }];
    rv.rift.tick(cx);
    change(1);
    rv.rift.tick(cx);
    const t3 = RV();
    assert.deepEqual(textOf(withId(t3, `rift-who-${APP}`)), ["mods/ram/icons/bot.svg", "Kiro"], "changed while Kiro worked there: a bot, Kiro");
    assert.deepEqual(textOf(withId(t3, `rift-${APP}`)), ["\u25b8", "M", "src/", "app.ts", "+12", "\u22123", "mods/ram/icons/bot.svg", "Kiro"],
      "last on the file's row");
    assert((await has("mods/ram/icons/bot.svg")) && (await read("mods/ram/icons/bot.svg")).includes("<svg"), "the bot's icon is there");
    assert((await has("mods/ram/icons/link.svg")) && (await read("mods/ram/icons/link.svg")).includes("<svg"), "and the link's");
    assert(tip(withId(t3, `rift-${APP}`)).includes(", changed by Kiro just now \u00b7"), tip(withId(t3, `rift-${APP}`)));
    // The time is in the hint.
    rv.rift.who.get("/repo/api\u0000src/app.ts").at = Date.now() - 5 * 60000;
    assert(tip(withId(RV(), `rift-${APP}`)).includes(", changed by Kiro 5m ago \u00b7"), "and when");
    // Staging changes git's letters, not the file: it stays Kiro's.
    rv.gitInfo.git[gkey] = { ...rv.gitInfo.git[gkey], files: rv.gitInfo.git[gkey].files.map(f => f.path === "src/app.ts" ? { ...f, xy: "M " } : f) };
    rv.rift.tick(cx);
    assert.deepEqual(textOf(withId(RV(), `rift-who-${APP}`)), ["mods/ram/icons/bot.svg", "Kiro"], "a review keeps who made it");
    // Long after Kiro stopped, a change is nobody Rift can name: nothing shows.
    host.agents = [];
    for (const m of rv.rift.working.values()) for (const k of m.keys()) m.set(k, Date.now() - 60000);
    change(2);
    rv.rift.tick(cx);
    assert(!withId(RV(), `rift-who-${APP}`), "no agent: no words (no \u201cnot an agent\u201d)");
    // A change Rift made itself is whoever it came from, for the one update
    // that follows it: you (nothing shows), or the agent a message came from.
    rv.rift.noteMine("/repo/api", ["src/app.ts"], "you");
    change(3);
    rv.rift.tick(cx);
    assert.deepEqual([rv.rift.whoOf(API, { path: "src/app.ts" }).names, Boolean(withId(RV(), `rift-who-${APP}`))], [[], false],
      "yours: nothing (no \u201cyou\u201d)");
    rv.rift.noteMine("/repo/api", ["src/app.ts"], "Codex");
    change(4);
    rv.rift.tick(cx);
    assert.deepEqual(textOf(withId(RV(), `rift-who-${APP}`)), ["mods/ram/icons/bot.svg", "Codex"], "a message's agent: its name");
    change(5);
    rv.rift.tick(cx);
    assert(!withId(RV(), `rift-who-${APP}`), "the next change is someone else's again");
    // What Rift did a while ago (more than a few seconds) doesn't claim a later change.
    rv.rift.noteMine("/repo/api", ["src/app.ts"], "Codex");
    rv.rift.mine.get("/repo/api\u0000src/app.ts").at = Date.now() - 6000;
    change(9);
    rv.rift.tick(cx);
    assert.deepEqual(rv.rift.whoOf(API, { path: "src/app.ts" }).names, [], "Rift's own change from long ago doesn't claim it");
    // An agent waiting on you counts as working here too.
    host.agents = [{ address: "claude", space: "s0", status: "blocked", app: null, program: { key: "claude", name: "Claude", agent: true } }];
    rv.rift.tick(cx);
    change(8);
    rv.rift.tick(cx);
    assert.deepEqual(rv.rift.whoOf(API, { path: "src/app.ts" }).names, ["Claude"], "an agent waiting on you counts too");
    host.agents = [];
    for (const m of rv.rift.working.values()) for (const k of m.keys()) m.set(k, Date.now() - 60000);
    // A file that isn't changed any more forgets who changed it.
    host.agents = [{ address: "kiro", space: "s0", status: "working", app: null, program: { key: "kiro", name: "Kiro", agent: true } }];
    rv.rift.tick(cx);
    change(6);
    rv.rift.tick(cx);
    assert.deepEqual(rv.rift.whoOf(API, { path: "src/app.ts" }).names, ["Kiro"]);
    rv.gitInfo.git[gkey] = { ...gitWas, files: gitWas.files.filter(f => f.path !== "src/app.ts") };
    rv.rift.tick(cx);
    assert.deepEqual(rv.rift.whoOf(API, { path: "src/app.ts" }), { names: [], at: 0 });
    // A change kept from a message is that message's agent's: Enter applies
    // it, and the update that follows it is put down to its from.
    host.agents = []; rv.rift.working.clear();
    RIFT.patchOut = { ...PATCHED, from: "Kiro", note: null, base: null, places: [], notes: [] };
    host.clipboard = JSON.stringify({ rift: 1, from: "Kiro", root: "/repo/api", diff: PATCHED.patch });
    onRow("rs:s0"); host.riftCalls = [];
    kd("p"); await until(() => rv.rift.change, "the change waits");
    assert.equal(rv.rift.change.from, "Kiro", "(from Kiro)");
    kd("enter"); await until(() => !rv.rift.change && !rv.rift.busy, "kept");
    assert(host.riftCalls.some(c => c.args[0] === "apply"), "(applied)");
    RIFT.patchOut = null;
    change(7);
    rv.rift.tick(cx);
    assert.deepEqual([rv.rift.whoOf(API, { path: "src/app.ts" }).names, textOf(withId(RV(), `rift-who-${APP}`))],
      [["Kiro"], ["mods/ram/icons/bot.svg", "Kiro"]], "a message's agent made the change it sent");
    {
      // Every space is watched, shown or not: a change made in web while Rift
      // showed only api still has its agent's name once web shows.
      const wkey = JSON.stringify([null, "/repo/web"]), webWas = rv.gitInfo.git[wkey];
      host.shared.set("ram.rift.links", {});
      await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 1, "api alone");
      host.agents = [{ address: "codex", space: "s1", status: "working", app: null, program: { key: "codex", name: "Codex", agent: true } }];
      rv.rift.tick(cx);
      rv.gitInfo.git[wkey] = { ...webWas, dirty: 1, files: [{ path: "index.html", xy: "M", add: 1, del: 0 }] };
      rv.rift.tick(cx);
      assert.deepEqual(rv.rift.whoOf({ root: "/repo/web", repo: { top: "/repo/web" } }, { path: "index.html" }).names, ["Codex"],
        "a change in a space Rift isn't showing is watched too");
      rv.gitInfo.git[wkey] = webWas; rv.rift.tick(cx);
      host.agents = []; for (const m of rv.rift.working.values()) for (const k of m.keys()) m.set(k, Date.now() - 60000);
      host.shared.set("ram.rift.links", { s0: ["s1"] });
      await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
    }
    // (Back as it was, with nobody working: its change is nobody's again.)
    rv.rift.working.clear(); host.agents = [];
    rv.gitInfo.git[gkey] = gitWas;
    rv.rift.tick(cx);
    host.agents = agentsWas;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
  }
  {
    // ---- 8. d: throw away what isn't reviewed, after asking ---------------------------
    unreview(); rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.error = null;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
    const asked = () => host.overlays.at(-1)?.props;
    const discards = () => runs("discard");
    const NOTE = "What isn't reviewed goes back to what's staged (or the last commit); reviewed lines stay."
      + " u brings it back until the computer restarts.";
    const thrown = what => untilR(() => discards().length && !rv.rift.busy && !rv.rift.loading, what);
    onRow(APP); host.overlays = []; host.riftCalls = [];
    kd("d");
    const ask = host.overlays.at(-1);
    assert.deepEqual([ask?.kind, ask?.props?.role, ask?.props?.text, ask?.props?.note, ask?.props?.items, ask?.props?.more],
      ["dialog", "rift-ask", "Throw away the change to src/app.ts?", NOTE, ["src/app.ts"], 0], "d: it asks first");
    // The dialog: its words, its two answers.
    {
      const av = view({ ...ask.props, overlay: "oA" });
      const at = R(av, { ...ask.props, overlay: "oA" });
      assert.deepEqual(textOf(withId(at, "rift-ask-yes")), ["Throw away", "y"]);
      assert.deepEqual(textOf(withId(at, "rift-ask-no")), ["Keep it", "n"]);
      assert(textOf(at).includes(NOTE) && textOf(at).includes("src/app.ts"), "what happens, and what to");
      await later();
      withId(at, "ram-rift-ask").handlers.on_key_down({ key: "n", key_char: "n" }, cx);
      assert.equal(host.shared.get("ram.rift.do").action, "no", "n keeps it");
    }
    RV(); await settle(); rv.kbTake();
    assert.deepEqual([rv.rift.asking, discards()], [null, []], "no: nothing waits, nothing was thrown away");
    {
      // Enter says yes, as y does, and the question closes.
      const doWas = host.shared.get("ram.rift.do"), closedWas = host.closed;
      const av2 = view({ ...ask.props, overlay: "oA2" }), at2 = R(av2, { ...ask.props, overlay: "oA2" });
      host.closed = [];
      withId(at2, "ram-rift-ask").handlers.on_key_down({ key: "enter", keystroke: "enter", key_char: "\n", modifiers: {} }, cx);
      assert.deepEqual([host.shared.get("ram.rift.do")?.action, host.closed], ["yes", ["oA2"]], "Enter: yes, and the question closes");
      // (Rift never sees that answer: the question it would be for was already answered.)
      host.shared.set("ram.rift.do", doWas); host.closed = closedWas;
    }
    rv.kbTake();
    // Yes: the program throws it away; u brings it back.
    kd("d"); await doIt("yes"); await thrown("thrown away"); rv.kbTake();
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "src/app.ts", "--json"]], "yes: what isn't reviewed of the file");
    assert.deepEqual(rv.rift.undos.at(-1), { kind: "review", what: "what was thrown away from src/app.ts",
      parts: [{ root: "/repo/api", machine: null, undo: "/tmp/rift-undo/discard-1.json" }] });
    assert.equal(rv.rift.note?.text, "Threw away the change to src/app.ts \u00b7 u brings it back");
    host.riftCalls = [];
    kd("u"); await until(() => runs("undo").length && !rv.rift.busy, "put back");
    assert.deepEqual(runs("undo"), [["undo", "--root", "/repo/api", "--undo", "/tmp/rift-undo/discard-1.json", "--json"]], "u: back as it was");
    assert.equal(rv.rift.note?.text, "Put back what was thrown away from src/app.ts");
    {
      // What d threw away is your change (not the agent's working here), for the update that follows.
      const gkey = JSON.stringify([null, "/repo/api"]), gitWas = rv.gitInfo.git[gkey], agentsWas = host.agents;
      host.agents = [{ address: "kiro", space: "s0", status: "working", app: null, program: { key: "kiro", name: "Kiro", agent: true } }];
      rv.rift.who.clear(); rv.rift.mine.clear();
      rv.rift.tick(cx);
      onRow(APP); host.overlays = []; host.riftCalls = [];
      kd("d"); await doIt("yes"); await thrown("thrown away"); rv.kbTake();
      rv.gitInfo.git[gkey] = { ...gitWas, files: gitWas.files.map(f => f.path === "src/app.ts" ? { ...f, add: f.add - 1 } : f) };
      rv.rift.tick(cx);
      assert.deepEqual(rv.rift.whoOf({ root: "/repo/api", repo: { top: "/repo/api" } }, { path: "src/app.ts" }).names, [],
        "the change after a throw-away is yours, not Kiro's (working here)");
      rv.gitInfo.git[gkey] = gitWas; rv.rift.tick(cx); host.agents = agentsWas;
      for (const m of rv.rift.working.values()) for (const k of m.keys()) m.set(k, Date.now() - 60000);
      await untilR(() => !rv.rift.loading, "read");
    }
    // Inside the open diff, d is the change the cursor's line is in.
    await openApp();
    onRow(LID(APP, 0, 2)); host.overlays = []; host.riftCalls = [];
    kd("d");
    assert.deepEqual([asked()?.text, asked()?.items], ["Throw away those 3 lines?", ["src/app.ts: 3 lines"]], "on a line: the change it's in");
    await doIt("yes"); await thrown("thrown away");
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2,+2:3", "--json"]]);
    assert.equal(rv.rift.note?.text, "Threw away the change to src/app.ts \u00b7 u brings it back");
    {
      // A throw-away the program refuses is said, and stays said while the
      // open diff is read again; nothing says it went, nothing to undo.
      RIFT.discardFails = { rift: 1, kind: "error", code: "conflict", message: "src/app.ts is in a merge conflict",
        help: "git settles that first", at: "/repo/api" };
      onRow(LID(APP, 0, 2)); host.overlays = []; host.riftCalls = []; rv.rift.note = null; rv.rift.error = null;
      const undosWere = rv.rift.undos.length;
      kd("d"); await doIt("yes"); await thrown("refused");
      await untilR(() => diffs().length && [...rv.rift.opened.values()].every(e => !e.loading), "read again");
      assert.deepEqual([rv.rift.error?.code, textOf(withId(RV(), "rift-foot"))[0], rv.rift.note, rv.rift.undos.length],
        ["conflict", "src/app.ts is in a merge conflict", null, undosWere], "the refusal stays");
      RIFT.discardFails = null; rv.rift.error = null; rv.kbTake();
    }
    {
      // A whole file changing while you're asked (an agent's edit, seen by a
      // scan): yes throws nothing away, since it would take the new edit too.
      onRow(OLD); host.overlays = []; host.riftCalls = []; rv.rift.note = null;
      kd("d");
      assert.equal(asked()?.text, "Throw away the change to old.txt?");
      const f = apiFile("old.txt"), was = f.add;
      f.add = was + 3;
      rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === OLD)?.f.add === was + 3, "read again");
      await doIt("yes"); RV(); await settle(); RV();
      assert.deepEqual([discards(), rv.rift.note?.text], [[], "It changed while you were asked: nothing was thrown away (d asks again)"],
        "a whole file changed meanwhile: nothing thrown away");
      f.add = was;
      rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === OLD)?.f.add === was, "as it was");
      rv.kbTake();
    }
    // A reviewed line stays: only the others go.
    stageIn("/repo/api", "src/app.ts", "+2", false);
    rv.rift.loadEntry(rv.rift.opened.get(APP), cx);
    await until(() => rv.rift.opened.get(APP)?.diff?.hunks?.[0]?.lines?.[2]?.reviewed === true, "read again");
    onRow(LID(APP, 0, 3)); host.overlays = []; host.riftCalls = [];
    kd("d");
    assert.deepEqual([asked()?.text, asked()?.items], ["Throw away those 2 lines?", ["src/app.ts: 2 lines"]], "the reviewed one isn't asked about");
    await doIt("yes"); await thrown("thrown away");
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2,+3", "--json"]]);
    rv.rift.marks = new Set([LID(APP, 0, 3)]); host.overlays = [];
    kd("d");
    assert.deepEqual([asked()?.text, asked()?.items], ["Throw away that line?", ["src/app.ts: 1 line"]], "one line: that line");
    await doIt("no"); RV(); await settle(); rv.rift.marks = new Set();
    // A file partly staged: asked about what isn't reviewed (staged files aren't refused).
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
    onRow(APP); host.overlays = [];
    kd("d");
    assert.deepEqual(asked()?.items, ["src/app.ts (what isn't reviewed)"]);
    await doIt("no"); RV(); await settle();
    // All of it reviewed: nothing to throw away, and said.
    stageIn("/repo/api", "src/app.ts", null, false);
    rv.rift.load(cx); rv.rift.loadDiffs(cx);
    await untilR(() => !rv.rift.loading && rv.rift.opened.get(APP)?.diff?.hunks?.[0]?.lines?.[1]?.reviewed === true, "read again");
    const ALL = "That's all reviewed: Rift never throws reviewed lines away (m takes the review back)";
    onRow(LID(APP, 0, 2)); host.overlays = []; rv.rift.note = null;
    kd("d");
    assert.deepEqual([rv.rift.note?.text, host.overlays.length], [ALL, 0], "all reviewed lines: refused, no question");
    onRow(APP); rv.rift.note = null;
    kd("d");
    assert.deepEqual([rv.rift.note?.text, host.overlays.length], [ALL, 0], "a file all reviewed: refused too");
    unreview();
    rv.rift.load(cx); rv.rift.loadDiffs(cx);
    await untilR(() => !rv.rift.loading && rv.rift.opened.get(APP)?.diff?.hunks?.[0]?.lines?.[1]?.reviewed === false, "read again");
    // A new file goes whole, and says so; several files, one run per repository.
    rv.rift.closeAll(cx);
    onRow(NOTES); host.overlays = [];
    kd("d");
    assert.deepEqual(asked()?.items, ["notes.md (new: the file goes)"]);
    await doIt("no"); RV(); await settle();
    rv.rift.marks = new Set([NOTES, OLD]); host.overlays = []; host.riftCalls = [];
    kd("d");
    assert.deepEqual([asked()?.text, asked()?.items], ["Throw away the changes to 2 files?", ["notes.md (new: the file goes)", "old.txt"]]);
    await doIt("yes"); await thrown("thrown away");
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "notes.md", "--path", "old.txt", "--json"]]);
    assert.equal(rv.rift.note?.text, "Threw away the changes to 2 files \u00b7 u brings it back");
    // Marked files, one of them all reviewed: only the other is asked about
    // and thrown away.
    stageIn("/repo/api", "src/app.ts", null, false);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === APP)?.f.todo === false, "read");
    rv.rift.marks = new Set([OLD, APP]); host.overlays = []; host.riftCalls = [];
    kd("d");
    assert.deepEqual([asked()?.text, asked()?.items], ["Throw away the change to old.txt?", ["old.txt"]], "the reviewed file isn't asked about");
    await doIt("yes"); await thrown("thrown away");
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "old.txt", "--json"]]);
    assert.equal(rv.rift.marks.size, 0, "the marks go with what was thrown away");
    unreview();
    // Files in two repositories: one run each.
    {
      const WEBF = "rf:s1\u0000/repo/web\u0000index.html";
      RIFT.scans["/repo/web"].files = [{ path: "index.html", old_path: null, status: "M", add: 1, del: 1, binary: false, untracked: false,
        conflict: false, staged: false, todo: true, changed: 2, reviewed: 0 }];
      rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === WEBF), "web's file");
      rv.rift.marks = new Set([OLD, WEBF]); host.overlays = []; host.riftCalls = [];
      kd("d");
      assert.deepEqual([asked()?.text, asked()?.items], ["Throw away the changes to 2 files?", ["old.txt", "index.html"]]);
      await doIt("yes"); await untilR(() => discards().length === 2 && !rv.rift.busy && !rv.rift.loading, "thrown away");
      assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "old.txt", "--json"],
        ["discard", "--root", "/repo/web", "--path", "index.html", "--json"]], "files in two repositories: one run each");
      assert.deepEqual(rv.rift.undos.at(-1).parts.map(u => [u.root, u.undo]), [["/repo/api", `/tmp/rift-undo/discard-${RIFT.discards - 1}.json`],
        ["/repo/web", `/tmp/rift-undo/discard-${RIFT.discards}.json`]], "one undo, with a part for each repository");
      assert.equal(rv.rift.note?.text, "Threw away the changes to 2 files \u00b7 u brings it back", "and the note names them all");
      {
        // web's half refused: api's is done (and u puts it back), the
        // refusal is said, and nothing says the two went.
        RIFT.discardFails = { rift: 1, kind: "error", code: "conflict", message: "index.html is in a merge conflict",
          help: "git settles that first", at: "/repo/web", only: "/repo/web" };
        rv.rift.marks = new Set([OLD, WEBF]); host.overlays = []; host.riftCalls = []; rv.rift.note = null; rv.rift.error = null;
        kd("d"); await doIt("yes"); await untilR(() => discards().length === 2 && !rv.rift.busy && !rv.rift.loading, "half refused");
        assert.deepEqual([rv.rift.note, rv.rift.error?.message, rv.rift.undos.at(-1).parts.map(u => u.root)],
          [null, "index.html is in a merge conflict", ["/repo/api"]], "api's done and kept for u; web's refusal said; no \"Threw away\"");
        RIFT.discardFails = null; rv.rift.error = null; rv.kbTake();
      }
      RIFT.scans["/repo/web"].files = [];
      rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === WEBF), "web's file gone");
    }
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === APP)?.f.todo === true, "read");
    // In todo, the lines are numbered from what's staged: the program is told.
    kd("b"); await untilR(() => !rv.rift.loading, "todo");
    await openApp();
    onRow(LID(APP, 0, 2)); host.overlays = []; host.riftCalls = [];
    kd("d");
    await doIt("yes"); await thrown("thrown away");
    assert.deepEqual(discards(), [["discard", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "-2,+2:3", "--source", "todo", "--json"]]);
    kd("b"); await untilR(() => !rv.rift.loading, "show");
    kd("b"); await untilR(() => !rv.rift.loading, "diff");
    rv.kbTake();
  }
  // A line typed in the footer (find, filter, search), as a person types it.
  const typeIn = text => { rv.rift.typing.state.set_value(text); rv.rift.typing.state.handlers.change({}, cx); RV(); };
  {
    // ---- / ? n N find (as in Files); 15. f filters the files by their path, fuzzy -----------
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; RV();
    rv.rift.moveTo(0, cx);
    kd("/");
    assert.equal(rv.rift.typing?.kind, "find");
    let t4 = RV();
    assert.deepEqual(textOf(withId(t4, "rift-foot")), ["Find", "find\u2026"], "the line to type, in the footer");
    assert.equal(host.shared.get("ram.rift.bar").badge, "FIND");
    typeIn("notes");
    assert.equal(rv.rift.row()?.id, NOTES, "as you type: the first row that has it");
    t4 = RV();
    assert(withId(t4, `rift-found-${NOTES}`), "and every match lit");
    rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
    assert.deepEqual([rv.rift.typing, rv.rift.find], [null, { text: "notes", back: false }]);
    assert(textOf(withId(RV(), "rift-foot"))[0].startsWith("find \u201cnotes\u201d: 1 match"));
    // Smart case: lower case finds any case, a capital only itself.
    rv.rift.moveTo(0, cx);
    kd("/"); typeIn("APP");
    assert.notEqual(rv.rift.row()?.id, APP, "APP isn't app");
    typeIn("app");
    assert.equal(rv.rift.row()?.id, APP);
    rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
    // n goes round; N back.
    const here = rv.rift.at;
    kd("n");
    assert.equal(rv.rift.at, here, "the only match: round to itself");
    kd("?");
    assert.deepEqual([rv.rift.typing?.kind, rv.rift.typing?.back, textOf(withId(RV(), "rift-foot"))[0]], ["find", true, "Find \u2191"], "?: backwards");
    kd("escape");
    // Esc while typing stops typing and keeps the find, as Files does (n N
    // go on from it); Esc again puts its lights out.
    rv.rift.moveTo(0, cx);
    kd("/"); typeIn("notes");
    kd("escape");
    assert.deepEqual([rv.rift.typing, rv.rift.find, rv.rift.row()?.id], [null, { text: "notes", back: false }, NOTES]);
    kd("escape");
    assert.equal(rv.rift.find, null, "Esc again: the find goes");
    {
      const was = rv.rift.row()?.id;
      // A space's row is found by its name: /web goes to web's row, lit.
      kd("/"); typeIn("web");
      assert.deepEqual([cursor(), Boolean(withId(RV(), "rift-found-rs:s1"))], ["rift-rs:s1", true], "/web: the cursor on web's row, lit");
      kd("escape"); kd("escape");
      // ? keeps its way after Enter: n goes on up, N down.
      onRow(OLD);
      kd("?"); typeIn("t");
      assert.equal(rv.rift.row()?.id, OLD, "(old.txt has a t: the cursor stays)");
      rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
      assert.deepEqual([rv.rift.typing, rv.rift.find], [null, { text: "t", back: true }], "?t then Enter: the find is kept, backwards");
      kd("n");
      assert.equal(rv.rift.row()?.id, NOTES, "n after ?: the next match up");
      kd("N");
      assert.equal(rv.rift.row()?.id, OLD, "N after ?: the next match down");
      kd("escape");
      // While the line has the keyboard (the field took it from the column),
      // Enter and Esc each hand it back to Rift.
      for (const end of ["enter", "escape"]) {
        kd("/"); typeIn("old");
        rv.kb = null; host.keyboard = null;
        assert.equal(rv.rift.keyboard(), false, "(the field has the keyboard)");
        if (end === "enter") rv.rift.typing.state.handlers.submit({}, cx); else kd("escape");
        await settle(); RV();
        assert.deepEqual([rv.rift.typing, rv.rift.find?.text, rv.rift.keyboard(), host.keyboard === rv.handle], [null, "old", true, true],
          `${end} ends the line, and the keyboard is Rift's again`);
        kd("escape");
      }
      // The keyboard going elsewhere (a click on a terminal) ends the line
      // 80 ms later: the find is kept, and the keyboard stays where it went.
      kd("/"); typeIn("old");
      rv.kb = null; host.keyboard = null;
      rv.rift.typing.state.handlers.blur({}, cx);
      assert(rv.rift.typing, "(not at once)");
      await new Promise(r => setTimeout(r, 120)); RV();
      assert.deepEqual([rv.rift.typing, rv.rift.find, rv.rift.keyboard()], [null, { text: "old", back: false }, false],
        "a blur ends the line: the find kept, the keyboard left where it went");
      rv.kbTake(); kd("escape");
      assert.equal(rv.rift.find, null);
      rv.rift.moveTo(rv.rift.rows.findIndex(r => r.id === was), cx);
    }
    rv.rift.moveTo(0, cx);
    // f: the files whose path has the letters typed, in that order (fuzzy,
    // as fzf), smart case.
    assert.deepEqual([RM.fuzzy("sa")("src/app.ts"), RM.fuzzy("APP")("src/app.ts"), RM.fuzzy("app")("src/App.ts"), RM.fuzzy("App")("src/App.ts"),
      RM.fuzzy("zz")("src/app.ts"), RM.fuzzy("s a")("src/app.ts"), RM.fuzzy("pp")("src/app.ts"), RM.fuzzy("")("x")],
      [[[0, 1], [4, 5]], null, [[4, 7]], [[4, 7]], null, [[0, 1], [4, 5]], [[5, 7]], []],
      "fuzzy: the letters in order, as runs [from, to); a capital is exact; spaces don't count");
    kd("f");
    assert.deepEqual([rv.rift.typing?.kind, textOf(withId(RV(), "rift-foot")), host.shared.get("ram.rift.bar").badge],
      ["filter", ["Filter", "the files whose path has these letters\u2026"], "FILTER"]);
    typeIn("sa");
    t4 = RV();
    assert.deepEqual(rv.rift.rows.filter(r => r.kind === "file").map(r => r.f.path), ["src/app.ts"], "s then a, in order: only src/app.ts");
    const litParts = id => flatten(withId(t4, id)).filter(n => /-\d+$/.test(idOf(n) ?? "")).map(n => [textOf(n)[0], op(n, "text_color")?.[0] ?? null]);
    assert.deepEqual(litParts(`rift-dir-${APP}`), [["s", "#ffb547"], ["rc/", null]], "the letters matched are amber: the s of src/");
    assert.deepEqual(litParts(`rift-name-${APP}`), [["a", "#ffb547"], ["pp.ts", null]], "and the a of app.ts");
    assert.deepEqual(flatten(withId(t4, `rift-${APP}`)).map(idOf).filter(id => /^rift-(dir|name)-/.test(id ?? "")),
      [`rift-dir-${APP}`, `rift-dir-${APP}-0`, `rift-dir-${APP}-1`, `rift-name-${APP}`, `rift-name-${APP}-0`, `rift-name-${APP}-1`],
      "each piece its own id: rift-dir-<id>-k, rift-name-<id>-k");
    kd("escape");
    assert.deepEqual([rv.rift.typing, rv.rift.filter], [null, "sa"], "Esc while typing keeps the filter");
    rv.rift.note = null;   // (the find above said it found no APP; that notice lasts 3 s)
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "filter \u201csa\u201d: 1 file \u00b7 Esc clears it");
    assert.equal(tip(withId(RV(), "rift-foot")), "Only the changed files whose path has \u201csa\u201d's letters, in that order \u00b7 f changes it, Esc clears it");
    assert.deepEqual([op(withId(RV(), "rift-find"), "border_color")?.[0], tip(withId(RV(), "rift-find"))],
      ["#ffb547", "Find (filter \u201csa\u201d) \u00b7 Click: find, filter the files by name, or search the lines the changes add  /"], "the find button is lit");
    kd("escape");
    assert.equal(rv.rift.filter, "", "Esc again clears it");
    assert.equal(rv.rift.rows.filter(r => r.kind === "file").length, 3, "every file again");
    // A mark on a file the filter hides goes with it (Esc then has nothing left to take off).
    rv.rift.marks = new Set([NOTES]); kd("f"); typeIn("app"); kd("escape");
    assert.deepEqual([rv.rift.rows.some(r => r.id === NOTES), rv.rift.marks.size], [false, 0], "a marked file the filter hid: its mark goes");
    kd("escape");
    assert.equal(rv.rift.filter, "");
    kd("f"); typeIn("src/");
    assert.deepEqual(rv.rift.rows.filter(r => r.kind === "file").map(r => r.f.path), ["src/app.ts"]);
    rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
    assert.equal(rv.rift.filter, "src/");
    // f again starts from the filter as it is; Enter alone keeps it.
    kd("f");
    assert.equal(rv.rift.typing?.state.value(), "src/", "f: its line starts with the filter as it is");
    rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
    assert.deepEqual([rv.rift.typing, rv.rift.filter], [null, "src/"], "Enter alone keeps the filter");
    kd("f"); typeIn("nothing-like-this");
    t4 = RV();
    assert.deepEqual(rowIds(t4), ["rift-rs:s0", "rift-rs:s1"], "none left: just the spaces' rows (no row saying so)");
    assert.equal(textOf(withId(t4, "rift-top"))[4], "0 files");
    rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "filter \u201cnothing-like-this\u201d: 0 files \u00b7 Esc clears it");
    kd("escape");
    assert.equal(rv.rift.filter, "", "Esc clears the filter");
    assert(rv.rift.rows.filter(r => r.kind === "file").length >= 3, "every file again");
    // A file the filter hides keeps its diff open, for when it's back.
    await openApp();
    const nApp = nOf(APP);
    kd("f"); typeIn("notes"); kd("escape");
    assert.deepEqual([rv.rift.rows.some(r => r.id === APP), rv.rift.opened.has(APP)], [false, true], "hidden, still open");
    kd("f"); typeIn(""); kd("escape");
    assert.deepEqual([rv.rift.filter, rv.rift.opened.get(APP)?.n, Boolean(withId(RV(), `rift-rl:${nApp}:0:2`))], ["", nApp, true],
      "the filter typed away: back, as it was");
    // A file gone from the scan (committed, put back): its diff closes.
    RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"], files: apiFiles.filter(f => f.path !== "src/app.ts") };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === APP), "app.ts gone");
    assert.deepEqual([rv.rift.opened.has(APP), rowIds(RV()).some(id => id.startsWith(`rift-rl:${nApp}:`)), host.shared.get("ram.rift.open")],
      [false, false, null], "a file gone from the scan: its diff closes");
    RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"], files: apiFiles };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === APP), "app.ts back");
    assert.equal(rv.rift.opened.has(APP), false, "and stays closed when it's back");
    // As you type, the row the cursor is on counts when it has it.
    onRow(OLD);
    kd("/"); typeIn("t");
    assert.equal(rv.rift.row()?.id, OLD, "old.txt has a t: the cursor stays");
    {
      // Enter keeps it: n goes on to the next row that has it (not the one it's on), N goes back.
      rv.rift.typing.state.handlers.submit({}, cx); await settle(); RV();
      kd("n");
      assert.equal(rv.rift.row()?.id, APP, "n: the next row with a t (app.ts), not old.txt again");
      kd("N");
      assert.equal(rv.rift.row()?.id, OLD, "N: back the other way, to old.txt");
      // Nothing has it: said.
      rv.rift.note = null;
      kd("/"); typeIn("zzz");
      assert.equal(rv.rift.note?.text, "Nothing here has \u201czzz\u201d", "nothing has it: said");
      // (Back as it was: t typed, on old.txt.)
      typeIn("t");
      assert.deepEqual([rv.rift.typing?.kind, rv.rift.find, rv.rift.row()?.id], ["find", { text: "t", back: false }, OLD]);
      rv.rift.note = null;
    }
    kd("escape"); kd("escape");
    rv.rift.closeAll(cx); RV();
  }
  {
    // ---- 14. S: search the lines the changes add, as places ---------------------------------
    rv.rift.closeAll(cx); rv.rift.note = null; rv.rift.spots = null; rv.rift.find = null; rv.rift.filter = ""; rv.rift.settle(cx); RV();
    rv.kbTake();
    kd("S");
    assert.deepEqual([rv.rift.typing?.kind, rv.rift.chord], ["search", null], "S: a line to type (no first key of saved searches)");
    assert.deepEqual(textOf(withId(RV(), "rift-foot")), ["Search", "the lines the changes add that have\u2026"]);
    assert.deepEqual([host.shared.get("ram.rift.bar").badge, host.shared.get("ram.rift.bar").keys],
      ["SEARCH", [["\u23ce", "keep the places"], ["Esc", "stop typing (Esc again puts them away)"]]]);
    RIFT.grep = { todo: [{ root: "/repo/api", top: "/repo/api", file: "src/app.ts", lines: [3, 3], note: "  // TODO take out" }] };
    host.riftCalls = [];
    typeIn("todo");
    await until(() => rv.rift.spots, "the places");
    assert.deepEqual(runs("grep"), [["grep", "--find", "todo", "--root", "/repo/api", "--root", "/repo/web", "--json"]],
      "each change runs grep over every repository shown");
    assert.deepEqual([rv.rift.spots.search, rv.rift.spots.what, rv.rift.spots.items.map(q => [q.path, q.lines, q.at, q.note])],
      ["todo", "for \u201ctodo\u201d", [["src/app.ts", [3, 3], [3, 3], "  // TODO take out"]]]);
    assert.deepEqual(textOf(withId(RV(), "rift-rq:head")), ["FOUND", "1 place for \u201ctodo\u201d", "\u2715"], "the head says FOUND");
    await until(() => rv.rift.opened.get("rq:0")?.diff, "its lines open");
    assert.equal(tip(withId(RV(), "rift-find")), "Find (searching \u201ctodo\u201d) \u00b7 Click: find, filter the files by name, or search the lines the changes add  /");
    // The newest search's answer is the one that shows: an older one that
    // comes in later is dropped.
    let release;
    RIFT.grepHold = { tod: new Promise(r => { release = r; }) };
    RIFT.grep.tod = [{ root: "/repo/api", top: "/repo/api", file: "src/app.ts", lines: [2, 2], note: "x" },
      { root: "/repo/api", top: "/repo/api", file: "notes.md", lines: [1, 1], note: "y" }];
    typeIn("tod");
    typeIn("todo");
    await until(() => runs("grep").length === 3, "both asked");
    release(); await settle(); await settle(); RV();
    assert.deepEqual([rv.rift.spots.search, rv.rift.spots.items.length], ["todo", 1], "the older answer, arriving later, is dropped");
    {
      // An answer that comes after Esc put the places away stays away (putting
      // them away drops the search on its way, as a newer search does).
      const asked = runs("grep").length;
      RIFT.grepHold = { tod: new Promise(r => { release = r; }) };
      typeIn("tod");
      await until(() => runs("grep").length === asked + 1, "asked");
      kd("escape");
      assert.deepEqual([rv.rift.typing, rv.rift.spots?.search], [null, "todo"], "(Esc: typing stops, the places stay)");
      kd("escape");
      assert.deepEqual([rv.rift.spots, rv.rift.marks.size], [null, 0], "(Esc again: the places go, their marks with them, as the bar said)");
      release(); await settle(); await settle(); RV();
      assert.deepEqual([rv.rift.spots, rv.rift.opened.size], [null, 0], "the answer that came after they were put away stays away");
      // (Back as it was: typing todo, its place open.)
      kd("S"); typeIn("todo");
      await until(() => rv.rift.spots?.search === "todo" && rv.rift.opened.get("rq:0")?.diff && rv.rift.marks.size, "the places again");
    }
    RIFT.grepHold = null;
    // Nothing found: said, and the earlier places go.
    rv.rift.note = null;
    typeIn("zzz");
    await until(() => rv.rift.note?.text?.startsWith("No line"), "said");
    assert.deepEqual([rv.rift.note.text, rv.rift.spots], ["No line the changes add has \u201czzz\u201d", null]);
    {
      // While typing, the count beside the line says so: none, in red (its
      // words on the hint bar).
      const ft = RV(), n0 = withId(ft, "rift-found-n");
      assert.deepEqual([textOf(n0), op(n0, "text_color")?.[0], tip(n0)], [["0"], "#ff5f6d", "No line the changes add has \u201czzz\u201d"],
        "the count: 0, red");
    }
    // Esc then stops typing, and doesn't ask the same again.
    host.riftCalls = [];
    kd("escape"); await settle();
    assert.deepEqual([rv.rift.typing, runs("grep"), rv.rift.spots], [null, [], null], "Esc after nothing found: no second search");
    kd("S");
    assert.equal(rv.rift.typing?.kind, "search", "S again: a new line to type");
    typeIn("todo"); await until(() => rv.rift.spots, "the places again");
    assert.deepEqual(textOf(withId(RV(), "rift-found-n")), ["1"], "the count: 1 place");
    kd("escape");
    assert.deepEqual([rv.rift.typing, rv.rift.spots?.search, rv.rift.keyboard()], [null, "todo", true], "Esc stops typing and keeps the places");
    kd("escape");
    assert.deepEqual([rv.rift.spots, rv.rift.opened.size, rv.rift.marks.size], [null, 0, 0],
      "Esc again puts them away, as the bar said (their marks with them)");
    // A key in between: Esc goes back to its order (the marks first).
    kd("S"); typeIn("todo");
    await until(() => rv.rift.spots?.search === "todo" && rv.rift.opened.get("rq:0")?.diff && rv.rift.marks.size, "the places");
    kd("escape"); kd("j");
    kd("escape");
    assert.deepEqual([rv.rift.marks.size, rv.rift.spots?.search], [0, "todo"], "a key in between: Esc takes the marks first, as ever");
    kd("escape");
    assert.deepEqual([rv.rift.spots, rv.rift.opened.size], [null, 0], "and then the places");
    {
      // The line typed empty puts the search's places away too.
      kd("S"); typeIn("todo");
      await until(() => rv.rift.spots?.search === "todo" && rv.rift.opened.get("rq:0")?.diff, "the places");
      typeIn("");
      assert.deepEqual([rv.rift.spots, rv.rift.opened.size], [null, 0], "the search typed away: its places go");
      kd("escape");
      assert.equal(rv.rift.typing, null);
      onRow("rs:s1");
    }
    // In todo, the program searches only what isn't reviewed yet: it's told.
    kd("b"); await untilR(() => !rv.rift.loading, "todo");
    host.riftCalls = []; rv.rift.note = null;
    kd("S"); typeIn("todo"); await until(() => rv.rift.spots, "the places");
    assert.deepEqual(runs("grep")[0].slice(0, 5), ["grep", "--find", "todo", "--source", "todo"]);
    kd("escape"); kd("escape");
    kd("b"); await untilR(() => !rv.rift.loading, "show");
    // In show, the commit's own change: the program is told which commit.
    host.riftCalls = []; rv.rift.note = null;
    kd("S"); typeIn("todo"); await until(() => rv.rift.spots, "the places");
    assert.deepEqual(runs("grep"), [["grep", "--find", "todo", "--source", "show", "--rev", "HEAD", "--root", "/repo/api", "--root", "/repo/web", "--json"]]);
    kd("escape"); kd("escape");
    kd("b"); await untilR(() => !rv.rift.loading, "diff");
    // Only repositories are searched: not a folder that couldn't be read (on
    // another machine, a search is its own run there).
    spaces[2].folder = "/srv/ops";
    host.shared.set("ram.rift.links", { s0: ["s1", "s2"] });
    await untilR(() => !rv.rift.loading && rv.rift.spaces.some(p => p.s.id === "s2"), "the ops space");
    host.riftCalls = []; rv.kbTake();
    kd("S"); typeIn("todo"); await until(() => rv.rift.spots, "the places");
    assert.deepEqual(runs("grep"), [["grep", "--find", "todo", "--root", "/repo/api", "--root", "/repo/web", "--json"]], "ops isn't asked");
    kd("escape"); kd("escape");
    spaces[2].folder = "";
    host.shared.set("ram.rift.links", { s0: ["s1"] });
    await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
    // The find menu offers it too, and clears it.
    host.overlays = [];
    tap(RV(), "rift-find");
    {
      const fp = host.overlays.at(-1).props;
      assert.deepEqual([fp.role, fp.finding, fp.find, fp.filter, fp.search], ["rift-menu", true, false, "", ""]);
      const ft = R(view({ ...fp, overlay: "oF" }), { ...fp, overlay: "oF" });
      assert.deepEqual(menuItems(ft), ["Find\u2026", "Filter the files\u2026", "Search the lines the changes add\u2026"], "no saved searches");
      assert.deepEqual(RM.riftMenuItems(fp).map(x => [x.id, x.keys]), [["find", ["/"]], ["filter", ["f"]], ["search", ["S"]]], "by id, with their keys");
      assert.deepEqual(RM.riftMenuItems({ role: "rift-menu", finding: true, find: true, filter: "src", search: "todo" }).map(x => x.id),
        ["find", "filter", "search", "nofind", "nofilter", "noplaces"], "each that's on can be put away");
      await later(); tap(ft, "rift-mi-2");
      assert.equal(host.shared.get("ram.rift.do").action, "search");
    }
    rv.kbTake();
    RV(); await settle(); RV();
    assert.equal(rv.rift.typing?.kind, "search", "the column starts the search");
    typeIn("todo"); await until(() => rv.rift.spots, "the places");
    kd("escape");
    host.overlays = [];
    tap(RV(), "rift-find");
    {
      const fp = host.overlays.at(-1).props;
      const ft = R(view({ ...fp, overlay: "oF2" }), { ...fp, overlay: "oF2" });
      assert.deepEqual(menuItems(ft).slice(3), ["Clear the search \u201ctodo\u201d"]);
      await later(); tap(ft, "rift-mi-3");
      assert.equal(host.shared.get("ram.rift.do").action, "noplaces");
    }
    rv.kbTake();
    RV(); await settle(); RV();
    assert.equal(rv.rift.spots, null, "cleared");
    RIFT.grep = null;
    // While a find or a filter is on, the button is lit and its menu puts
    // them away too (Esc does with keys): the filter cleared, the find stays.
    rv.rift.find = { text: "app", back: false }; rv.rift.filter = "src"; rv.rift.settle(cx);
    host.overlays = [];
    {
      const t2 = RV();
      assert.equal(op(withId(t2, "rift-find"), "border_color")?.[0], "#ffb547", "lit");
      tap(t2, "rift-find");
      const fp = host.overlays.at(-1).props;
      assert.deepEqual([fp.find, fp.filter, fp.search], [true, "src", ""]);
      const ft = R(view({ ...fp, overlay: "oF3" }), { ...fp, overlay: "oF3" });
      assert.deepEqual(menuItems(ft).slice(3), ["Stop finding", "Clear the filter \u201csrc\u201d"]);
      await later(); tap(ft, "rift-mi-4");
    }
    rv.kbTake();
    RV(); await settle(); RV();
    assert.deepEqual([rv.rift.filter, rv.rift.find?.text], ["", "app"], "the filter went, the find stayed");
    rv.rift.find = null; RV();
  }
  {
    // ---- 17. Menus: at the pointer, never over the hint bar; the lit item's words on the bar ----
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.spots = null; rv.rift.settle(cx); RV();
    await openApp();
    const UI = await import(await load("mods/ram/ui.js"));
    assert.deepEqual(UI.menuAt(440, { x: 100, y: 500 }, 624), { height: 440, at: { x: 100, y: 176 }, props: {} },
      "menuAt: at the pointer, moved up until it fits above the panel's bottom edge");
    assert.deepEqual(UI.menuAt(440, { x: 100, y: 300 }, 350), { height: 334, at: { x: 100, y: 8 }, props: { scroll: true, menuH: 334 } },
      "taller than the room above that edge: as tall as the room, and it scrolls");
    assert.deepEqual(UI.menuAt(100, null, 624), { height: 100, at: null, props: {} }, "the pointer not known yet: where Herdr puts it");
    assert.deepEqual(UI.menuAt(100, { x: 1, y: 1 }, 10), { height: 100, at: null, props: {} });
    assert.deepEqual(UI.menuAt(100, { x: 40, y: 60 }, 624), { height: 100, at: { x: 40, y: 60 }, props: {} }, "room below the pointer: at the pointer itself");
    assert.deepEqual(UI.menuAt(100, { x: 5, y: 5 }, undefined), { height: 100, at: null, props: {} }, "the panel's edge not known yet: where Herdr puts it");
    host.zoom = 2;
    assert.deepEqual(UI.menuAt(200, { x: 100, y: 500 }, 624), { height: 200, at: { x: 100, y: 216 }, props: {} },
      "zoomed: a menu's design px are twice as tall in the window, so it moves up twice as far");
    assert.deepEqual(UI.menuAt(400, { x: 100, y: 500 }, 624), { height: 304, at: { x: 100, y: 8 }, props: { scroll: true, menuH: 304 } },
      "zoomed and too tall: as tall as the room, in design px");
    host.zoom = undefined;
    assert.equal(UI.MENU_HINT, "ram.menu.hint");
    UI.shareMenuHint({ label: "Copy", key: "y" });
    assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Copy", key: "y" });
    UI.shareMenuHint({ label: "Copy", tip: "Copy it all", key: "y", off: true });
    assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Copy it all", key: "" }, "an item's tip, if it has one; no key while it's off");
    UI.shareMenuHint(null);
    assert.equal(host.shared.get("ram.menu.hint"), null);
    UI.shareMenuHint({ label: "Copy", key: "y" });
    const mh = host.shared.get("ram.menu.hint");
    UI.shareMenuHint({ label: "Copy", key: "y" });
    assert.equal(host.shared.get("ram.menu.hint"), mh, "the same words again aren't written again (each write redraws every copy)");
    UI.shareMenuHint(null);
    // Where the pointer is comes with every move, and with the right-click
    // itself: Rift's bottom edge is where its box ends in the window.
    const where = (x, y, h = 600) => ({ position: { x, y }, local_position: { x, y: y - 24 }, bounds: { x: 0, y: 24, width: 390, height: h } });
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ ...where(100, 500), pressed_button: null, modifiers: {} }, cx);
    assert.deepEqual([rv.rift.pointer, rv.rift.bottom], [{ x: 100, y: 500 }, 624]);
    host.overlays = [];
    const line = LID(APP, 0, 2);
    // A row's own press carries the row's box, not Rift's (each part's event
    // has its own bounds): the edge still comes from Rift's root.
    const rowBox = (x, y) => ({ position: { x, y }, local_position: { x, y: 6 }, bounds: { x: 0, y: y - 6, width: 390, height: 19 } });
    rightOn(`rift-${line}`, rowBox(100, 500));
    const lm = host.overlays.at(-1);
    assert.deepEqual([lm.mod, lm.kind, lm.width, lm.height, lm.at], ["ram", "popup", 270, 502, { x: 100, y: 114 }],
      "a line's menu: 15 rows and 3 dividers, 502 tall, moved up to end above Rift's bottom edge (not the row's)");
    assert.deepEqual(lm.props, { role: "rift-menu", picked: "lines", lines: 1, files: 0, open: true, waiting: false, bad: false,
      undos: rv.rift.undos.length, marked: 0, spot: false, fileOpen: false, places: false, source: "diff", review: true, reviewed: false, away: true });
    const hb3 = view({ role: "hint" });
    hb3.size = { width: 1600, height: 26 };
    const HB3 = () => textOf(R(hb3, { role: "hint" }));
    const mv = view({ ...lm.props, overlay: "oM1" }), MT = () => R(mv, { ...lm.props, overlay: "oM1" });
    let mt = MT();
    assert.deepEqual(menuItems(mt), ["Copy the code", "Copy the JSON", "Copy the JSON's path", "Copy the code's path", "Copy the file's path",
      "Copy its folder's path", "Copy its name",
      "Paste below this line", "Paste above this line", "Paste over this line", "Mark reviewed", "Throw away what isn't reviewed\u2026",
      "Compare: todo", "Spaces shown here\u2026", "Undo the last thing Rift did"], "a line's items, in order");
    assert.deepEqual(flatten(mt).filter(n => /^rift-mi-\d+$/.test(idOf(n) ?? "")).map(n => textOf(n).at(-1)),
      ["y", "c j", "c m", "c y", "c c", "c d", "c f", "p", "P", "", "m", "d", "b", "@", "u"], "each with its key");
    assert.deepEqual([op(withId(mt, "ram-rift-menu"), "h"), op(withId(mt, "ram-rift-menu"), "overflow_y_scroll")], [undefined, undefined], "it fits: no scrolling");
    {
      const keys = RM.riftMenuItems(lm.props).flatMap(x => x.keys);
      assert.equal(new Set(keys).size, keys.length, `one key, one item: ${keys.join(" ")}`);
    }
    // Each menu's items by id, and one key never picks two of them.
    const idsOf = p => RM.riftMenuItems(p).map(x => x.id);
    const oneKey = p => { const k = RM.riftMenuItems(p).flatMap(x => x.keys); assert.equal(new Set(k).size, k.length, `one key, one item: ${k.join(" ")}`); };
    assert.deepEqual(idsOf(lm.props), ["code", "json", "msgpath", "codepath", "path", "dir", "name", "below", "above", "over", "review", "discard", "base",
      "links", "undo"], "a line's");
    // The lit item is the pointer's, and its words (all of them) and key are
    // the window's hint bar's while the menu is open.
    assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Copy the code", key: "y" }, "the first item is lit as it opens");
    assert.deepEqual(HB3(), ["Copy the code", "y"], "the bar says it");
    withId(mt, "rift-mi-1").handlers.on_hover(true, cx);
    mt = MT();
    assert.equal(op(withId(mt, "rift-mi-1"), "bg")?.[0], host.colors.selected, "the item under the pointer is the lit one");
    assert.equal(op(withId(mt, "rift-mi-0"), "bg"), undefined, "and only it");
    assert.deepEqual(HB3(), ["Copy the JSON: the lines, where they are, and room for an answer", "c j"], "the bar: its whole words, its key");
    // The keys move it too: the pointer's item and the keys' are one.
    withId(mt, "ram-rift-menu").handlers.on_key_down({ key: "j", keystroke: "j", key_char: "j", modifiers: {} }, cx);
    mt = MT();
    assert.deepEqual([op(withId(mt, "rift-mi-2"), "bg")?.[0], HB3()], [host.colors.selected, ["Copy the path of a file holding the JSON (a drag types it)", "c m"]]);
    // Esc clears the bar's words and closes it.
    host.closed = [];
    host.props = { ...lm.props, overlay: "oM1" };   // (props() is one value in this fixture: the menu's again)
    withId(mt, "ram-rift-menu").handlers.on_key_down({ key: "escape", keystroke: "escape", key_char: null, modifiers: {} }, cx);
    assert.deepEqual([host.closed, host.shared.get("ram.menu.hint")], [["oM1"], null], "Esc: closed, the bar's words gone");
    rv.kbTake(); RV();   // (Herdr hands the keyboard back to the column)
    assert.equal(HB3()[0], "RIFT", "the bar shows Rift's keys again");
    // A pick clears them too, and goes to the column.
    mt = MT();
    assert(host.shared.get("ram.menu.hint"), "(open again: lit)");
    await later(); tap(mt, "rift-mi-0");
    assert.deepEqual([host.shared.get("ram.rift.do").action, host.closed.at(-1), host.shared.get("ram.menu.hint")], ["code", "oM1", null],
      "a pick: to the column, the menu closed, the bar's words gone");
    host.clipboard = null;
    RV(); await settle();
    assert.equal(host.clipboard, "  let x = 2;", "which copies the code");
    // So does Herdr closing it (a click outside): close().
    mt = MT();
    assert(host.shared.get("ram.menu.hint"));
    host.props = { ...lm.props, overlay: "oM1" };
    await mv.close();
    assert.equal(host.shared.get("ram.menu.hint"), null, "close(): the words go");
    rv.kbTake();
    // Near the bottom, the menu is as tall as the room and scrolls.
    host.overlays = [];
    withId(RV(), "ram-rift").handlers.on_window_mouse_move({ ...where(100, 300, 350), pressed_button: null, modifiers: {} }, cx);
    rightOn(`rift-${line}`, rowBox(100, 300));
    const sm = host.overlays.at(-1);
    assert.deepEqual([sm.height, sm.at, sm.props.scroll, sm.props.menuH], [358, { x: 100, y: 8 }, true, 358], "358 of room: that tall, scrolling");
    {
      const st = R(view({ ...sm.props, overlay: "oM2" }), { ...sm.props, overlay: "oM2" });
      const root = withId(st, "ram-rift-menu");
      assert.deepEqual([op(root, "h")?.[0], Boolean(op(root, "overflow_y_scroll")), Boolean(op(root, "track_scroll"))], [358, true, true],
        "the menu's root is that tall and scrolls");
    }
    rv.kbTake();
    // A file's menu: open or close its diff, its change as JSON, paste a change, review.
    host.overlays = [];
    rightOn(`rift-${APP}`, where(100, 500));
    {
      const fm = host.overlays.at(-1).props;
      assert.deepEqual([fm.picked, fm.files, fm.fileOpen, fm.review, fm.reviewed, fm.away], ["files", 1, true, true, false, true]);
      const ft = R(view({ ...fm, overlay: "oM3" }), { ...fm, overlay: "oM3" });
      assert.deepEqual(menuItems(ft), ["Close its diff", "Copy the JSON", "Copy the JSON's path", "Copy the file's path",
        "Copy its folder's path", "Copy its name", "Paste a change",
        "Mark reviewed", "Throw away what isn't reviewed\u2026", "Compare: todo", "Spaces shown here\u2026", "Undo the last thing Rift did"]);
      assert(!menuItems(ft).some(x => ["Copy the code", "Paste below this line", "Why Kiro wrote this line", "Every key",
        "Read the repositories again"].includes(x)), "nothing about lines, no W, no R, no key list");
      assert.deepEqual(idsOf(fm), ["diff", "json", "msgpath", "path", "dir", "name", "paste", "review", "discard", "base", "links", "undo"], "a file's");
      oneKey(fm);
      // Its diff closed through it.
      await later(); tap(ft, "rift-mi-0");
      RV(); await settle(); RV();
      assert.equal(rv.rift.opened.has(APP), false, "Close its diff: closed");
    }
    rv.kbTake();
    host.overlays = [];
    rightOn(`rift-${APP}`, where(100, 500));
    {
      const fm = host.overlays.at(-1).props;
      const ft = R(view({ ...fm, overlay: "oM4" }), { ...fm, overlay: "oM4" });
      assert.equal(menuItems(ft)[0], "Open its diff");
      await later(); tap(ft, "rift-mi-0");
      RV(); await settle(); RV();
      assert.equal(rv.rift.opened.has(APP), true, "Open its diff: open");
      // Two files marked: the menu has no diff item (that's one file's).
      const overlaysWas = host.overlays;
      rv.rift.marks = new Set([NOTES, APP]);
      host.overlays = [];
      rightOn(`rift-${APP}`, where(100, 500));
      {
        const two = host.overlays.at(-1).props;
        assert.deepEqual([two.picked, two.files], ["files", 2]);
        assert.deepEqual(idsOf(two), ["json", "msgpath", "path", "dir", "name", "paste", "review", "discard", "base", "links", "undo"],
          "two files marked: no diff item");
      }
      rv.rift.marks = new Set(); host.overlays = overlaysWas; rv.kbTake(); RV();
    }
    rv.kbTake();
    // All of a file reviewed: "Take the review back", and nothing to throw away (dim, no key).
    stageIn("/repo/api", "src/app.ts", null, false);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && apiFile("src/app.ts").todo === false && rv.rift.rows.find(r => r.id === APP)?.f.todo === false, "read");
    host.overlays = [];
    rightOn(`rift-${APP}`, where(100, 500));
    {
      const fm = host.overlays.at(-1).props;
      assert.deepEqual([fm.reviewed, fm.away], [true, false]);
      const fv2 = view({ ...fm, overlay: "oM5" }), ft = R(fv2, { ...fm, overlay: "oM5" });
      const items = RM.riftMenuItems(fm);
      assert.deepEqual([items.find(x => x.id === "review")?.label, items.find(x => x.id === "discard")?.off],
        ["Take the review back", true]);
      assert.deepEqual(op(withId(ft, `rift-mi-${items.findIndex(x => x.id === "discard")}`), "text_color"), [host.colors.dim], "dim");
      withId(ft, `rift-mi-${items.findIndex(x => x.id === "discard")}`).handlers.on_hover(true, cx);
      R(fv2, { ...fm, overlay: "oM5" });
      assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Close its diff", key: "l" },
        "an item that's off doesn't light under the pointer");
      withId(ft, `rift-mi-${items.findIndex(x => x.id === "review")}`).handlers.on_hover(true, cx);
      R(fv2, { ...fm, overlay: "oM5" });
      assert.deepEqual(host.shared.get("ram.menu.hint"), { text: "Take the review back: unstage it", key: "m" });
      fv2.riftMenu.key({ key: "escape" }, items, cx);
    }
    rv.kbTake();
    unreview();
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.find(r => r.id === APP)?.f.todo === true, "read");
    // In show: no review, older and newer instead.
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    await untilR(() => !rv.rift.loading && rv.rift.source().kind === "show" && rv.rift.roots.every(r => !r.repo || r.commit), "show");
    onRow(APP); host.overlays = [];
    rightOn(`rift-${APP}`, where(100, 500));
    {
      const fm = host.overlays.at(-1).props;
      assert.deepEqual([fm.source, fm.review], ["show", false]);
      assert.deepEqual(RM.riftMenuItems(fm).map(x => x.label), ["Open its diff", "Copy the JSON", "Copy the JSON's path", "Copy the file's path",
        "Copy its folder's path", "Copy its name",
        "Paste a change", "Compare: diff", "An older commit", "A newer commit", "Spaces shown here\u2026", "Undo the last thing Rift did"]);
      assert.deepEqual(idsOf(fm), ["diff", "json", "msgpath", "path", "dir", "name", "paste", "base", "older", "newer", "links", "undo"]);
      oneKey(fm);
    }
    rv.kbTake();
    host.shared.delete("ram.rift.source");
    await untilR(() => !rv.rift.loading && rv.rift.source().kind === "diff", "diff");
    // On the list (a space's row): paste a whole change, review its files.
    onRow("rs:s0"); host.overlays = [];
    rightOn("rift-rs:s0", where(100, 500));
    assert.deepEqual(RM.riftMenuItems(host.overlays.at(-1).props).map(x => x.label), ["Paste a change (a diff, a message, file:line places)",
      "Mark reviewed", "Throw away what isn't reviewed\u2026", "Compare: todo", "Spaces shown here\u2026", "Undo the last thing Rift did"]);
    assert.deepEqual(idsOf(host.overlays.at(-1).props), ["paste", "review", "discard", "base", "links", "undo"], "the list's");
    oneKey(host.overlays.at(-1).props);
    rv.kbTake(); host.overlays = [];
    rightOn("rift-rs:s1", where(100, 500));
    assert.deepEqual(RM.riftMenuItems(host.overlays.at(-1).props).map(x => x.label), ["Paste a change (a diff, a message, file:line places)",
      "Compare: todo", "Spaces shown here\u2026", "Undo the last thing Rift did"], "a space with nothing changed: nothing to review");
    assert.deepEqual(idsOf(host.overlays.at(-1).props), ["paste", "base", "links", "undo"]);
    rv.kbTake();
    // Marked lines: "Paste over the N marked lines".
    await openApp();
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(APP, 0, 3)]); RV();
    host.overlays = [];
    rightOn(`rift-${LID(APP, 0, 2)}`, where(100, 500));
    assert.deepEqual([host.overlays.at(-1).props.marked, RM.riftMenuItems(host.overlays.at(-1).props).find(x => x.id === "over")?.label],
      [2, "Paste over the 2 marked lines"]);
    rv.kbTake(); rv.rift.marks = new Set(); RV();
    // Files' menus open the same way (files.js openMenu uses menuAt too).
    const FJ = await read("mods/ram/files.js");
    assert(FJ.includes("openMenu(p, items = menuItems(p))") && FJ.includes("menuAt(menuHeight(items), this.pointer, this.bottom)")
      && FJ.includes("this.openMenu(p, openWithItems(p))") && FJ.includes("shareMenuHint(list[this.at])"),
      "Files' menus (Open with\u2026 too): at the pointer, off the bar, its lit item's words on the bar");
  }
  {
    // ---- 3. Esc takes one thing off at a time: what waits, visual, marks, the places, every diff, the find, the filter, then the keyboard ----
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.spots = null; rv.rift.find = null; rv.rift.filter = "";
    rv.rift.settle(cx); RV();
    rv.kbTake();
    kd("f"); typeIn("t"); kd("escape");
    assert.deepEqual(rv.rift.rows.filter(r => r.kind === "file").map(r => r.f.path), ["notes.md", "old.txt", "src/app.ts"], "(a filter every file passes)");
    kd("/"); typeIn("x"); kd("escape");
    await openApp();
    press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff, "notes open");
    RIFT.placesOut = { rift: 1, kind: "places", error: null, places: [{ root: "/repo/api", top: "/repo/api", file: "README.md", lines: [1, 1], note: null }] };
    onRow(APP); host.clipboard = "- README.md:1"; kd("p"); await until(() => rv.rift.spots && rv.rift.opened.get("rq:0")?.diff, "a place");
    RIFT.placesOut = null;
    rv.rift.marks = new Set();   // (the place's own lines came marked)
    onRow(LID(APP, 0, 2));
    kd("v"); kd("j");
    host.clipboard = "y();"; kd("p");
    assert.deepEqual([Boolean(rv.rift.pending), Boolean(rv.rift.visual), rv.rift.marks.size, Boolean(rv.rift.spots), rv.rift.opened.size,
      rv.rift.find?.text, rv.rift.filter], [true, true, 2, true, 3, "x", "t"], "everything on at once");
    kd("escape"); assert.deepEqual([rv.rift.pending, Boolean(rv.rift.visual)], [null, true], "1: the waiting code drops");
    kd("escape"); assert.deepEqual([rv.rift.visual, rv.rift.marks.size], [null, 2], "2: visual mode ends (the marks stay)");
    kd("escape"); assert.deepEqual([rv.rift.marks.size, Boolean(rv.rift.spots)], [0, true], "3: the marks go");
    kd("escape"); assert.deepEqual([rv.rift.spots, [...rv.rift.opened.keys()]], [null, [APP, NOTES]], "4: the places (their lines with them); the diffs stay");
    kd("escape"); assert.deepEqual([rv.rift.opened.size, rv.rift.find?.text, rv.rift.row()?.id], [0, "x", APP], "5: every open diff, the cursor on the file it was in");
    kd("escape"); assert.deepEqual([rv.rift.find, rv.rift.filter], [null, "t"], "6: the find");
    kd("escape"); assert.deepEqual([rv.rift.filter, rv.rift.keyboard()], ["", true], "7: the filter, and Rift still has the keyboard");
    host.focused = { space: "s0", tab: "tab0-0", pane: "p0", terminal: "t1" }; host.calls = [];
    kd("escape");
    assert.deepEqual(host.calls, [{ name: "pane.focus", args: { pane: "p0" } }], "8: the keyboard goes back to the terminal");
    host.focused = null;
    await take2("focus");
    // A first key, then Esc: just that.
    await openApp(); rv.rift.marks = new Set([LID(APP, 0, 0)]); RV();
    kd("c");
    assert.equal(rv.rift.chord, "c");
    kd("escape");
    assert.deepEqual([rv.rift.chord, rv.rift.marks.size, rv.rift.opened.size], [null, 1, 1], "Esc after a first key: only the key goes");
    // A second key that starts nothing is said, and only the first key goes.
    kd("c"); kd("z");
    assert.deepEqual([rv.rift.chord, rv.rift.note?.text, textOf(withId(RV(), "rift-foot"))[0], rv.rift.marks.size],
      [null, "c z does nothing", "c z does nothing", 1], "c then z: said, the marks kept");
    rv.rift.note = null;
    rv.rift.marks = new Set(); rv.rift.closeAll(cx); RV();
  }
  {
    // ---- 13. Gone: W and why, R, M, the saved searches, the chat drag, "Every key" --------
    assert.deepEqual([RM.RiftWhy, rv.riftWhy, rv.rift.chat, rv.rift.highs, rv.rift.grabRows, rv.rift.chatMove, rv.rift.chatUp, rv.rift.pressOut,
      rv.rift.outside, rv.rift.alt], [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined]);
    assert.equal(withId(RV(), "ram-rift").handlers.on_mouse_down_out, undefined, "no press outside Rift is watched (no chat drag)");
    assert(!flatten(RV()).some(n => idOf(n) === "rift-chat-card"));
    const { RIFT_KEYS, RIFT_CHORDS } = await import(await load("mods/ram/riftkeys.js"));
    const actions = RIFT_KEYS.map(k => k[1]), keysOf = RIFT_KEYS.flatMap(k => k[0]);
    for (const gone of ["why", "reload", "unseen", "seen"]) assert(!actions.includes(gone), `no ${gone} action`);
    assert(!actions.some(a => a.startsWith("saved")), "no saved searches");
    for (const k of ["W", "R", "M", "S t", "S p", "S u", "S s", "S l"]) assert(!keysOf.includes(k), `no ${k} key`);
    assert.deepEqual(RIFT_CHORDS, { g: "go", c: "copy" }, "S is no first key");
    assert.deepEqual([RIFT_KEYS.find(k => k[1] === "review")?.[0], RIFT_KEYS.find(k => k[1] === "search")?.[0], RIFT_KEYS.find(k => k[1] === "links")?.[0]],
      [["m"], ["S"], ["@"]]);
    host.riftCalls = []; rv.rift.note = null; host.overlays = [];
    for (const k of ["W", "R", "M"]) { kd(k); assert.deepEqual([host.stopped, rv.rift.note], [false, null], `${k} does nothing`); }
    assert.deepEqual([host.riftCalls, host.overlays], [[], []]);
    assert(!RIFT.log.some(c => c.args[0] === "why" || c.args[0] === "seen"), "rift why and rift seen are never run");
    assert(!RIFT.log.some(c => c.args.includes("--back") || c.args.includes("worktree") || c.args.includes("commit")), "no --back, no worktree or commit source");
    const RJ = await read("mods/ram/rift.js");
    for (const gone of ["RiftWhy", "rift-why", "\"why\"", "chatMove", "chatUp", "grabRows", "pressOut", "highs", "Every key",
      "Read the repositories again", "Nothing changed here", "Not a repository", "No changed file here has", "Since its first review", "not an agent"])
      assert(!RJ.includes(gone), `rift.js has no ${gone}`);
    assert.deepEqual(flatten(RV()).some(n => n.kids.includes("not an agent") || n.kids.includes("you")), false);
    const MJ = await read("mods/ram/main.js");
    assert(!MJ.includes("rift-why") && !MJ.includes("RiftWhy"), "main.js routes no rift-why");
    // The key list has none of them either.
    const KV2 = await import(await load("mods/ram/keys.js"));
    const riftRows = KV2.keyRows(host.keys, "", "rift", true, "rift")[0].rows.map(r => r.what);
    assert(!riftRows.some(w => /why Kiro|read the repositories|forget what was reviewed|TODO, FIXME/.test(w)), riftRows.join(" | "));
    assert(riftRows.some(w => w.startsWith("reviewed: stage the change")) && riftRows.some(w => w.startsWith("search the lines the changes add")));
  }
  {
    // ---- 11. What waits stays on screen until Enter or Esc; paste over marked runs ----------
    rv.kbTake();
    const L = (kind, old, nw, text) => ({ kind, old, new: nw, text, cut: false, parts: [{ text, class: null, word: false }] });
    const wasHunks = appHunks();
    // App's diff read again with other lines in it (an agent's edit).
    const reread = async (hunks, patch, first) => {
      RIFT.diff.hunks = hunks; RIFT.appPatch = patch;
      const e = rv.rift.opened.get(APP);
      assert(e, "app.ts is open");
      rv.rift.loadEntry(e, cx); await until(() => e.diff?.hunks?.[0]?.lines?.[0]?.text === first, "read again"); RV();
    };
    const WAITS = "Code is waiting: Enter keeps it, Esc drops it";
    rv.rift.drop(cx); rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.error = null; rv.rift.spots = null;
    host.shared.delete("ram.rift.split"); host.shared.delete("ram.rift.source");
    rv.size = { width: 390, height: 600 };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read"); RV();
    await openApp(); RV();
    // \u21e7\u2318V: GPUI sends v with \u21e7 and \u2318 held. Rift reads it as its own
    // key, and it pastes above, as P does (\u2318V pastes below).
    const { riftSpell } = await import(await load("mods/ram/riftkeys.js"));
    assert.deepEqual([riftSpell({ key: "v", modifiers: { platform: true, shift: true } }), riftSpell({ key: "v", modifiers: { platform: true } }),
      riftSpell({ key: "p", key_char: "P", modifiers: { shift: true } })], ["shift-cmd-v", "cmd-v", "P"]);
    // \u2318V pastes below the line, as p does; P above it, as \u21e7\u2318V does.
    const clipWas = host.clipboard, rowWas = rv.rift.row()?.id;
    host.clipboard = "x();";
    onRow(LID(APP, 0, 2));
    kd("v", null, { platform: true });
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.at, rv.rift.pending?.anchor], ["below", 2, "  let x = 2;"], "\u2318V: below the line");
    kd("escape");
    kd("p", "P", { shift: true });
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.at, rv.rift.pending?.anchor], ["above", 2, "  let x = 2;"], "P: above the line");
    kd("escape");
    assert.equal(rv.rift.pending, null);
    host.clipboard = clipWas; onRow(rowWas);
    host.clipboard = "x();";
    onRow(LID(APP, 0, 2));
    kd("v", null, { platform: true, shift: true });
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.at, rv.rift.pending?.anchor], ["above", 2, "  let x = 2;"],
      "\u21e7\u2318V: above the line");
    assert.deepEqual(textOf(withId(RV(), "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to put above line 2"]);
    {
      const ids2 = rowIds(RV());
      assert.equal(ids2[ids2.indexOf(`rift-${LID(APP, 0, 2)}`) - 1], "rift-rk:0:0", "drawn above that line");
    }
    // Opening another file is fine while code waits: only the waiting file's
    // diff closing is held back.
    host.riftCalls = [];
    onRow(NOTES);
    rv.rift.note = null; kd("l");
    assert.deepEqual([Boolean(rv.rift.pending), rv.rift.opened.has(NOTES), rv.rift.opened.has(APP), applies().length, rv.rift.note],
      [true, true, true, 0, null], "l on another file opens it, keeps nothing, and nothing is said");
    kd("h");
    assert.deepEqual([rv.rift.opened.has(NOTES), rv.rift.note], [false, null], "and closes it again");
    // Whatever would take the waiting code off the screen waits too: its
    // diff closed (h, a click on its file), what's compared, a review, a
    // throw-away, a filter, a search, another paste, its space folded, a
    // linked space taken out.
    onRow(LID(APP, 0, 0));
    for (const k of ["h", "b", "H", "m", "d", "f", "p", "S"]) {
      rv.rift.note = null; kd(k);
      assert.equal(rv.rift.note?.text, WAITS, `${k} waits too`);
      assert.equal(textOf(withId(RV(), "rift-foot"))[0], WAITS, "the footer says why");
    }
    rv.rift.note = null; press(`rift-${APP}`);
    assert.deepEqual([rv.rift.note?.text, rv.rift.opened.has(APP)], [WAITS, true], "a click on its own file waits too (the diff stays)");
    rv.rift.note = null; rv.rift.toggleLink("s1", cx);
    assert.deepEqual([rv.rift.note?.text, host.shared.get("ram.rift.links")], [WAITS, { s0: ["s1"] }], "a linked space taken out waits too");
    // A whole change pasted on the list, a Finder drop: they wait too.
    host.riftCalls = [];
    rv.rift.note = null; onRow(NOTES); host.clipboard = PATCHED.patch; kd("p");
    assert.equal(rv.rift.note?.text, WAITS, "a diff pasted on the list waits too");
    rv.rift.note = null; withId(RV(), "ram-rift").handlers.on_drop({ paths: ["/x/a.diff"] }, cx);
    assert.equal(rv.rift.note?.text, WAITS, "a Finder drop waits too");
    host.clipboard = "x();";
    onRow(LID(APP, 0, 0));
    rv.rift.note = null; tap(RV(), "rift-rs:s0");
    assert.equal(rv.rift.note?.text, WAITS, "a click that would fold its space waits too");
    rv.rift.note = null; tap(RV(), "rift-base");
    assert.equal(rv.rift.note?.text, WAITS, "the compare button waits too");
    assert.deepEqual([rv.rift.opened.has(APP), rv.rift.typing, host.shared.get("ram.rift.source") ?? null, rv.rift.fold.has("s0")],
      [true, null, null, false], "nothing moved");
    assert(rv.rift.pending, "and the code still waits");
    assert.equal(host.riftCalls.filter(c => ["stage", "discard", "grep", "apply", "patch"].includes(c.args[0])).length, 0, "nothing asked of the program");
    // Enter keeps it: the code, indented as the line it goes above.
    onRow(LID(APP, 0, 2));
    host.riftWrites = [];
    kd("enter"); await until(() => !rv.rift.pending, "kept");
    {
      const put = writes().find(w => /rift-put-[0-9a-f]{8}\.json$/.test(w.path));
      assert.deepEqual(JSON.parse(put.text), { rift: 1, places: [{ file: "src/app.ts", lines: [2, 2], code: "  let x = 2;",
        replace_with: "  x();\n  let x = 2;\n", note: null }] }, "one message, one place (no kind)");
      assert.equal(applies().length, 1, "applied once");
      assert.equal(rv.rift.note?.text, "Put that line in");
    }
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    // Over marked lines it replaces them all, and the code it sends is all of
    // theirs, so the program finds the whole block.
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(APP, 0, 3)]); host.clipboard = "z = 9;"; host.riftWrites = [];
    onRow(LID(APP, 0, 2)); kd("p");
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.ranges, rv.rift.pending?.lines, rv.rift.pending?.key, rv.rift.pending?.lost],
      ["replace", [{ first: 2, last: 3, code: "  let x = 2;\n  // added" }], ["z = 9;"], APP, false]);
    assert.deepEqual([rv.rift.pending.path, rv.rift.pending.root, rv.rift.pending.machine, rv.rift.pending.from, rv.rift.pending.at],
      ["src/app.ts", "/repo/api", null, null, undefined], "its file, where it is, from you (no from), and no single line");
    assert.deepEqual(textOf(withId(RV(), "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to replace lines 2\u20133"]);
    {
      const ids2 = rowIds(RV());
      assert.equal(ids2[ids2.indexOf(`rift-${LID(APP, 0, 3)}`) + 1], "rift-rk:head", "under the run's last line");
      assert.equal(ids2[ids2.indexOf("rift-rk:head") + 1], "rift-rk:0:0", "then its copy");
    }
    kd("enter"); await until(() => !rv.rift.pending, "kept");
    {
      const put = writes().find(w => /rift-put-[0-9a-f]{8}\.json$/.test(w.path));
      assert.deepEqual(JSON.parse(put.text).places, [{ file: "src/app.ts", lines: [2, 3], code: "  let x = 2;\n  // added",
        replace_with: "  z = 9;\n", note: null }]);
    }
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    // Marked lines in two runs: each run gets its own copy, as one change.
    rv.rift.marks = new Set([LID(APP, 0, 0), LID(APP, 0, 4)]); host.riftWrites = [];
    onRow(LID(APP, 0, 4)); kd("p");
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.ranges],
      ["replace", [{ first: 1, last: 1, code: "const one = 1;" }, { first: 4, last: 4, code: "}" }]], "two runs");
    let t5 = RV();
    assert.deepEqual(textOf(withId(t5, "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to go over 2 runs of lines, one copy each"]);
    {
      const ids2 = rowIds(t5);
      assert.deepEqual(ids2.slice(ids2.indexOf(`rift-${LID(APP, 0, 0)}`), ids2.indexOf(`rift-${LID(APP, 0, 0)}`) + 3),
        [`rift-${LID(APP, 0, 0)}`, "rift-rk:head", "rift-rk:0:0"], "the head and the first copy after the first run");
      assert.deepEqual(ids2.slice(ids2.indexOf(`rift-${LID(APP, 0, 4)}`), ids2.indexOf(`rift-${LID(APP, 0, 4)}`) + 2),
        [`rift-${LID(APP, 0, 4)}`, "rift-rk:1:0"], "the second copy after the second run");
      assert.deepEqual(textOf(withId(t5, "rift-rk:1:0")), ["", "\u00b7", "z = 9;"]);
      const head = withId(t5, "rift-rk:head");
      // It can't be dragged: no grab cursor, and a press on it only takes the
      // keyboard (it starts no move, and the marks stay: on the list a press
      // would clear them).
      const marksWere = [...rv.rift.marks].sort(), stops = host.stopped;
      host.stopped = false;
      head.handlers["on_mouse_down:left"]?.({ button: "left", click_count: 1, modifiers: {}, position: { x: 50, y: 50 } }, cx);
      assert.deepEqual([op(head, "cursor_grab"), rv.rift.moving ?? null, [...rv.rift.marks].sort(), host.stopped],
        [undefined, null, marksWere, true], "the head can't be dragged, and a press on it leaves the marks");
      host.stopped = stops;
      assert(!tip(head).includes("Drag"), tip(head));
    }
    assert.equal(textOf(withId(RV(), "rift-foot"))[0], "1 line waiting \u00b7 Enter keeps them");
    rv.rift.note = null; kd("J");
    assert.equal(rv.rift.note?.text, "It waits over several runs of lines: Enter keeps them all, Esc drops them");
    rv.rift.note = null; kd("K");
    assert.equal(rv.rift.note?.text, "It waits over several runs of lines: Enter keeps them all, Esc drops them");
    host.riftCalls = [];
    kd("enter"); await until(() => !rv.rift.pending, "kept");
    {
      const put = writes().find(w => /rift-put-[0-9a-f]{8}\.json$/.test(w.path));
      assert.deepEqual(JSON.parse(put.text), { rift: 1, places: [
        { file: "src/app.ts", lines: [1, 1], code: "const one = 1;", replace_with: "z = 9;\n", note: null },
        { file: "src/app.ts", lines: [4, 4], code: "}", replace_with: "z = 9;\n", note: null }] }, "one message, a place per run");
      assert.equal(applies().length, 1, "applied once");
      assert.equal(rv.rift.undos.at(-1).what, "a line in 2 places in src/app.ts");
      assert.equal(rv.rift.note?.text, "Put that line in 2 places");
    }
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    {
      // Marked lines take a paste wherever the cursor went since: on their
      // file's row, p still goes over them. Each line goes with its own
      // newline, so a last empty line is one too.
      rv.rift.marks = new Set([LID(APP, 0, 2)]); host.clipboard = "w = 1;\n\n"; host.riftWrites = [];
      onRow(APP); rv.rift.note = null; kd("p");
      assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.ranges, rv.rift.pending?.lines],
        ["replace", [{ first: 2, last: 2, code: "  let x = 2;" }], ["w = 1;", ""]], "over the marked line, with the cursor on its file");
      kd("enter"); await until(() => !rv.rift.pending, "kept");
      const put = writes().find(w => /rift-put-[0-9a-f]{8}\.json$/.test(w.path));
      assert.deepEqual(JSON.parse(put.text).places, [{ file: "src/app.ts", lines: [2, 2], code: "  let x = 2;",
        replace_with: "  w = 1;\n\n", note: null }], "the empty last line goes too");
      assert.equal(rv.rift.note?.text, "Put those 2 lines in");
      await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
      // Nothing marked, the cursor on a file: it isn't code to put anywhere,
      // so it's read for the file:line places it names.
      rv.rift.marks = new Set(); host.clipboard = "w = 1;"; onRow(APP); rv.rift.note = null; host.riftCalls = []; kd("p");
      await until(() => rv.rift.note, "said");
      assert.deepEqual([rv.rift.pending, runs("places").length, rv.rift.note?.text],
        [null, 1, "That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere"],
        "on a file's row with nothing marked: read for places, not pasted as code");
    }
    // Marks in several files are refused.
    RIFT.hunks["notes.md"] = [{ header: "@@ -0,0 +1,1 @@", section: "", old_start: 0, old_lines: 0, new_start: 1, new_lines: 1,
      lines: [{ kind: "+", old: null, new: 1, text: "# notes", cut: false, reviewed: false, parts: [part("# notes")] }] }];
    press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff?.hunks?.length, "notes' diff"); RV();
    rv.rift.marks = new Set([LID(APP, 0, 2), LID(NOTES, 0, 0)]); rv.rift.note = null;
    onRow(LID(APP, 0, 2)); kd("p");
    assert.deepEqual([rv.rift.pending, rv.rift.note?.text], [null, "Those marks are in several files: mark lines in one file to paste over them"]);
    rv.rift.marks = new Set();
    press(`rift-${NOTES}`); RIFT.hunks = {}; RV();
    // A blank line takes a paste, and J and K step onto the next line the
    // diff shows (a blank one too), and no further.
    await reread([{ ...wasHunks[0], lines: [L(" ", 1, 1, "a();"), L(" ", 2, 2, ""), L("+", null, 3, "b();"), L(" ", 3, 4, "")] }], "p1", "a();");
    onRow(LID(APP, 0, 1));
    host.clipboard = "c();";
    kd("p");
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.at, rv.rift.pending?.anchor], ["below", 2, ""], "a blank line takes a paste");
    kd("J"); assert.equal(rv.rift.pending.at, 3);
    kd("J"); assert.equal(rv.rift.pending.at, 4, "onto a blank line too");
    rv.rift.note = null; kd("J");
    assert.deepEqual([rv.rift.pending.at, rv.rift.note?.text], [4, "That's as far as the diff shows"]);
    kd("K"); kd("K"); kd("K");
    assert.deepEqual([rv.rift.pending.at, rv.rift.pending.anchor], [1, "a();"]);
    // J off a single marked run: below its last line, then on as usual.
    kd("escape");
    rv.rift.marks = new Set([LID(APP, 0, 0), LID(APP, 0, 1)]);
    onRow(LID(APP, 0, 1)); kd("p");
    assert.deepEqual([rv.rift.pending.mode, rv.rift.pending.ranges.length], ["replace", 1]);
    kd("J");
    assert.deepEqual([rv.rift.pending.mode, rv.rift.pending.at, rv.rift.pending.ranges], ["below", 2, null], "J: off the run, below its last line");
    kd("escape"); rv.rift.marks = new Set();
    // Across a gap between two changes, J goes to the next change's first line.
    await reread([{ ...wasHunks[0], lines: [L(" ", 1, 1, "ga();"), L("+", null, 2, "b();")] },
      { ...wasHunks[0], header: "@@ -9,1 +10,1 @@", lines: [L(" ", 9, 10, "j();"), L(" ", 10, 11, "k();")] }], "gap", "ga();");
    onRow(LID(APP, 0, 1)); host.clipboard = "c();"; kd("p");
    kd("J");
    assert.deepEqual([rv.rift.pending.at, rv.rift.pending.anchor], [10, "j();"], "over the gap, onto the next change");
    kd("escape");
    {
      // m on a line of the second change stages that change's lines only.
      await reread([{ ...wasHunks[0], lines: [L(" ", 1, 1, "gb();"), L("+", null, 2, "b();")] },
        { ...wasHunks[0], header: "@@ -9,1 +10,2 @@", lines: [L(" ", 9, 10, "j();"), L("+", null, 11, "k();")] }], "gap2", "gb();");
      onRow(LID(APP, 1, 1)); host.riftCalls = []; rv.rift.marks = new Set();
      kd("m"); await until(() => runs("stage").length && !rv.rift.busy, "staged");
      assert.deepEqual(runs("stage"), [["stage", "--root", "/repo/api", "--path", "src/app.ts", "--lines", "+11", "--json"]],
        "m on a line of the second change: that change's lines, not the first's");
      await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
      unreview();
    }
    await reread([{ ...wasHunks[0], lines: [L(" ", 1, 1, "a();"), L(" ", 2, 2, ""), L("+", null, 3, "b();"), L(" ", 3, 4, "")] }], "p1", "a();");
    onRow(LID(APP, 0, 0)); kd("p");
    assert.deepEqual([rv.rift.pending.at, rv.rift.pending.anchor], [1, "a();"]);
    // Read again with two lines above (an agent's edit): the waiting code
    // follows a() down, and line marks go rather than land on other code.
    rv.rift.marks = new Set([LID(APP, 0, 3)]);
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "new1();"), L("+", null, 2, "new2();"), L(" ", 1, 3, "a();"),
      L(" ", 2, 4, ""), L("+", null, 5, "b();"), L(" ", 3, 6, "")] }], "p2", "new1();");
    assert.deepEqual([rv.rift.pending.at, rv.rift.marks.size], [3, 0], "it followed a(), and the marks went");
    {
      const ids2 = rowIds(RV());
      assert.equal(ids2[ids2.indexOf(`rift-${LID(APP, 0, 2)}`) + 1], "rift-rk:head", "drawn under a(), where a() is now");
      // Its line twice now: it follows the copy nearest where it was (a() at 4, not the one at 12).
      await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "x1();"), L("+", null, 2, "x2();"), L("+", null, 3, "x3();"),
        L(" ", 1, 4, "a();"), L(" ", 2, 5, "")] }, { ...wasHunks[0], header: "@@ -9,1 +12,1 @@", lines: [L(" ", 9, 12, "a();")] }],
        "p2x", "x1();");
      assert.deepEqual([rv.rift.pending.at, rv.rift.pending.lost], [4, false], "a() twice: it follows the nearer one (line 4, not 12)");
      // (Read again as it was: back on a() at 3.)
      await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "new1();"), L("+", null, 2, "new2();"), L(" ", 1, 3, "a();"),
        L(" ", 2, 4, ""), L("+", null, 5, "b();"), L(" ", 3, 6, "")] }], "p2", "new1();");
      assert.equal(rv.rift.pending.at, 3);
      // The line it goes below gone: it can't go in (WON'T FIT), and back
      // again, it goes below it as before.
      await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "other();")] }], "p2y", "other();");
      assert.deepEqual([rv.rift.pending.mode, rv.rift.pending.lost, textOf(withId(RV(), "rift-rk:head"))[0]], ["below", true, "WON'T FIT"],
        "below a line that went: it can't go in");
      await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "new1();"), L("+", null, 2, "new2();"), L(" ", 1, 3, "a();"),
        L(" ", 2, 4, ""), L("+", null, 5, "b();"), L(" ", 3, 6, "")] }], "p2", "new1();");
      assert.deepEqual([rv.rift.pending.at, rv.rift.pending.lost], [3, false], "its line back: below a() again");
    }
    // Over marked runs, the copies follow their runs too.
    kd("escape");
    rv.rift.marks = new Set([LID(APP, 0, 2)]); onRow(LID(APP, 0, 2)); kd("p");
    assert.deepEqual(rv.rift.pending.ranges, [{ first: 3, last: 3, code: "a();" }]);
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "new0();"), L("+", null, 2, "new1();"), L("+", null, 3, "new2();"), L(" ", 1, 4, "a();"),
      L(" ", 2, 5, ""), L("+", null, 6, "b();"), L(" ", 3, 7, "")] }], "p2b", "new0();");
    assert.deepEqual([rv.rift.pending.ranges, rv.rift.pending.lost], [[{ first: 4, last: 4, code: "a();" }], false], "the run followed a()");
    // Its line gone: it can't go in, it says so at the top, and Enter keeps
    // nothing.
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "other();")] }], "p3", "other();");
    {
      const t2 = RV(), ids2 = rowIds(t2);
      assert.equal(rv.rift.pending.lost, true);
      assert.deepEqual(textOf(withId(t2, "rift-rk:head")).slice(0, 2),
        ["WON'T FIT", "1 line waiting: what it goes beside isn't in the diff any more"]);
      assert(ids2.indexOf("rift-rk:head") < ids2.indexOf(`rift-rh:${nOf(APP)}:0`), "at the top of the diff");
    }
    host.riftCalls = []; rv.rift.note = null;
    kd("enter");
    assert.deepEqual([applies().length, rv.rift.note?.text],
      [0, "The lines it goes beside aren't in the diff any more: Esc drops it, then paste it again"]);
    kd("escape");
    assert.equal(rv.rift.pending, null);
    // The \u2713 and \u2715 on its line do what Enter and Esc do.
    await reread(wasHunks, null, "const one = 1;");
    onRow(LID(APP, 0, 0)); host.clipboard = "y();"; kd("p");
    tap(RV(), "rift-drop");
    assert.equal(rv.rift.pending, null, "\u2715 drops it");
    onRow(LID(APP, 0, 0)); kd("p");
    host.riftCalls = [];
    tap(RV(), "rift-keep"); await until(() => !rv.rift.pending, "kept");
    assert.equal(applies().length, 1, "\u2713 keeps it");
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    {
      // While the program makes the change, the bottom line says so, in amber.
      const hookWas = host.execHook, undosWas = [...rv.rift.undos], noteWas = rv.rift.note, clipWas = host.clipboard;
      let release;
      const hold = new Promise(r => { release = r; });
      host.execHook = (command, args, opts) => { const out = hookWas(command, args, opts);
        return /(^|\/)rift$/.test(command) && args[0] === "apply" ? hold.then(() => out) : out; };
      onRow(LID(APP, 0, 0)); host.clipboard = "y();"; kd("p");
      kd("enter");
      await until(() => applies().length === 2, "the change asked of the program");
      const t3 = RV();
      assert.deepEqual([rv.rift.busy, textOf(withId(t3, "rift-foot"))[0], op(withId(t3, "rift-said"), "text_color")?.[0], tip(withId(t3, "rift-foot"))],
        [true, "Changing\u2026", "#ffb547", "Rift is making the change"], "while the program makes the change: Changing\u2026, in amber");
      release();
      await until(() => !rv.rift.pending && !rv.rift.busy, "kept");
      host.execHook = hookWas;
      await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
      // (Its undo goes: the list of Rift's undos is as it was.)
      rv.rift.undos = undosWas; rv.rift.note = noteWas; host.clipboard = clipWas;
    }
    await untilR(() => !rv.rift.loading && !rv.rift.opened.get(APP)?.loading, "read again");
    // Moved with the mouse: its line dragged onto another shows an amber line
    // where it would go (RAM's drag line); let go, it goes there. A drag is a
    // press and moves, with no click.
    onRow(LID(APP, 0, 0)); kd("p");
    const root = () => withId(RV(), "ram-rift");
    const yOf = (id, frac) => {
      let y = 24 * 1.25;
      for (let i = rv.rift.top; i < rv.rift.rows.length; i++) {
        const r = rv.rift.rows[i];
        if (r.id === id) return y + r.h * frac;
        y += r.h;
      }
      throw new Error(`no row ${id}`);
    };
    const at = y => ({ pressed_button: "left", position: { x: 40, y }, local_position: { x: 40, y },
      bounds: { x: 0, y: 0, width: 390, height: 600 }, modifiers: {} });
    {
      const pick = () => down("rift-rk:head");
      pick();
      assert(rv.rift.moving, "a press on its line picks it up");
      root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 4), 0.2)), cx);
      assert.deepEqual(op(withId(RV(), `rift-land-${LID(APP, 0, 4)}`), "bg"), ["#ffb547"], "an amber line above }");
      root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
      assert.deepEqual([rv.rift.moving, rv.rift.pending.mode, rv.rift.pending.at, rv.rift.pending.anchor], [null, "above", 4, "}"]);
      // Let go on a removed line: it stays, and says why.
      rv.rift.note = null;
      pick();
      root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 1), 0.7)), cx);
      root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
      assert.deepEqual([rv.rift.pending.at, rv.rift.note?.text], [4, "Drop it on a line of its own file (not a removed one)"]);
      // A release the window never saw: the next move without the button ends it.
      pick();
      root().handlers.on_window_mouse_move({ ...at(yOf(LID(APP, 0, 0), 0.7)), pressed_button: null }, cx);
      assert.deepEqual([rv.rift.moving, rv.rift.pending.at], [null, 4]);
    }
    kd("escape");
    // Side by side, the waiting code shows too, the width of both sides,
    // under the pair whose new side is its line; a marked pair drags the
    // message's file, as a single line does.
    rv.size = { width: 600, height: 600 };
    host.shared.set("ram.rift.split", true);
    RV();
    const PID = (hi, li) => `rp:${nOf(APP)}:${hi}:${li}`;
    onRow(PID(0, 0)); host.clipboard = "z();"; kd("p");
    {
      const ids2 = rowIds(RV()).filter(id => !/-(left|right)$/.test(id));
      assert.equal(ids2[ids2.indexOf(`rift-${PID(0, 0)}`) + 1], "rift-rk:head", "under the pair it follows");
    }
    kd("escape");
    rv.rift.marks = new Set([PID(0, 2)]);
    RV(); await settle(); RV(); await settle();
    assert.deepEqual(op(withId(RV(), `rift-${PID(0, 2)}`), "drag_paths")?.[0], [rv.rift.out.path], "a marked pair drags the message's file");
    {
      const pair = withId(RV(), `rift-${PID(0, 2)}`);
      const bar = pair.kids.find(k => typeof k === "object" && k && op(k, "absolute") && op(k, "w")?.[0] === 3 * 1.25);
      assert.deepEqual([op(pair, "bg")?.[0], op(bar, "bg")?.[0]], [host.colors.selected, "#ffb547"], "a marked pair: lit, with the amber mark bar");
    }
    {
      // Reviewed lines are darker side by side too.
      stageIn("/repo/api", "src/app.ts", "+2", false);
      const e = rv.rift.opened.get(APP);
      rv.rift.loadEntry(e, cx); await until(() => e.diff?.hunks?.[0]?.lines?.[2]?.reviewed === true, "read again"); RV();
      const right = withId(RV(), `rift-${PID(0, 1)}-right`);
      assert.deepEqual([op(right, "bg")?.[0], op(flatten(right).find(n => op(n, "opacity")), "opacity")?.[0]], ["#0a1c11", 0.62],
        "side by side: a reviewed line's darker wash, its text dimmed");
      unreview();
      rv.rift.loadEntry(e, cx); await until(() => e.diff?.hunks?.[0]?.lines?.[2]?.reviewed === false, "read again"); RV();
    }
    // Read again with other lines (an agent's edit): a pair's mark goes too, rather than landing on other code.
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "top();"), ...wasHunks[0].lines.map(l => ({ ...l, new: l.new === null ? null : l.new + 1 }))] }],
      "p-split", "top();");
    assert.equal(rv.rift.marks.size, 0, "side by side: the marks go when the diff is read again with other lines");
    await reread(wasHunks, null, "const one = 1;");
    rv.rift.marks = new Set([PID(0, 2)]); RV();
    // The clipboard dragged over a pair shows where it would land.
    rv.rift.clip = { over: true, land: { id: PID(0, 2), where: "below" } };
    assert.deepEqual(op(withId(RV(), `rift-land-${PID(0, 2)}`), "bg"), ["#ffb547"], "the amber landing line, on a pair too");
    rv.rift.clip = null;
    host.shared.set("ram.rift.split", false);
    rv.size = { width: 390, height: 600 };
    rv.rift.marks = new Set(); RV();
    // The menu's "Paste below this line" is the line right-clicked, even with
    // lines marked elsewhere ("Paste over" is those).
    rv.rift.marks = new Set([LID(APP, 0, 0)]);
    host.clipboard = "w();";
    rightOn(`rift-${LID(APP, 0, 4)}`);
    rv.kbTake();
    await doIt("below");
    RV(); await settle(); RV();
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.at], ["below", 4], "below the line right-clicked, not over the marked one");
    kd("escape");
    rightOn(`rift-${LID(APP, 0, 4)}`);
    rv.kbTake();
    await doIt("over");
    RV(); await settle(); RV();
    assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.ranges?.map(x => [x.first, x.last])], ["replace", [[1, 1]]], "over: the marked line");
    assert.deepEqual(textOf(withId(RV(), "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to replace line 1"], "one line: line 1");
    {
      // Nothing marked: "Paste over this line" goes over the line right-clicked.
      kd("escape"); rv.rift.marks = new Set();
      rightOn(`rift-${LID(APP, 0, 4)}`);
      rv.kbTake();
      await doIt("over");
      RV(); await settle(); RV();
      assert.deepEqual([rv.rift.pending?.mode, rv.rift.pending?.ranges?.map(x => [x.first, x.last])], ["replace", [[4, 4]]],
        "over, with nothing marked: over the line right-clicked (4), not below it");
      // (Back as it was: code waiting, line 1 marked, for the Esc below.)
      rv.rift.marks = new Set([LID(APP, 0, 0)]);
    }
    kd("escape"); rv.rift.marks = new Set();
    // A right-click on a space's row (or its note) is about that space,
    // wherever the cursor was.
    onRow(LID(APP, 0, 0));
    host.overlays = [];
    rightOn("rift-rs:s1");
    assert.equal(rv.rift.row()?.id, "rs:s1", "the cursor goes to the space right-clicked");
    rv.kbTake();
    spaces[2].folder = "/srv/ops";
    host.shared.set("ram.rift.links", { s0: ["s1", "s2"] });
    await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "re:s2:/srv/ops"), "ops' row");
    onRow(LID(APP, 0, 0));
    rightOn("rift-re:s2:/srv/ops");
    assert.equal(rv.rift.row()?.id, "re:s2:/srv/ops", "and to a space's note right-clicked");
    rv.kbTake();
    spaces[2].folder = "";
    host.shared.set("ram.rift.links", { s0: ["s1"] });
    await untilR(() => !rv.rift.loading && rv.rift.spaces.length === 2, "api and web");
    onRow("rs:s0");
    // A whole change waiting: its bar has no J K (they move code on a line).
    host.clipboard = PATCHED.patch; kd("p"); await until(() => rv.rift.change, "the change waits"); RV();
    assert(!host.shared.get("ram.rift.bar").keys.some(([k]) => k === "J K"), JSON.stringify(host.shared.get("ram.rift.bar").keys));
    rv.rift.note = null; kd("J");
    assert.equal(rv.rift.note?.text, "J and K move code waiting on a line: a whole change goes where its diff says");
    {
      // Whatever would take the change off the screen waits for it too, and says so in its own words.
      const CHANGE = "A change is waiting: Enter keeps it, Esc drops it";
      host.riftCalls = []; host.overlays = [];
      for (const k of ["b", "m", "d", "f", "S", "p"]) {
        rv.rift.note = null; kd(k);
        assert.equal(rv.rift.note?.text, CHANGE, `${k} waits for the change too`);
      }
      rv.rift.note = null; tap(RV(), "rift-rs:s0");
      assert.equal(rv.rift.note?.text, CHANGE, "a click that would fold its space waits for it too");
      await settle(); RV();
      assert.deepEqual([host.shared.get("ram.rift.source") ?? null, rv.rift.typing, rv.rift.fold.has("s0"), host.overlays.length,
        Boolean(rv.rift.change), rv.rift.pending, rv.rift.opened.has(APP)], [null, null, false, 0, true, null, true],
        "nothing moved, and the change still waits");
      assert.deepEqual(host.riftCalls.filter(c => ["scan", "stage", "discard", "grep", "apply", "patch", "places"].includes(c.args[0])), [],
        "nothing asked of the program");
    }
    // The waiting change's menu: keep, drop, undo.
    host.overlays = [];
    withId(RV(), "ram-rift").handlers["on_mouse_down:right"]({ click_count: 1, modifiers: {} }, cx);
    {
      const wp = host.overlays.at(-1).props;
      assert.deepEqual([wp.waiting, wp.bad], [true, false]);
      const wt = R(view({ ...wp, overlay: "oW" }), { ...wp, overlay: "oW" });
      assert.deepEqual(menuItems(wt), ["Keep it", "Drop it", "Undo the last change"]);
    }
    rv.kbTake();
    kd("escape");
    // Where the cursor is decides where a change goes: on web's row, web,
    // even with api's file open.
    await openApp();
    onRow("rs:s1"); host.riftCalls = [];
    host.clipboard = PATCHED.patch; kd("p"); await until(() => rv.rift.change, "the change waits");
    {
      const call = host.riftCalls.find(c => c.args[0] === "patch").args;
      assert.equal(call[call.indexOf("--root") + 1], "/repo/web", JSON.stringify(call));
    }
    kd("escape");
    // A code file from Rift's folder in /tmp (rift-out-<uid>, where there's no
    // $TMPDIR), or one renamed -2, is read for its code too.
    await openApp();
    RIFT.catFiles = { "/tmp/rift-out-501/rift-0badc0de-2.ts": "  q();\n", "/tmp/rift-out/rift-0badc0de.ts": "  const fixed = 2;\n" };
    onRow(LID(APP, 0, 0)); host.clipboard = "/tmp/rift-out-501/rift-0badc0de-2.ts"; kd("p");
    await until(() => rv.rift.pending, "the code waits");
    assert.deepEqual(rv.rift.pending.lines, ["q();"]);
    kd("escape");
    onRow(LID(APP, 0, 2));
    host.clipboard = "/tmp/rift-out/rift-0badc0de.ts";
    kd("p"); await until(() => rv.rift.pending, "the code waits");
    assert.deepEqual(rv.rift.pending.lines, ["const fixed = 2;"], "a code file Rift wrote (a \u21e7-drag carries one), pasted on a line: what's in it");
    kd("escape");
    // On a removed line nothing can go: said.
    onRow(LID(APP, 0, 1)); rv.rift.note = null; host.clipboard = "w();";
    kd("p");
    assert.deepEqual([rv.rift.pending, rv.rift.note?.text], [null, "That line isn't in the file any more: paste onto a line that is"]);
    {
      // The removed line marked alone isn't in the file either: nothing to paste over (not the added line beside it).
      const noteWas = rv.rift.note;
      rv.rift.marks = new Set([LID(APP, 0, 1)]); rv.rift.note = null;
      kd("p");
      assert.deepEqual([rv.rift.pending, rv.rift.note?.text], [null, "Those lines aren't in the file any more: paste onto a line that is"],
        "only a removed line marked: refused");
      rv.rift.marks = new Set(); rv.rift.note = noteWas;
    }
    onRow(LID(APP, 0, 2));
    host.clipboard = "/tmp/rift-out/rift-00000000.ts";
    rv.rift.error = null;
    kd("p"); await until(() => rv.rift.error, "said");
    assert.equal(rv.rift.error.message, "can't read /tmp/rift-out/rift-00000000.ts");
    {
      // A code file's path on the list (no line to put it on): said, and nothing waits.
      const errWas = rv.rift.error, noteWas = rv.rift.note;
      rv.rift.error = null; rv.rift.note = null; rv.rift.marks = new Set();
      onRow("rs:s0");
      host.clipboard = "/tmp/rift-out/rift-0badc0de.ts";
      kd("p"); await settle();
      assert.deepEqual([rv.rift.note?.text, rv.rift.pending], ["Paste a code file on the lines it's for", null], "a code file pasted on the list: refused");
      host.clipboard = "/tmp/rift-out/rift-00000000.ts"; onRow(LID(APP, 0, 2)); rv.rift.error = errWas; rv.rift.note = noteWas;
    }
    rv.rift.error = null;
    // A drag file an agent changed in place is never written over: the same
    // pick again gets a file of its own (-2), and the agent's stays.
    onRow(LID(APP, 0, 2)); RV(); await settle(); RV(); await settle();
    const firstCode = rv.rift.out.codePath;
    host.riftFiles.set(firstCode, "  let x = 2; // the agent's answer\n");
    onRow(LID(APP, 0, 3)); RV(); await settle(); onRow(LID(APP, 0, 2)); RV(); await settle(); RV(); await settle();
    assert.equal(rv.rift.out.codePath, firstCode.replace(/\.ts$/, "-2.ts"), "a file of its own");
    assert.equal(host.riftFiles.get(firstCode), "  let x = 2; // the agent's answer\n", "the agent's file stays as it left it");
    // Until a new pick's files are written, its rows drag nothing (not the
    // last pick's files).
    rv.rift.marks = new Set([LID(APP, 0, 3)]);
    assert.equal(op(withId(RV(), `rift-${LID(APP, 0, 3)}`), "drag_paths"), undefined, "nothing yet");
    {
      // c m before they're written: said, and nothing copied.
      const clipWas = host.clipboard, noteWas = rv.rift.note;
      host.clipboard = "kept"; rv.rift.note = null;
      kd("c"); kd("m");
      assert.deepEqual([rv.rift.note?.text, host.clipboard], ["Not written yet: try again in a moment", "kept"], "c m before the pick's files are written");
      host.clipboard = clipWas; rv.rift.note = noteWas;
    }
    await settle();
    assert(op(withId(RV(), `rift-${LID(APP, 0, 3)}`), "drag_paths"), "then its own");
    rv.rift.marks = new Set();
    // A pick too big to send: nothing red as the cursor passes it, and no
    // second look each frame; c m says so.
    const big = "x".repeat(600 * 1024);
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, big)] }], "big", big);
    rv.rift.error = null; onRow(LID(APP, 0, 0)); RV(); await settle(); RV();
    assert.equal(rv.rift.error, null, "passing it says nothing");
    {
      const before = writes().length; RV(); RV(); await settle();
      assert.equal(writes().length, before, "nor tries again every frame");
    }
    kd("c"); kd("m");
    assert.equal(rv.rift.error?.code, "too_big", "c m: too much to send at once");
    rv.rift.error = null;
    await reread(wasHunks, null, "const one = 1;");
    // d asks about the lines on screen; if the file is read again with other
    // lines before the answer, nothing is thrown away (its numbers would name
    // other lines now): that's said, and d asks again.
    onRow(LID(APP, 0, 2)); host.overlays = [];
    kd("d");
    assert.deepEqual(rv.rift.asking?.items?.map(x => [x.row.id, x.lines.map(l => `${l.kind}${l.kind === "-" ? l.old : l.new}`)]),
      [[APP, ["-2", "+2", "+3"]]], "the lines on screen go with the question");
    rv.kbTake();
    await reread([{ ...wasHunks[0], lines: [L("+", null, 1, "zzz();")] }], "another patch", "zzz();");
    host.riftCalls = []; rv.rift.note = null;
    await doIt("yes");
    RV(); await settle(); RV();
    assert.deepEqual([runs("discard"), rv.rift.note?.text], [[], "It changed while you were asked: nothing was thrown away (d asks again)"],
      "read again with other lines before the answer: nothing thrown away");
    await until(() => !rv.rift.busy, "done");
    await reread(wasHunks, null, "const one = 1;");
    // d on a change's header asks about that change.
    onRow(`rh:${nOf(APP)}:0`); host.overlays = [];
    kd("d");
    assert.deepEqual([host.overlays.at(-1)?.props?.text, rv.rift.asking?.items?.map(x => x.lines.length)], ["Throw away those 3 lines?", [3]],
      "d on a change's header: that change");
    rv.kbTake();
    await doIt("no"); RV(); await settle();
    // Two spaces in one folder: a file marked in both is one file, asked
    // about once.
    spaces[1].folder = "/repo/api";
    rv.rift.closeAll(cx);
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "rf:s1\u0000/repo/api\u0000notes.md"), "both");
    rv.rift.marks = new Set([NOTES, "rf:s1\u0000/repo/api\u0000notes.md"]); RV();
    assert.equal(rv.rift.picks().files.length, 1, "marked in both spaces: one file");
    host.overlays = []; kd("d");
    assert.deepEqual(host.overlays.at(-1)?.props?.items, ["notes.md (new: the file goes)"], "asked about once");
    rv.kbTake();
    await doIt("no"); RV(); await settle();
    spaces[1].folder = "/repo/web";
    rv.rift.marks = new Set();
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.rows.some(r => r.id === "rf:s1\u0000/repo/api\u0000notes.md"), "read");
    // The program names each folder as it was given; its root is the real
    // path, which can be spelled otherwise (/private/tmp, a link, a name's
    // case on the Mac's disk). The space still finds its own answer.
    const wasWeb = RIFT.scans["/repo/web"];
    RIFT.scans["/repo/web"] = { ...wasWeb, root: "/private/repo/web" };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.spaces.find(p => p.s.id === "s1")?.roots[0]?.root === "/private/repo/web", "read");
    {
      const web = rv.rift.spaces.find(p => p.s.id === "s1");
      assert.deepEqual([web?.roots.length, web?.roots[0]?.root, web?.roots[0]?.error ?? null], [1, "/private/repo/web", null],
        "web's own answer, not \u201crift said nothing\u201d");
    }
    RIFT.scans["/repo/web"] = wasWeb;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.spaces.find(p => p.s.id === "s1")?.roots[0]?.root === "/repo/web", "read");
    // The program refusing the whole scan (it died early): each folder still
    // has its row, saying why, and the spaces stay on screen.
    RIFT.scanFails = { rift: 1, kind: "error", code: "git_failed", message: "git isn't installed", help: "brew install git", at: null };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === "re:s0:/repo/api"), "its row");
    assert.deepEqual([textOf(withId(RV(), "rift-re:s0:/repo/api")), rowIds(RV()).filter(id => id.startsWith("rift-rs:"))],
      [["api: git isn't installed"], ["rift-rs:s0", "rift-rs:s1"]], "a scan the program refused: every folder's row says why, under its space");
    RIFT.scanFails = null; rv.rift.error = null;
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === APP), "read");
    // ---- 19. The clipboard dragged in from the strip's button (shared ram.clip.drag) ------
    // The strip's press sets it; Rift's root watches the pointer, and shows
    // where the clipboard would land; let go there, it waits as a paste does.
    await openApp(); rv.rift.marks = new Set(); rv.rift.drop(cx); RV();
    host.clipboard = "  clip();";
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    assert.equal(rv.rift.clip, null, "no drag on its way: a move changes nothing");
    host.shared.set("ram.clip.drag", { at: Date.now() });
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    let t2 = RV();
    assert.deepEqual(rv.rift.clip, { over: true, land: { id: LID(APP, 0, 2), where: "below" } });
    assert.deepEqual(op(withId(t2, `rift-land-${LID(APP, 0, 2)}`), "bg"), ["#ffb547"], "an amber line under the line it would go below");
    assert.equal(textOf(withId(t2, "rift-foot"))[0], "Let go: the clipboard goes below this line (it waits)");
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.25)), cx);
    t2 = RV();
    assert.equal(rv.rift.clip.land.where, "above", "the top half of a line: above it");
    assert.deepEqual([Boolean(withId(t2, `rift-land-${LID(APP, 0, 2)}`)), textOf(withId(t2, "rift-foot"))[0]],
      [true, "Let go: the clipboard goes above this line (it waits)"]);
    root().handlers.on_window_mouse_move(at(yOf(APP, 0.5)), cx);
    t2 = RV();
    assert.deepEqual([rv.rift.clip.land.where, op(withId(t2, "rift-drop-list"), "border_color")?.[0]], ["list", "#ffb547"],
      "over a file's row: the whole list is outlined");
    assert.equal(textOf(withId(t2, "rift-foot"))[0], "Let go: the clipboard as a change, a message or file:line places");
    // Marked lines elsewhere don't take it: it goes where it's let go.
    rv.rift.marks = new Set([LID(APP, 0, 0)]);
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    assert.equal(rv.rift.clip.land.where, "below", "not over the marked line");
    // Out of Rift: no line, nothing outlined.
    root().handlers.on_window_mouse_move({ ...at(10), local_position: { x: 500, y: 10 } }, cx);
    t2 = RV();
    assert.deepEqual([rv.rift.clip.over, flatten(t2).some(n => idOf(n)?.startsWith("rift-land-")), Boolean(withId(t2, "rift-drop-list"))],
      [false, false, false]);
    // Let go below line 2: the clipboard waits there, exactly there (not over
    // the marked line, which stays marked); the drag is over; Rift asks for
    // the keyboard so Enter keeps it here.
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    rv.kb = null; host.keyboard = null; host.calls = [];
    root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
    await until(() => rv.rift.pending, "it waits");
    assert.deepEqual([rv.rift.pending.mode, rv.rift.pending.at, rv.rift.pending.lines, rv.rift.marks.size, host.shared.get("ram.clip.drag"), rv.rift.clip],
      ["below", 2, ["clip();"], 1, null, null]);
    assert.deepEqual(host.calls, [{ name: "pane.go", args: { direction: "left" } }], "with the keyboard");
    await take2("focus");
    assert(rv.kbOn(), "and Herdr hands it over");
    assert.deepEqual(textOf(withId(RV(), "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to put below line 2"]);
    kd("escape");
    assert.equal(rv.rift.pending, null, "Esc drops it");
    // On the list: a diff is a whole change.
    host.clipboard = PATCHED.patch;
    host.shared.set("ram.clip.drag", { at: Date.now() });
    root().handlers.on_window_mouse_move(at(yOf(APP, 0.5)), cx);
    host.riftCalls = [];
    root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
    await until(() => rv.rift.change, "a change waits");
    assert.equal(host.riftCalls.find(c => c.args[0] === "patch")?.args[2], "/repo/api");
    kd("escape");
    // Let go somewhere else in the window: nothing, and the drag is over.
    host.shared.set("ram.clip.drag", { at: Date.now() });
    root().handlers.on_window_mouse_move({ ...at(10), local_position: { x: 500, y: 10 } }, cx);
    root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
    assert.deepEqual([rv.rift.pending, rv.rift.change, host.shared.get("ram.clip.drag")], [null, null, null]);
    {
      // Lines marked elsewhere don't make a file's row a line: plain text let
      // go there is read for the file:line places it names, as a paste on the list is.
      const was = rv.rift.atId, clipWas = host.clipboard;
      rv.rift.marks = new Set([LID(APP, 0, 2)]); rv.rift.note = null;
      host.clipboard = "just some words";
      host.shared.set("ram.clip.drag", { at: Date.now() });
      root().handlers.on_window_mouse_move(at(yOf(APP, 0.5)), cx);
      host.riftCalls = [];
      root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
      await until(() => rv.rift.note || rv.rift.pending, "said");
      assert.deepEqual([runs("places").length, rv.rift.note?.text, rv.rift.pending, rv.rift.change],
        [1, "That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere", null, null],
        "let go on a file's row with a line marked: read for places");
      rv.rift.marks = new Set(); rv.rift.note = null; host.clipboard = clipWas; onRow(was);
    }
    // A drag left over from long ago (two minutes) is ignored.
    host.shared.set("ram.clip.drag", { at: Date.now() - 200000 });
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    assert.equal(rv.rift.clip, null, "a drag older than two minutes is a leftover");
    {
      // Let go below the last row: the list's, from its top (not the line the cursor was on).
      const was = rv.rift.atId, clipWas = host.clipboard, dragWas = host.shared.get("ram.clip.drag");
      onRow(LID(APP, 0, 2)); rv.rift.marks = new Set(); rv.rift.note = null;
      host.clipboard = "just some words";
      host.shared.set("ram.clip.drag", { at: Date.now() });
      root().handlers.on_window_mouse_move(at(yOf(rv.rift.rows.at(-1).id, 1) + 20), cx);
      assert.deepEqual(rv.rift.clip, { over: true, land: { id: null, where: "list" } }, "(below the last row: the whole list)");
      host.riftCalls = [];
      root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
      await until(() => rv.rift.note || rv.rift.pending, "said");
      assert.deepEqual([rv.rift.row()?.id, rv.rift.pending, runs("places").length, rv.rift.note?.text],
        ["rs:s0", null, 1, "That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere"],
        "let go below the rows: the cursor to the top row, and the text read for places (no code waiting on the line it was on)");
      rv.rift.note = null; host.clipboard = clipWas; host.shared.set("ram.clip.drag", dragWas); onRow(was);
    }
    // A move without the button held (a release nobody heard): no landing.
    host.shared.set("ram.clip.drag", { at: Date.now() });
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 2), 0.75)), cx);
    assert.deepEqual(rv.rift.clip?.land, { id: LID(APP, 0, 2), where: "below" }, "(landing below line 2)");
    root().handlers.on_window_mouse_move({ ...at(yOf(LID(APP, 0, 2), 0.75)), pressed_button: null }, cx);
    assert.deepEqual([rv.rift.clip, flatten(RV()).some(n => idOf(n)?.startsWith("rift-land-"))], [null, false],
      "a move without the button: nothing lands");
    assert.equal(host.shared.get("ram.clip.drag"), null,
      "and the drag is over (a release let go outside the window reached nobody): a later drag over Rift can't paste the clipboard");
    {
      // A plain left-drag over Rift after that: no landing, and its release pastes nothing.
      host.clipboard = "should(not, land);";
      root().handlers.on_window_mouse_move({ ...at(yOf(LID(APP, 0, 2), 0.75)), pressed_button: "left" }, cx);
      root().handlers["on_window_mouse_up:left"]({ ...at(yOf(LID(APP, 0, 2), 0.75)), button: "left" }, cx);
      assert.deepEqual([rv.rift.clip, rv.rift.pending], [null, null], "an ordinary drag isn't the clipboard's");
    }
    host.shared.delete("ram.clip.drag");
    // While code waits, the clipboard let go on a line waits its turn too.
    host.clipboard = "v();";
    onRow(LID(APP, 0, 0)); kd("p"); assert(rv.rift.pending);
    host.shared.set("ram.clip.drag", { at: Date.now() });
    root().handlers.on_window_mouse_move(at(yOf(LID(APP, 0, 4), 0.75)), cx);
    rv.rift.note = null;
    root().handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
    assert.deepEqual([rv.rift.note?.text, rv.rift.pending.at, host.shared.get("ram.clip.drag")], [WAITS, 1, null]);
    kd("escape");
    // The file leaving the list while code waits on it (committed, put back
    // by an agent): its diff closes, and the code goes, said.
    await openApp();
    onRow(LID(APP, 0, 0)); host.clipboard = "v();"; kd("p");
    assert(rv.rift.pending);
    RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"], files: apiFiles.filter(f => f.path !== "src/app.ts") };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading && !rv.rift.opened.has(APP), "its diff closed");
    assert.deepEqual([rv.rift.pending, rv.rift.note?.text], [null, "The code waiting for app.ts went: its diff closed"]);
    RIFT.scans["/repo/api"] = { ...RIFT.scans["/repo/api"], files: apiFiles };
    rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read"); RV();
    RIFT.diff.hunks = appHunks(); RIFT.appPatch = null; RIFT.catFiles = null;
    // A long line wrapped is as tall as its rows, so a drop lands on it.
    const long = { kind: "line", id: "x", h: 15 * 1.25, depth: 2, line: { text: "x".repeat(400) } };
    host.shared.set("ram.rift.wrap", true);
    assert(rv.rift.rowHeight(long) >= 3 * long.h, `${rv.rift.rowHeight(long)}: several rows`);
    host.shared.set("ram.rift.wrap", false);
    assert.equal(rv.rift.rowHeight(long), long.h, "one row when it doesn't wrap");
  }
  {
    // ---- What the mutation runs turned up (Dec 3): each of these was a bug ----
    rv.rift.closeAll(cx); rv.rift.marks = new Set(); rv.rift.note = null; rv.rift.error = null; rv.rift.spots = null;
    rv.rift.find = null; rv.rift.filter = ""; rv.rift.settle(cx); RV(); rv.kbTake();
    await untilR(() => !rv.rift.loading, "read");
    {
      // Hidden while a read was under way (the switch to Stack): shown again,
      // the list is read again, since the change it was for won't come twice.
      const hookWas = host.execHook;
      let release, held = false;
      const hold = new Promise(r => { release = r; });
      host.execHook = (command, args, opts) => { const out = hookWas(command, args, opts);
        if (args?.[0] === "scan" && !held) { held = true; return hold.then(() => out); } return out; };
      host.riftCalls = [];
      rv.rift.load(cx);
      await until(() => scans().length === 1 && rv.rift.loading, "a read under way");
      rv.rift.hide();
      release(); await settle();
      host.execHook = hookWas;
      RV();
      await untilR(() => scans().length === 2 && !rv.rift.loading, "read again once shown");
      assert(rv.rift.rows.some(r => r.id === APP), "and its files are there");
    }
    {
      // A folder the program didn't answer for says this run's reason, not
      // an older one still at the bottom (a c m that was too big, say).
      const hookWas = host.execHook;
      host.execHook = (command, args, opts) => {
        const out = hookWas(command, args, opts);
        if (args?.[0] !== "scan" || !out || out.then) return out;
        const j = JSON.parse(out.stdout);
        j.roots = j.roots.filter(r => r.given !== "/repo/web");
        return { ...out, stdout: JSON.stringify(j) };
      };
      rv.rift.error = { code: "too_big", message: "that's too big to copy" };
      rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read");
      const web = rv.rift.roots.find(r => r.root === "/repo/web");
      assert.deepEqual([web?.ok, web?.error?.message], [false, "rift said nothing"], "its own reason, not the one left from before");
      host.execHook = hookWas; rv.rift.error = null;
      rv.rift.load(cx); await untilR(() => !rv.rift.loading && rv.rift.roots.find(r => r.root === "/repo/web")?.ok, "read");
    }
    {
      // A press on a row with nothing of its own to do (a place's "lines …
      // as the file is now") only takes the keyboard: the marks stay (a press
      // on the list itself clears them). A click puts the cursor there.
      RIFT.placesOut = { rift: 1, kind: "places", error: null, places: [{ root: "/repo/api", top: "/repo/api", file: "README.md", lines: [1, 1], note: null }] };
      onRow(APP); host.clipboard = "- README.md:1"; kd("p");
      await until(() => rv.rift.spots && rv.rift.opened.get("rq:0")?.diff, "a place");
      RV();
      const marked = [...rv.rift.marks].sort(), head = `rh:${nOf("rq:0")}:0`;
      assert(marked.length > 0, "(the place's lines are marked)");
      host.stopped = false;
      withId(RV(), `rift-${head}`).handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
      assert.deepEqual([[...rv.rift.marks].sort(), host.stopped], [marked, true], "a press on the place's lines header: the marks stay");
      withId(RV(), `rift-${head}`).handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
      assert.equal(rv.rift.row()?.id, head, "a click puts the cursor on it");
      host.stopped = false;
      withId(RV(), "rift-rq:head").handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
      assert.deepEqual([[...rv.rift.marks].sort(), host.stopped], [marked, true], "a press on the places' own head: the marks stay too");
      kd("escape"); kd("escape");
      assert.equal(rv.rift.spots, null, "(the places put away)");
      RIFT.placesOut = null; rv.kbTake();
    }
    {
      // A change pasted waits with the cursor on its head, and a scan (a
      // change git saw) leaves the cursor there.
      await openApp(); onRow(LID(APP, 0, 2));
      host.clipboard = "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-const one = 1;\n+const one = 2;\n"; kd("p");
      await until(() => rv.rift.change, "the change waits"); RV();
      assert.equal(rv.rift.row()?.id, "rx:head", "the cursor on its head");
      rv.rift.load(cx); await untilR(() => !rv.rift.loading, "read again");
      assert.equal(rv.rift.row()?.id, "rx:head", "and still there after a scan");
      kd("escape");
      assert.equal(rv.rift.change, null);
    }
    {
      // A paste from the menu (no key settles after it): the waiting code's
      // rows go in above the cursor, and the lit row is still the cursor's.
      await openApp(); rv.rift.marks = new Set([LID(APP, 0, 0)]); host.clipboard = "m();"; RV();
      rightOn(`rift-${LID(APP, 0, 3)}`);
      rv.kbTake();
      await doIt("over");
      RV(); await settle(); RV();
      assert.equal(rv.rift.pending?.mode, "replace", "(it waits over the marked line)");
      assert.deepEqual([rv.rift.rows[rv.rift.at]?.id, rv.rift.atId], [LID(APP, 0, 3), LID(APP, 0, 3)], "the lit row is the cursor's own");
      kd("escape"); rv.rift.marks = new Set(); RV();
      // The same for "Paste above this line": its rows go in right above it.
      rightOn(`rift-${LID(APP, 0, 3)}`);
      rv.kbTake();
      await doIt("above");
      RV(); await settle(); RV();
      assert.deepEqual([rv.rift.pending?.mode, rv.rift.rows[rv.rift.at]?.id, rv.rift.atId], ["above", LID(APP, 0, 3), LID(APP, 0, 3)],
        "above the line: the lit row is still the cursor's own");
      kd("escape"); RV();
    }
    {
      // A name's case says nothing: a pasted FIX.JSON is a message (as a drop
      // reads one), asked for as one and kept as one.
      onRow("rs:s0"); host.riftCalls = []; host.clipboard = "/Users/x/FIX.JSON"; kd("p");
      await until(() => rv.rift.change, "it waits");
      assert.deepEqual(runs("patch")[0].slice(0, 5), ["patch", "--root", "/repo/api", "--message", "/Users/x/FIX.JSON"]);
      const undosWere = rv.rift.undos.length;
      host.riftCalls = []; kd("enter"); await until(() => applies().length && !rv.rift.busy, "kept");
      assert.equal(applies()[0].args[3], "--message", "kept as a message too");
      await untilR(() => !rv.rift.loading && [...rv.rift.opened.values()].every(e => !e.loading), "read");
      while (rv.rift.undos.length > undosWere) rv.rift.undos.pop();
    }
    {
      // The SP view moving to another space (follow, a tool's tab) while
      // code waits on a line: the code's space stays on screen until Enter
      // or Esc, so nothing waiting goes without you. A diff that closed only
      // because its space went from Rift opens again when the space is back.
      const linksWere = host.shared.get("ram.rift.links");
      host.shared.set("ram.rift.links", {});
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s0", "api alone");
      await openApp(); onRow(LID(APP, 0, 2)); host.clipboard = "w();"; kd("p");
      assert(rv.rift.pending, "(code waits on app.ts)");
      host.shared.set("ram.sp", SP_WEB);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s1,s0", "web, and api for the code");
      assert.deepEqual([Boolean(rv.rift.pending), rv.rift.opened.has(APP)], [true, true], "the code still waits, its diff open");
      kd("escape");
      assert.equal(rv.rift.pending, null, "Esc drops it");
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s1", "web alone now");
      assert.equal(rv.rift.opened.has(APP), false, "api's diff went with its space");
      host.shared.set("ram.sp", SP_API);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s0", "api again");
      assert(rv.rift.opened.has(APP), "and opened again with it");
      await until(() => rv.rift.opened.get(APP)?.diff, "its diff read");
      // Away again, and b there (another view: every diff closes): when api
      // is back, nothing opens again by itself.
      host.shared.set("ram.sp", SP_WEB);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s1", "web");
      kd("b"); await untilR(() => !rv.rift.loading && rv.rift.source().kind === "todo", "todo");
      kd("b"); await untilR(() => !rv.rift.loading && rv.rift.source().kind === "show", "show");
      kd("b"); await untilR(() => !rv.rift.loading && rv.rift.source().kind === "diff", "diff");
      host.shared.set("ram.sp", SP_API);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s0", "api");
      assert.equal(rv.rift.opened.size, 0, "closed by b in the meantime: it stays closed");
      await openApp();
      // Esc closing every diff: nothing comes back later.
      kd("escape");
      assert.equal(rv.rift.opened.size, 0, "(Esc closed it)");
      host.shared.set("ram.sp", SP_WEB);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s1", "web");
      host.shared.set("ram.sp", SP_API);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.spaces.map(p => p.s.id).join() === "s0", "api");
      assert.equal(rv.rift.opened.size, 0, "closed by you: it stays closed");
      host.shared.set("ram.rift.links", linksWere);
      RV(); await untilR(() => !rv.rift.loading, "as it was");
      rv.kbTake();
    }
    {
      // f, then Esc, with diffs open: the next Esc clears the filter (as the
      // footer says), not the diffs. After another key Esc goes back to its
      // order (the diffs first), and the footer no longer says it clears.
      await openApp(); press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff, "notes too");
      kd("f"); typeIn("app"); kd("escape");
      rv.rift.note = null;
      assert.equal(textOf(withId(RV(), "rift-foot"))[0], "filter \u201capp\u201d: 1 file \u00b7 Esc clears it");
      kd("escape");
      assert.deepEqual([rv.rift.filter, rv.rift.opened.size], ["", 2], "Esc again: the filter goes, the diffs stay");
      kd("f"); typeIn("app"); kd("escape"); kd("j");
      rv.rift.note = null;
      assert.equal(textOf(withId(RV(), "rift-foot"))[0], "filter \u201capp\u201d: 1 file", "a key in between: the next Esc is the diffs'");
      kd("escape");
      assert.deepEqual([rv.rift.filter, rv.rift.opened.size], ["app", 0], "the diffs close first");
      kd("escape");
      assert.equal(rv.rift.filter, "", "then the filter");
      // The same for a find.
      await openApp();
      kd("/"); typeIn("let"); kd("escape");
      assert.equal(rv.rift.find?.text, "let", "(the find kept)");
      kd("escape");
      assert.deepEqual([rv.rift.find, rv.rift.opened.size], [null, 1], "/, Esc, Esc: the find goes, the diff stays");
      kd("escape");
      assert.equal(rv.rift.opened.size, 0);
      rv.kbTake();
    }
    {
      // A shift-click's range takes only rows like the one clicked: files
      // with files (the lines of a diff open between them stay unmarked),
      // lines with lines (a file row in between stays unmarked).
      RIFT.hunks["notes.md"] = [{ header: "@@ -0,0 +1,2 @@", section: "", old_start: 0, old_lines: 0, new_start: 1, new_lines: 2,
        lines: [{ kind: "+", old: null, new: 1, text: "# notes", cut: false, reviewed: false, parts: [part("# notes")] },
          { kind: "+", old: null, new: 2, text: "- one", cut: false, reviewed: false, parts: [part("- one")] }] }];
      rv.rift.closeAll(cx); rv.rift.marks = new Set(); RV();
      press(`rift-${NOTES}`); await until(() => rv.rift.opened.get(NOTES)?.diff?.hunks?.length, "notes' diff"); RV();
      press(`rift-${NOTES}`, { modifiers: { platform: true } });
      press(`rift-${APP}`, { modifiers: { shift: true } });
      assert.deepEqual([...rv.rift.marks].sort(), [APP, NOTES, OLD].sort(), "files only: none of notes' lines");
      rv.rift.marks = new Set();
      await openApp();
      press(`rift-${LID(NOTES, 0, 0)}`);
      press(`rift-${LID(APP, 0, 2)}`, { modifiers: { shift: true } });
      assert.deepEqual([[...rv.rift.marks].some(id => id.startsWith("rf:")), rv.rift.marks.has(LID(NOTES, 0, 1)), rv.rift.marks.has(LID(APP, 0, 0))],
        [false, true, true], "lines only: the lines between, no file row");
      rv.rift.marks = new Set(); rv.rift.closeAll(cx); RIFT.hunks = {}; RV();
      await untilR(() => !rv.rift.loading, "read");
    }
    {
      // A refusal (a review the program said no to) stays at the bottom when
      // an agent's edits read the diffs again; your next key moves on from it.
      await openApp();
      RIFT.stageFails = { rift: 1, kind: "error", code: "conflict", message: "src/app.ts is in a merge conflict",
        help: "git settles that first", at: "/repo/api" };
      onRow(APP); rv.rift.marks = new Set(); rv.rift.error = null; host.riftCalls = [];
      kd("m"); await until(() => runs("stage").length && !rv.rift.busy && rv.rift.error, "refused");
      RIFT.stageFails = null;
      await untilR(() => [...rv.rift.opened.values()].every(e => !e.loading), "(its own re-read)");
      rv.rift.loadDiffs(cx); await untilR(() => [...rv.rift.opened.values()].every(e => !e.loading), "read again, as a git change does");
      assert.equal(rv.rift.error?.message, "src/app.ts is in a merge conflict", "a re-read leaves it");
      kd("j");
      assert.equal(rv.rift.error, null, "the next key moves on");
      rv.rift.closeAll(cx);
    }
    {
      // The menus have c d and c f too (every key has a mouse way): its
      // folder's path, its name. With a line marked, the line menu's p is
      // "Paste over the marked line", as p is in the panel.
      await openApp(); onRow(APP); host.overlays = [];
      rightOn(`rift-${APP}`); rv.kbTake();
      await doIt("dir"); RV(); await settle();
      assert.equal(host.clipboard, "/repo/api/src", "its folder's path");
      rightOn(`rift-${APP}`); rv.kbTake();
      await doIt("name"); RV(); await settle();
      assert.equal(host.clipboard, "app.ts", "its name");
      rv.rift.marks = new Set([LID(APP, 0, 2)]); RV(); host.overlays = [];
      rightOn(`rift-${LID(APP, 0, 3)}`); rv.kbTake();
      const its = RM.riftMenuItems(host.overlays.at(-1).props), of = id => its.find(x => x.id === id);
      assert.deepEqual([of("over")?.key, of("over")?.label, of("below")?.key, of("below")?.keys], ["p", "Paste over the marked line", "", []],
        "p is the panel's p: over the marked line");
      rv.rift.marks = new Set(); rv.rift.closeAll(cx); RV();
    }
    {
      // What Rift had open before a restart or a reload isn't open in a copy
      // that just started: the list the main stick lights is cleared.
      host.shared.set("ram.rift.open", [{ root: "/repo/api", path: "gone.txt" }]);
      const fresh = new RM.Rift({ size: { width: 390, height: 600 } }, { level: () => "meta" });
      assert.deepEqual([fresh.opened.size, host.shared.get("ram.rift.open") ?? null], [0, null], "a new Rift: nothing open, nothing lit");
    }
    {
      // A space with no folder (docs), nothing linked: nothing to read, and
      // the read still ends outside the render that asked for it (Herdr
      // refuses a redraw there); the diffs that were open close. / with no
      // rows finds nothing, and says so.
      await openApp();
      const linksWere = host.shared.get("ram.rift.links");
      host.shared.set("ram.rift.links", {}); host.shared.set("ram.sp", { space: "s3", tab: "tab3-0", pane: null });
      RV(); await settle(); RV(); await settle(); RV();
      assert.deepEqual([rv.rift.rows.length, rv.rift.opened.size, host.shared.get("ram.rift.open") ?? null], [0, 0, null],
        "nothing to read: no rows, and the diffs closed");
      kd("/"); typeIn("x");
      assert.equal(rv.rift.note?.text, "Nothing here has \u201cx\u201d");
      kd("escape"); kd("escape");
      host.shared.set("ram.rift.links", linksWere); host.shared.set("ram.sp", SP_API);
      RV(); await untilR(() => !rv.rift.loading && rv.rift.rows.some(r => r.id === APP), "back");
    }
  }
  // Back to the fixture as it was.
  host.execHook = null; host.riftCalls = []; host.keyboard = null; host.focused = null;
  rv.rift.hide();
  spaces.forEach((s, i) => { s.folder = wasFolders[i]; });
  host.shared.clear(); for (const [k, v] of savedShared) host.shared.set(k, v);
}
console.log("PASS: rift: the SP view's side column (Stack | Rift, ^b d): the SP view's space and the spaces linked to it (@), a space with nothing changed just its row, several diffs open at once with the theme's colours and the words that changed lit, the cursor and marks as Files draws them, a press takes the keyboard and the click acts, Files' keys (marks, w wrap, | side by side), reading again by itself, what the program refuses on one line a click opens; y c j c c c m copy the code, the JSON and the paths, a marked row drags the file they're in (\u21e7: just the code), p pastes code onto a line (over marked runs, a copy each) or a whole change anywhere, J K move it, Enter keeps it and u puts it back; b compares diff, todo and show; m reviews (stages) and d throws away what isn't reviewed, reviewed lines darker; who made each change; f filters (fuzzy), S searches what the changes add; menus at the pointer, off the hint bar");

// ---- The clipboard's button (the strip) and the keyboard per view (main.js) -----------------
{
  const savedShared = new Map(host.shared), wasRaw = host.raw, wasFiles = host.files, tabsWere = spaces[0].tabs.length, panesWere = panes.length;
  Object.assign(host, { spaces, panes, agents: agentList, raw });
  show("s0", "tab0-0");
  host.shared.set("ram.zoom", "space");
  for (const k of ["ram.clip.drag", "ram.clip.edits", "ram.opening", "ram.rift.claim", "ram.files.claim", "ram.rift.on", "ram.files.on",
    "ram.follow", "ram.enter", "ram.frame", "ram.goto"]) host.shared.delete(k);
  host.layout = null; host.focused = null; host.active = true;
  const { hash: hashOf } = await import(await load("mods/ram/rift.js"));
  host.riftWrites = []; host.riftFiles = new Map(); host.tabNews = [];
  host.execHook = (command, args, opts) => {
    // Rift's folder under /tmp, and its writer (as in Rift's own checks).
    if (command === "sh" && String(args[1]).includes("rift-out")) return { code: 0, stdout: "/tmp/rift-out", stderr: "" };
    if (command === "sh" && String(args[1]).includes('while [ -e "$p" ]')) {
      const [text, dir, name] = args.slice(3);
      const dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
      let path = `${dir}/${name}`, n = 1;
      while (host.riftFiles.has(path) && host.riftFiles.get(path) !== text) { n++; path = `${dir}/${stem}-${n}${ext}`; }
      host.riftFiles.set(path, text);
      host.riftWrites.push({ path, text });
      return { code: 0, stdout: path, stderr: "" };
    }
    // The tab Herdr makes for the editor.
    if (command === "herdr-app") { host.tabNews.push(args); return { code: 0, stdout: JSON.stringify({ space: args[args.indexOf("--space") + 1],
      tab: "tabCLIP", terminal: "tCLIP" }), stderr: "" }; }
    void opts;
    return null;
  };
  const timersAt = host.timers.length;
  // A drag of the clipboard left over from before (shared state outlives a
  // restart) goes as the strip's copy starts.
  host.shared.set("ram.clip.drag", { at: Date.now() - 5000 });
  const cv = view({});
  assert.equal(host.shared.get("ram.clip.drag"), null, "a leftover clipboard drag goes when the strip starts");
  cv.size = { width: 1600, height: 74 };
  let cvNext = host.waiting.at(-1);
  const takeCv = async c => { const w = cvNext, before = host.waiting.length; w(c); await settle(); cvNext = host.waiting.slice(before).at(-1); };
  // Every second (the strip copy's timer): the running commands, the clipboard, the editors.
  const secondly = host.timers.slice(timersAt).filter(t => t.ms === 1000);
  assert(secondly.length >= 1, "a timer each second");
  const CV = () => R(cv, {});
  const clip = () => withId(CV(), "ram-clip");
  const svgOf = n => flatten(n).find(x => x.kind === "svg");
  // ---- 19. The button: left of SP\u25b8 and BP\u25b8, dim while the clipboard is empty -------------
  host.clipboard = "";
  let b = clip();
  assert(b, "the clipboard's button");
  assert.deepEqual(withId(CV(), "ram-levels").kids.map(idOf), ["ram-clip", "ram-level-meta", "ram-level-space", "ram-settings-open"],
    "left of SP\u25b8 and BP\u25b8, then RAM's settings");
  assert.deepEqual([op(b, "size")?.[0], op(b, "border_color")?.[0], op(b, "bg"), svgOf(b)?.kids[0], op(svgOf(b), "text_color")?.[0], op(svgOf(b), "size")?.[0]],
    [26 * 1.25, host.colors.input, undefined, "mods/ram/icons/clipboard.svg", host.colors.muted, 14 * 1.25], "dim: nothing on the clipboard");
  assert.equal(tip(b), "The clipboard is empty \u00b7 A selection in a terminal copies itself  ^b y");
  assert.equal(op(b, "drag_paths"), undefined, "nothing to drag");
  assert((await has("mods/ram/icons/clipboard.svg")) && (await read("mods/ram/icons/clipboard.svg")).includes("<svg"), "its icon is there");
  // Polled each second while the window is active.
  host.clipboard = "hello\nworld";
  host.active = false;
  for (const t of secondly) t.fn(cx);
  assert.deepEqual([cv.clipHas, cv.clipText], [false, ""], "not while the window is inactive (as the hover left it: empty)");
  host.active = true;
  for (const t of secondly) t.fn(cx);
  assert.deepEqual([cv.clipHas, cv.clipText], [true, "hello\nworld"], "each second: it has text");
  host.clipboard = "three\nlines\nnow";
  for (const t of secondly) t.fn(cx);
  assert.deepEqual([cv.clipHas, cv.clipText], [true, "three\nlines\nnow"], "other text while it had some: seen each second too");
  assert(tip(clip()).startsWith("The clipboard: 3 lines \u00b7"), tip(clip()));
  {
    // A change the poll sees redraws the strip (the button lights at once); the same text again doesn't.
    let drawn = 0;
    const seeing = { ...cx, notify: () => { drawn++; } };
    host.clipboard = "fresh text";
    for (const t of secondly) t.fn(seeing);
    assert.deepEqual([cv.clipText, drawn > 0], ["fresh text", true], "the poll saw new text: redrawn");
    drawn = 0;
    for (const t of secondly) t.fn(seeing);
    assert.equal(drawn, 0, "the same text again: no redraw");
  }
  host.clipboard = "hello\nworld";
  for (const t of secondly) t.fn(cx);
  b = clip();
  assert.deepEqual([op(b, "border_color")?.[0], op(b, "bg")?.[0], op(svgOf(b), "text_color")?.[0]], ["#ffb547", "#ffb5471f", "#ffb547"], "lit amber");
  assert.equal(tip(b), "The clipboard: 2 lines \u00b7 Click: edit it in your editor (it goes back on the clipboard when you quit)"
    + " \u00b7 Drag: onto a Rift line to paste it there, onto a terminal to type the path of a file holding it  ^b y");
  assert.equal(op(b, "drag_paths"), undefined, "until the pointer comes onto it, there's no file to drag");
  {
    // The write done, the strip redraws at once, so the button carries the file before the pointer leaves it.
    let drawn = 0;
    const seeing = { ...cx, notify: () => { drawn++; }, spawn: fn => cx.spawn(() => fn(seeing)) };
    host.clipboard = "drawn at once"; for (const t of secondly) t.fn(cx);
    await settle();   // (the hovers above finish their writes)
    const writes = host.riftWrites.length;
    b = clip(); b.handlers.on_hover(true, seeing); await settle(); b.handlers.on_hover(false, seeing);
    assert.deepEqual([host.riftWrites.length - writes, drawn > 0, op(clip(), "drag_paths")?.[0]],
      [1, true, [`/tmp/rift-out/clip-${hashOf("drawn at once")}.txt`]], "the file written: redrawn, so the button carries it at once");
    host.clipboard = "hello\nworld"; for (const t of secondly) t.fn(cx);
    host.riftWrites = [];   // (the hovers above wrote their files; the next ones count from here)
  }
  // The pointer onto it: the text goes to Rift's folder (clip-<hash>.txt),
  // and then the button carries that file (a terminal it's dropped on types
  // the path).
  b.handlers.on_hover(true, cx); await settle(); b.handlers.on_hover(false, cx); await settle();
  const file = `/tmp/rift-out/clip-${hashOf("hello\nworld")}.txt`;
  assert.deepEqual(host.riftWrites.map(w => [w.path, w.text]), [[file, "hello\nworld"]], "written once, named after what's in it");
  assert.deepEqual(op(clip(), "drag_paths"), [[file], { on: null }], "the button drags that file");
  b = clip(); b.handlers.on_hover(true, cx); await settle(); b.handlers.on_hover(false, cx);
  assert.equal(host.riftWrites.length, 1, "the same text isn't written again");
  // Hovering reads the clipboard too (a change between two seconds).
  host.clipboard = "one";
  b = clip(); b.handlers.on_hover(true, cx); await settle(); b.handlers.on_hover(false, cx);
  assert.deepEqual([cv.clipText, op(clip(), "drag_paths")?.[0]], ["one", [`/tmp/rift-out/clip-${hashOf("one")}.txt`]], "on hover too");
  assert(tip(clip()).startsWith("The clipboard: 1 line \u00b7"));
  host.clipboard = "hello\nworld";
  for (const t of secondly) t.fn(cx);
  assert.equal(op(clip(), "drag_paths"), undefined, "the text changed since the file was written: that file isn't dragged (the pointer coming back writes the new one)");
  host.clipboard = "hello\nworld";
  for (const t of secondly) t.fn(cx);
  b = clip(); b.handlers.on_hover(true, cx); await settle(); b.handlers.on_hover(false, cx);
  assert.deepEqual(op(clip(), "drag_paths"), [[file], { on: null }]);
  // The press starts the drag: shared ram.clip.drag = { at }, for Rift's root
  // to watch; the press stays here (on the strip it would move the window).
  host.stopped = false;
  clip().handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {}, position: { x: 900, y: 40 } }, cx);
  const drag = host.shared.get("ram.clip.drag");
  assert.deepEqual([typeof drag?.at, Math.abs(Date.now() - (drag?.at ?? 0)) < 2000, Object.keys(drag ?? {}), host.stopped], ["number", true, ["at"], true],
    "a press: the drag announced, with its time");
  // The strip's root sees every release in the window: 60 ms later (Rift,
  // let go on a line, takes it first) the drag is over.
  withId(CV(), "ram-strip").handlers["on_window_mouse_up:left"]({ button: "left" }, cx);
  assert(host.shared.get("ram.clip.drag"), "not at once");
  await settle();
  assert.equal(host.shared.get("ram.clip.drag"), null, "a moment after any release: over");
  // With nothing on the clipboard a press announces nothing.
  host.clipboard = ""; for (const t of secondly) t.fn(cx);
  clip().handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  assert.equal(host.shared.get("ram.clip.drag"), null, "no drag announced");
  host.notes = [];
  clip().handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  assert.deepEqual(host.notes.map(n => n.title), ["The clipboard is empty"], "a click with nothing on it says so");
  host.clipboard = "hello\nworld"; for (const t of secondly) t.fn(cx);
  // A click (the press, then the button up without a drag): the clipboard in
  // $EDITOR, in a tab of its own in the space you work in, labelled with
  // the file; the drag the press announced is taken back.
  host.calls = []; host.hcs = []; host.tabNews = []; host.notes = []; host.riftWrites = [];
  b = clip();
  b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  assert(host.shared.get("ram.clip.drag"), "(the press announced a drag)");
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  assert.equal(host.shared.get("ram.clip.drag"), null, "a click is no drag");
  await settle(); await settle();
  assert.deepEqual(host.tabNews, [["do", "tab.new", "--space", "s0", "--name", "clipboard", "--folder", "/tmp/rift-out",
    "--argv", JSON.stringify(["exec", "sh", "-c", 'exec "${EDITOR:-vi}" "$1"', "sh", file])]], "the editor's tab, on the file");
  assert.deepEqual(host.hcs.at(-1), ["label", "tCLIP", `ram.clip=${file}`], "its terminal labelled with the file");
  {
    const edits = host.shared.get("ram.clip.edits");
    assert.deepEqual([Object.keys(edits), edits[file].nl, edits[file].seen, typeof edits[file].at, edits[file].hash],
      [[file], false, false, "number", hashOf("hello\nworld")],
      "kept in ram.clip.edits: the file, whether the clipboard ended with a newline, not seen running yet, what it was");
  }
  assert.deepEqual([host.shared.get("ram.opening"), host.shared.get("ram.zoom"), host.notes], [null, "space", []]);
  // While its editor runs (a terminal with the label), it's seen; a click
  // then shows that tab instead of opening a second one.
  host.raw = [...raw, { address: "tCLIP", state: "live", created_ms: 9, labels: { "ram.clip": file }, program: { name: "vi" } }];
  spaces[0].tabs.push({ id: "tabCLIP", name: "clipboard", named: true, index: 3, active: false, settled: false, status: null });
  panes.push({ pane: "pCLIP", terminal: "tCLIP", tab: "tabCLIP", title: "vi", status: null, focused: false, program: { name: "vi" }, cwd: "/tmp/rift-out" });
  for (const t of secondly) t.fn(cx);
  assert.equal(host.shared.get("ram.clip.edits")[file].seen, true, "seen running");
  for (const t of secondly) t.fn(cx); await settle();
  assert.deepEqual([host.shared.get("ram.clip.edits")[file]?.seen, host.clipboard], [true, "hello\nworld"],
    "while the editor runs, each second: still kept, nothing put back");
  // The editor's tab is a tool's: shown in the BP view, it never becomes the
  // space's BP (a tab of your own does).
  {
    cv.restoring = null;
    spaces[0].tabs.forEach(t => t.active = t.id === "tab0-1");
    CV(); await settle();
    assert.equal(host.shared.get("ram.bp")?.s0, "tab0-1", "(a tab of yours shown in the BP view is its BP)");
    spaces[0].tabs.forEach(t => t.active = t.id === "tabCLIP");
    CV(); await settle();
    assert.equal(host.shared.get("ram.bp")?.s0, "tab0-1", "the editor's tab isn't a BP");
    spaces[0].tabs.forEach(t => t.active = t.id === "tab0-0");
    CV(); await settle();
  }
  host.calls = []; host.tabNews = [];
  b = clip();
  b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  assert.deepEqual([host.tabNews, host.calls.filter(c => c.name === "tab.select")], [[], [{ name: "tab.select", args: { id: "tabCLIP" } }]],
    "open already: its tab shows, no second one");
  // The editor quits: its terminal gone, what's in the file goes back on the
  // clipboard, without the last newline the editor added (the clipboard had none).
  host.files = { ...(wasFiles ?? {}), [file]: "hello\nworld\nedited\n" };
  host.raw = raw; panes.pop(); spaces[0].tabs.pop();
  for (const t of secondly) t.fn(cx); await settle();
  assert.deepEqual([host.clipboard, host.shared.get("ram.clip.edits"), cv.clipHas, cv.clipText],
    ["hello\nworld\nedited", {}, true, "hello\nworld\nedited"], "back on the clipboard, the editor's last newline dropped");
  {
    // Quit without a change (the file as it was opened, give or take the
    // editor's last newline): nothing goes back, so what was copied since
    // stays on the clipboard.
    const same = "/tmp/rift-out/clip-5a5e5a5e.txt";
    host.files = { ...(host.files ?? {}), [same]: "kept as it was\n" };
    host.shared.set("ram.clip.edits", { [same]: { at: Date.now() - 5000, nl: false, seen: true, hash: hashOf("kept as it was") } });
    host.clipboard = "copied since";
    for (const t of secondly) t.fn(cx); await settle();
    assert.deepEqual([host.clipboard, host.shared.get("ram.clip.edits")], ["copied since", {}],
      "unchanged: nothing put back over what was copied since");
    host.clipboard = "hello\nworld\nedited"; for (const t of secondly) t.fn(cx);
  }
  // Two clicks before the first editor's tab is made: one tab (ram.opening holds the second back).
  host.tabNews = [];
  b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  assert.deepEqual([host.tabNews.length, host.shared.get("ram.opening")], [1, null], "a second click while the first editor's tab is being made opens nothing more");
  host.shared.set("ram.clip.edits", {});
  // One that had a last newline keeps it.
  host.clipboard = "two lines\n"; for (const t of secondly) t.fn(cx);
  host.tabNews = [];
  b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  const file2 = `/tmp/rift-out/clip-${hashOf("two lines\n")}.txt`;
  assert.equal(host.shared.get("ram.clip.edits")[file2]?.nl, true);
  host.raw = [...raw, { address: "tCLIP", state: "live", created_ms: 9, labels: { "ram.clip": file2 }, program: { name: "vi" } }];
  for (const t of secondly) t.fn(cx);
  host.files[file2] = "two lines\nthree\n";
  host.raw = raw;
  for (const t of secondly) t.fn(cx); await settle();
  assert.equal(host.clipboard, "two lines\nthree\n", "the newline the clipboard had stays");
  // An editor that never showed up is let go after 20 s, and nothing is put back.
  host.shared.set("ram.clip.edits", { "/tmp/rift-out/clip-00000000.txt": { at: Date.now() - 30000, nl: false, seen: false } });
  host.files["/tmp/rift-out/clip-00000000.txt"] = "a file nobody edited\n";   // (its file is there, as the write left it)
  for (const t of secondly) t.fn(cx); await settle();
  assert.deepEqual([host.shared.get("ram.clip.edits"), host.clipboard], [{}, "two lines\nthree\n"]);
  host.shared.set("ram.clip.edits", { "/tmp/rift-out/clip-00000000.txt": { at: Date.now() - 5000, nl: false, seen: false } });
  for (const t of secondly) t.fn(cx);
  assert.deepEqual(Object.keys(host.shared.get("ram.clip.edits")), ["/tmp/rift-out/clip-00000000.txt"], "within 20 s it's still waited for");
  host.shared.set("ram.clip.edits", {});
  // A file readTextFile can't read (over its 1 MiB): cat reads it instead.
  {
    const big = "/tmp/rift-out/clip-b1gf1le0.txt", hookWas = host.execHook;
    host.shared.set("ram.clip.edits", { [big]: { at: Date.now() - 5000, nl: true, seen: true } });
    host.execHook = (command, args, opts) => command === "cat" && args[1] === big ? { code: 0, stdout: "x".repeat(40) + "\n", stderr: "" } : hookWas(command, args, opts);
    for (const t of secondly) t.fn(cx); await settle();
    assert.deepEqual([host.clipboard, host.shared.get("ram.clip.edits")], ["x".repeat(40) + "\n", {}], "read by cat when readTextFile can't");
    host.execHook = hookWas;
  }
  host.shared.set("ram.clip.edits", {});
  // In the SP view with e off, the editor's tab opens there (the tool
  // level); a tab running the editor is a tool's tab.
  host.shared.set("ram.zoom", "meta"); host.tabNews = [];
  b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  assert.deepEqual([host.tabNews.length, host.tabNews[0]?.[3], host.shared.get("ram.zoom")], [1, "s0", "meta"], "in the SP view it opens there");
  host.shared.set("ram.clip.edits", {});
  // With e on (^b e), a tool from the SP view opens in the BP view, and the view goes there with it.
  host.shared.set("ram.enter", true); host.tabNews = [];
  b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  assert.deepEqual([host.tabNews.length, host.tabNews[0]?.[3], host.shared.get("ram.zoom")], [1, "s0", "space"], "e on: the editor's tab in the BP view, shown");
  host.shared.delete("ram.enter");
  host.shared.set("ram.clip.edits", {});
  // herdr-app refusing the tab: said, no label, nothing left opening.
  {
    const hookWas = host.execHook;
    host.execHook = (command, args, opts) => command === "herdr-app" ? { code: 1, stdout: "", stderr: "no such space\n" } : hookWas(command, args, opts);
    host.notes = []; host.hcs = []; host.tabNews = [];
    b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
    withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
    await settle(); await settle();
    assert.deepEqual([host.notes.map(n => [n.title, n.body, n.level]), host.hcs.filter(h => h[0] === "label"), host.shared.get("ram.opening")],
      [[["Couldn't open the clipboard", "no such space", "error"]], [], null], "the tab refused: said, no label, nothing left opening");
    host.execHook = hookWas;
  }
  host.shared.set("ram.zoom", "meta"); CV(); await settle();   // (back in the SP view, as these checks found it)
  host.shared.set("ram.clip.edits", {});
  {
    // In the SP view the space on screen is SP's (api), and you can work in
    // another (web): the editor opens where you work, as lazygit does.
    assert.equal(host.spaces.find(s => s.active)?.id, "s0", "(api on screen)");
    host.shared.set("ram.frame", "s1"); host.tabNews = [];
    b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
    withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
    await settle(); await settle();
    assert.deepEqual(host.tabNews.map(a => a.slice(0, 6)), [["do", "tab.new", "--space", "s1", "--name", "clipboard"]],
      "the SP view on api, your work in web: the editor opens in web");
    host.shared.set("ram.clip.edits", {});
  }
  // It opens in the space you work in (the frame), wherever the window is.
  // (In the space level that is the space on screen too: web shows, so
  // nothing that follows the shown place moves the frame back to api.)
  const spacesWere = host.spaces;
  host.spaces = host.spaces.map(s => ({ ...s, active: s.id === "s1" }));
  host.shared.set("ram.zoom", "space"); host.shared.set("ram.frame", "s1"); host.tabNews = [];
  b = clip(); b.handlers["on_mouse_down:left"]({ button: "left", click_count: 1, modifiers: {} }, cx);
  withId(CV(), "ram-clip").handlers.on_click({ button: "left", click_count: 1, modifiers: {} }, cx);
  await settle(); await settle();
  assert.deepEqual(host.tabNews.map(a => a.slice(0, 6)), [["do", "tab.new", "--space", "s1", "--name", "clipboard"]], "the frame's space: web");
  host.spaces = spacesWere;
  host.shared.delete("ram.frame");
  host.shared.set("ram.clip.edits", {});
  host.shared.set("ram.zoom", "space");
  // ^b y runs it too (keys.json: y is prefix.ram.clip; the bar labels it clipboard).
  assert.equal(keysFile[`mod:${BAR}`].y, `${BAR}.ram.clip`, "y after ^b");
  {
    host.props = { overlay: "oBar" };
    host.shared.set("layout", "ram");
    const bar2 = new Prefix(); bar2.init({}, cx2);
    const barText = textOf(bar2.render(cx2));
    assert(barText.some((x, i) => x === "y" && barText[i + 1] === "clipboard"), `y clipboard on the bar: ${barText.join(" ")}`);
  }
  host.tabNews = [];
  await takeCv("clip"); await settle();
  assert.deepEqual(host.tabNews.map(a => a.slice(0, 6)), [["do", "tab.new", "--space", "s0", "--name", "clipboard"]], "^b y: the editor, as a click");
  host.shared.set("ram.clip.edits", {});
  // ---- 20. The keyboard per view: each view remembers whether its column had it --------
  {
    host.shared.set("ram.zoom", "meta");
    host.shared.set("ram.rift.on", {}); host.shared.set("ram.files.on", {});
    const kv = view({ role: "side" });
    let kvNext = host.waiting.at(-1);
    const takeKv = async c => { const w = kvNext, before = host.waiting.length; w(c); await settle(); kvNext = host.waiting.slice(before).at(-1); };
    kv.size = { width: 390, height: 700 };
    kv.gitInfo.tick = () => {};
    const KV2 = () => R(kv, { role: "side" });
    const asks = () => host.calls.filter(c => c.name.startsWith("pane."));
    // (A handback or a keyboard from a moment ago, aged, so the test's own
    // speed doesn't count as "just now".)
    const age = () => { if (kv.kb) kv.kb.since -= 1000; if (kv.kbHanded) kv.kbHanded -= 1000; };
    KV2();
    assert.deepEqual([kv.kbLvl, kv.kbIn], ["meta", {}], "the first draw notes the view");
    assert.equal(typeof kv.kbView, "function"); assert.equal(typeof kv.kbBack, "function");
    // The column has the keyboard in the SP view; the BP view is shown and
    // Herdr focuses its pane: the column noted it had it, and in the BP view
    // (where it didn't) nothing is asked.
    await takeKv("focus"); age();
    assert(kv.kbOn(), "(the column has the keyboard)");
    host.calls = [];
    host.shared.set("ram.zoom", "space");
    KV2();
    assert.deepEqual([kv.kbIn, kv.kbFrom?.was, kv.kbLvl, typeof kv.kbFrom?.at], [{ meta: true }, "meta", "space", "number"],
      "leaving the SP view: the column had it there");
    host.keyboard = null;   // (Herdr focused the BP view's pane)
    await settle();
    assert.deepEqual([kv.kbOn(), asks()], [false, []], "in the BP view the terminal keeps it: nothing asked");
    // Back to the SP view: 400 ms after arriving, the column claims it back
    // (kbClaim: pane.go left).
    host.shared.set("ram.zoom", "meta");
    KV2();
    assert.deepEqual(kv.kbIn, { meta: true, space: false });
    await settle();
    assert.deepEqual(asks(), [{ name: "pane.go", args: { direction: "left" } }], "the SP view's column had it: claimed back");
    await takeKv("focus"); age();
    assert.deepEqual([kv.kbOn(), kv.kbIn], [true, { meta: true, space: false }],
      "the \"focus\" that answers the column's own claim isn't ^b's handback: the BP view's memory stays");
    // Herdr didn't move it (a zoomed tab, say): where the terminal had it,
    // the column hands it over (kbLeave).
    host.shared.set("ram.zoom", "space"); KV2();
    host.calls = [];
    await settle();
    assert.deepEqual([asks(), kv.kbOn()], [[{ name: "pane.go", args: { direction: "right" } }], false],
      "the BP view's terminal had it: handed over (no focused pane known: to the right)");
    host.keyboard = null;
    // Handed back as ^b's bar closes within a second after the change: that
    // counts as the view left having had it.
    host.shared.set("ram.zoom", "meta"); KV2(); host.calls = []; await settle();
    assert.deepEqual(asks(), [{ name: "pane.go", args: { direction: "left" } }], "(claimed back in the SP view)");
    await takeKv("focus"); age();
    host.keyboard = null; kv.kb = null;   // (^b's bar took the keyboard)
    host.calls = [];
    host.shared.set("ram.zoom", "space"); KV2();
    assert.deepEqual(kv.kbIn, { meta: false, space: false }, "as the view changed, nobody knew the column had it");
    // (The bar closed: Herdr hands the keyboard back to the column; then,
    // 400 ms after the change, kbBack.)
    await takeKv("focus");
    assert.deepEqual([kv.kbIn, asks(), kv.kbOn()], [{ meta: true, space: false }, [{ name: "pane.go", args: { direction: "right" } }], false],
      "the handback within 1 s: the SP view had it after all; in the BP view it goes to the terminal");
    host.keyboard = null; age();
    host.shared.set("ram.zoom", "meta"); KV2(); host.calls = []; await settle();
    assert.deepEqual(asks(), [{ name: "pane.go", args: { direction: "left" } }], "back in the SP view: claimed");
    await takeKv("focus"); age();
    // A handback just before the change (within 600 ms) counts too.
    host.keyboard = null; kv.kb = null; kv.kbHanded = Date.now() - 100;
    host.shared.set("ram.zoom", "space"); KV2();
    assert.deepEqual(kv.kbIn, { meta: true, space: false }, "handed back 100 ms before: the SP view had it");
    await settle(); host.calls = [];
    // A claim since (^b d, ^b F, a click in the column) wins: kbBack leaves it.
    host.shared.set("ram.rift.claim", Date.now());
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [], "a newer ^b d: its claim decides, not the view's memory");
    host.shared.delete("ram.rift.claim");
    // So does a newer ^b F (Files' claim).
    await takeKv("focus"); age();
    host.shared.set("ram.zoom", "space"); KV2(); host.keyboard = null; await settle();
    assert.equal(kv.kbIn.meta, true, "(the SP view's column had it)");
    host.shared.set("ram.files.claim", Date.now()); host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [], "a newer ^b F: its claim decides too");
    host.shared.delete("ram.files.claim");
    // Follow on in the SP view with an agent blocked: left alone too.
    await takeKv("focus"); age();
    host.shared.set("ram.zoom", "space"); KV2(); host.keyboard = null; await settle();
    assert.equal(kv.kbIn.meta, true);
    host.shared.set("ram.follow", true);
    assert(agentList.some(a => a.status === "blocked"), "(an agent needs you)");
    host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [], "follow is taking SP to an agent: nothing claimed");
    host.shared.set("ram.follow", false);
    await takeKv("focus"); age();
    host.shared.set("ram.zoom", "space"); KV2(); host.keyboard = null; await settle(); host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [{ name: "pane.go", args: { direction: "left" } }], "follow off: claimed as before");
    await takeKv("focus"); age();
    // The side column hidden in the view arrived in: nothing claimed (and
    // the column lets go if it holds the keyboard).
    host.shared.set("ram.zoom", "space"); KV2(); host.keyboard = null; await settle();
    host.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "block", hidden: true }] };
    host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [], "the column hidden: nothing claimed");
    host.layout = null;
    // A view change while the view's memory is the same view (a redraw):
    // nothing happens.
    host.calls = [];
    KV2(); KV2(); await settle();
    assert.deepEqual([asks(), kv.kbLvl], [[], "meta"]);
    // The stamp is the "focus" itself: handed back (^b h), the terminal
    // given it again at once (Esc), then the view changes within 600 ms: the
    // SP view had it.
    await takeKv("focus");
    host.keyboard = null; kv.kb = null;
    host.calls = [];
    host.shared.set("ram.zoom", "space"); KV2();
    assert.deepEqual(kv.kbIn, { meta: true, space: false }, "a \"focus\" just before the change (no stamp set by hand): the SP view had it");
    await settle();
    assert.deepEqual(asks(), [], "(the BP view's terminal keeps it)");
    age();   // (that handback is old news now)
    // follow holds only the SP view's claim: with it on and an agent waiting,
    // the BP view still hands the column's keyboard to the terminal.
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    await takeKv("focus"); age();
    assert(kv.kbOn(), "(the column has it in the SP view)");
    host.shared.set("ram.follow", true); host.calls = [];
    host.shared.set("ram.zoom", "space"); KV2(); await settle();
    assert.deepEqual([asks(), kv.kbOn()], [[{ name: "pane.go", args: { direction: "right" } }], false],
      "follow on, an agent waiting, the BP view: handed to the terminal as ever");
    host.shared.set("ram.follow", false); host.keyboard = null;
    // Two changes before the first settles (BP\u25b8 then SP\u25b8 at once, say):
    // the first kbBack is for a view that already went and does nothing; the
    // last one acts, and the column gets the keyboard back where it had it.
    await takeKv("focus"); age();
    assert(kv.kbOn(), "(the column has it in the BP view)");
    host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2();
    host.keyboard = null;   // (Herdr focused the SP view's pane)
    host.shared.set("ram.zoom", "space"); KV2();
    await settle();
    assert.deepEqual([asks(), kv.kbIn], [[{ name: "pane.go", args: { direction: "left" } }], { meta: false, space: true }],
      "two changes at once: only the last counts, and the BP view's column had it: claimed back");
    await takeKv("focus"); age(); host.keyboard = null; kv.kb = null;
    // ^b d from the BP view (a claim, the SP view): its "focus" answers the
    // claim, not ^b's bar closing after the change, so the BP view's memory
    // (the terminal had it) stays, and going back hands the keyboard over.
    host.shared.set("ram.rift.claim", Date.now()); host.calls = [];
    host.shared.set("ram.zoom", "meta"); KV2(); await settle();
    assert.deepEqual(asks(), [], "(the claim decides)");
    await takeKv("focus"); age();
    assert.equal(kv.kbIn.space, false, "the \"focus\" that answers ^b d's claim isn't a handback: the BP view's memory stays");
    host.shared.delete("ram.rift.claim"); host.calls = [];
    host.shared.set("ram.zoom", "space"); KV2(); await settle();
    assert.deepEqual([asks(), kv.kbOn()], [[{ name: "pane.go", args: { direction: "right" } }], false], "back in the BP view: the terminal had it, handed over");
    host.keyboard = null;
    {
      // A click in the column just after a view change, before it settles
      // (400 ms): the click's claim wins, and the "focus" that answers it
      // isn't taken for the view left having had the keyboard.
      kv.kb = null; age();
      kv.kbIn = { meta: false, space: false };
      host.calls = [];
      host.shared.set("ram.zoom", "meta"); KV2();
      kv.kbClaim();
      await takeKv("focus"); age();
      assert.deepEqual([kv.kbOn(), kv.kbIn, asks()], [true, { meta: false, space: false }, [{ name: "pane.go", args: { direction: "left" } }]],
        "a click right after the change: the column keeps the keyboard, and the BP view still remembers its terminal had it");
      host.calls = [];
      host.shared.set("ram.zoom", "space"); KV2(); await settle();
      assert.deepEqual([asks(), kv.kbOn()], [[{ name: "pane.go", args: { direction: "right" } }], false], "back in the BP view: handed to its terminal");
      host.keyboard = null;
    }
    {
      // A redraw is no view change. Drawn while the column has the keyboard,
      // then Herdr moves the keyboard alone (a click in a terminal, which
      // doesn't redraw the column): nothing takes it back.
      await takeKv("focus"); age();
      assert(kv.kbOn(), "(the column has the keyboard)");
      host.calls = [];
      KV2();
      host.keyboard = null;   // (a click in a terminal: Herdr focused it)
      await settle(); await settle();
      assert.deepEqual([asks(), kv.kbOn()], [[], false], "a redraw, then the keyboard went to a terminal: it stays there");
    }
  }
  // Back to the fixture as it was.
  host.execHook = null; host.files = wasFiles; host.raw = wasRaw; host.keyboard = null; host.focused = null; host.layout = null;
  host.clipboard = null; host.tabNews = [];
  spaces[0].tabs.length = tabsWere; panes.length = panesWere;
  host.shared.clear(); for (const [k, v] of savedShared) host.shared.set(k, v);
}
console.log("PASS: the clipboard's button (left of SP\u25b8, lit while the clipboard has text, polled each second and on hover): hovering writes the text to Rift's folder and the button drags that file, a press announces the drag to Rift (ram.clip.drag, over 60 ms after any release), a click or ^b y opens it in $EDITOR in a tool tab and the file goes back on the clipboard when the editor quits; each view remembers whether its side column had the keyboard and gives it back there (kbView, kbBack), unless a newer ^b d / ^b F claim, follow or a hidden column says otherwise");

delete globalThis.__ramFixture;
delete globalThis.localStorage;
