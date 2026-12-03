// Rift end to end: the panel (mods/ram/rift.js) driving the real rift
// program over real git repositories in $TMPDIR. Nothing about the reading
// is stubbed: git runs, the program runs, and what the panel draws is
// compared with what the repository actually holds (git's own index and
// files, byte for byte). Only the window is a stand-in (no GPUI).
//   node tests/rift-e2e.mjs                                  (Node 22+, a Mac or Linux)
//   RAM_HOME=~/.config/herdr-app node tests/rift-e2e.mjs     an installed copy
//   RIFT_BIN=~/Repos/rift/target/release/rift node tests/rift-e2e.mjs
// Everything the run writes (the repositories, Rift's rift-out and the
// program's rift-undo folders) goes under one ram-rift-e2e.* folder in
// $TMPDIR, removed at the end.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, realpathSync, renameSync, unlinkSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = (process.env.RAM_HOME ?? fileURLToPath(new URL("..", import.meta.url))).replace(/\/+$/, "");
const TMP = realpathSync((process.env.TMPDIR ?? "/tmp").replace(/\/+$/, ""));
const RIFT = process.env.RIFT_BIN ?? null;
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const before = new Set(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.")));
const CYAN = "#6fe3d3", AMBER = "#ffb547", GREEN = "#7dff9b", RED = "#ff5f6d";
// The washes a changed line gets (rift.js): not reviewed, and reviewed (darker).
const ADD_BG = "#0d2e18", DEL_BG = "#3a1016", ADD_BG_OK = "#0a1c11", DEL_BG_OK = "#210c10";

// ---- Herdr's calls: exec for real, the rest recorded --------------------------------
// Every exec is counted so a test can wait for the work a draw set off: once,
// even when a program that isn't there makes the spawn both fail and close (a
// miscount here let a test read a half-done panel).
let inflight = 0;
const host = globalThis.__rift = {
  props: {}, shared: new Map(), calls: [], overlays: [], spaces: [], execs: [], clipboard: null,
  exec(command, args = [], opts = {}) {
    host.execs.push({ command, args, opts });
    inflight++;
    let done = false;
    const over = () => { if (!done) { done = true; inflight--; } };
    return new Promise((resolve, reject) => {
      const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
        GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "t@t" };
      const p = spawn(command, args, { cwd: opts.cwd || process.env.HOME, env, stdio: ["ignore", "pipe", "pipe"] });
      const out = [], err = [];
      p.stdout.on("data", d => out.push(d));
      p.stderr.on("data", d => err.push(d));
      p.on("error", e => { over(); reject(new Error(`cannot run ${command}: ${e.message}`)); });
      p.on("close", code => { over(); resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8") }); });
    });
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
  export const exec = (c, a, o) => host.exec(c, a, o), readTextFile = async () => null, writeTextFile = async () => null;
  export const watchFolder = () => Object.assign(new Promise(() => {}), { cancel() {} });
  export const props = () => host.props, theme = () => host.colors, settings = () => ({ zoom: 1, font_family: "JetBrains Mono" });
  export const shared = k => host.shared.get(k), setShared = (k, v) => { host.shared.set(k, v); return null; };
  export const run = (name, args) => { host.calls.push({ name, args }); return null; };
  export const closeOverlay = () => null, openOverlay = spec => { host.overlays.push(spec); return "o1"; }, notify = () => "n1";
  export const home = () => process.env.HOME, keys = () => [], panes = () => [], focused = () => host.focused ?? null, spaces = () => host.spaces;
  export const terminals = () => host.terms ?? [], agents = () => host.agents ?? [];
  export const window = () => ({ active: true, platform: process.platform === "darwin" ? "macos" : "linux", buttons: false });
  export const openKeys = () => null;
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

// The tests' cx: a task's (good across awaits); a task that throws fails the run.
host.errors = [];
const report = e => host.errors.push(e);
const cx = { notify() {}, spawn: fn => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } return { cancel() {} }; },
  stop_propagation() {}, write_to_clipboard(t) { host.clipboard = t; }, read_from_clipboard: () => host.clipboard,
  sleep: ms => new Promise(r => setTimeout(r, ms ?? 0)),
  timer: { after: (ms, fn) => setTimeout(() => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } }, 0), every: () => {} },
  focus_handle: () => ({ focus() {}, is_focused: () => false }) };
const settle = async () => { let quiet = 0; for (let i = 0; i < 4000 && quiet < 6; i++) { await sleep(2); quiet = inflight ? 0 : quiet + 1; } };
let checks = 0;
const ok = (what, fn) => fn().then(() => {
  if (host.errors.length) throw new Error(`a task failed in "${what}": ${host.errors.splice(0).map(e => e?.stack ?? e).join("\n---\n")}`);
  console.log(`ok ${++checks} - ${what}`);
});
const flatten = tree => typeof tree === "object" && tree ? [tree, ...tree.kids.flatMap(flatten)] : [];
const idOf = n => n?.ops?.find(([key]) => key === "id")?.[1];
const withId = (tree, id) => flatten(tree).find(n => idOf(n) === id);
const op = (n, key) => n?.ops.find(([k]) => k === key)?.slice(1);
const textOf = tree => flatten(tree).flatMap(n => n.kids.filter(k => typeof k === "string"));
// A part's hint (ui.js hint()): the pointer comes onto it and the shared hint
// list says its words; then it leaves again.
const tip = n => {
  const on = n?.handlers?.on_hover;
  if (!on) return undefined;
  on(true, cx);
  const got = (host.shared.get("ram.hint") ?? []).find(x => x.id === idOf(n)) ?? null;
  on(false, cx);
  return got ? got.text + (got.key ? `  ${got.key}` : "") : undefined;
};
// GPUI's order for a click: the press (on_mouse_down) on the part, then, as
// the button comes up without a drag, on_click on the same part. A press
// alone is how a drag begins. The press only claims the keyboard in Rift; the
// click acts.
const EV = { button: "left", click_count: 1, modifiers: {}, position: { x: 0, y: 0 } };
const pressIn = (drawFn, id, ev = {}) => { const n = withId(drawFn(), id); assert(n, `no ${id}`);
  assert(n.handlers["on_mouse_down:left"], `${id} takes no press`); n.handlers["on_mouse_down:left"]({ ...EV, ...ev }, cx); };
const clickIn = (drawFn, id, ev = {}) => { pressIn(drawFn, id, ev); const n = withId(drawFn(), id); assert(n?.handlers.on_click, `${id} takes no click`);
  n.handlers.on_click({ ...EV, ...ev }, cx); };
const changed = l => l.kind === "+" || l.kind === "-";
// The one git way of knowing: what's in the index, the files, and the status.
const gitRun = async (cwd, ...args) => {
  const r = await host.exec("git", args, { cwd });
  assert.equal(r.code, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};
const text = lines => `${lines.join("\n")}\n`;

// ---- Two real repositories, and a folder that isn't one ----------------------------
const root = mkdtempSync(join(TMP, "ram-rift-e2e."));
const api = join(root, "api"), web = join(root, "web"), plain = join(root, "plain");
// Rift's own folder (rift-out) and the program's (rift-undo) go under this
// run's folder too: $TMPDIR for everything the panel and the program run.
mkdirSync(join(root, "tmp"));
process.env.TMPDIR = join(root, "tmp");
const git = (cwd, ...args) => gitRun(cwd, ...args);
try {
  for (const dir of [api, web, plain]) mkdirSync(dir);
  await git(api, "init", "-q", "-b", "main", ".");
  writeFileSync(join(api, "app.ts"), "const one = 1;\nlet x = 1;\nconsole.log(x);\n");
  mkdirSync(join(api, "src"));
  writeFileSync(join(api, "src", "lib.rs"), "fn main() {\n    let v = 1;\n}\n");
  writeFileSync(join(api, "gone.md"), "# bye\n");
  await git(api, "add", "-A");
  await git(api, "commit", "-qm", "first");
  await git(web, "init", "-q", "-b", "main", ".");
  writeFileSync(join(web, "index.html"), "<p>hi</p>\n");
  await git(web, "add", "-A");
  await git(web, "commit", "-qm", "first");
  writeFileSync(join(plain, "notes.txt"), "just a folder\n");
  // What changed since that commit.
  writeFileSync(join(api, "app.ts"), "const one = 1;\nlet x = 2;\n// added\nconsole.log(x);\n");
  writeFileSync(join(api, "fresh.txt"), "one\ntwo\n");
  unlinkSync(join(api, "gone.md"));

  // The window shows web (its active space), but SP, the tab the SP view
  // shows (shared ram.sp, pointers.js spPlace()), is api's: Rift goes by SP,
  // and shows api and the spaces linked to it (shared ram.rift.links).
  host.spaces = [
    { id: "s0", name: "api", index: 1, active: false, machine: null, folder: api, tabs: [{ id: "t-api", active: true }] },
    { id: "s1", name: "web", index: 2, active: true, machine: null, folder: web, tabs: [{ id: "t-web", active: true }] },
    { id: "s2", name: "plain", index: 3, active: false, machine: null, folder: plain, tabs: [{ id: "t-plain", active: true }] },
  ];
  host.shared.set("ram.sp", { space: "s0", tab: "t-api", pane: null });
  host.shared.delete("ram.rift.links");
  // The side column's stand-in: what Rift asks of it.
  const view = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
    gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
  const rift = new R.Rift(view, { level: () => "meta" });
  if (RIFT) rift.bins[""] = RIFT;
  const draw = () => rift.render(view.size.width, view.size.height, cx);
  const rows = () => { const t = draw(); return flatten(withId(t, "rift-list")).map(idOf).filter(id => id?.startsWith("rift-r")); };
  const keyOf = path => `rf:s0\u0000${realpathSync(api)}\u0000${path}`;
  const fileRow = path => `rift-${keyOf(path)}`;
  // An open diff's own number, in its rows' ids (rl:<n>:<hunk>:<line>).
  const nOf = path => { const e = rift.opened.get(keyOf(path)); assert(e, `${path} is open`); return e.n; };
  const press = (id, ev = {}) => pressIn(draw, id, ev);
  const click = (id, ev = {}) => clickIn(draw, id, ev);
  const scans = () => host.execs.filter(e => e.args[0] === "scan");

  await ok("by default only the space the SP view shows is scanned (not the one on screen); SP moving moves Rift; linking the others puts their folders in the same run", async () => {
    draw();
    await settle();
    let t = draw();
    assert.equal(scans().length, 1, `${scans().length} scans`);
    assert.deepEqual(scans()[0].args.filter(a => a !== "--json"), ["scan", "--root", api], "SP's space's folder, nothing else");
    assert.deepEqual(rift.shownSpaces().map(s => s.id), ["s0"], "api, though web is the space on screen");
    assert.deepEqual(rows(), ["rift-rs:s0", fileRow("app.ts"), fileRow("fresh.txt"), fileRow("gone.md")], "api and its files: no other space");
    // Nothing linked: the top row's link button is dim, with no count.
    assert.deepEqual([op(withId(t, "rift-links"), "border_color")?.[0], op(withId(t, "rift-links"), "bg"), textOf(withId(t, "rift-links"))],
      [host.colors.input, undefined, ["mods/ram/icons/link.svg"]]);
    assert.equal(rift.error, null, rift.error?.message);
    // SP goes to web's tab: the next draw reads web, and only web.
    host.execs = [];
    host.shared.set("ram.sp", { space: "s1", tab: "t-web", pane: null });
    draw();
    await settle();
    assert.deepEqual(scans().map(e => e.args.filter(a => a !== "--json")), [["scan", "--root", web]]);
    assert.deepEqual(rows(), ["rift-rs:s1"], "web, with nothing changed: just its row");
    // SP's tab closed: Rift shows the space on screen (web still), and reads nothing again.
    host.execs = [];
    host.shared.set("ram.sp", { space: "s0", tab: "t-closed", pane: null });
    draw();
    await settle();
    assert.deepEqual([rift.shownSpaces().map(s => s.id), scans()], [["s1"], []]);
    // SP back on api's tab.
    host.shared.set("ram.sp", { space: "s0", tab: "t-api", pane: null });
    draw();
    await settle();
    assert.deepEqual(scans().map(e => e.args.filter(a => a !== "--json")), [["scan", "--root", api]]);
    assert.deepEqual(rows(), ["rift-rs:s0", fileRow("app.ts"), fileRow("fresh.txt"), fileRow("gone.md")]);
    // web and plain linked to api (shared ram.rift.links, as @'s menu writes it):
    // the next draw notices, and one run covers every folder shown.
    host.execs = [];
    host.shared.set("ram.rift.links", { s0: ["s1", "s2"] });
    draw();
    await settle();
    t = draw();
    assert.equal(scans().length, 1, `${scans().length} scans`);
    assert.deepEqual(scans()[0].args.filter(a => a !== "--json"), ["scan", "--root", api, "--root", web, "--root", plain],
      "one run, every folder shown, in order");
    assert.deepEqual(rift.shownSpaces().map(s => s.id), ["s0", "s1", "s2"]);
    assert.deepEqual([op(withId(t, "rift-links"), "border_color")?.[0], op(withId(t, "rift-links"), "bg")?.[0], textOf(withId(t, "rift-links"))],
      [AMBER, `${AMBER}1f`, ["mods/ram/icons/link.svg", "2"]], "the link button lit amber, with how many");
    assert.equal(rift.error, null, rift.error?.message);
  });

  await ok("the tree says what git says: the files, their letters and their counts; a space with nothing changed is just its row", async () => {
    const porcelain = await git(api, "status", "--porcelain=v1", "-uall");
    // Not trim(): a line's first two characters are its status, and the
    // first line's can be a space (" M app.ts").
    const changedFiles = porcelain.split("\n").filter(Boolean).map(l => l.slice(3));
    const shown = rows().filter(id => id.startsWith("rift-rf:")).map(id => id.split("\u0000")[2]);
    assert.deepEqual(shown.sort(), changedFiles.sort(), `${shown} vs ${changedFiles}`);
    const t = draw();
    // A file: ▸, its letter, folder/ name, +added −removed (no review mark: nothing staged).
    assert.deepEqual(textOf(withId(t, fileRow("app.ts"))), ["\u25b8", "M", "", "app.ts", "+2", "\u22121"]);
    assert.deepEqual(textOf(withId(t, fileRow("gone.md"))), ["\u25b8", "D", "", "gone.md", "\u22121"]);
    assert.deepEqual(textOf(withId(t, fileRow("fresh.txt"))), ["\u25b8", "A", "", "fresh.txt", "+2"]);
    assert.equal(tip(withId(t, fileRow("app.ts"))),
      "app.ts: +2 \u22121, not reviewed \u00b7 Click: its diff \u00b7 Drag: its change to a terminal \u00b7 Right-click: its menu");
    // The spaces in order, each linked one with a link before its name, and
    // nothing under web (nothing changed) or plain (not a repository): no
    // "Nothing changed here", no "Not a repository" rows.
    assert.deepEqual(rows(), ["rift-rs:s0", fileRow("app.ts"), fileRow("fresh.txt"), fileRow("gone.md"), "rift-rs:s1", "rift-rs:s2"]);
    assert.deepEqual(textOf(withId(t, "rift-rs:s0")), ["\u25be", "0x01", "api"], "the space with files: a fold arrow, its address, its name");
    assert.deepEqual(textOf(withId(t, "rift-rs:s1")), ["", "0x02", "mods/ram/icons/link.svg", "web"], "web: no arrow, a link, its name");
    assert.deepEqual(textOf(withId(t, "rift-rs:s2")), ["", "0x03", "mods/ram/icons/link.svg", "plain"]);
    for (const gone of ["Nothing changed here", "Not a repository", "No changed file here has", "Since its first review"])
      assert(!textOf(withId(t, "rift-list")).some(x => String(x).startsWith(gone)), `no \u201c${gone}\u2026\u201d row`);
    assert.equal(tip(withId(t, "rift-rs:s1")), "0x02 web: nothing changed \u00b7 shown beside this one (@) \u00b7 Right-click: its menu");
  });

  await ok("a press on a file only claims the keyboard; the click opens its diff right under it, coloured, with the changed words lit; the cursor is the lit row", async () => {
    press(fileRow("app.ts"));
    await settle();
    assert.equal(rift.opened.size, 0, "a press alone (the start of a drag) opens nothing");
    click(fileRow("app.ts"));
    await settle();
    const t = draw(), n = nOf("app.ts");
    const ids = rows();
    assert.equal(ids[ids.indexOf(fileRow("app.ts")) + 1], `rift-rh:${n}:0`, "the hunk comes right under the file");
    const lines = ids.filter(id => id.startsWith(`rift-rl:${n}:`));
    assert.equal(lines.length, 5, `${lines.length} rows: 2 unchanged, 1 removed, 2 added`);
    assert.deepEqual(textOf(withId(t, `rift-rl:${n}:0:1`)).slice(0, 2), ["2", "-"], "the removed line keeps its old number");
    assert.deepEqual(textOf(withId(t, `rift-rl:${n}:0:2`)).slice(0, 2), ["2", "+"], "the added one its new number");
    assert.deepEqual(op(withId(t, `rift-rl:${n}:0:2`), "bg"), [ADD_BG], "an added line's wash (not reviewed)");
    assert.deepEqual(op(withId(t, `rift-rl:${n}:0:1`), "bg"), [DEL_BG], "a removed line's");
    // The pieces put the line back together, and only the word that changed is lit.
    const pieces = flatten(withId(t, `rift-rl:${n}:0:2`)).filter(x => x.kids.some(k => typeof k === "string"));
    const said = pieces.slice(2).map(x => textOf(x)[0]).join("");
    assert.equal(said, "let x = 2;", `pieces: ${said}`);
    const lit = pieces.filter(x => op(x, "bg"));
    assert.deepEqual(lit.map(x => textOf(x)[0]), ["2"], "the word that changed");
    const colored = pieces.map(x => [textOf(x)[0], op(x, "text_color")?.[0]]);
    assert(colored.some(([w, color]) => w === "let" && color === host.colors.ansi5),
      `a keyword in the theme's colour: ${JSON.stringify(colored)}`);
    assert.equal(rift.opened.get(keyOf("app.ts")).diff.language, "JavaScript", "a .ts file reads as the nearest grammar there is");
    // The cursor (on the file clicked) is drawn with the theme's selected
    // colour, as Files draws it: no cyan outline anywhere in the list.
    assert.equal(rift.row()?.id, keyOf("app.ts"));
    assert.deepEqual(op(withId(t, fileRow("app.ts")), "bg"), [host.colors.selected], "the cursor's row is lit");
    view.kbOn = () => false;
    assert.deepEqual(op(withId(draw(), fileRow("app.ts")), "bg"), [host.colors.selected], "lit without the keyboard too");
    view.kbOn = () => true;
    assert.deepEqual(textOf(withId(t, fileRow("app.ts"))).slice(0, 2), ["\u25be", "M"], "\u25be while its diff is open");
    assert(!flatten(withId(t, "rift-list")).some(x => op(x, "border_color")?.[0] === CYAN), "no cyan outline");
    assert.deepEqual(host.shared.get("ram.rift.open"), [{ root: realpathSync(api), path: "app.ts" }], "the main stick lights the file open");
  });

  await ok("several diffs open at once: a file nobody committed yet, a deleted one, a file in a folder; h closes one", async () => {
    click(fileRow("fresh.txt"));
    await settle();
    assert.equal(rift.opened.size, 2, "opening one leaves the other open");
    assert.equal(rows().filter(id => id.startsWith(`rift-rl:${nOf("fresh.txt")}:`)).length, 2, "both new lines");
    assert.equal(rows().filter(id => id.startsWith(`rift-rl:${nOf("app.ts")}:`)).length, 5, "and app.ts's rows are still there");
    click(fileRow("gone.md"));
    await settle();
    let t = draw();
    assert.deepEqual(textOf(withId(t, `rift-rl:${nOf("gone.md")}:0:0`)).slice(0, 2), ["1", "-"], "the deleted file's line");
    writeFileSync(join(api, "src", "lib.rs"), "fn main() {\n    let v = 2;\n}\n");
    rift.load(cx);
    await settle();
    draw();
    const deep = withId(draw(), fileRow("src/lib.rs"));
    assert.deepEqual(textOf(deep), ["\u25b8", "M", "src/", "lib.rs", "+1", "\u22121"], "a file in a folder shows its folder");
    click(fileRow("src/lib.rs"));
    await settle();
    assert.equal(rift.opened.get(keyOf("src/lib.rs")).diff.language, "Rust");
    assert.equal(rift.opened.size, 4);
    assert.deepEqual(host.shared.get("ram.rift.open").map(x => x.path), ["app.ts", "fresh.txt", "gone.md", "src/lib.rs"]);
    // h on a line of lib.rs's diff closes that diff alone, back on its file's row.
    const n = nOf("src/lib.rs");
    draw();
    const at = rift.rows.findIndex(r => r.id === `rl:${n}:0:1`);
    assert(at > 0, "lib.rs's removed line is a row");
    rift.moveTo(at, cx);
    rift.run("leave", cx);
    t = draw();
    assert.equal(rift.opened.size, 3, "the other three stay open");
    assert(!rift.opened.has(keyOf("src/lib.rs")));
    assert.equal(rift.row()?.id, keyOf("src/lib.rs"), "the cursor on its file row");
    assert(!flatten(t).some(x => String(idOf(x) ?? "").startsWith(`rift-rl:${n}:`)), "its rows are gone");
    // Esc, with nothing marked or waiting: every open diff closes at once.
    rift.run("escape", cx);
    assert.equal(rift.opened.size, 0);
    assert.equal(host.shared.get("ram.rift.open"), null);
  });

  await ok("a change on disk is picked up without a key", async () => {
    view.gitInfo.git[JSON.stringify([null, api])] = { top: api, branch: "main", dirty: 4, ahead: 0, behind: 0, files: [] };
    rift.gitSeen = rift.gitMark();
    host.execs = [];
    rift.tick(cx);
    await settle();
    assert.deepEqual(scans(), [], "nothing changed: nothing asked");
    view.gitInfo.git[JSON.stringify([null, api])].dirty = 5;
    rift.tick(cx);
    await settle();
    assert.equal(scans().length, 1, "a change git saw: one scan");
  });

  await ok("a commit's own change (show), and the panel with nothing uncommitted", async () => {
    await git(api, "add", "-A");
    await git(api, "commit", "-qm", "second");
    const head = (await git(api, "rev-parse", "--short", "HEAD")).trim();
    const out = await host.exec(rift.bins[""] ?? "rift", ["scan", "--root", api, "--source", "show", "--rev", "HEAD", "--json"]);
    const scan = JSON.parse(out.stdout).roots[0];
    assert.equal(scan.commit.subject, "second");
    assert.equal(scan.commit.short, head);
    assert(scan.files.some(f => f.path === "app.ts" && f.status === "M"), JSON.stringify(scan.files));
    assert(scan.files.some(f => f.path === "gone.md" && f.status === "D"));
    assert(scan.files.every(f => f.changed === null && f.reviewed === null), "a commit's files: nothing to review");
    // And the working tree is clean again: each space is just its row.
    rift.load(cx);
    await settle();
    draw();
    assert.deepEqual(rows(), ["rift-rs:s0", "rift-rs:s1", "rift-rs:s2"], "nothing uncommitted: the spaces' rows alone");
    assert(!textOf(draw()).includes("Nothing changed here"));
    assert.deepEqual(textOf(withId(draw(), "rift-rs:s0")), ["", "0x01", "api"], "no fold arrow without files");
  });

  await ok("a folder that goes away says why on its own row, and the others still show", async () => {
    renameSync(web, `${web}-moved`);
    rift.load(cx);
    await settle();
    const t = draw();
    const said = textOf(t).find(x => String(x).startsWith("web:"));
    assert(said && said.includes("no such folder"), `${said}`);
    const note = flatten(t).find(x => String(idOf(x) ?? "").startsWith("rift-re:s1:"));
    assert(note && textOf(note).includes(said), "on its own re: row, under web's");
    assert.deepEqual(op(note, "text_color"), [RED], "in red");
    assert(withId(t, "rift-rs:s0") && withId(t, "rift-rs:s1") && withId(t, "rift-rs:s2"), "the rest of the tree is there");
    renameSync(`${web}-moved`, web);
    rift.load(cx);
    await settle();
    assert(!textOf(draw()).some(x => String(x).startsWith("web:")), "back: the note is gone");
  });

  await ok("the program missing says so, with how to get it", async () => {
    const was = rift.bins[""];
    rift.bins = {};
    rift.missing = new Set();
    // Not on PATH, nor in ~/.local/bin or ~/.cargo/bin (where it looks).
    const path = process.env.PATH, who = process.env.HOME;
    process.env.PATH = "/nonexistent";
    process.env.HOME = root;
    rift.load(cx);
    await settle();
    process.env.PATH = path;
    process.env.HOME = who;
    assert.equal(rift.error?.code, "no_rift", JSON.stringify(rift.error));
    assert(rift.error.help.includes("cargo install --git https://github.com/officialparacite/rift"), rift.error.help);
    rift.bins[""] = was;
    rift.error = null;
  });

  await ok("a huge change: 300 files read at once, and a long diff cut short", async () => {
    for (let i = 0; i < 300; i++) writeFileSync(join(api, `f${String(i).padStart(3, "0")}.txt`), `one ${i}\ntwo\n`);
    writeFileSync(join(api, "huge.txt"), Array.from({ length: 6000 }, (_, i) => `line ${i}`).join("\n") + "\n");
    const started = Date.now();
    rift.load(cx);
    await settle();
    draw();
    const took = Date.now() - started;
    assert.equal(rift.rows.filter(r => r.kind === "file").length, 301, "every file is a row");
    assert(took < 15000, `${took} ms`);
    // Not a click: that file's row is far below the ones on screen, which is
    // the way the main stick opens one (openPath).
    rift.openPath({ space: "s0", root: realpathSync(api), path: "huge.txt" }, cx);
    await settle();
    draw();
    const e = rift.opened.get(keyOf("huge.txt"));
    assert.equal(e?.path, "huge.txt");
    assert(e.diff.truncated, "the diff says it was cut");
    assert(rift.rows.some(r => r.kind === "note" && String(r.text).startsWith("Only the first part")),
      "and the panel has a row that says so, at the top of the diff");
    assert.equal(rift.rows.findIndex(r => r.id === `rd:${e.n}:cut`) - rift.rows.findIndex(r => r.kind === "file" && r.f.path === "huge.txt"), 1,
      "right under the file");
    assert.equal(rift.row()?.id, keyOf("huge.txt"), "the cursor on it");
    // Only the rows that fit are drawn, and the one the keyboard is on stays
    // on screen.
    const drawn = rows().length;
    assert(drawn > 10 && drawn < 400, `${drawn} rows drawn`);
    assert(withId(draw(), "rift-scrollbar"), "with a scrollbar");
    rift.run("bottom", cx);
    draw();
    assert(rift.top > 0, "the end scrolls into view");
    rift.run("top", cx);
    draw();
    assert.equal(rift.top, 0);
    rift.closeAll(cx);
  });

} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(`${web}-moved`, { recursive: true, force: true });
}

// ---- Part two: out and back in, for real ------------------------------------------
// (The first part's folder is gone; this makes its own repository and drives
// the panel through whole rounds: copy some lines out, paste a change back,
// keep it, undo it; review (stage) and throw away (discard) against git's
// own index; search; a commit's own change.)
const TMP2 = mkdtempSync(join(TMP, "ram-rift-e2e."));
mkdirSync(join(TMP2, "tmp"));
process.env.TMPDIR = join(TMP2, "tmp");
try {
  const api2 = join(TMP2, "api");
  mkdirSync(api2);
  const git2 = (...args) => gitRun(api2, ...args);
  await git2("init", "-q", "-b", "main", ".");
  writeFileSync(join(api2, "app.ts"), "const one = 1;\nlet x = 1;\nconsole.log(x);\n");
  await git2("add", "-A");
  await git2("commit", "-qm", "first");
  writeFileSync(join(api2, "app.ts"), "const one = 1;\nlet x = 2;\nconsole.log(x);\n");

  host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: api2, tabs: [{ id: "t-api2", active: true }] }];
  host.shared.set("ram.sp", { space: "s0", tab: "t-api2", pane: null });
  for (const k of ["ram.rift.links", "ram.rift.source", "ram.rift.open", "ram.rift.do", "ram.rift.bar"]) host.shared.delete(k);
  const view2 = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
    gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
  const rift2 = new R.Rift(view2, { level: () => "meta" });
  if (RIFT) rift2.bins[""] = RIFT;
  const draw2 = () => rift2.render(view2.size.width, view2.size.height, cx);
  const rows2 = () => { const t = draw2(); return flatten(withId(t, "rift-list")).map(idOf).filter(id => id?.startsWith("rift-r")); };
  const top2 = realpathSync(api2);
  const key2 = path => `rf:s0\u0000${top2}\u0000${path}`;
  const row2 = path => `rift-${key2(path)}`;
  const nOf2 = path => { const e = rift2.opened.get(key2(path)); assert(e, `${path} is open`); return e.n; };
  const press2 = (id, ev = {}) => pressIn(draw2, id, ev);
  const click2 = (id, ev = {}) => clickIn(draw2, id, ev);
  const read = (name = "app.ts") => readFileSync(join(api2, name), "utf8");
  const index = async name => (await host.exec("git", ["show", `:${name}`], { cwd: api2 })).stdout;
  const cached = async (...more) => (await host.exec("git", ["diff", "--cached", ...more], { cwd: api2 })).stdout;
  const status = async () => (await host.exec("git", ["status", "--porcelain=v1", "-uall"], { cwd: api2 })).stdout;
  const fileRowOf = path => rift2.rows.findIndex(r => r.kind === "file" && r.f.path === path);
  // A fresh read of everything: the list, and each open diff.
  const reread = async () => { rift2.load(cx); rift2.loadDiffs(cx); await settle(); draw2(); };
  // The one open place's lines (a review's, a reply's, a search's).
  const spotEntry = () => [...rift2.opened.values()].find(e => e.kind === "spot") ?? null;
  const runsOf = what => host.execs.filter(e => e.args[0] === what).map(e => e.args);
  // Keys as Herdr hands them to the panel that has the keyboard (rift.js
  // key(), through Rift's key table): "m", "H" (⇧h), "enter", "escape"...
  const keys2 = (...ks) => {
    for (const k of ks) {
      const one = [...k].length === 1, up = one && k !== k.toLowerCase();
      assert(rift2.key({ key: one ? k.toLowerCase() : k, key_char: one ? k : null, modifiers: up ? { shift: true } : {} }, cx),
        `${k} is one of Rift's keys`);
    }
  };
  draw2();
  await settle();
  draw2();
  click2(row2("app.ts"));
  await settle();
  draw2();

  await ok("the code and the JSON of a picked line (no kind, reviewed says whether it's staged), and the files a drag carries", async () => {
    // The changed line.
    const n = nOf2("app.ts");
    rift2.marks = new Set([`rl:${n}:0:1`]);
    draw2();
    await settle();
    draw2();
    host.clipboard = null;
    rift2.copy("code", cx);
    assert.equal(host.clipboard, "let x = 1;", "the removed line's own text");
    rift2.copy("json", cx);
    const msg = JSON.parse(host.clipboard);
    assert.deepEqual(msg, { rift: 1, places: [{ file: "app.ts", lines: [2, 2], code: "let x = 1;", reviewed: false,
      replace_with: null, note: null }] });
    assert(!("kind" in msg), "a message that travels has no kind: its places say what it is");
    // The files really are in Rift's folder, with what they say in them.
    assert(rift2.out?.path && rift2.out.codePath, JSON.stringify(rift2.out));
    assert(rift2.out.path.startsWith(join(TMP2, "tmp", "rift-out") + "/"), `${rift2.out.path} is in this run's $TMPDIR`);
    assert.deepEqual(JSON.parse(readFileSync(rift2.out.path, "utf8")), msg, "the message's file");
    assert.equal(readFileSync(rift2.out.codePath, "utf8"), "let x = 1;\n", "the code's file");
    assert.match(rift2.out.codePath, /\.ts$/, "named so an agent can tell the language");
    // And the program reads that message back.
    const back = await host.exec(rift2.bins[""] ?? "rift", ["check", "--message", rift2.out.path, "--json"]);
    assert.equal(back.code, 0, back.stderr);
    assert.equal(JSON.parse(back.stdout).message, "code");
    // The marked line is lit, with the amber bar down its left edge.
    const t = draw2(), line = withId(t, `rift-rl:${n}:0:1`);
    assert.deepEqual(op(line, "bg"), [host.colors.selected]);
    assert(flatten(line).some(x => op(x, "bg")?.[0] === AMBER && op(x, "w")?.[0] === 3 * 1.25), "the mark bar");
  });

  await ok("a whole round: an agent's answer pasted, kept, and undone", async () => {
    // The agent fills in the message it was given.
    const answered = { rift: 1, places: [{ file: "app.ts", lines: [2, 2],
      code: "let x = 2;", reviewed: false, replace_with: "let x = 3;\nlet y = 4;", note: "two of them" }] };
    host.clipboard = JSON.stringify(answered);
    rift2.marks = new Set();
    rift2.paste("below", cx);
    await settle();
    draw2();
    assert.equal(rift2.change?.files.length, 1, JSON.stringify(rift2.change?.files ?? null));
    assert.equal(rift2.change.lands, true, JSON.stringify(rift2.change.why));
    assert.equal(read(), "const one = 1;\nlet x = 2;\nconsole.log(x);\n", "nothing changed while it waits");
    // The file's rows and its diff are there to look at before saying yes.
    const t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-rx:app.ts")).slice(0, 2), ["\u2713", "app.ts"]);
    assert(flatten(t).map(idOf).some(id => id?.startsWith("rift-rxl:app.ts:")), "with its lines");
    // Enter keeps it.
    rift2.keep(cx);
    await settle();
    draw2();
    assert.equal(read(), "const one = 1;\nlet x = 3;\nlet y = 4;\nconsole.log(x);\n", "the change is in");
    assert.equal(rift2.change, null);
    assert.equal(rift2.undos.length, 1, "and Rift knows how to put it back");
    // u puts it back, exactly.
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "const one = 1;\nlet x = 2;\nconsole.log(x);\n", "undone");
    assert.deepEqual(rift2.undos, []);
  });

  await ok("code pasted on a line goes in at that line's indent, and Esc changes nothing", async () => {
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 1;\n}\n");
    await git2("add", "-A");
    await git2("commit", "-qm", "second");
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 2;\n}\n");
    rift2.closeAll(cx);
    rift2.load(cx);
    await settle();
    draw2();
    click2(row2("app.ts"));
    await settle();
    draw2();
    // Onto the changed line, with the chat's own margin on the code.
    const at = rift2.rows.findIndex(r => r.kind === "line" && r.line.new === 2 && r.line.kind === "+");
    assert(at > 0, "the added line is a row");
    rift2.at = at;
    rift2.atId = rift2.rows[at].id;
    host.clipboard = "    const added = true;";
    rift2.paste("below", cx);
    draw2();
    assert.deepEqual(rift2.pending.lines, ["const added = true;"], "the margin comes off");
    // Esc first: nothing is touched.
    rift2.drop(cx);
    assert.equal(read(), "function go() {\n  let x = 2;\n}\n");
    // Then for real.
    rift2.paste("below", cx);
    rift2.keep(cx);
    await settle();
    assert.equal(read(), "function go() {\n  let x = 2;\n  const added = true;\n}\n",
      "in, at the indent of the line it follows");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "function go() {\n  let x = 2;\n}\n");
  });

  await ok("a change that no longer fits is refused, and says why, before anything moves", async () => {
    const stale = { rift: 1, places: [{ file: "app.ts", lines: [2, 2],
      code: "let x = 999;", reviewed: false, replace_with: "let x = 1000;", note: null }] };
    host.clipboard = JSON.stringify(stale);
    rift2.paste("below", cx);
    await settle();
    assert.equal(rift2.change, null, "nothing waits");
    assert.equal(rift2.error?.code, "apply_failed", JSON.stringify(rift2.error));
    assert(rift2.error.message.includes("aren't there any more"), rift2.error.message);
    assert.equal(read(), "function go() {\n  let x = 2;\n}\n", "and the file is untouched");
    rift2.error = null;
  });

  await ok("a diff pasted as text, with one file ticked out of it", async () => {
    writeFileSync(join(api2, "two.txt"), "two\n");
    await git2("add", "-A");
    await git2("commit", "-qm", "third");
    const patch = "--- a/app.ts\n+++ b/app.ts\n@@ -1,1 +1,1 @@\n-function go() {\n+function went() {\n"
      + "--- a/two.txt\n+++ b/two.txt\n@@ -1,1 +1,1 @@\n-two\n+TWO\n";
    host.clipboard = patch;
    rift2.closeAll(cx);
    rift2.load(cx);
    await settle();
    draw2();
    rift2.paste("below", cx);
    await settle();
    draw2();
    assert.deepEqual(rift2.change.files.map(f => f.path).sort(), ["app.ts", "two.txt"]);
    // The tick box acts on the click (a press alone changes nothing).
    press2("rift-rx:two.txt");
    assert(rift2.change.ticked.has("two.txt"), "a press alone leaves it ticked");
    click2("rift-rx:two.txt");
    assert(!rift2.change.ticked.has("two.txt"), "the click takes it out");
    rift2.keep(cx);
    await settle();
    assert.equal(read(), "function went() {\n  let x = 2;\n}\n", "the ticked file changed");
    assert.equal(read("two.txt"), "two\n", "the one ticked out didn't");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "function go() {\n  let x = 2;\n}\n");
  });

  // From here the file is "function go() {", "  let x = 2;", "}", committed
  // (the third commit took it), and nothing else has changed.
  assert.equal(await status(), "", "a clean working tree");
  assert.equal(await git2("show", "HEAD:app.ts"), "function go() {\n  let x = 2;\n}\n");
  const msgFile = async obj => {
    const path = join(TMP2, `m-${Math.random().toString(16).slice(2)}.json`);
    writeFileSync(path, JSON.stringify(obj));
    return path;
  };

  await ok("an agent's review (notes, no code) opens at its lines, where they are now", async () => {
    // The agent got lines 2-2 and answered with a note. Since then a line
    // went in above them, so they are line 3 now.
    writeFileSync(join(api2, "app.ts"), "// top\nfunction go() {\n  let x = 2;\n}\n");
    const review = { rift: 1, places: [
      { file: "app.ts", lines: [2, 2], code: "  let x = 2;", reviewed: false, replace_with: null, note: "x never changes: make it const" }] };
    rift2.closeAll(cx);
    host.clipboard = JSON.stringify(review);
    rift2.paste("below", cx);
    await settle();
    draw2();
    await settle();
    const t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-rq:head")).slice(0, 2), ["PLACES", "1 place in the message"]);
    assert.deepEqual(rift2.spots.items.map(q => [q.state, q.at]), [["moved", [3, 3]]]);
    const e = spotEntry();
    assert.equal(e?.show?.join("-"), "3-3", "it opens where the code is now");
    // The real file, around the place: every line, numbered, as it is.
    const lines = e.diff.hunks.flatMap(h => h.lines.map(l => [l.new, l.text]));
    assert.deepEqual(lines, [[1, "// top"], [2, "function go() {"], [3, "  let x = 2;"], [4, "}"]]);
    assert.deepEqual([...rift2.marks], [`rl:${e.n}:0:2`], "its own line marked");
    const ids = flatten(t).map(idOf).filter(Boolean);
    assert.equal(ids[ids.indexOf(`rift-rl:${e.n}:0:2`) + 1], "rift-rqn:0:0", "the note right under it");
    // Pasting the fix onto that line is the usual way in, through the
    // program: the place's lines are a diff like any other.
    host.clipboard = "const x = 2;";
    rift2.marks = new Set([`rl:${e.n}:0:2`]);
    rift2.paste("over", cx);
    rift2.keep(cx);
    await settle();
    assert.equal(read(), "// top\nfunction go() {\n  const x = 2;\n}\n", "the fix, at the indent of the line it replaced");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "// top\nfunction go() {\n  let x = 2;\n}\n", "and undone");
    rift2.drop(cx);
    rift2.spots = null;
    rift2.closeAll(cx);
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 2;\n}\n");
  });

  await ok("a reply's file:line places, pasted on the list of files, open in the real files", async () => {
    host.clipboard = "I checked:\n- `app.ts:2` \u2014 x is never reassigned\n- two.txt:1: fine\n- missing.rs:9 is nowhere";
    rift2.load(cx);
    await settle();
    draw2();
    rift2.at = 0;
    rift2.paste("below", cx);
    await settle();
    draw2();
    await settle();
    const t = draw2();
    assert.deepEqual(rift2.spots.items.map(q => [q.path, q.lines, q.note]),
      [["app.ts", [2, 2], "x is never reassigned"], ["two.txt", [1, 1], "fine"]], "the places that are there, with their words");
    assert.equal(rift2.spots.items[0].root, top2);
    const e = spotEntry();
    assert.deepEqual(e.diff.hunks[0].lines.map(l => l.text), ["function go() {", "  let x = 2;", "}"]);
    assert(withId(t, "rift-rqn:0:0"), "the note under its line");
    rift2.copy("json", cx);
    assert.deepEqual(JSON.parse(host.clipboard).places[0], { file: "app.ts", lines: [2, 2], code: "  let x = 2;",
      reviewed: false, replace_with: null, note: null }, "and its JSON, to send back");
    rift2.spots = null;
    rift2.closeAll(cx);
  });

  await ok("a change sent with rift propose says who it's from; one change of a file can be left out", async () => {
    // Two changes far apart in one file, so they are two hunks.
    const long = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
    writeFileSync(join(api2, "long.txt"), text(long));
    await git2("add", "-A");
    await git2("commit", "-qm", "long");
    const changedLines = [...long];
    changedLines[1] = "LINE 2";
    changedLines[27] = "LINE 28";
    writeFileSync(join(api2, "long.txt"), text(changedLines));
    const diff = (await host.exec("git", ["diff", "--", "long.txt"], { cwd: api2 })).stdout;
    await git2("checkout", "--", "long.txt");
    const diffPath = join(TMP2, "two-hunks.diff");
    writeFileSync(diffPath, diff);
    const sent = await host.exec(rift2.bins[""] ?? "rift", ["propose", "--root", api2, "--patch", diffPath,
      "--from", "Kiro", "--note", "shout two lines", "--json"]);
    assert.equal(sent.code, 0, sent.stderr);
    const proposed = JSON.parse(sent.stdout);
    assert.deepEqual(Object.keys(proposed).sort(), ["base", "diff", "from", "note", "rift", "root"], "a change: no kind");
    host.clipboard = await msgFile(proposed);
    rift2.paste("below", cx);
    await settle();
    const t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-rx:head")).slice(0, 2), ["WAITING", "1 file from Kiro"]);
    assert.deepEqual(textOf(withId(t, "rift-rx:note:0")), ["shout two lines"]);
    assert.equal(rift2.change.files[0].hunks.length, 2);
    // Leave the second change out (its tick acts on the click), keep the first.
    click2("rift-rxh:long.txt:1");
    draw2();
    rift2.keep(cx);
    await settle();
    const now = read("long.txt").split("\n");
    assert.deepEqual([now[1], now[27]], ["LINE 2", "line 28"], "only the ticked change went in");
    rift2.undo(cx);
    await settle();
    assert.equal(read("long.txt"), text(long), "undone exactly");
  });

  await ok("a folder that isn't a repository takes a pasted change, and gives it back", async () => {
    const notes = join(TMP2, "notes");
    mkdirSync(notes);
    writeFileSync(join(notes, "todo.md"), "- one\n- two\n");
    const was = host.spaces;
    // SP in the notes space, api linked to it: both show, the plain folder first.
    host.spaces = [{ id: "s1", name: "notes", index: 1, active: true, machine: null, folder: notes, tabs: [{ id: "t-notes", active: true }] },
      { id: "s0", name: "api", index: 2, active: false, machine: null, folder: api2, tabs: [{ id: "t-api2", active: true }] }];
    host.shared.set("ram.sp", { space: "s1", tab: "t-notes", pane: null });
    host.shared.set("ram.rift.links", { s1: ["s0"] });
    rift2.spaces = [];
    rift2.load(cx);
    await settle();
    const t = draw2();
    assert.deepEqual(rows2().filter(id => id.startsWith("rift-rs:")), ["rift-rs:s1", "rift-rs:s0"]);
    assert.deepEqual(textOf(withId(t, "rift-rs:s1")), ["", "0x01", "notes"], "a folder that isn't a repository is just its row");
    assert(!flatten(t).some(x => textOf(x).some(w => String(w).startsWith("Not a repository"))));
    host.clipboard = "--- a/todo.md\n+++ b/todo.md\n@@ -1,2 +1,2 @@\n - one\n-- two\n+- two, done\n";
    // On the plain space's row: its folder, not the other space's repository.
    rift2.moveTo(rift2.rows.findIndex(r => r.id === "rs:s1"), cx);
    rift2.paste("below", cx);
    await settle();
    draw2();
    assert.equal(rift2.change?.lands, true, JSON.stringify(rift2.change?.why ?? rift2.error));
    assert.equal(rift2.change.root, notes);
    rift2.keep(cx);
    await settle();
    assert.equal(readFileSync(join(notes, "todo.md"), "utf8"), "- one\n- two, done\n");
    rift2.undo(cx);
    await settle();
    assert.equal(readFileSync(join(notes, "todo.md"), "utf8"), "- one\n- two\n");
    host.spaces = was;
    host.shared.set("ram.sp", { space: "s0", tab: "t-api2", pane: null });
    host.shared.delete("ram.rift.links");
    rift2.spaces = [];
    rift2.load(cx);
    await settle();
    draw2();
    assert.deepEqual(rows2().filter(id => id.startsWith("rift-rs:")), ["rift-rs:s0"]);
  });

  // Rift's question, answered the way its dialog answers: through RIFT_DO
  // (taken once per time, so each answer is later than the last).
  const answer = async yes => {
    host.shared.set("ram.rift.do", { at: Math.max(Date.now(), rift2.lastReq + 1), action: yes ? "yes" : "no", arg: null });
    draw2();
    await settle();
  };

  // ---- Reviewed is staged: m and d against git's own index --------------------------
  // long.txt (30 lines, committed) with two changes far apart, so two hunks:
  // line 2 becomes LINE 2 with a line 2b after it; line 28 becomes LINE 28.
  const long = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
  const W = [long[0], "LINE 2", "line 2b", ...long.slice(2, 27), "LINE 28", ...long.slice(28)];   // both changes
  const W1 = [long[0], "LINE 2", "line 2b", ...long.slice(2)];                                   // the first change alone
  const W2 = [...long.slice(0, 27), "LINE 28", ...long.slice(28)];                               // the second alone
  const WB = [long[0], "line 2", "LINE 2", ...long.slice(2)];                                    // only the added LINE 2 (line 2 kept)
  // The first hunk of git's own diff of long.txt, staged by hand (as git add -p stages).
  const hunk1Of = patch => { const first = patch.indexOf("@@"), next = patch.indexOf("\n@@", first + 2); return next < 0 ? patch : patch.slice(0, next + 1); };
  const stageHunk1 = async () => {
    const patch = hunk1Of(await git2("diff", "HEAD", "--", "long.txt"));
    assert(patch.includes("+LINE 2\n+line 2b\n") && !patch.includes("LINE 28"), patch);
    const p = join(TMP2, "hunk1.diff");
    writeFileSync(p, patch);
    await git2("apply", "--cached", p);
  };

  await ok("m on the change under the cursor stages exactly that hunk (git's index, byte for byte); its lines draw reviewed and the file says how much; m again takes it back; u puts the index back each time", async () => {
    writeFileSync(join(api2, "long.txt"), text(W));
    rift2.closeAll(cx);
    rift2.load(cx);
    await settle();
    draw2();
    click2(row2("long.txt"));
    await settle();
    draw2();
    const n = nOf2("long.txt"), key = key2("long.txt");
    // The cursor on the second change's header.
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${n}:1`), cx);
    host.execs = [];
    keys2("m");
    await settle();
    let t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "-28,+29", "--json"]],
      "the hunk's removed line (numbered from the last commit) and its added one (the file's)");
    assert.equal(await index("long.txt"), text(W2), "the index: the last commit with just that change in it");
    assert.equal(await cached("--numstat"), "1\t1\tlong.txt\n");
    assert.equal(rift2.note?.text, "Reviewed 2 lines of long.txt");
    // Read again: the second change's lines are reviewed, the first's not.
    const e = rift2.opened.get(key);
    assert.deepEqual(e.diff.hunks.map(h => h.lines.filter(changed).map(l => l.reviewed)), [[false, false, false], [true, true]]);
    assert(e.diff.hunks.flatMap(h => h.lines.filter(l => !changed(l))).every(l => l.reviewed === null), "context lines say nothing");
    // Drawn: the reviewed lines darker, their text dimmed, the sign faded; a ✓ on the hunk; the file 40%.
    const done = withId(t, `rift-rl:${n}:1:3`), todo = withId(t, `rift-rl:${n}:0:2`);
    assert.deepEqual([op(done, "bg"), op(withId(t, `rift-rl:${n}:1:4`), "bg")], [[DEL_BG_OK], [ADD_BG_OK]], "the reviewed washes");
    assert(flatten(done).some(x => op(x, "opacity")?.[0] === 0.62), "its text dimmed");
    assert(flatten(done).some(x => op(x, "text_color")?.[0] === `${RED}80` && x.kids.includes("-")), "its sign faded");
    assert.deepEqual([op(todo, "bg"), flatten(todo).some(x => op(x, "opacity"))], [[ADD_BG], false], "a line left to review, as before");
    assert.equal(textOf(withId(t, `rift-rh:${n}:1`)).at(-1), "\u2713", "the reviewed change's header ends with a tick");
    assert.notEqual(textOf(withId(t, `rift-rh:${n}:0`)).at(-1), "\u2713");
    assert.deepEqual(textOf(withId(t, `rift-pct-${key}`)), ["40%"], "2 of the file's 5 changed lines");
    assert(tip(withId(t, row2("long.txt"))).includes(", 40% reviewed (2 of 5 lines)"), tip(withId(t, row2("long.txt"))));
    const f = rift2.rows[fileRowOf("long.txt")].f;
    assert.deepEqual([f.changed, f.reviewed, f.staged, f.todo], [5, 2, true, true]);
    // m again on the same change: every line of it is reviewed, so the review comes off.
    host.execs = [];
    keys2("m");
    await settle();
    t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "-28,+29", "--unstage", "--json"]]);
    assert.equal(await cached(), "", "nothing staged");
    assert.equal(await index("long.txt"), text(long));
    assert.equal(rift2.note?.text, "Took the review back: 2 lines of long.txt");
    assert(!withId(t, `rift-pct-${key}`) && !withId(t, `rift-seen-${key}`), "no review mark");
    assert(rift2.opened.get(key).diff.hunks.flatMap(h => h.lines).filter(changed).every(l => l.reviewed === false));
    assert.equal(rift2.undos.length, 2);
    // u: the index as it was before the last thing (the review back on), then before that (none).
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(W2), "u: the review is back on");
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(long), "u again: as it was before m");
    assert.equal(await cached(), "");
    assert.deepEqual(rift2.undos, []);
  });

  await ok("m on marked lines stages just those; m on the file stages the rest (✓); m again takes the whole review back; u walks back through all three", async () => {
    const n = nOf2("long.txt"), key = key2("long.txt");
    click2(`rift-rl:${n}:0:2`);   // +LINE 2, clicked: marked alone (not its removal, not line 2b)
    assert.deepEqual([...rift2.marks], [`rl:${n}:0:2`]);
    host.execs = [];
    keys2("m");
    await settle();
    let t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "+2", "--json"]]);
    assert.equal(await index("long.txt"), text(WB), "the index: the old line kept, the new one after it");
    assert.deepEqual([...rift2.marks], [], "the marks are cleared");
    assert.deepEqual(textOf(withId(t, `rift-pct-${key}`)), ["20%"]);
    assert.deepEqual(rift2.opened.get(key).diff.hunks[0].lines.filter(changed).map(l => l.reviewed), [false, true, false]);
    // The file: m stages what's left of it.
    rift2.moveTo(fileRowOf("long.txt"), cx);
    host.execs = [];
    keys2("m");
    await settle();
    t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--json"]]);
    assert.equal(await index("long.txt"), text(W), "the index is the file");
    assert.equal(await status(), "M  long.txt\n", "git: staged, nothing left");
    assert.deepEqual(textOf(withId(t, `rift-seen-${key}`)), ["\u2713"], "the file's tick");
    assert(!withId(t, `rift-pct-${key}`));
    assert(tip(withId(t, row2("long.txt"))).includes("long.txt: +3 \u22122, reviewed \u00b7"), tip(withId(t, row2("long.txt"))));
    const e = rift2.opened.get(key);
    assert(e.diff.hunks.flatMap(h => h.lines).filter(changed).every(l => l.reviewed === true), "every changed line reviewed");
    assert.deepEqual([0, 1].map(hi => textOf(withId(t, `rift-rh:${n}:${hi}`)).at(-1)), ["\u2713", "\u2713"]);
    assert.equal(rift2.note?.text, "Reviewed long.txt");
    // m again on the file: it's all reviewed, so the review comes off whole.
    host.execs = [];
    keys2("m");
    await settle();
    t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--unstage", "--json"]]);
    assert.equal(await index("long.txt"), text(long));
    assert.equal(await status(), " M long.txt\n");
    assert.equal(rift2.note?.text, "Took the review back: long.txt");
    // u, three times: back through the whole file staged, the one line, nothing.
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(W));
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(WB));
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(long));
    assert.deepEqual(rift2.undos, []);
    keys2("u");
    assert.equal(rift2.note?.text, "Nothing of Rift's to undo");
  });

  await ok("a review made outside Rift (git apply --cached, as git add -p stages) shows as reviewed after the next read", async () => {
    await stageHunk1();
    assert.equal(await index("long.txt"), text(W1), "git: the first change staged by hand");
    await reread();
    const n = nOf2("long.txt"), key = key2("long.txt"), t = draw2();
    const e = rift2.opened.get(key);
    assert.deepEqual(e.diff.hunks.map(h => h.lines.filter(changed).map(l => l.reviewed)), [[true, true, true], [false, false]]);
    assert.deepEqual(textOf(withId(t, `rift-pct-${key}`)), ["60%"], "3 of 5");
    assert.equal(textOf(withId(t, `rift-rh:${n}:0`)).at(-1), "\u2713");
    assert.deepEqual([op(withId(t, `rift-rl:${n}:0:2`), "bg"), op(withId(t, `rift-rl:${n}:1:4`), "bg")], [[ADD_BG_OK], [ADD_BG]]);
    assert.deepEqual(rift2.undos, [], "nothing of Rift's to undo: git did it");
  });

  await ok("a binary file says so; staged whole (git add) it shows reviewed (✓); m takes that back, u puts it back, as git's index shows", async () => {
    const bytes = Buffer.from([0, 1, 2, 3, 0, 255, 254, 0, 10]);
    writeFileSync(join(api2, "img.bin"), bytes);
    await reread();
    let t = draw2();
    const key = key2("img.bin"), fileOf = () => rift2.rows[fileRowOf("img.bin")]?.f;
    assert.deepEqual(["binary", "changed", "reviewed", "staged", "todo", "untracked"].map(k => fileOf()?.[k]), [true, null, null, false, true, true]);
    assert(!withId(t, `rift-seen-${key}`) && !withId(t, `rift-pct-${key}`), "nothing reviewed yet");
    assert(tip(withId(t, row2("img.bin"))).startsWith("img.bin: new file, not reviewed \u00b7"), tip(withId(t, row2("img.bin"))));
    await git2("add", "img.bin");
    await reread();
    t = draw2();
    assert.deepEqual(["staged", "todo"].map(k => fileOf()?.[k]), [true, false]);
    assert.deepEqual(textOf(withId(t, `rift-seen-${key}`)), ["\u2713"], "staged whole: reviewed");
    assert(tip(withId(t, row2("img.bin"))).startsWith("img.bin: binary, reviewed \u00b7"), tip(withId(t, row2("img.bin"))));
    // m on it: all of it is reviewed, so the review comes off (git: untracked again).
    rift2.moveTo(fileRowOf("img.bin"), cx);
    host.execs = [];
    keys2("m");
    await settle();
    t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "img.bin", "--unstage", "--json"]]);
    assert.equal(await status(), "MM long.txt\n?? img.bin\n");
    assert(!withId(t, `rift-seen-${key}`));
    // u: staged again, the very bytes.
    keys2("u");
    await settle();
    t = draw2();
    assert.equal(await status(), "A  img.bin\nMM long.txt\n");
    const blob = await new Promise((resolve, reject) => {
      const p = spawn("git", ["show", ":img.bin"], { cwd: api2, env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
      const out = [];
      p.stdout.on("data", d => out.push(d));
      p.on("error", reject);
      p.on("close", code => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`git show :img.bin: ${code}`))));
    });
    assert(blob.equals(bytes), "the index holds the file's own bytes");
    assert.deepEqual(textOf(withId(t, `rift-seen-${key}`)), ["\u2713"]);
    await git2("reset", "-q", "--", "img.bin");
    unlinkSync(join(api2, "img.bin"));
    await reread();
    assert.equal(await status(), "MM long.txt\n");
  });

  await ok("the JSON of lines in two runs: two places, reviewed where the run is staged, no kind; a file's JSON is {rift, from, root, base, diff}, the diff byte for byte git's", async () => {
    const n = nOf2("long.txt");
    // +LINE 2 (reviewed) clicked, +LINE 28 (not) ⌘-clicked.
    click2(`rift-rl:${n}:0:2`);
    click2(`rift-rl:${n}:1:4`, { modifiers: { platform: true } });
    draw2();
    await settle();
    draw2();
    // A press on one of two marked lines keeps both (a drag carries both); the click marks it alone.
    press2(`rift-rl:${n}:1:4`);
    assert.equal(rift2.marks.size, 2, "a press keeps the marks");
    keys2("c", "j");
    const msg = JSON.parse(host.clipboard);
    assert.deepEqual(msg, { rift: 1, places: [
      { file: "long.txt", lines: [2, 2], code: "LINE 2", reviewed: true, replace_with: null, note: null },
      { file: "long.txt", lines: [29, 29], code: "LINE 28", reviewed: false, replace_with: null, note: null }] });
    withId(draw2(), `rift-rl:${n}:1:4`).handlers.on_click({ ...EV }, cx);
    assert.deepEqual([...rift2.marks], [`rl:${n}:1:4`], "the click: that line alone");
    // A file: its change as one diff, as git writes it, against the commit it's from.
    keys2("escape");   // the mark off
    assert.equal(rift2.marks.size, 0);
    rift2.moveTo(fileRowOf("long.txt"), cx);
    draw2();
    await settle();
    draw2();
    keys2("c", "j");
    const file = JSON.parse(host.clipboard);
    assert.deepEqual(Object.keys(file), ["rift", "from", "root", "base", "diff"]);
    assert.deepEqual([file.from, file.root, file.base], ["you", top2, (await git2("rev-parse", "HEAD")).trim()]);
    assert.equal(file.diff, await git2("diff", "HEAD", "--", "long.txt"), "the diff, byte for byte git's");
  });

  await ok("todo (b once) lists only what isn't staged, numbered from the index; m there stages the line right; b goes on to show and back to diff", async () => {
    // A second file, staged whole: in diff with a ✓, not in todo at all.
    writeFileSync(join(api2, "two.txt"), "TWO\n");
    await git2("add", "two.txt");
    await reread();
    let t = draw2();
    assert.deepEqual(textOf(withId(t, `rift-seen-${key2("two.txt")}`)), ["\u2713"]);
    assert.deepEqual(textOf(withId(t, "rift-base")), ["diff"]);
    host.execs = [];
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["todo"]);
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "todo", back: 0 });
    assert.deepEqual(runsOf("scan"), [["scan", "--source", "todo", "--root", api2, "--json"]]);
    assert.equal(rift2.note?.text, "todo: what's left to review: what isn't staged");
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => [r.f.path, r.f.add, r.f.del]), [["long.txt", 1, 1]],
      "only long.txt, with what's left of it: the second change");
    assert.equal(rift2.opened.size, 0, "b closed the open diffs");
    click2(row2("long.txt"));
    await settle();
    t = draw2();
    const e = rift2.opened.get(key2("long.txt"));
    assert.deepEqual(e.diff.hunks.map(h => h.lines.filter(changed).map(l => [l.kind, l.old, l.new, l.text, l.reviewed])),
      [[["-", 29, null, "line 28", false], ["+", null, 29, "LINE 28", false]]], "numbered from the index (line 2b is in it); nothing reviewed");
    rift2.moveTo(rift2.rows.findIndex(r => r.kind === "line" && r.line.text === "LINE 28"), cx);
    host.execs = [];
    keys2("m");
    await settle();
    t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "-29,+29", "--source", "todo", "--json"]]);
    assert.equal(await index("long.txt"), text(W), "the index is the file now");
    assert.equal(await status(), "M  long.txt\nM  two.txt\n", "git: everything staged");
    assert.deepEqual(rows2(), ["rift-rs:s0"], "nothing left to review: just the space's row");
    // u: the index exactly as it was (the first change alone staged), and long.txt is back in todo.
    keys2("u");
    await settle();
    assert.equal(await index("long.txt"), text(W1), "u: the index as it was");
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path), ["long.txt"], "in todo again");
    // m on its file: all of it reviewed again.
    rift2.moveTo(fileRowOf("long.txt"), cx);
    keys2("m");
    await settle();
    assert.equal(await index("long.txt"), text(W));
    assert.equal(await status(), "M  long.txt\nM  two.txt\n");
    // b again: a commit's own change; and again: diff, where both files are reviewed.
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["show"]);
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["diff"]);
    assert.deepEqual([key2("long.txt"), key2("two.txt")].map(k => textOf(withId(t, `rift-seen-${k}`))), [["\u2713"], ["\u2713"]]);
    // Back to the first change staged alone, two.txt as committed.
    await git2("reset", "-q");
    await git2("checkout", "--", "two.txt");
    await stageHunk1();
    await reread();
    assert.equal(await status(), "MM long.txt\n");
  });

  await ok("d throws away only what isn't reviewed, asking first: marked lines, the change under the cursor, the file; staged lines stay in the file and the index; a new file goes; u brings each back exactly, and is refused once the file changed again", async () => {
    // The first change is staged (reviewed); the second isn't.
    assert.equal(await index("long.txt"), text(W1));
    assert.equal(read("long.txt"), text(W));
    click2(row2("long.txt"));
    await settle();
    draw2();
    const n = nOf2("long.txt");
    const ask = () => host.overlays.at(-1)?.props;
    // A reviewed line: refused, no question.
    click2(`rift-rl:${n}:0:2`);
    host.overlays = [];
    keys2("d");
    assert.equal(rift2.note?.text, "That's all reviewed: Rift never throws reviewed lines away (m takes the review back)");
    assert.deepEqual(host.overlays, []);
    // (i) The second change's two lines, marked: the question names them; no changes nothing.
    click2(`rift-rl:${n}:1:3`);
    click2(`rift-rl:${n}:1:4`, { modifiers: { platform: true } });
    keys2("d");
    assert.deepEqual([ask()?.role, ask()?.text, ask()?.items, ask()?.note], ["rift-ask", "Throw away those 2 lines?", ["long.txt: 2 lines"],
      "What isn't reviewed goes back to what's staged (or the last commit); reviewed lines stay. u brings it back until the computer restarts."]);
    await answer(false);
    assert.equal(read("long.txt"), text(W), "no: nothing moved");
    assert.equal(rift2.marks.size, 2, "the marks stay");
    host.execs = [];
    keys2("d");
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--lines", "-28,+29", "--json"]]);
    assert.equal(read("long.txt"), text(W1), "the file: the second change gone, the reviewed first one still in it");
    assert.equal(await index("long.txt"), text(W1), "the index untouched");
    assert.equal(await status(), "M  long.txt\n");
    assert.equal(rift2.note?.text, "Threw away the change to long.txt \u00b7 u brings it back");
    assert.deepEqual([...rift2.marks], [], "the marks are cleared");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W), "u: back exactly");
    assert.equal(await index("long.txt"), text(W1));
    // (ii) The change under the cursor (its header).
    draw2();
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${n}:1`), cx);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask().text, ask().items], ["Throw away those 2 lines?", ["long.txt: 2 lines"]]);
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--lines", "-28,+29", "--json"]]);
    assert.equal(read("long.txt"), text(W1));
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W));
    // (iii) The file: what isn't reviewed goes, what is stays, in the file and the index.
    draw2();
    rift2.moveTo(fileRowOf("long.txt"), cx);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask().text, ask().items], ["Throw away the change to long.txt?", ["long.txt (what isn't reviewed)"]]);
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--json"]]);
    assert.equal(read("long.txt"), text(W1), "the file is what's staged");
    assert.equal(await index("long.txt"), text(W1));
    assert.equal(await status(), "M  long.txt\n");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W));
    assert.equal(await status(), "MM long.txt\n");
    // (iv) A new file thrown away goes, and comes back exactly.
    writeFileSync(join(api2, "brand-new.md"), "# new\n");
    await reread();
    rift2.moveTo(fileRowOf("brand-new.md"), cx);
    keys2("d");
    assert.deepEqual(ask().items, ["brand-new.md (new: the file goes)"]);
    await answer(true);
    assert(!existsSync(join(api2, "brand-new.md")), "the new file is gone");
    assert.equal(fileRowOf("brand-new.md"), -1, "and out of the list");
    keys2("u");
    await settle();
    assert.equal(read("brand-new.md"), "# new\n", "and back");
    // (v) Thrown away again, then written anew: u is refused (changed), and the file stays as it is.
    rift2.moveTo(fileRowOf("brand-new.md"), cx);
    keys2("d");
    await answer(true);
    assert(!existsSync(join(api2, "brand-new.md")));
    writeFileSync(join(api2, "brand-new.md"), "# other\n");
    const kept = rift2.undos.length;
    keys2("u");
    await settle();
    assert.equal(rift2.error?.code, "changed", JSON.stringify(rift2.error));
    assert.equal(rift2.error.message, "brand-new.md changed since");
    const foot = withId(draw2(), "rift-said");
    assert.deepEqual([textOf(foot), op(foot, "text_color")], [["brand-new.md changed since"], [RED]],
      "the line at the bottom says why, in red, with a diff open");
    assert(rift2.opened.size > 0, "(long.txt's diff is open: reading it again mustn't wipe the line)");
    assert.equal(read("brand-new.md"), "# other\n", "the file stays");
    assert.equal(rift2.undos.length, kept, "the undo is kept for when the way is clear");
    assert.equal(rift2.undos.at(-1).what, "what was thrown away from brand-new.md");
    rift2.undos = [];
    rift2.error = null;
    unlinkSync(join(api2, "brand-new.md"));
    rift2.closeAll(cx);
    await reread();
  });

  await ok("a file that changed again since Rift drew it is still thrown away whole", async () => {
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 7;\n}\n");
    rift2.load(cx);
    await settle();
    draw2();
    rift2.moveTo(fileRowOf("app.ts"), cx);
    draw2();
    await settle();
    draw2();
    // The agent changes it once more before d.
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 8;\n  return x;\n}\n");
    keys2("d");
    assert.deepEqual(host.overlays.at(-1).props.items, ["app.ts"]);
    await answer(true);
    const head = await git2("show", "HEAD:app.ts");
    assert.equal(read(), head, "all of it, as it is now, gone");
    keys2("u");
    await settle();
    assert.equal(read(), "function go() {\n  let x = 8;\n  return x;\n}\n", "and back");
    writeFileSync(join(api2, "app.ts"), head);
  });

  await ok("a place of several lines shows them all, with their context, and marks each", async () => {
    const forty = Array.from({ length: 40 }, (_, i) => `row ${i + 1}`);
    writeFileSync(join(api2, "forty.txt"), text(forty));
    const review = { rift: 1, places: [
      { file: "forty.txt", lines: [10, 20], code: forty.slice(9, 20).join("\n"), reviewed: false, replace_with: null, note: "all of these" }] };
    rift2.closeAll(cx);
    host.clipboard = JSON.stringify(review);
    rift2.paste("below", cx);
    await settle();
    draw2();
    await settle();
    draw2();
    const e = spotEntry();
    const shown = e.diff.hunks.flatMap(h => h.lines.map(l => l.new));
    assert.equal(shown[0], 10 - 6, "from six lines above");
    assert.equal(shown.at(-1), 20 + 6, "to six lines below");
    assert.equal(rift2.marks.size, 11, "lines 10 to 20, each marked");
    rift2.spots = null;
    rift2.closeAll(cx);
    unlinkSync(join(api2, "forty.txt"));
  });

  await ok("in an open diff, d on a line throws away only the change the cursor is in", async () => {
    await git2("reset", "-q");
    writeFileSync(join(api2, "long.txt"), text(W));
    rift2.load(cx);
    await settle();
    draw2();
    click2(row2("long.txt"));
    await settle();
    draw2();
    // The cursor on the second change's added line.
    const k = rift2.rows.findIndex(r => r.kind === "line" && r.line.kind === "+" && r.line.text === "LINE 28");
    assert(k >= 0);
    rift2.moveTo(k, cx);
    keys2("d");
    assert.deepEqual(host.overlays.at(-1).props.items, ["long.txt: 2 lines"]);
    await answer(true);
    assert.equal(read("long.txt"), text(W1), "the second change gone, the first kept");
    assert.equal(await cached(), "", "nothing staged, before or after");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W));
    await git2("checkout", "--", "long.txt");
    rift2.closeAll(cx);
  });

  await ok("paste over two marked runs: a copy waits over each; Enter sends one message with both places, rift writes both copies into the file, u takes both out", async () => {
    writeFileSync(join(api2, "long.txt"), text(W));
    rift2.load(cx);
    await settle();
    draw2();
    click2(row2("long.txt"));
    await settle();
    draw2();
    const n = nOf2("long.txt");
    // LINE 2 clicked, LINE 28 ⌘-clicked: two runs marked, the cursor on the second.
    click2(`rift-rl:${n}:0:2`);
    click2(`rift-rl:${n}:1:4`, { modifiers: { platform: true } });
    assert.deepEqual([...rift2.marks].sort(), [`rl:${n}:0:2`, `rl:${n}:1:4`].sort());
    assert.equal(rift2.row()?.id, `rl:${n}:1:4`);
    host.clipboard = "// note";
    keys2("p");   // with lines marked: over them
    let t = draw2();
    const p = rift2.pending;
    assert.deepEqual([p?.mode, p?.ranges, p?.lines],
      ["replace", [{ first: 2, last: 2, code: "LINE 2" }, { first: 29, last: 29, code: "LINE 28" }], ["// note"]]);
    const ids = rows2();
    const first = ids.indexOf(`rift-rl:${n}:0:2`);
    assert.deepEqual(ids.slice(first, first + 3), [`rift-rl:${n}:0:2`, "rift-rk:head", "rift-rk:0:0"], "the head and the first copy under the first run");
    assert.equal(ids[ids.indexOf(`rift-rl:${n}:1:4`) + 1], "rift-rk:1:0", "the second copy under the second run");
    assert.deepEqual(textOf(withId(t, "rift-rk:head")).slice(0, 2), ["WAITING", "1 line to go over 2 runs of lines, one copy each"]);
    assert.deepEqual(textOf(withId(t, "rift-rk:1:0")).slice(-1), ["// note"]);
    keys2("J");
    assert.equal(rift2.note?.text, "It waits over several runs of lines: Enter keeps them all, Esc drops them");
    assert.equal(read("long.txt"), text(W), "nothing changed while it waits");
    // Enter: one message, one place per run, to the program.
    host.execs = [];
    rift2.error = null;
    keys2("enter");
    await settle();
    t = draw2();
    const applies = runsOf("apply");
    assert.equal(applies.length, 1, `${applies.length} applies`);
    assert.deepEqual([applies[0].slice(0, 4), applies[0].slice(5)], [["apply", "--root", top2, "--message"], ["--json"]]);
    const sent = JSON.parse(readFileSync(applies[0][4], "utf8"));
    assert.deepEqual(sent, { rift: 1, places: [
      { file: "long.txt", lines: [2, 2], code: "LINE 2", replace_with: "// note\n", note: null },
      { file: "long.txt", lines: [29, 29], code: "LINE 28", replace_with: "// note\n", note: null }] }, "both places, each answered");
    // Both copies in, each over its own line, and nothing else moved.
    const both = text([long[0], "// note", "line 2b", ...long.slice(2, 27), "// note", ...long.slice(28)]);
    assert.equal(rift2.error, null, JSON.stringify(rift2.error));
    assert.equal(read("long.txt"), both, "Enter: both copies in the file");
    assert.equal(rift2.pending, null);
    assert.equal(rift2.note?.text, "Put that line in 2 places");
    assert.equal(rift2.undos.length, 1, "one undo for the two");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W), "u takes both out, exactly");
    assert.deepEqual(rift2.undos, []);
    rift2.closeAll(cx);
    await git2("checkout", "--", "long.txt");
  });

  await ok("S, typed in the footer: the lines the changes add in the real repository that have the text, smart case (lower case both cases, a capital its own), a new untracked file too, never a committed line; Esc stops typing and keeps them, Esc again puts them away", async () => {
    writeFileSync(join(api2, "hay.txt"), "needle in the hay\n");
    await git2("add", "hay.txt");
    await git2("commit", "-qm", "hay");
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 2;\n  // Needle\n}\n");
    writeFileSync(join(api2, "notes.txt"), "needle here\n");
    rift2.load(cx);
    await settle();
    draw2();
    host.execs = [];
    keys2("S");
    let t = draw2();
    assert.equal(rift2.typing?.kind, "search");
    assert.deepEqual(textOf(withId(t, "rift-foot")), ["Search"], "the footer is the line to type in");
    assert.equal(host.shared.get("ram.rift.bar")?.badge, "SEARCH");
    // Each change of the line searches again (the newest answer wins).
    const type = async words => {
      rift2.typing.state.set_value(words);
      rift2.typing.state.handlers.change({}, cx);
      await settle();
      draw2();
      await settle();
      return draw2();
    };
    t = await type("needle");
    assert.deepEqual(runsOf("grep"), [["grep", "--find", "needle", "--root", top2, "--json"]]);
    assert.equal(rift2.spots?.search, "needle");
    assert.deepEqual(rift2.spots.items.map(q => [q.path, q.lines, q.note]).sort(),
      [["app.ts", [3, 3], "// Needle"], ["notes.txt", [1, 1], "needle here"]], "both cases, the new file too; the committed hay isn't a change");
    assert.deepEqual(textOf(withId(t, "rift-rq:head")).slice(0, 2), ["FOUND", "2 places for \u201cneedle\u201d"]);
    const e = spotEntry();
    assert(e && rift2.marks.size === 1, "the first place open, its line marked");
    assert.deepEqual(e.diff.hunks.flatMap(h => h.lines).find(l => l.new === 3)?.text, "  // Needle", "the real file around it");
    t = await type("Needle");
    assert.deepEqual(rift2.spots.items.map(q => [q.path, q.note]), [["app.ts", "// Needle"]], "a capital letter: its own case only");
    // Esc stops typing and keeps what was found; Esc again puts the places
    // away, as the bar said (the first place's line, marked as it opened,
    // goes with them).
    keys2("escape");
    assert.equal(rift2.typing, null);
    assert.equal(rift2.spots?.search, "Needle", "the places stay");
    keys2("escape");
    assert.deepEqual([rift2.spots, rift2.marks.size], [null, 0], "Esc again: put away");
    // Nothing found: said, and no list.
    keys2("S");
    await type("zzz");
    assert.equal(rift2.spots, null, "nothing found: no list");
    assert.equal(rift2.note?.text, "No line the changes add has \u201czzz\u201d");
    keys2("escape");
    assert.equal(rift2.typing, null);
    await settle();
    rift2.closeAll(cx);
    await git2("checkout", "--", "app.ts");
    unlinkSync(join(api2, "notes.txt"));
  });

  await ok("show (b twice) is the last commit's own change, read from git; H and L step through the commits; m is refused there", async () => {
    rift2.load(cx);
    await settle();
    draw2();
    keys2("H");
    assert.equal(rift2.note?.text, "H and L step through commits: b shows them (show)");
    host.execs = [];
    keys2("b");
    await settle();
    keys2("b");
    await settle();
    let t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["show"]);
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "show", back: 0 });
    assert.deepEqual(runsOf("scan").at(-1), ["scan", "--source", "show", "--rev", "HEAD", "--root", api2, "--json"]);
    const logOf = async rev => (await git2("log", "-1", "--format=%h%x00%s%x00%an", rev)).trim().split("\0");
    const filesOf = async rev => (await git2("show", "--name-only", "--format=", rev)).trim().split("\n").sort();
    let [short, subject, author] = await logOf("HEAD");
    assert.deepEqual(textOf(withId(t, `rift-rk:s0:${top2}`)), [`${short} ${subject} \u00b7 ${author}`], "which commit, on its own row");
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path).sort(), await filesOf("HEAD"), "its files, as git lists them");
    assert.deepEqual(await filesOf("HEAD"), ["hay.txt"]);
    click2(row2("hay.txt"));
    await settle();
    t = draw2();
    const e = rift2.opened.get(key2("hay.txt"));
    assert.deepEqual(e.diff.hunks.flatMap(h => h.lines).map(l => [l.kind, l.text, l.reviewed]), [["+", "needle in the hay", null]],
      "the commit's own lines; nothing to review");
    assert(!withId(t, `rift-seen-${key2("hay.txt")}`) && !withId(t, `rift-pct-${key2("hay.txt")}`), "no review mark in show");
    keys2("m");
    assert.equal(rift2.note?.text, "A commit is already made: m reviews what isn't committed yet");
    // H: the commit before.
    keys2("H");
    await settle();
    t = draw2();
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "show", back: 1 });
    assert.deepEqual(textOf(withId(t, "rift-base")), ["show~1"]);
    assert.deepEqual(runsOf("scan").at(-1), ["scan", "--source", "show", "--rev", "HEAD~1", "--root", api2, "--json"]);
    [short, subject, author] = await logOf("HEAD~1");
    assert.deepEqual(textOf(withId(t, `rift-rk:s0:${top2}`)), [`${short} ${subject} \u00b7 ${author}`]);
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path).sort(), await filesOf("HEAD~1"));
    assert.deepEqual(await filesOf("HEAD~1"), ["long.txt"]);
    click2(row2("long.txt"));
    await settle();
    assert.deepEqual(rift2.opened.get(key2("long.txt")).diff.hunks.flatMap(h => h.lines).filter(l => l.kind === "+").map(l => l.text),
      (await git2("show", "HEAD~1:long.txt")).trimEnd().split("\n"), "long.txt as that commit added it, line for line");
    // L: newer, back to the last; L again: there is none newer.
    keys2("L");
    await settle();
    t = draw2();
    assert.deepEqual([host.shared.get("ram.rift.source"), textOf(withId(t, "rift-base"))], [{ kind: "show", back: 0 }, ["show"]]);
    host.execs = [];
    keys2("L");
    await settle();
    assert.equal(rift2.note?.text, "That's the last commit: there is none newer");
    assert.deepEqual(runsOf("scan"), [], "nothing read again");
    // b: round to diff.
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual([textOf(withId(t, "rift-base")), host.shared.get("ram.rift.source")], [["diff"], { kind: "diff", back: 0 }]);
    assert.equal(rift2.opened.size, 0);
  });

  await ok("a drag file an agent changed in place is kept: the same pick again gets a file of its own", async () => {
    const was = read(), line = `const agentNote = ${Date.now()};`;
    writeFileSync(join(api2, "app.ts"), `${was}${line}\n`);
    rift2.closeAll(cx); rift2.marks = new Set();
    rift2.load(cx); await settle(); draw2();
    click2(row2("app.ts"));
    await settle(); draw2();
    const added = rift2.rows.find(r => r.kind === "line" && r.line.kind === "+" && r.line.text === line);
    assert(added, "the added line");
    rift2.marks = new Set([added.id]); draw2(); await settle(); draw2();
    const first = rift2.out?.codePath;
    assert(first && readFileSync(first, "utf8") === `${line}\n`, String(first));
    // The same text again is the same file.
    rift2.marks = new Set(); draw2(); await settle();
    rift2.marks = new Set([added.id]); draw2(); await settle(); draw2();
    assert.equal(rift2.out?.codePath, first, "the same text again: the same file");
    // The agent answers in the file itself; the same lines picked again.
    writeFileSync(first, `${line} // answered\n`);
    rift2.marks = new Set(); draw2(); await settle();
    rift2.marks = new Set([added.id]); draw2(); await settle(); draw2();
    const again = rift2.out?.codePath;
    assert.equal(again, first.replace(/\.ts$/, "-2.ts"), "a file of its own");
    assert.equal(readFileSync(first, "utf8"), `${line} // answered\n`, "the agent's answer is still there");
    assert.equal(readFileSync(again, "utf8"), `${line}\n`);
    unlinkSync(first); unlinkSync(again);
    writeFileSync(join(api2, "app.ts"), was);
    rift2.closeAll(cx); rift2.marks = new Set(); rift2.load(cx); await settle(); draw2();
  });

  await ok("links: linking a second space (toggleLink, shared ram.rift.links) puts its folder in the next scan; unlinking takes it out, with its open diff; a file there can't open while the space isn't shown", async () => {
    const web2 = join(TMP2, "web"), webTop = () => realpathSync(web2);
    mkdirSync(web2);
    await gitRun(web2, "init", "-q", "-b", "main", ".");
    writeFileSync(join(web2, "index.html"), "<p>hi</p>\n");
    await gitRun(web2, "add", "-A");
    await gitRun(web2, "commit", "-qm", "first");
    writeFileSync(join(web2, "index.html"), "<p>hello</p>\n");
    host.spaces.push({ id: "s1", name: "web", index: 2, active: false, machine: null, folder: web2, tabs: [{ id: "t-web2", active: true }] });
    const webRow = `rf:s1\u0000${webTop()}\u0000index.html`;
    rift2.closeAll(cx);
    rift2.openPath({ space: "s1", root: webTop(), path: "index.html" }, cx);
    await settle();
    draw2();
    assert.equal(rift2.note?.text, "index.html is in a space Rift doesn't show: @ links it to this one");
    assert.equal(rift2.opened.size, 0);
    host.execs = [];
    rift2.toggleLink("s1", cx);
    await settle();
    let t = draw2();
    assert.deepEqual(host.shared.get("ram.rift.links"), { s0: ["s1"] });
    assert.deepEqual(runsOf("scan"), [["scan", "--root", api2, "--root", web2, "--json"]], "the next scan has its folder");
    assert.deepEqual(rift2.spaces.map(x => x.s.id), ["s0", "s1"]);
    assert(withId(t, `rift-${webRow}`), "web's changed file is listed");
    assert.deepEqual(textOf(withId(t, "rift-rs:s1")), ["\u25be", "0x02", "mods/ram/icons/link.svg", "web"], "linked: a link before its name");
    assert.deepEqual(textOf(withId(t, "rift-links")), ["mods/ram/icons/link.svg", "1"]);
    // Now a click on that file in the main stick opens it.
    rift2.openPath({ space: "s1", root: webTop(), path: "index.html" }, cx);
    await settle();
    draw2();
    assert(rift2.opened.has(webRow), "open");
    assert.deepEqual(rift2.opened.get(webRow).diff.hunks[0].lines.filter(changed).map(l => l.text), ["<p>hi</p>", "<p>hello</p>"]);
    host.execs = [];
    rift2.toggleLink("s1", cx);
    await settle();
    t = draw2();
    assert.deepEqual(host.shared.get("ram.rift.links"), {});
    assert.deepEqual(runsOf("scan"), [["scan", "--root", api2, "--json"]]);
    assert.deepEqual(rift2.spaces.map(x => x.s.id), ["s0"]);
    assert(!withId(t, `rift-${webRow}`) && !withId(t, "rift-rs:s1"), "web and its file are gone from the list");
    assert.equal(rift2.opened.size, 0, "its diff closed with it");
    host.spaces.pop();
  });

  await ok("a space whose folder is spelled otherwise (a link to it) still gets its own answer", async () => {
    const link = join(TMP2, "api-link");
    (await import("node:fs")).symlinkSync(api2, link);
    const was = host.spaces;
    host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: link, tabs: [{ id: "t-api2", active: true }] }];
    rift2.closeAll(cx); rift2.load(cx); await settle(); draw2();
    const roots = rift2.spaces[0]?.roots ?? [];
    assert.deepEqual([roots.length, roots[0]?.root, roots[0]?.error ?? null, roots[0]?.given], [1, top2, null, link]);
    host.spaces = was;
    rift2.load(cx); await settle(); draw2();
  });

} finally {
  rmSync(TMP2, { recursive: true, force: true });
}

process.env.TMPDIR = TMP;
assert.deepEqual(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.") && !before.has(f)), [], "nothing left in $TMPDIR");
console.log(`all ${checks} end-to-end checks passed`);
delete globalThis.__rift;
