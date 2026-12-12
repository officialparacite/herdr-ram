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
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, realpathSync, renameSync, unlinkSync, existsSync, readFileSync, statSync, chmodSync,
  lstatSync, readlinkSync, symlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = (process.env.RAM_HOME ?? fileURLToPath(new URL("..", import.meta.url))).replace(/\/+$/, "");
const TMP = realpathSync((process.env.TMPDIR ?? "/tmp").replace(/\/+$/, ""));
const RIFT = process.env.RIFT_BIN ?? null;
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const before = new Set(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.")));
// Each part of the run has a folder of its own ($TMPDIR for everything run
// in it: Rift's rift-out, the program's rift-undo), and what a program keeps
// goes in there too: zoxide's list (_ZO_DATA_DIR), never yours.
const useTmp = dir => { process.env.TMPDIR = dir; process.env._ZO_DATA_DIR = join(dir, ".zoxide"); };
const CYAN = "#6fe3d3", AMBER = "#ffb547", GREEN = "#7dff9b", RED = "#ff5f6d";
// The washes a changed line gets (rift.js): not reviewed, and reviewed (darker).
const ADD_BG = "#0d2e18", DEL_BG = "#3a1016", ADD_BG_OK = "#0a1c11", DEL_BG_OK = "#210c10";

// ---- Herdr's calls: exec for real, the rest recorded --------------------------------
// Herdr puts the call's name before every host error's own words ("`herdr.exec`:
// cannot run git: ..."; its v0.1.21 crates/herdr-shell/src/engine/quickjs/
// host_modules.rs): these stand-ins' failures say it so.
const hostError = (fn, e) => new Error(`\`herdr.${fn}\`: ${e?.message ?? e}`);
// Every exec is counted so a test can wait for the work a draw set off: once,
// even when a program that isn't there makes the spawn both fail and close (a
// miscount here let a test read a half-done panel).
let inflight = 0;
const host = globalThis.__rift = {
  props: {}, shared: new Map(), calls: [], overlays: [], spaces: [], execs: [], clipboard: null,
  exec(command, args = [], opts = {}) {
    host.execs.push({ command, args, opts });
    // Every program runs in a part of this run's own (useTmp()), with its own
    // zoxide list: one that would run with yours stops here. git reads no
    // config of yours.
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
      GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "t@t" };
    if (!env._ZO_DATA_DIR?.startsWith(`${TMP}/ram-rift-e2e.`)) throw new Error(`${command} would run with your own zoxide list`);
    inflight++;
    let done = false;
    const over = () => { if (!done) { done = true; inflight--; } };
    return new Promise((resolve, reject) => {
      const p = spawn(command, args, { cwd: opts.cwd || process.env.HOME, env, stdio: ["ignore", "pipe", "pipe"] });
      const out = [], err = [];
      p.stdout.on("data", d => out.push(d));
      p.stderr.on("data", d => err.push(d));
      p.on("error", e => { over(); reject(hostError("exec", `cannot run ${command}: ${e.message}`)); });
      p.on("close", code => { over(); resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8") }); });
    });
  },
  // As Herdr's (src/mod_files.rs): UTF-8, at most 1 MiB. EXPECTED null: a new
  // file, never over one there (nor a link); else only while the file reads
  // as EXPECTED, swapped in whole (a file beside it, renamed over it), with
  // its permissions, through its links. On a thread of its own in Herdr:
  // here a turn later, counted as an exec is (settle() waits for it).
  // readTextFile likewise for Rift's folder (rift-out: a folder, so "Not a
  // regular file"; null once it's gone); other reads, as before, find nothing.
  writes: [],
  readTextFile(path) {
    if (!/\/rift-out(-\d+)?$/.test(String(path))) return Promise.resolve(null);
    inflight++;
    return new Promise((resolve, reject) => setImmediate(() => {
      try {
        let st;
        try { st = statSync(path); } catch (e) { if (e.code === "ENOENT") { resolve(null); return; } throw e; }
        if (!st.isFile()) throw new Error("Not a regular file");
        const b = readFileSync(path);
        if (b.length > 1 << 20) throw new Error("Text file exceeds 1 MiB");
        resolve(b.toString("utf8"));
      } catch (e) { reject(hostError("readTextFile", e)); } finally { inflight--; }
    }));
  },
  writeTextFile(path, text, expected) {
    host.writes.push({ path, bytes: Buffer.byteLength(text), expected: expected !== null });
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
      } catch (e) { reject(hostError("writeTextFile", e)); } finally { inflight--; }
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
  export const run = (name, args) => { host.calls.push({ name, args }); return null; };
  export const closeOverlay = () => null, openOverlay = spec => { host.overlays.push(spec); return "o1"; }, notify = () => "n1";
  export const home = () => process.env.HOME, keys = () => [], panes = () => [], focused = () => host.focused ?? null, spaces = () => host.spaces;
  export const appHome = () => host.appHome ?? "/nonexistent/herdr-app";
  export const terminals = () => host.terms ?? [], agents = () => host.agents ?? [];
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
// (A failed check is printed at once: the cleanup after it, in a finally,
// may throw too while a program Rift started still writes in its folder, and
// that would be all that shows.)
const ok = (what, fn) => fn().then(() => {
  if (host.errors.length) throw new Error(`a task failed in "${what}": ${host.errors.splice(0).map(e => e?.stack ?? e).join("\n---\n")}`);
  console.log(`ok ${++checks} - ${what}`);
}).catch(e => { console.error(`not ok - ${what}`); console.error(e); throw e; });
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
useTmp(join(root, "tmp"));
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

  await ok("programs run here keep what they keep in this run's own folder: zoxide's list (_ZO_DATA_DIR) in its $TMPDIR, never yours; git reads no config of yours", async () => {
    const r = await host.exec("sh", ["-c", 'printf "%s|%s|%s|%s" "$TMPDIR" "$_ZO_DATA_DIR" "$GIT_CONFIG_GLOBAL" "$GIT_CONFIG_SYSTEM"']);
    assert.deepEqual(r.stdout.split("|"), [join(root, "tmp"), join(root, "tmp", ".zoxide"), "/dev/null", "/dev/null"],
      "the environment programs get here: this run's folder for zoxide's list and $TMPDIR, no git config");
  });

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
    // (git.js keeps each look as a new object: Rift reads again when one comes.)
    { const k = JSON.stringify([null, api]); view.gitInfo.git[k] = { ...view.gitInfo.git[k], dirty: 5 }; }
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
  // (What Rift set off as it last drew, writing a pick's files into this
  // folder, lands before the folder goes: Herdr's write would make it again.)
  await settle();
  rmSync(root, { recursive: true, force: true });
  rmSync(`${web}-moved`, { recursive: true, force: true });
}

// ---- Part two: out and back in, for real ------------------------------------------
// (The first part's folder is gone; this makes its own repository and drives
// the panel through whole rounds: copy some lines out, paste a change back,
// keep it, undo it; review (stage) and throw away (discard) against git's
// own index; find in the changes; a commit's own change.)
const TMP2 = mkdtempSync(join(TMP, "ram-rift-e2e."));
mkdirSync(join(TMP2, "tmp"));
useTmp(join(TMP2, "tmp"));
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

  await ok("the code and the JSON of a picked line (no kind, reviewed says whether it's staged, each of its lines one by one), and the files a drag carries", async () => {
    // The changed line: the removed one. (Round 17, 21: the line that
    // replaced it comes with it in the JSON, as side by side pairs them.)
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
    assert.deepEqual(msg, { rift: 1, places: [{ file: "app.ts", lines: [2, 2], code: "let x = 2;", reviewed: false,
      replace_with: null, note: null, detail: [
        { kind: "removed", old: 2, new: null, text: "let x = 1;", reviewed: false },
        { kind: "added", old: null, new: 2, text: "let x = 2;", reviewed: false }] }] },
      "the removed line and the line that replaced it: one place, at the added line, both in its detail as rift diff gave them");
    assert(!("kind" in msg), "a message that travels has no kind: its places say what it is");
    // The files really are in Rift's folder, with what they say in them.
    assert(rift2.out?.path && rift2.out.codePath && rift2.out.dragPath, JSON.stringify(rift2.out));
    assert(rift2.out.path.startsWith(join(TMP2, "tmp", "rift-out") + "/"), `${rift2.out.path} is in this run's $TMPDIR`);
    assert.deepEqual(JSON.parse(readFileSync(rift2.out.path, "utf8")), msg, "the message's file");
    assert.equal(readFileSync(rift2.out.codePath, "utf8"), "let x = 1;\n", "the code's file");
    assert.match(rift2.out.codePath, /\.ts$/, "named so an agent can tell the language");
    // (Round 17, 22) And the one a drag carries: a file of its own, named for
    // what it is (Rift's lines), holding the JSON until ⇧ says otherwise.
    assert.match(rift2.out.dragPath, /\/rift-out\/rift-lines-[0-9a-f]{8}\.txt$/, rift2.out.dragPath);
    assert.equal(readFileSync(rift2.out.dragPath, "utf8"), readFileSync(rift2.out.path, "utf8"), "the drag's file holds the JSON");
    // And the program reads that message back, from either file.
    for (const file of [rift2.out.path, rift2.out.dragPath]) {
      const back = await host.exec(rift2.bins[""] ?? "rift", ["check", "--message", file, "--json"]);
      assert.equal(back.code, 0, back.stderr);
      assert.equal(JSON.parse(back.stdout).message, "code");
    }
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
      reviewed: false, replace_with: null, note: null, detail: [{ kind: "same", old: 2, new: 2, text: "  let x = 2;", reviewed: null }] },
      "and its JSON, to send back (its line as the file has it now, the same on both sides)");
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
    // (Round 17, 21: each place's lines one by one, as rift diff gave them:
    // the removed line 28 has its old number, the line replacing it is 29 in
    // the file now, since line 2b came in above it.)
    assert.deepEqual(msg, { rift: 1, places: [
      { file: "long.txt", lines: [2, 2], code: "LINE 2", reviewed: true, replace_with: null, note: null, detail: [
        { kind: "removed", old: 2, new: null, text: "line 2", reviewed: true }, { kind: "added", old: null, new: 2, text: "LINE 2", reviewed: true }] },
      { file: "long.txt", lines: [29, 29], code: "LINE 28", reviewed: false, replace_with: null, note: null, detail: [
        { kind: "removed", old: 28, new: null, text: "line 28", reviewed: false }, { kind: "added", old: null, new: 29, text: "LINE 28", reviewed: false }] }] });
    {
      // The program reads it as it is: the detail fits each place's lines.
      const path = join(TMP2, "two-runs.json");
      writeFileSync(path, host.clipboard);
      const back = await host.exec(rift2.bins[""] ?? "rift", ["check", "--message", path, "--json"]);
      assert.equal(back.code, 0, back.stdout + back.stderr);
      assert.deepEqual(JSON.parse(back.stdout).places.map(p => [p.lines, p.answered]), [[[2, 2], false], [[29, 29], false]], "rift check: two places, neither answered");
      unlinkSync(path);
    }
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

  await ok("round 17 part 2b: m, d and u show at once over the real program (in the render right after the key, before rift has run), and each answer reads back only the file it touched; RAM's git watch (git.js over real git, its batches logged) has Rift read again only what changed: a file saved, the index (another change of the same size staged instead: only rift's index object per file can tell, so an older rift reads nothing again), Rift's own stage's echo, HEAD", async () => {
    // app.ts changed too (as committed, plus a line), both diffs open.
    const appWas = read("app.ts"), appLines = appWas.split("\n").slice(0, -1);
    writeFileSync(join(api2, "app.ts"), text([...appLines.slice(0, 1), "let extra = 1;", ...appLines.slice(1)]));
    await reread();
    for (const p of ["app.ts", "long.txt"]) if (!rift2.opened.has(key2(p))) { click2(row2(p)); await settle(); draw2(); }
    await reread();
    const pathsOf = () => runsOf("diff").map(a => a[a.indexOf("--path") + 1]).sort();
    const bgNow = id => op(withId(draw2(), `rift-${id}`), "bg")?.[0];
    const struckNow = id => flatten(withId(draw2(), `rift-${id}`)).some(x => op(x, "line_through"));
    const n = nOf2("long.txt");
    // m on long.txt's second change: drawn reviewed before rift stage has even started.
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${n}:1`), cx);
    host.execs = [];
    keys2("m");
    assert.deepEqual([bgNow(`rl:${n}:1:3`), bgNow(`rl:${n}:1:4`), runsOf("stage").length], [DEL_BG_OK, ADD_BG_OK, 0],
      "m: its lines reviewed in the render right after the key, rift stage not run yet");
    await settle();
    assert.equal(await index("long.txt"), text(W), "git: both changes staged");
    assert.deepEqual([runsOf("scan").length, pathsOf()], [1, ["long.txt"]], "read back: the scan and long.txt's diff, not app.ts's");
    keys2("u");
    assert.deepEqual([bgNow(`rl:${n}:1:3`), bgNow(`rl:${n}:1:4`)], [DEL_BG, ADD_BG], "u: as before m at once (from how it looked before)");
    await settle();
    assert.equal(await index("long.txt"), text(W1), "git: the first change staged, as before");
    // d on app.ts's change: struck at once; read back, the file is as committed (and leaves the list); u brings it back.
    const na = nOf2("app.ts");
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${na}:0`), cx);
    host.overlays = [];
    keys2("d");
    assert.equal(host.overlays.at(-1)?.props?.role, "rift-ask");
    host.execs = [];
    // (Yes, as the question's answer reaches Rift: take() hands it to act() on a timer.)
    rift2.act("yes", cx);
    assert.deepEqual([struckNow(`rl:${na}:0:1`), struckNow(`rl:${na}:0:0`), struckNow(`rl:${na}:0:2`), runsOf("discard").length],
      [true, false, false, 0], "d, yes: its line struck at once (not the ones around it), rift discard not run yet");
    await settle();
    draw2();
    assert.deepEqual([read("app.ts"), rift2.rows.some(r => r.id === key2("app.ts"))], [appWas, false], "read back: app.ts as committed, gone from the list");
    keys2("u");
    assert(withId(draw2(), row2("app.ts")), "u: app.ts back in the list at once");
    await settle();
    assert(read("app.ts").includes("let extra = 1;"), "git: put back");
    if (!rift2.opened.has(key2("app.ts"))) { click2(row2("app.ts")); await settle(); draw2(); }
    // RAM's git watch, as the side column has it (git.js over this repository).
    const G = await import(load("git.js"));
    const g = new G.Git(), gkey = JSON.stringify([null, api2]), fake = view2.gitInfo;
    await g.check(gkey, cx);
    view2.gitInfo = g;
    try {
      const repo = g.git[gkey].repo;
      rift2.tick(cx); await settle(); rift2.tick(cx); await settle();
      // A file saved (an agent's edit), its counts the same: the scan and its
      // diff only, also once git.js has looked at the repository after the
      // watch's batch (as its tick does: what that look says is the batch's).
      writeFileSync(join(api2, "long.txt"), text(W.map(l => l === "LINE 28" ? "LINE 28!" : l)));
      host.execs = [];
      g.mark(repo, true, { paths: ["long.txt"] }); await g.check(gkey, cx); rift2.tick(cx); await settle();
      assert.deepEqual([runsOf("scan").length, pathsOf()], [1, ["long.txt"]],
        "a file saved (the watch's batch, then git.js's own look at the repository): the scan and that file's diff, not app.ts's");
      assert(textOf(withId(draw2(), `rift-rl:${nOf2("long.txt")}:1:4`)).join("").includes("LINE 28!"), "(the edit shows)");
      writeFileSync(join(api2, "long.txt"), text(W)); g.mark(repo, true, { paths: ["long.txt"] }); rift2.tick(cx); await settle();
      // The index written with nothing staged moving (as a status refreshing it does, lazygit's every few seconds).
      await host.exec("git", ["update-index", "-q", "--refresh"], { cwd: api2 });
      host.execs = [];
      draw2();
      const rowsWas = rift2.rows;
      g.mark(repo, true, { index: true }); rift2.tick(cx); await settle();
      assert.deepEqual([runsOf("scan").length, runsOf("diff").length, rift2.rows === rowsWas], [1, 0, true],
        "the index rewritten, nothing staged moved: the scan alone, which says the same (nothing else read, nothing built again)");
      // Two changes of one size in same.txt: the first staged, then (by hand,
      // as another tool) the second instead. The counts read the same.
      const base = Array.from({ length: 30 }, (_, i) => `s${i + 1}`);
      writeFileSync(join(api2, "same.txt"), text(base)); await git2("add", "same.txt"); await git2("commit", "-qm", "same", "--", "same.txt");
      const both = base.map((l, i) => i === 2 ? "S3" : i === 19 ? "S20" : l);
      writeFileSync(join(api2, "same.txt"), text(both));
      const stageOne = async k => {
        const diff = await git2("diff", "-U0", "--", "same.txt"), hunks = diff.split(/(?=^@@)/m), head = hunks.shift();
        writeFileSync(join(TMP2, "one.diff"), head + hunks[k]);
        await git2("apply", "--cached", "--unidiff-zero", join(TMP2, "one.diff"));
      };
      await stageOne(0);
      g.mark(repo, true, { paths: ["same.txt"], index: true }); rift2.tick(cx); await settle(); draw2();
      click2(row2("same.txt")); await settle(); draw2();
      const flags = () => rift2.opened.get(key2("same.txt")).diff.hunks.map(h => h.lines.filter(changed).map(l => l.reviewed));
      assert.deepEqual(flags(), [[true, true], [false, false]], "(the first change staged)");
      const withIndex = Object.hasOwn(rift2.rows.find(r => r.id === key2("same.txt")).f, "index");
      await git2("reset", "-q", "--", "same.txt"); await stageOne(1);
      host.execs = [];
      g.mark(repo, true, { index: true }); rift2.tick(cx); await settle();
      if (withIndex) {
        assert.deepEqual([runsOf("scan").length, pathsOf(), flags()], [1, ["same.txt"], [[false, false], [true, true]]],
          "the other change staged instead (rift says each file's index object): same.txt's diff read again, the review where it is now");
      } else {
        assert.deepEqual([runsOf("scan").length, pathsOf(), flags()], [1, [], [[true, true], [false, false]]],
          "an older rift (no index per file): the counts read the same, so nothing is read again (the review shows where it was)");
      }
      // Rift's own stage, and the watch's echo of it (the index written): the scan alone.
      await git2("reset", "-q", "--", "same.txt"); g.mark(repo, true, { index: true }); rift2.tick(cx); await settle();
      rift2.loadEntry(rift2.opened.get(key2("same.txt")), cx); await settle(); draw2();
      rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${nOf2("same.txt")}:0`), cx);
      keys2("m"); await settle();
      host.execs = [];
      g.mark(repo, true, { index: true }); rift2.tick(cx); await settle();
      assert.deepEqual([runsOf("scan").length, runsOf("diff").length], [1, 0], "the watch's echo of Rift's own stage: the scan alone");
      // HEAD moved (a commit, a branch switched): the scan and every open diff, as before.
      host.execs = [];
      g.mark(repo, false, { head: true }); rift2.tick(cx); await settle();
      assert.deepEqual([runsOf("scan").length, pathsOf()], [1, ["app.ts", "long.txt", "same.txt"]], "HEAD moved: every open diff");
    } finally {
      view2.gitInfo = fake;
    }
    await git2("reset", "-q", "--", "same.txt");
    for (const p of ["same.txt", "app.ts"]) if (rift2.opened.has(key2(p))) rift2.closeEntry(key2(p), cx);
    writeFileSync(join(api2, "app.ts"), appWas);
    await git2("rm", "-q", "-f", "same.txt"); await git2("commit", "-qm", "same gone", "--", "same.txt");
    // (The history as the tests after this one know it: HEAD the "long" commit again.)
    await git2("reset", "-q", "--soft", "HEAD~2");
    await reread();
    assert.deepEqual([await status(), (await git2("log", "-1", "--format=%s")).trim()], ["MM long.txt\n", "long"], "(as it was)");
  });

  await ok("todo (b once) lists only what isn't staged, numbered from the index; m there stages the line right; b goes on to staged and show and back to diff", async () => {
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
    // b again: what's reviewed (staged); again: a commit's own change; and
    // again: diff, where both files are reviewed.
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["staged"], "b from todo: staged (what's reviewed)");
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["show"], "b from staged: show");
    keys2("b");
    await settle();
    t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-base")), ["diff"], "b from show: round to diff");
    assert.deepEqual([key2("long.txt"), key2("two.txt")].map(k => textOf(withId(t, `rift-seen-${k}`))), [["\u2713"], ["\u2713"]]);
    // Each view keeps its own open diffs: back in diff, long.txt's is open
    // again, as it was before b, and read again (all of it reviewed now).
    assert(rift2.opened.has(key2("long.txt")), "back in diff: long.txt's diff open again");
    await settle();
    const reviewedNow = rift2.opened.get(key2("long.txt")).diff.hunks.flatMap(h => h.lines).filter(changed).map(l => l.reviewed);
    assert(reviewedNow.length > 0 && reviewedNow.every(x => x === true), `read again: what m staged in todo shows reviewed (${reviewedNow})`);
    rift2.closeAll(cx);
    // Back to the first change staged alone, two.txt as committed.
    await git2("reset", "-q");
    await git2("checkout", "--", "two.txt");
    await stageHunk1();
    await reread();
    assert.equal(await status(), "MM long.txt\n");
  });

  await ok("round 17: staged (b twice) is what's reviewed, git's own diff --cached: every line reviewed (a ✓ each), d refused there, m takes a review back exactly (a line by the index's number, a change, a whole file), u puts each back; b keeps its open diffs and cursor", async () => {
    // (The first change of long.txt staged, the second not: git's MM.)
    rift2.closeAll(cx);
    host.execs = [];
    keys2("b"); await settle(); keys2("b"); await settle();
    let t = draw2();
    assert.deepEqual([textOf(withId(t, "rift-base")), host.shared.get("ram.rift.source"), rift2.note?.text],
      [["staged"], { kind: "staged", back: 0 }, "staged: what's reviewed: what's staged, against the last commit"], "b from todo: staged");
    assert.deepEqual(runsOf("scan").at(-1), ["scan", "--source", "staged", "--root", api2, "--json"], "staged: rift scan --source staged");
    assert.equal(await cached("--numstat"), "2\t1\tlong.txt\n", "(git: the first change staged)");
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => [r.f.path, r.f.add, r.f.del]), [["long.txt", 2, 1]],
      "only what's staged, counted as git counts it (not the second change)");
    assert.deepEqual(textOf(withId(t, `rift-seen-${key2("long.txt")}`)), ["\u2713"], "all of what staged shows is reviewed: the file's \u2713");
    click2(row2("long.txt")); await settle(); t = draw2();
    const e = rift2.opened.get(key2("long.txt"));
    assert.deepEqual(e.diff.hunks.map(h => h.lines.filter(changed).map(l => [l.kind, l.old, l.new, l.text, l.reviewed])),
      [[["-", 2, null, "line 2", true], ["+", null, 2, "LINE 2", true], ["+", null, 3, "line 2b", true]]],
      "the last commit against the index: the staged change alone, numbered by the index, every changed line reviewed");
    const gitLines = (await cached("--", "long.txt")).split("\n").filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+) /.test(l));
    assert.deepEqual(e.diff.hunks.flatMap(h => h.lines.filter(changed).map(l => `${l.kind}${l.text}`)), gitLines, "line for line git's diff --cached");
    const rowOf = x => rift2.rows.find(r => r.kind === "line" && r.line.text === x);
    assert(["line 2", "LINE 2", "line 2b"].every(x => textOf(withId(t, `rift-ok-${rowOf(x).id}`))[0] === "\u2713"), "a \u2713 at each changed line's right end");
    // d: refused in plain words, before any question; nothing run, nothing changed.
    rift2.moveTo(rift2.rows.indexOf(rowOf("LINE 2")), cx);
    host.execs = []; host.overlays = [];
    keys2("d");
    assert.deepEqual([rift2.note?.text, runsOf("discard"), host.overlays.length, await index("long.txt"), read("long.txt")],
      ["That's reviewed: Rift never throws a review away (m takes the review back first)", [], 0, text(W1), text(W)], "d in staged: refused, said");
    // m on one line marked alone (line 2b, the index's line 3): just its review taken back.
    click2(`rift-${rowOf("line 2b").id}`);
    host.execs = [];
    keys2("m"); await settle(); t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "+3", "--source", "staged", "--unstage", "--json"]],
      "m on a line in staged: --unstage, the line by the index's number");
    assert.equal(await index("long.txt"), text([long[0], "LINE 2", ...long.slice(2)]), "git's index: line 2b's review taken back alone");
    assert.equal(rift2.note?.text, "Took the review back: 1 line of long.txt");
    assert.deepEqual(rift2.opened.get(key2("long.txt")).diff.hunks.flatMap(h => h.lines.filter(changed).map(l => l.text)), ["line 2", "LINE 2"],
      "read back: staged shows what's left staged");
    keys2("u"); await settle();
    assert.equal(await index("long.txt"), text(W1), "u: the index as it was");
    // m on the change: its whole review taken back; nothing staged, so the list has nothing but the space.
    draw2();
    rift2.moveTo(rift2.rows.findIndex(r => r.kind === "hunk" && r.e?.key === key2("long.txt")), cx);
    host.execs = [];
    keys2("m"); await settle(); t = draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "-2,+2:3", "--source", "staged", "--unstage", "--json"]],
      "m on the change in staged: its lines' review taken back (--unstage, the index's numbers)");
    assert.deepEqual([await cached(), rows2()], ["", ["rift-rs:s0"]], "the change's review taken back: nothing staged, staged lists nothing");
    keys2("u"); await settle(); draw2();
    assert.equal(await index("long.txt"), text(W1), "u: back");
    // m on the file: the whole file's review taken back (no numbers: the whole file).
    rift2.moveTo(fileRowOf("long.txt"), cx);
    host.execs = [];
    keys2("m"); await settle(); draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--source", "staged", "--path", "long.txt", "--unstage", "--json"]],
      "m on the file in staged (more of it changed on disk): its whole review taken back (--unstage)");
    assert.equal(await index("long.txt"), text(long), "the whole file's review taken back: the index is the last commit's");
    keys2("u"); await settle(); draw2();
    assert.equal(await index("long.txt"), text(W1), "u: back");
    // b round the views: staged keeps its open diff and cursor.
    click2(row2("long.txt")); await settle(); draw2();
    rift2.moveTo(rift2.rows.indexOf(rowOf("LINE 2")), cx);
    const at = rift2.row()?.id;
    for (let k = 0; k < 4; k++) { keys2("b"); await settle(); draw2(); }
    assert.deepEqual([host.shared.get("ram.rift.source").kind, [...rift2.opened.keys()], rift2.row()?.id], ["staged", [key2("long.txt")], at],
      "b four times, round to staged: long.txt's diff open again, the cursor on its line");
    keys2("b"); await settle(); keys2("b"); await settle(); draw2();
    assert.equal(host.shared.get("ram.rift.source").kind, "diff");
    rift2.closeAll(cx);
    assert.equal(await status(), "MM long.txt\n", "(as it was)");
  });

  await ok("round 17: U redoes what u undid (git's index or the file byte for byte each way: a review, a change put in); ⇧⌘Z is U; a new change forgets the redo", async () => {
    // (In diff: long.txt with its first change staged, the second not.)
    await reread();
    click2(row2("long.txt")); await settle(); draw2();
    const n = nOf2("long.txt");
    rift2.undos = []; rift2.redos = [];
    // A review: m on the second change, u, U, u, ⇧⌘Z.
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${n}:1`), cx);
    keys2("m"); await settle();
    assert.equal(await index("long.txt"), text(W), "m: both changes staged");
    keys2("u"); await settle();
    assert.deepEqual([await index("long.txt"), rift2.undos.length, rift2.redos.length], [text(W1), 0, 1], "u: back to the first alone; one redo");
    let t = draw2();
    assert.equal(tip(withId(t, "rift-redo")), "Redo reviewing 2 lines of long.txt \u00b7 Click: do it again (u puts it back)  U", "the \u21b7 button names it");
    host.execs = [];
    keys2("U"); await settle();
    assert.deepEqual([await index("long.txt"), rift2.note?.text, rift2.undos.length, rift2.redos.length], [text(W), "Did it again: reviewing 2 lines of long.txt", 1, 0],
      "U: the second change staged again (git's index byte for byte), said");
    assert.equal(runsOf("undo").length, 1, "(rift undo, given the redo the undo answered)");
    keys2("u"); await settle();
    assert.equal(await index("long.txt"), text(W1), "u after U: back again");
    assert(rift2.key({ key: "z", key_char: "z", modifiers: { platform: true, shift: true } }, cx), "\u21e7\u2318Z is one of Rift's keys");
    await settle();
    assert.equal(await index("long.txt"), text(W), "\u21e7\u2318Z: done again, as U");
    keys2("u"); await settle();
    assert.equal(await index("long.txt"), text(W1));
    // A change put in (code pasted on a line, Enter): u takes it out, U puts it in again, u out: the file byte for byte.
    const before = read("long.txt");
    draw2();
    rift2.moveTo(rift2.rows.findIndex(r => r.kind === "line" && r.line.text === "LINE 28"), cx);
    host.clipboard = "inserted();";
    rift2.paste("below", cx); rift2.keep(cx); await settle();
    const withIt = read("long.txt");
    assert(withIt !== before && withIt.includes("LINE 28\ninserted();\n"), "Enter: the line went in under LINE 28");
    keys2("u"); await settle();
    assert.deepEqual([read("long.txt"), rift2.redos.length], [before, 1], "u: the file exactly as before");
    keys2("U"); await settle();
    assert.deepEqual([read("long.txt"), rift2.note?.text], [withIt, "Did it again: putting a line in long.txt"], "U: the line in again, byte for byte");
    keys2("u"); await settle();
    assert.equal(read("long.txt"), before, "u: out again");
    // A new change forgets the redo (as editors do): U then has nothing to do.
    assert.equal(rift2.redos.length, 1, "(a redo waiting)");
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rh:${n}:1`), cx);
    keys2("m"); await settle();
    assert.deepEqual([rift2.redos.length, await index("long.txt")], [0, text(W)], "m: the redo forgotten");
    rift2.note = null; keys2("U");
    assert.equal(rift2.note?.text, "Nothing to redo (u undoes first)");
    keys2("u"); await settle();
    assert.deepEqual([await index("long.txt"), read("long.txt")], [text(W1), text(W)], "(as it was)");
    rift2.undos = []; rift2.redos = []; rift2.closeAll(cx);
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
    // (Named by the file's own line number: the line it adds, 29.)
    assert.deepEqual([ask()?.role, ask()?.text, ask()?.items, ask()?.note], ["rift-ask", "Throw away the change at line 29 of long.txt?", [],
      "Line 29 goes back to how it was before. u undoes this."]);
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
    assert.deepEqual([ask().text, ask().note], ["Throw away the change at line 29 of long.txt?", "Line 29 goes back to how it was before. u undoes this."]);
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
    assert.deepEqual([ask().text, ask().note, ask().items], ["Throw away the changes to long.txt?",
      "It goes back to how it was at the last commit (lines you reviewed stay). u undoes this.", []]);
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
    assert.deepEqual([ask().text, ask().note], ["Delete brand-new.md?", "It's new, so throwing its change away deletes it. u undoes this."]);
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

  await ok("B1: d on half of a replaced line takes its other half too (as side by side pairs them), so the line goes back whole, as d says; a reviewed half stays and d says what happens then; m takes only the marked half", async () => {
    // long.txt as the test before left it: both changes (W), the first one
    // staged (W1 in the index). The second change: line 28 became LINE 28
    // (-28, +29: one line replaced by another).
    assert.equal(read("long.txt"), text(W));
    assert.equal(await index("long.txt"), text(W1));
    click2(row2("long.txt"));
    await settle();
    draw2();
    const n = nOf2("long.txt"), ask = () => host.overlays.at(-1)?.props;
    for (const [half, id] of [["the added half (+29, LINE 28)", `rift-rl:${n}:1:4`], ["the removed half (-28, line 28)", `rift-rl:${n}:1:3`]]) {
      click2(id);
      assert.deepEqual([...rift2.marks], [id.slice(5)], `${half}: marked alone`);
      host.execs = [];
      keys2("d");
      assert.deepEqual([ask()?.text, ask()?.note], ["Throw away the change at line 29 of long.txt?",
        "Line 29 goes back to how it was before. u undoes this."], `${half}: d's words`);
      await answer(true);
      assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--lines", "-28,+29", "--json"]],
        `${half}: rift discard gets both halves`);
      assert.equal(read("long.txt"), text(W1), `${half}: line 29 is back to how it was (line 28 again): nothing vanished`);
      assert.equal(await index("long.txt"), text(W1), `${half}: the index untouched`);
      keys2("u");
      await settle();
      assert.equal(read("long.txt"), text(W), `${half}: u: back exactly`);
      draw2();
    }
    // m on the removed half alone: only that is staged (m never takes the partner).
    click2(`rift-rl:${n}:1:3`);
    host.execs = [];
    keys2("m");
    await settle();
    draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "-28", "--json"]], "m: the marked half alone");
    const WR = W1.filter(l => l !== "line 28");
    assert.equal(await index("long.txt"), text(WR), "the index: line 28 removed, LINE 28 not in it yet");
    // d on the added half now: its partner is reviewed, so it stays removed;
    // LINE 28 goes, and d says so (it doesn't say the line goes back).
    click2(`rift-rl:${n}:1:4`);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask()?.text, ask()?.note], ["Throw away the change at line 29 of long.txt?",
      "Line 29 goes (the line it replaced stays removed: you reviewed that). u undoes this."], "a reviewed partner: d says the line goes");
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--lines", "+29", "--json"]], "only the half that isn't reviewed");
    assert.equal(read("long.txt"), text(WR), "LINE 28 went and line 28 stayed removed, as d said: the file is what's reviewed");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W), "u: back exactly");
    // The other way round: the added half reviewed, d on the removed half.
    await git2("reset", "-q", "--", "long.txt");
    await stageHunk1();
    await reread();
    draw2();
    click2(`rift-rl:${n}:1:4`);
    host.execs = [];
    keys2("m");
    await settle();
    draw2();
    assert.deepEqual(runsOf("stage"), [["stage", "--root", top2, "--path", "long.txt", "--lines", "+29", "--json"]], "m: the added half alone");
    const staged = await index("long.txt");
    assert(staged.includes("line 28\n") && staged.includes("LINE 28\n"), "the index: line 28 kept, LINE 28 added beside it");
    click2(`rift-rl:${n}:1:3`);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask()?.text, ask()?.note], ["Throw away the change at removed line 28 of long.txt?",
      "Removed line 28 comes back (the line that replaced it stays: you reviewed that). u undoes this."],
      "the replacing line reviewed: d says the old line comes back beside it");
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "long.txt", "--lines", "-28", "--json"]]);
    assert.equal(read("long.txt"), staged, "line 28 came back and LINE 28 stayed, as d said: the file is what's reviewed");
    keys2("u");
    await settle();
    assert.equal(read("long.txt"), text(W), "u: back exactly");
    // As the test before left it.
    await git2("reset", "-q", "--", "long.txt");
    await stageHunk1();
    rift2.undos = [];
    rift2.closeAll(cx);
    await reread();
    assert.equal(await index("long.txt"), text(W1));
  });

  await ok("d on a new file's lines says what rift discard does: some of them go and the file stays, all of them delete it", async () => {
    writeFileSync(join(api2, "fresh.md"), "one\ntwo\nthree\n");
    await reread();
    click2(row2("fresh.md"));
    await settle();
    draw2();
    const n = nOf2("fresh.md"), ask = () => host.overlays.at(-1)?.props;
    // Line 2 alone, marked: it goes from the file; the file stays, still new.
    click2(`rift-rl:${n}:0:1`);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask()?.text, ask()?.note, ask()?.items], ["Throw away line 2 of fresh.md?",
      "It's new, so line 2 goes and the rest of the file stays. u undoes this.", []], "some of a new file's lines: which go, and that it stays");
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "fresh.md", "--lines", "+2", "--json"]]);
    assert.equal(read("fresh.md"), "one\nthree\n", "rift took line 2 out and left the file");
    assert((await status()).split("\n").includes("?? fresh.md"), "(still new: nothing added to git)");
    keys2("u");
    await settle();
    assert.equal(read("fresh.md"), "one\ntwo\nthree\n", "u: line 2 back");
    // The cursor on a line, nothing marked: the change it's in is the whole
    // new file, which rift deletes, and the question says so.
    await reread();
    draw2();
    const n2 = nOf2("fresh.md");
    rift2.marks = new Set();
    rift2.moveTo(rift2.rows.findIndex(r => r.id === `rl:${n2}:0:0`), cx);
    host.execs = [];
    keys2("d");
    assert.deepEqual([ask()?.text, ask()?.note], ["Delete fresh.md?", "It's new, so throwing its change away deletes it. u undoes this."],
      "all of a new file's lines: deleted, and it says so");
    await answer(true);
    assert.deepEqual(runsOf("discard"), [["discard", "--root", top2, "--path", "fresh.md", "--lines", "+1:3", "--json"]]);
    assert(!existsSync(join(api2, "fresh.md")), "rift deleted the file");
    keys2("u");
    await settle();
    assert.equal(read("fresh.md"), "one\ntwo\nthree\n", "u: the file back");
    unlinkSync(join(api2, "fresh.md"));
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
    assert.deepEqual([host.overlays.at(-1).props.text, host.overlays.at(-1).props.items], ["Throw away the changes to app.ts?", []]);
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
    assert.deepEqual([host.overlays.at(-1).props.text, host.overlays.at(-1).props.note],
      ["Throw away the change at line 29 of long.txt?", "Line 29 goes back to how it was before. u undoes this."]);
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

  await ok("rift grep --all, as the panel's find in the changes asks it of the real repository: every line the diffs show (a removed line by its old number, an unchanged one around a change, added ones, a new untracked file's), each place saying its side; smart case; never a committed line", async () => {
    writeFileSync(join(api2, "hay.txt"), "needle in the hay\n");
    await git2("add", "hay.txt");
    await git2("commit", "-qm", "hay");
    assert.equal(await git2("show", "HEAD:app.ts"), "function go() {\n  let x = 2;\n}\n", "(app.ts as the last commit has it)");
    // app.ts: line 1 replaced (function go() removed, went() added), line 2
    // unchanged, a line added; notes.txt is new (untracked).
    writeFileSync(join(api2, "app.ts"), "function went() {\n  let x = 2;\n  // Needle: go\n}\n");
    writeFileSync(join(api2, "notes.txt"), "needle here\nlet it go\n");
    rift2.closeAll(cx); rift2.find = null; rift2.filter = "";
    rift2.load(cx);
    await settle();
    draw2();
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path), ["app.ts", "notes.txt"], "(the changes: app.ts and notes.txt)");
    // What rift's search says, as the panel asks it (--all: every line the
    // diffs show, each place with its side; a removed line by its old number).
    const bin = RIFT ?? "rift";
    const grep = async q => JSON.parse((await host.exec(bin, ["grep", "--find", q, "--all", "--root", top2, "--json"], { cwd: api2 })).stdout).places
      .filter(p => p.file === "app.ts" || p.file === "notes.txt" || p.file === "hay.txt").map(p => [p.file, p.lines, p.side, p.note]);
    assert.deepEqual(await grep("go"), [["app.ts", [1, 1], "-", "function go() {"], ["app.ts", [3, 3], "+", "// Needle: go"], ["notes.txt", [2, 2], "+", "let it go"]],
      "rift grep --all: the removed line by its old number, the added ones, the new file's; each says its side");
    assert.deepEqual(await grep("let"), [["app.ts", [2, 2], " ", "let x = 2;"], ["notes.txt", [2, 2], "+", "let it go"]], "an unchanged line around a change: side \u201c \u201d");
    assert.deepEqual(await grep("needle"), [["app.ts", [3, 3], "+", "// Needle: go"], ["notes.txt", [1, 1], "+", "needle here"]],
      "lower case: both cases; the committed hay isn't a change");
    assert.deepEqual((await grep("Needle")).map(p => p[0]), ["app.ts"], "a capital letter: its own case only");
  });

  await ok("/ finds in the changes of the real repository, typed in the footer: the files not read searched by rift grep --all, each one's count on its row; Enter goes into the first line found, n N go through them (a removed line, an added one, an unchanged one), opening each file, whose read lines agree with rift's search; smart case; Esc clears it, Enter on nothing says so", async () => {
    rift2.moveTo(0, cx);
    host.execs = [];
    keys2("/");
    let t = draw2();
    assert.deepEqual([rift2.typing?.kind, host.shared.get("ram.rift.bar")?.badge], ["find", "FIND"], "the footer is the line to type in");
    const type = async words => {
      rift2.typing.state.set_value(words);
      rift2.typing.state.handlers.change({}, cx);
      await settle();
      draw2();
      await settle();
      return draw2();
    };
    const hitsOf = (tr, path) => textOf(withId(tr, `rift-hits-${key2(path)}`));
    const line = () => { const r = rift2.row(); return r?.kind === "line" ? [r.e.path, r.line.kind, r.line.kind === "-" ? r.line.old : r.line.new, r.line.text] : r?.id; };
    t = await type("go");
    assert.deepEqual(runsOf("grep"), [["grep", "--find", "go", "--all", "--root", top2, "--json"]], "no diff read: rift's search, every line (--all)");
    assert.deepEqual([hitsOf(t, "app.ts"), hitsOf(t, "notes.txt"), textOf(withId(t, "rift-found-n"))], [["2"], ["1"], ["3"]],
      "each file's count on its row (the scan's files and rift's places agree on where they are), the count beside the line");
    assert.equal(rift2.row()?.id, key2("app.ts"), "as you type: the cursor on the first file that has it");
    // Enter: into app.ts, on its first line found (the removed one).
    rift2.typing.state.handlers.submit({}, cx);
    await settle(); draw2(); await settle(); draw2();
    assert.deepEqual([rift2.typing, rift2.find, line()], [null, { text: "go", back: false }, ["app.ts", "-", 1, "function go() {"]],
      "Enter keeps it and goes into app.ts: the removed line 1");
    keys2("n");
    assert.deepEqual(line(), ["app.ts", "+", 3, "  // Needle: go"], "n: the added line 3");
    keys2("n");
    await settle(); draw2(); await settle(); draw2();
    assert.deepEqual(line(), ["notes.txt", "+", 2, "let it go"], "n: into notes.txt (it opens), its line 2");
    keys2("n");
    assert.deepEqual(line(), ["app.ts", "-", 1, "function go() {"], "n: round to app.ts's first");
    keys2("N");
    assert.deepEqual(line(), ["notes.txt", "+", 2, "let it go"], "N: back");
    // What the panel finds in each diff it read is what rift's search found there.
    const view = rift2.grepped.view;
    for (const path of ["app.ts", "notes.txt"]) {
      const e = rift2.opened.get(key2(path));
      assert.equal(rift2.entryHits(e, "go"), rift2.grepped.byFile.get(`\u0000${top2}\u0000${path}`), `${path}: its read lines and rift's search agree`);
    }
    assert.equal(view, "diff");
    // An unchanged line (both files read: their own lines, at once).
    keys2("/");
    t = await type("let");
    assert.deepEqual([line(), textOf(withId(t, "rift-found-n"))], [["notes.txt", "+", 2, "let it go"], ["2"]], "/let from notes.txt's line: that line");
    rift2.typing.state.handlers.submit({}, cx); await settle(); draw2();
    keys2("n");
    assert.deepEqual(line(), ["app.ts", " ", 2, "  let x = 2;"], "n: app.ts's unchanged line 2, found as a line the diff shows");
    // Smart case: a capital letter finds its own case only.
    keys2("/");
    t = await type("Needle");
    assert.deepEqual(textOf(withId(t, "rift-found-n")), ["1"], "Needle: app.ts's line only");
    t = await type("needle");
    assert.deepEqual(textOf(withId(t, "rift-found-n")), ["2"], "needle: both, never the committed hay");
    // Esc while typing clears it.
    keys2("escape");
    assert.deepEqual([rift2.typing, rift2.find, flatten(draw2()).some(n => op(n, "bg")?.[0] === "#ffb54730")], [null, null, false], "Esc: cleared, nothing lit");
    // Nothing found: said once Enter is pressed.
    rift2.closeAll(cx); rift2.note = null;
    keys2("/");
    t = await type("zzz");
    assert.deepEqual(textOf(withId(t, "rift-found-n")), ["0"], "zzz: none");
    rift2.typing.state.handlers.submit({}, cx); await settle(); draw2();
    assert.equal(rift2.note?.text, "Nothing in the changes has \u201czzz\u201d");
    keys2("escape");
    assert.equal(rift2.find, null);
    await settle();
    rift2.closeAll(cx);
    await git2("checkout", "--", "app.ts");
    unlinkSync(join(api2, "notes.txt"));
  });

  await ok("round 17 batch 5, 9: n past where rift grep stopped (its first 1,000 lines found): the files after it may have some, so n looks in each and closes again the ones with nothing in them (each read once), and goes round to the first line found", async () => {
    // a.txt: 1,001 new lines with zz (rift stops at its thousandth, in
    // a.txt); b.txt and c.txt, after it by path, changed, with none.
    writeFileSync(join(api2, "a.txt"), text(Array.from({ length: 1001 }, (_, i) => `zz ${i + 1}`)));
    writeFileSync(join(api2, "b.txt"), "plain\n");
    writeFileSync(join(api2, "c.txt"), "words\n");
    rift2.closeAll(cx); rift2.find = null; rift2.filter = ""; rift2.grepped = null; rift2.note = null;
    rift2.load(cx); await settle(); draw2();
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path), ["a.txt", "b.txt", "c.txt"], "(the changes: a.txt, b.txt, c.txt)");
    rift2.moveTo(0, cx);
    keys2("/");
    rift2.typing.state.set_value("zz");
    rift2.typing.state.handlers.change({}, cx);
    await settle(); draw2(); await settle(); draw2();
    assert.deepEqual([rift2.grepped?.more, textOf(withId(draw2(), "rift-found-n"))], [true, ["1,000+"]], "rift stopped at its first thousand: 1,000+");
    rift2.typing.state.handlers.submit({}, cx);
    await settle(); draw2(); await settle(); draw2();
    const lineNo = () => { const r = rift2.row(); return r?.kind === "line" ? [r.e.path, r.line.new] : r?.id; };
    assert.deepEqual(lineNo(), ["a.txt", 1], "Enter: into a.txt, its line 1");
    // Its last line, then n: b.txt and c.txt (past where rift stopped) looked in.
    const last = rift2.rows.findIndex(r => r.kind === "line" && r.e.path === "a.txt" && r.line.new === 1001);
    assert(last > 0, "(a.txt's line 1,001 on the list)");
    rift2.moveTo(last, cx); draw2();
    host.execs = [];
    keys2("n");
    for (let i = 0; i < 20 && lineNo()?.[1] !== 1; i++) { await settle(); draw2(); }
    const reads = runsOf("diff").filter(a => !a.includes("--no-syntax")).map(a => a[a.indexOf("--path") + 1]);
    assert.deepEqual([lineNo(), [...rift2.opened.values()].map(e => e.path), reads], [["a.txt", 1], ["a.txt"], ["b.txt", "c.txt"]],
      "n: b.txt and c.txt each read once and closed again (nothing in them), then round to a.txt's line 1");
    rift2.find = null; rift2.grepped = null; rift2.closeAll(cx);
    for (const f of ["a.txt", "b.txt", "c.txt"]) unlinkSync(join(api2, f));
    rift2.load(cx); await settle(); draw2();
  });

  await ok("show (b three times) is the last commit's own change, read from git; H and L step through the commits; m is refused there", async () => {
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
  // (As Part 2b's: what Rift's last draw set off lands first.)
  await settle();
  rmSync(TMP2, { recursive: true, force: true });
}

// ---- Part 2b: round 17 part 3b2b, over the real program ----------------------------
// 21: each place of Rift's JSON lists its lines one by one (rift diff's own
// kind, numbers, text and review), rift check reads it, and rift patch takes
// a code edited in place as the answer while those lines still match the
// file (replace_with as before; a file changed meanwhile refused). 22: the
// file a drag of lines carries, written again (really, by sh) as ⇧ goes down
// or up until you let go, then the agent's (the next drag gets a new one).
// 14: the clipboard let go over marked runs, a copy each. A: text pasted or
// let go on the list told apart, as rift places reads it.
const TMPB = mkdtempSync(join(TMP, "ram-rift-e2e."));
mkdirSync(join(TMPB, "tmp"));
useTmp(join(TMPB, "tmp"));
try {
  const repo = join(TMPB, "api");
  mkdirSync(join(repo, "src"), { recursive: true });
  const gitB = (...args) => gitRun(repo, ...args);
  await gitB("init", "-q", "-b", "main", ".");
  const sixty = Array.from({ length: 60 }, (_, i) => `const line${i + 1} = ${i + 1};`);
  writeFileSync(join(repo, "app.ts"), text(sixty));
  writeFileSync(join(repo, "src", "app.js"), text(sixty));
  writeFileSync(join(repo, "app.py"), "def f():\n    return 1\n");
  writeFileSync(join(repo, "src", "main.rs"), "fn main() {}\n");
  writeFileSync(join(repo, "main.go"), "package main\nfunc main() {}\n");
  writeFileSync(join(repo, "my file.ts"), "x\n");
  writeFileSync(join(repo, "odd:name.ts"), "y\n");
  await gitB("add", "-A");
  await gitB("commit", "-qm", "first");
  // Two changes in app.ts: line 10 and line 40, each one line replaced.
  const now = [...sixty];
  now[9] = "const line10 = 100;"; now[39] = "const line40 = 400;";
  writeFileSync(join(repo, "app.ts"), text(now));
  const readB = () => readFileSync(join(repo, "app.ts"), "utf8");
  host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: repo, tabs: [{ id: "t-b", active: true }] }];
  host.shared.set("ram.sp", { space: "s0", tab: "t-b", pane: null });
  for (const k of ["ram.rift.links", "ram.rift.source", "ram.rift.open", "ram.rift.do", "ram.rift.bar", "ram.clip.drag"]) host.shared.delete(k);
  const viewB = { size: { width: 420, height: 2000 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
    gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
  const rb = new R.Rift(viewB, { level: () => "meta" });
  if (RIFT) rb.bins[""] = RIFT;
  const bin = rb.bins[""] ?? "rift";
  const drawB = () => rb.render(viewB.size.width, viewB.size.height, cx);
  const topB = realpathSync(repo);
  const appKey = `rf:s0\u0000${topB}\u0000app.ts`;
  const lineB = (kind, n) => rb.rows.find(r => r.kind === "line" && r.e?.key === appKey && r.line.kind === kind && (kind === "-" ? r.line.old : r.line.new) === n);
  const toRow = r => { rb.at = rb.rows.indexOf(r); rb.atId = r.id; drawB(); };
  const foot = () => textOf(withId(drawB(), "rift-foot"))[0];
  const handlers = () => withId(drawB(), "ram-rift").handlers;
  const bounds = { x: 0, y: 0, width: 420, height: 2000 };
  const mv = (x, y, mods = {}, button = "left") => handlers().on_window_mouse_move({ position: { x, y }, local_position: { x, y }, bounds,
    modifiers: mods, pressed_button: button }, cx);
  const up = (x, y, mods = {}) => handlers()["on_window_mouse_up:left"]({ button: "left", click_count: 1, position: { x, y }, modifiers: mods }, cx);
  // Where a row is drawn (window px from Rift's top: the top row, then the rows as tall as each is).
  const yOfB = (id, frac = 0.5) => {
    let y = 24 * 1.25;
    for (let i = rb.top; i < rb.rows.length; i++) {
      const r = rb.rows[i], h = rb.rowHeight(r);
      if (r.id === id) return y + h * frac;
      y += h;
    }
    throw new Error(`no row ${id}`);
  };
  const msgAt = join(TMPB, "m.json");
  const check = async m => { writeFileSync(msgAt, typeof m === "string" ? m : JSON.stringify(m)); return host.exec(bin, ["check", "--message", msgAt, "--json"]); };
  const spotB = () => [...rb.opened.values()].find(e => e.kind === "spot") ?? null;
  drawB(); await settle(); drawB();
  clickIn(drawB, `rift-${appKey}`); await settle(); drawB();

  await ok("round 17, 21: the JSON of a replaced line lists both of its lines (rift diff's own); rift check reads it; a code edited in place is the answer (the user's hand test), replace_with still is, an empty code takes the line out, and a file changed meanwhile is refused", async () => {
    rb.marks = new Set(); toRow(lineB("-", 10)); await settle(); drawB();
    rb.copy("json", cx);
    const msg = JSON.parse(host.clipboard);
    assert.deepEqual(msg.places, [{ file: "app.ts", lines: [10, 10], code: "const line10 = 100;", reviewed: false, replace_with: null, note: null,
      detail: [{ kind: "removed", old: 10, new: null, text: "const line10 = 10;", reviewed: false },
        { kind: "added", old: null, new: 10, text: "const line10 = 100;", reviewed: false }] }],
      "the cursor on the removed line 10: the place of its change, the removed line beside the added one");
    let r = await check(msg);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(JSON.parse(r.stdout).places[0].answered, false, "rift: the place only points");
    const paste = async m => { host.clipboard = typeof m === "string" ? m : JSON.stringify(m, null, 2); toRow(rb.rows[0]); rb.paste("below", cx); await settle(); drawB(); };
    const keepIt = async lines => {
      assert.deepEqual([rb.change?.files.map(f => [f.path, f.add, f.del]), rb.change?.lands], [lines, true], JSON.stringify(rb.change?.why ?? rb.error));
      assert.equal(readB(), text(now), "nothing changed while it waits");
      rb.keep(cx); await settle(); drawB();
    };
    const undoIt = async () => { rb.undo(cx); await settle(); drawB(); assert.equal(readB(), text(now), "u: back as it was"); };
    // The user's hand test (7.4): the JSON edited in place, its code changed, pasted back.
    const edited = structuredClone(msg);
    edited.places[0].code = "const line10 = 7;";
    r = await check(edited);
    assert.equal(JSON.parse(r.stdout).places[0].answered, true, "rift: an edited code is an answer, with the detail saying what it was");
    await paste(edited);
    await keepIt([["app.ts", 1, 1]]);
    assert.equal(readB().split("\n")[9], "const line10 = 7;", "kept: line 10 is the edited code");
    await undoIt();
    // replace_with, as before.
    const answered = structuredClone(msg);
    answered.places[0].replace_with = "const line10 = 5;";
    await paste(answered);
    await keepIt([["app.ts", 1, 1]]);
    assert.equal(readB().split("\n")[9], "const line10 = 5;", "replace_with: line 10 is its code");
    await undoIt();
    // Edited down to nothing: the line goes.
    const emptied = structuredClone(msg);
    emptied.places[0].code = "";
    await paste(emptied);
    await keepIt([["app.ts", 0, 1]]);
    assert.deepEqual([readB().split("\n").length - 1, readB().includes("const line10 = 100;")], [59, false], "an empty code: line 10 taken out");
    await undoIt();
    // Nothing edited: it only points, and its place opens where the code is.
    await paste(msg);
    assert.deepEqual([rb.change, rb.spots?.items.map(q => [q.path, q.lines, q.state])], [null, [["app.ts", [10, 10], "here"]]], "the JSON as it was: its place opens");
    assert.equal(spotB()?.diff?.hunks?.[0]?.lines?.find(l => l.new === 10)?.text, "const line10 = 100;");
    rb.act("noplaces", cx); drawB();
    // The file changed meanwhile: refused, nothing waits, the file as it is.
    const other = [...now]; other[9] = "const line10 = 1000;";
    writeFileSync(join(repo, "app.ts"), text(other));
    rb.error = null;
    await paste(edited);
    assert.deepEqual([rb.change, rb.error?.code, rb.error?.message, readB()], [null, "apply_failed", "those lines in app.ts aren't there any more", text(other)],
      "changed since: refused, said, nothing touched");
    rb.error = null;
    writeFileSync(join(repo, "app.ts"), text(now));
    rb.load(cx); rb.loadDiffs(cx); await settle(); drawB();
  });

  await ok("round 17, 22: the file a drag of lines carries, for real: the JSON, written again (whole, in one step) as just the code while ⇧ is down, until you let go; then it's the agent's (the next drag gets a new one), and pasted back it's read for what it holds", async () => {
    rb.marks = new Set([lineB("+", 10).id, lineB("+", 40).id]); drawB(); await settle(); drawB(); await settle(); drawB();
    const out = rb.out, json = readFileSync(out.path, "utf8"), code = "const line10 = 100;\nconst line40 = 400;\n";
    assert.deepEqual([out.dragPath.replace(/^.*\//, ""), readFileSync(out.dragPath, "utf8")], [`rift-lines-${R.hash(json)}.txt`, json],
      "a file of its own, named for what it is, holding the JSON");
    assert.deepEqual(op(withId(drawB(), `rift-${lineB("+", 10).id}`), "drag_paths"), [[out.dragPath], { on: null }], "the marked lines drag it");
    const y = yOfB(lineB("+", 10).id);
    pressIn(drawB, `rift-${lineB("+", 10).id}`, { position: { x: 100, y } });
    mv(105, y); mv(110, y, { shift: true }); await settle();
    assert.deepEqual([readFileSync(out.dragPath, "utf8"), foot()], [code, "Dragging just the code \u00b7 let go of \u21e7: the JSON"], "\u21e7 down mid-drag: just the code, in that same file");
    mv(110, y); await settle();
    assert.equal(readFileSync(out.dragPath, "utf8"), code, "a move to the same place (a Mac's repeat) changes nothing");
    rb.modifiers({ modifiers: { shift: false } }, cx); await settle();
    assert.equal(readFileSync(out.dragPath, "utf8"), json, "\u21e7 up (the keys changing, the pointer still): the JSON again");
    const dir = out.dragPath.replace(/\/[^/]*$/, "");
    assert.deepEqual(readdirSync(dir).filter(f => (f.startsWith("rift-lines-") && !/\.txt$/.test(f)) || f.startsWith(".rift-") || f.startsWith(".herdr-app-write-")), [],
      "written whole: nothing left beside it");
    up(110, y, { shift: true }); await settle();
    assert.equal(readFileSync(out.dragPath, "utf8"), code, "let go with \u21e7 down: the code stays");
    drawB(); await settle(); drawB(); await settle(); drawB();
    const next = rb.out.dragPath;
    assert.deepEqual([next, readFileSync(next, "utf8"), readFileSync(out.dragPath, "utf8")], [out.dragPath.replace(/\.txt$/, "-2.txt"), json, code],
      "the next drag: a file of its own with the JSON; the one let go is as it was let go");
    // Pasted back: the one holding the code puts it on the line it's pasted on, waiting.
    host.clipboard = out.dragPath;
    rb.marks = new Set(); toRow(lineB(" ", 12)); rb.paste("below", cx); await settle(); drawB();
    assert.deepEqual([rb.pending?.mode, rb.pending?.at, rb.pending?.lines], ["below", 12, ["const line10 = 100;", "const line40 = 400;"]], "its path on a line: its code waits there");
    rb.drop(cx); rb.note = null;
    toRow(rb.rows[0]); rb.paste("below", cx); await settle(); drawB();
    assert.equal(rb.note?.text, "Paste a code file on the lines it's for", "on the list: said");
    // The next one dragged and let go without ⇧ (holding the JSON, as when it
    // was made): it's the agent's too, and the drag after gets another file
    // (a file of the same text isn't handed out twice).
    rb.marks = new Set([lineB("+", 10).id, lineB("+", 40).id]); drawB(); await settle(); drawB();
    assert.equal(rb.out.dragPath, next, "(the lines drag the -2 file)");
    pressIn(drawB, `rift-${lineB("+", 10).id}`, { position: { x: 100, y } });
    mv(105, y); up(105, y); await settle();
    drawB(); await settle(); drawB(); await settle(); drawB();
    assert.deepEqual([rb.out.dragPath, readFileSync(rb.out.dragPath, "utf8"), readFileSync(next, "utf8")], [out.dragPath.replace(/\.txt$/, "-3.txt"), json, json],
      "let go with the JSON in it: the next drag gets another file (-3), that one stays as it was");
    // The agent answers in the file it got (its code edited in place), and
    // that file's path is pasted back: read from the file as a message, a
    // change waiting; Enter makes it as a message.
    const answer = JSON.parse(json);
    answer.places[0].code = "const line10 = 11;";
    writeFileSync(next, JSON.stringify(answer, null, 2));
    host.clipboard = next;
    rb.marks = new Set(); toRow(rb.rows[0]); rb.paste("below", cx); await settle(); drawB();
    assert.deepEqual([rb.change?.files.map(f => [f.path, f.add, f.del]), rb.change?.path], [[["app.ts", 1, 1]], next], "an agent's answer in that file: read from the file, a change waiting");
    rb.keep(cx); await settle(); drawB();
    assert.equal(readB().split("\n")[9], "const line10 = 11;", "Enter: the agent's answer is in the file");
    rb.undo(cx); await settle(); drawB();
    assert.equal(readB(), text(now), "u: back as it was");
    rb.marks = new Set(); drawB();
  });

  await ok("round 17 batch 5 (f5drag): Rift's files written for real whatever their size, 300 000 bytes of ASCII and 400 000 characters of 3 bytes (1.2 MB: over Herdr's 1 MiB and a Mac's whole command line), read back byte for byte: on this computer Herdr writes them and sh sees only paths; another machine's come in pieces of at most 100 000 bytes, a command each; the same text again is that file, other text there is kept (-2), a drag's file is its own (-2, -3); nothing left beside them", async () => {
    const { dir } = await R.outDir(null);
    assert(dir && dir.startsWith(join(TMPB, "tmp")), `Rift's folder in this run's $TMPDIR: ${dir}`);
    const ascii = "x".repeat(299999) + "\n", wide = "\u4e2d".repeat(399999) + "\n";
    assert.deepEqual([Buffer.byteLength(ascii), wide.length, Buffer.byteLength(wide)], [300000, 400000, 1199998]);
    const leftover = () => readdirSync(dir).filter(f => f.startsWith(".rift-") || f.startsWith(".herdr-app-write-"));
    for (const [what, body] of [["300 000 bytes of ASCII", ascii], ["400 000 characters of 3 bytes", wide]]) {
      for (const on of [null, "pc"]) {
        const where = on ? "as another machine gets it" : "on this computer", name = `rift-${R.hash(body)}-${on ?? "here"}.txt`;
        const from = host.execs.length;
        const r = await R.writeOut(dir, name, body, on);
        const holds = p => existsSync(p) && readFileSync(p).equals(Buffer.from(body, "utf8"));
        assert.deepEqual([r, holds(join(dir, name)), leftover()], [{ path: join(dir, name) }, true, []],
          `${what}, ${where}: written whole, byte for byte, nothing left beside it`);
        const sent = host.execs.slice(from).filter(x => x.command === "sh").flatMap(x => x.args.slice(3).map(a => Buffer.byteLength(a)));
        assert(on ? Math.max(...sent) <= 100000 : Math.max(...sent) < 400, `${what}, ${where}: the most a command got in one argument: ${Math.max(...sent)} bytes`);
        // The same text again: that same file; other text under its name (an agent's answer): kept, and this gets -2.
        assert.deepEqual(await R.writeOut(dir, name, body, on), { path: join(dir, name) }, `${what}, ${where}: the same text, the same file`);
        writeFileSync(join(dir, name), "an agent's answer\n");
        const two = name.replace(/\.txt$/, "-2.txt");
        assert.deepEqual([await R.writeOut(dir, name, body, on), readFileSync(join(dir, name), "utf8"), holds(join(dir, two))],
          [{ path: join(dir, two) }, "an agent's answer\n", true], `${what}, ${where}: other text there kept, this one -2`);
        // A file of its own (a drag's): never one there, even with the same text.
        const own = `rift-lines-${R.hash(body)}-${on ?? "here"}.txt`;
        const made = [];
        for (let i = 0; i < 3; i++) made.push((await R.writeNew(dir, own, body, on)).path);
        assert.deepEqual([made, made.every(p => p && holds(p)), leftover()],
          [[own, own.replace(/\.txt$/, "-2.txt"), own.replace(/\.txt$/, "-3.txt")].map(f => join(dir, f)), true, []],
          `${what}, ${where}: a file of its own each time (-2, -3), each whole`);
      }
    }
    // A link in Rift's folder is never written through, nor taken for a file
    // of Rift's even when what it points to holds the same text: the name is
    // passed over.
    const target = join(TMPB, "not-rift.txt"), link = join(dir, "rift-0000link.txt");
    writeFileSync(target, ascii);
    symlinkSync(target, link);
    for (const on of [null, "pc"]) {
      assert.deepEqual([(await R.writeOut(dir, "rift-0000link.txt", ascii, on)).path, readFileSync(target, "utf8") === ascii],
        [join(dir, "rift-0000link-2.txt"), true], `a link there: passed over, what it points to untouched (${on ?? "here"})`);
    }
    // The folder itself must still be Rift's own, as DIR_SH left it: let
    // open to others (as a folder Herdr's write would make), private again
    // as it's written in; a link put in its place: nothing written through it.
    chmodSync(dir, 0o755);
    assert.equal((await R.writeOut(dir, "rift-0000mode.txt", "x\n", null)).path, join(dir, "rift-0000mode.txt"));
    assert.equal(statSync(dir).mode & 0o777, 0o700, "Rift's folder private again as it's written in");
    const elsewhere = join(TMPB, "elsewhere"), linked = join(TMPB, "lk", "rift-out");
    mkdirSync(elsewhere, { mode: 0o700 });
    mkdirSync(join(TMPB, "lk"));
    symlinkSync(elsewhere, linked);
    for (const on of [null, "pc"]) {
      const r = await R.writeOut(linked, "rift-0000away.txt", "x\n", on);
      assert.deepEqual([Boolean(r.error), readdirSync(elsewhere)], [true, []], `a folder that's a link: refused, nothing written there (${on ?? "here"})`);
    }
    // Another machine's drag file (written there: a temp, then moved over
    // it in one step) as ⇧ goes down and up.
    const far = (await R.writeNew(dir, "rift-lines-0000far0.txt", "{\"rift\": 1}\n", "pc")).path;
    assert.equal(typeof far, "string", "(another machine's drag file made)");
    const readFar = () => existsSync(far) ? readFileSync(far, "utf8") : null;
    const wasDrag = rb.dragging;
    rb.dragging = { path: far, machine: "pc", lines: true, key: null, json: "{\"rift\": 1}\n", code: "far();\n", shift: false, has: "json", flight: null, failed: null, at: null };
    rb.shiftTo(true, cx); await settle();
    assert.deepEqual([readFar(), rb.dragging.has, leftover()], ["far();\n", "code", []], "another machine's drag file: just the code, whole, nothing left beside it");
    rb.shiftTo(false, cx); await settle();
    assert.deepEqual([readFar(), rb.dragging.has, leftover()], ["{\"rift\": 1}\n", "json", []], "and the JSON again");
    rb.dragging = wasDrag;
    assert.deepEqual(leftover(), [], "nothing left beside them");
  });

  await ok("round 17, 14: the clipboard let go over marked lines in two runs: the bottom line says where, and a copy waits over each, as p puts them", async () => {
    rb.marks = new Set([lineB("+", 10).id, lineB("+", 40).id]); drawB();
    host.clipboard = "const fixed = true;";
    host.shared.set("ram.clip.drag", { at: Date.now() });
    const y = yOfB(lineB(" ", 12).id, 0.75);
    mv(40, y);
    assert.equal(foot(), "Let go: over lines 10 and 40 of app.ts (one copy each)");
    up(40, y); await settle(); drawB();
    assert.deepEqual([rb.pending?.mode, rb.pending?.ranges?.map(x => [x.first, x.last, x.code])],
      ["replace", [[10, 10, "const line10 = 100;"], [40, 40, "const line40 = 400;"]]], "a copy over each run");
    rb.keep(cx); await settle(); drawB();
    assert.deepEqual([readB().split("\n")[9], readB().split("\n")[39], readB().split("\n").length - 1], ["const fixed = true;", "const fixed = true;", 60],
      "kept: both lines replaced, in one change");
    rb.undo(cx); await settle(); drawB();
    assert.equal(readB(), text(now));
    rb.marks = new Set(); drawB();
  });

  await ok("round 17, A: text pasted on the list (or the clipboard let go there) told apart, as rift places reads it: file:line forms, stack traces, names with spaces or colons; addresses and Windows paths open nothing; a line past the end says so; JSON that isn't Rift's is text; a message whose note names another line opens its own place", async () => {
    const said = "That isn't a change, and names no file:line here: paste code on a file's lines, or a diff anywhere";
    const placesOf = async (words, how = "paste") => {
      rb.act("noplaces", cx); rb.note = null; rb.error = null; rb.marks = new Set(); toRow(rb.rows[0]);
      host.clipboard = words;
      if (how === "paste") rb.paste("below", cx);
      else {
        host.shared.set("ram.clip.drag", { at: Date.now() });
        const y = yOfB(rb.rows[0].id);
        mv(40, y);
        assert.equal(foot(), "Let go: Rift opens the file:line places it names", "(over the list)");
        up(40, y);
      }
      await settle(); drawB(); await settle(); drawB();
      return rb.spots ? rb.spots.items.map(q => [q.path, q.lines]) : rb.note?.text ?? null;
    };
    assert.deepEqual(await placesOf("app.ts:12:5"), [["app.ts", [12, 12]]], "app.ts:12:5: line 12");
    assert.equal(spotB()?.diff?.hunks?.[0]?.lines?.find(l => l.new === 12)?.text, "const line12 = 12;", "and it opens there, as the file is");
    assert.deepEqual(await placesOf("app.ts(14,5): error TS2304: Cannot find name 'x'."), [["app.ts", [14, 14]]], "app.ts(14,5): line 14");
    assert.deepEqual(await placesOf("TypeError: x is undefined\n    at f (src/app.js:20:5)\n    at Object.<anonymous> (src/app.js:21:3)"),
      [["src/app.js", [20, 20]], ["src/app.js", [21, 21]]], "a Node stack trace: each frame");
    assert.deepEqual(await placesOf("thread 'main' panicked at src/main.rs:1:5:\nboom\nerror[E0425]: cannot find value\n --> src/main.rs:1:1"),
      [["src/main.rs", [1, 1]]], "Rust's panic and its --> line (the same place once)");
    assert.deepEqual(await placesOf("goroutine 1 [running]:\nmain.main()\n\t/x/y/main.go:2 +0x1d\nmain.go:2:6: undefined: x"), [["main.go", [2, 2]]],
      "a Go trace and its compiler's line (one place)");
    assert.deepEqual(await placesOf("my file.ts:1 \u2014 spaces\nodd:name.ts:1 colons"), [["my file.ts", [1, 1]], ["odd:name.ts", [1, 1]]],
      "names with spaces and with colons");
    assert.deepEqual(spotB()?.diff?.hunks?.[0]?.lines?.map(l => l.text), ["x"], "my file.ts opens, as it is");
    assert.equal(await placesOf("see http://localhost:8080/x, then localhost:8080 again, at 10:30"), said, "localhost:8080 opens no line 8080 (nor 10:30 anything)");
    assert.equal(await placesOf("C:\\x\\y\\app.ts:30 and C:\\app.ts:12"), said, "a Windows path is no place here");
    // Past the end: kept as written, and rift show says so when it opens.
    assert.deepEqual(await placesOf("app.ts:999"), [["app.ts", [999, 999]]], "app.ts:999: a place, as written");
    assert.equal(rb.error?.message, "app.ts has 60 lines, so line 999 isn't there", "opened: the bottom line says it isn't there");
    rb.error = null;
    // JSON that isn't Rift's (a tool's report: "rift" only a value in it) is text: on the list, the places it names.
    assert.deepEqual(await placesOf('{"tool": "rift", "error": "app.ts:12:5 unused"}'), [["app.ts", [12, 12]]], "JSON that isn't Rift's: read for places");
    // A message whose note names another line (app.ts:40) opens its own place (line 12), not line 40.
    const pointing = { rift: 1, places: [{ file: "app.ts", lines: [12, 12], code: "const line12 = 12;", reviewed: false, replace_with: null,
      note: "same as app.ts:40" }] };
    assert.deepEqual(await placesOf(JSON.stringify(pointing)), [["app.ts", [12, 12]]], "a message: its own place, not the line its note names");
    assert.equal(rb.spots.items[0].note, "same as app.ts:40");
    // What says it's Rift's but isn't quite JSON (an agent's trailing comma):
    // read as a message, and rift says what's wrong with it.
    rb.act("noplaces", cx); rb.error = null; rb.note = null; toRow(rb.rows[0]);
    host.clipboard = '{"rift": 1, "places": [{"file": "app.ts", "lines": [12, 12], "code": "const line12 = 12;",}]}';
    rb.paste("below", cx); await settle(); drawB();
    assert.deepEqual([rb.spots, rb.change, rb.pending, rb.error?.code, /^this isn't JSON/.test(rb.error?.message ?? "")], [null, null, null, "bad_message", true],
      `broken JSON with "rift": 1: a message, rift's own words on what's wrong (${rb.error?.message})`);
    rb.error = null;
    // The clipboard (its file) let go on the list of files: the places it names open.
    assert.deepEqual(await placesOf("- app.ts:40 \u2014 why 400?", "drop"), [["app.ts", [40, 40]]], "the clipboard let go on the list: its places");
    assert.equal(rb.spots.items[0].note, "why 400?");
    assert.equal(spotB()?.diff?.hunks?.[0]?.lines?.find(l => l.new === 40)?.text, "const line40 = 400;", "opened there");
    rb.act("noplaces", cx); rb.note = null; drawB();
  });

  await ok("round 17 (rift r17f): a Python traceback pasted on the list, or the clipboard let go there, opens each frame's place with its note (rift places reads File \"app.py\", line 2, in f), and a Node frame keeps its whole note (at Object.<anonymous>)", async () => {
    const placesOf = async (words, how) => {
      rb.act("noplaces", cx); rb.note = null; rb.error = null; rb.marks = new Set(); toRow(rb.rows[0]);
      host.clipboard = words;
      if (how === "paste") rb.paste("below", cx);
      else {
        host.shared.set("ram.clip.drag", { at: Date.now() });
        const y = yOfB(rb.rows[0].id);
        mv(40, y);
        assert.equal(foot(), "Let go: Rift opens the file:line places it names", "(over the list)");
        up(40, y);
      }
      await settle(); drawB(); await settle(); drawB();
      return rb.spots ? rb.spots.items.map(q => [q.path, q.lines, q.note]) : rb.note?.text ?? null;
    };
    // As Python writes one: the script's frame by its whole path, a module's
    // by the name it was given, the source lines and the error between them.
    const trace = `Traceback (most recent call last):\n  File "${topB}/app.py", line 1, in <module>\n    f()\n  File "app.py", line 2, in f\n    return 1\n           ^\nValueError: x`;
    for (const how of ["paste", "drop"]) {
      assert.deepEqual(await placesOf(trace, how), [["app.py", [1, 1], "in <module>"], ["app.py", [2, 2], "in f"]], `${how}: each frame, its note`);
      assert.equal(spotB()?.diff?.hunks?.[0]?.lines?.find(l => l.new === 1)?.text, "def f():", `${how}: the first frame opens, as the file is`);
    }
    assert.deepEqual(await placesOf("TypeError: x is undefined\n    at f (src/app.js:20:5)\n    at Object.<anonymous> (src/app.js:21:3)", "paste"),
      [["src/app.js", [20, 20], "at f"], ["src/app.js", [21, 21], "at Object.<anonymous>"]], "a Node frame's whole note");
    rb.act("noplaces", cx); rb.note = null; drawB();
  });

} finally {
  // (What Rift set off as it last drew, writing a pick's files into this
  // folder, lands before the folder goes.)
  await settle();
  rmSync(TMPB, { recursive: true, force: true });
}

// ---- Part three: show's end, as the real program says it (round 17) --------------
// rift says each commit's parent (null for the first) and answers no_commit
// for a --rev past a repository's first commit: H stops at the first commit,
// and in a space with two repositories of different lengths the shorter one
// says so in gray while the longer one goes on.
const TMP3 = mkdtempSync(join(TMP, "ram-rift-e2e."));
mkdirSync(join(TMP3, "tmp"));
useTmp(join(TMP3, "tmp"));
try {
  const two = join(TMP3, "two"), long = join(TMP3, "long"), short = join(TMP3, "short");
  const commits = async (dir, n) => {
    mkdirSync(dir);
    await gitRun(dir, "init", "-q", "-b", "main", ".");
    for (let i = 1; i <= n; i++) {
      writeFileSync(join(dir, "f.txt"), `v${i}\n`);
      await gitRun(dir, "add", "-A");
      await gitRun(dir, "commit", "-qm", `c${i} of ${n}`);
    }
  };
  await commits(two, 2); await commits(long, 3); await commits(short, 1);
  const runsOf3 = what => host.execs.filter(e => e.args[0] === what).map(e => e.args);
  const panel = folders => {
    const view = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
      gitInfo: { folders: s => folders[s.id] ?? [], summary: () => ({ marks: [] }), git: {} } };
    const r = new R.Rift(view, { level: () => "meta" });
    if (RIFT) r.bins[""] = RIFT;
    const draw = () => r.render(view.size.width, view.size.height, cx);
    const keys = (...ks) => { for (const k of ks) {
      const one = [...k].length === 1, up = one && k !== k.toLowerCase();
      assert(r.key({ key: one ? k.toLowerCase() : k, key_char: one ? k : null, modifiers: up ? { shift: true } : {} }, cx), `${k} is one of Rift's keys`);
    } };
    return { r, draw, keys };
  };
  const subjectOf = async (dir, rev) => (await gitRun(dir, "log", "-1", "--format=%s", rev)).trim();
  for (const k of ["ram.rift.links", "ram.rift.source", "ram.rift.open", "ram.rift.do", "ram.rift.bar"]) host.shared.delete(k);

  await ok("show's end (rift's commit parent): a repository with 2 commits; H goes to the first, and there H stops (\"That's the first commit\"), reading nothing", async () => {
    host.spaces = [{ id: "s0", name: "two", index: 1, active: true, machine: null, folder: two, tabs: [{ id: "t-two", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-two", pane: null });
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    const { r, draw, keys } = panel({ s0: [two] });
    draw(); await settle(); draw();
    const root = r.roots[0];
    assert.deepEqual([root?.commit?.subject, typeof root?.commit?.parent, r.atFirst(r.source())], ["c2 of 2", "string", false],
      "the last commit: it has a parent");
    keys("H"); await settle(); draw();
    assert.deepEqual(host.shared.get("ram.rift.source"), { kind: "show", back: 1 });
    assert.deepEqual([r.roots[0]?.commit?.subject, r.roots[0]?.commit?.parent, r.atFirst(r.source())],
      [await subjectOf(two, "HEAD~1"), null, true], "the first commit: rift says it has no parent");
    host.execs = []; r.note = null;
    keys("H"); await settle(); draw();
    assert.deepEqual([r.note?.text, host.shared.get("ram.rift.source"), runsOf3("scan")],
      ["That's the first commit: there is none older", { kind: "show", back: 1 }, []], "H there: said, nothing older asked for");
    keys("L"); await settle(); draw();
    assert.deepEqual([host.shared.get("ram.rift.source"), r.roots[0]?.commit?.subject], [{ kind: "show", back: 0 }, "c2 of 2"], "L: back to the last");
  });

  await ok("show's end in a space with two repositories (3 commits and 1): past the short one's first it says so in gray (no_commit), the long one goes on; H stops at the long one's first", async () => {
    host.spaces = [{ id: "s0", name: "both", index: 1, active: true, machine: null, folder: long, tabs: [{ id: "t-both", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-both", pane: null });
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    const { r, draw, keys } = panel({ s0: [long, short] });
    draw(); await settle(); let t = draw();
    const longTop = realpathSync(long), shortTop = realpathSync(short);
    const rootOf = dir => r.roots.find(x => x.root === dir);
    assert.deepEqual([rootOf(longTop)?.commit?.subject, rootOf(shortTop)?.commit?.subject], ["c3 of 3", "c1 of 1"], "the last commit of each");
    keys("H"); await settle(); t = draw();
    assert.deepEqual([rootOf(longTop)?.commit?.subject, rootOf(shortTop)?.error?.code], ["c2 of 3", "no_commit"],
      "one back: the long one's commit before, the short one has none (no_commit)");
    const far = `re:s0:${shortTop}`, note = withId(t, `rift-${far}`);
    assert(note, "the short one's own row says so");
    assert.deepEqual([textOf(note)[0], op(note, "text_color")?.[0]], ["short: no commit that far back", host.colors.dim],
      "in gray, as a fact: not the red of a failure");
    assert.equal(r.error, null, "and nothing at the bottom says it went wrong");
    assert(withId(t, `rift-rk:s0:${longTop}`), "the long one's commit on its row");
    keys("H"); await settle(); t = draw();
    assert.deepEqual([host.shared.get("ram.rift.source"), rootOf(longTop)?.commit?.subject, rootOf(longTop)?.commit?.parent, r.atFirst(r.source())],
      [{ kind: "show", back: 2 }, "c1 of 3", null, true], "two back: the long one's first commit (no parent), the short one still none");
    host.execs = []; r.note = null;
    keys("H"); await settle(); draw();
    assert.deepEqual([r.note?.text, host.shared.get("ram.rift.source"), runsOf3("scan")],
      ["That's the first commit: there is none older", { kind: "show", back: 2 }, []], "H there: the first commit of every repository shown, said");
    host.shared.delete("ram.rift.source");
  });

  // ---- Round 17, part 1d: R7, R2, R6, N1 and F2 over real repositories ----------------
  const none = join(TMP3, "none");
  mkdirSync(none);
  await gitRun(none, "init", "-q", "-b", "main", ".");
  await ok("R7: a repository with no commit yet, in show: its row says \"no commit yet\" in gray (the program's no_commit for HEAD itself), and H has nothing to step through", async () => {
    host.spaces = [{ id: "s0", name: "none", index: 1, active: true, machine: null, folder: none, tabs: [{ id: "t-none", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-none", pane: null });
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    const { r, draw, keys } = panel({ s0: [none] });
    draw(); await settle(); const t = draw();
    const noneTop = realpathSync(none), note = withId(t, `rift-re:s0:${noneTop}`);
    assert(note, "its row");
    assert.deepEqual([r.roots[0]?.error?.code, textOf(note)[0], op(note, "text_color")?.[0]], ["no_commit", "none: no commit yet", host.colors.dim],
      "no commit yet, in gray");
    host.execs = []; r.note = null;
    keys("H"); await settle(); draw();
    assert.deepEqual([r.note?.text, host.shared.get("ram.rift.source"), runsOf3("scan")],
      ["No commit yet: there is nothing to step through", { kind: "show", back: 0 }, []], "H: nothing to step through, nothing asked for");
    host.shared.delete("ram.rift.source");
  });

  await ok("R2: a repository with one commit, shown one back (no commit that far back): H stays there and says so, instead of stepping on for ever", async () => {
    host.spaces = [{ id: "s0", name: "short", index: 1, active: true, machine: null, folder: short, tabs: [{ id: "t-short", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-short", pane: null });
    host.shared.set("ram.rift.source", { kind: "show", back: 1 });
    const { r, draw, keys } = panel({ s0: [short] });
    draw(); await settle(); const t = draw();
    const shortTop = realpathSync(short);
    assert.deepEqual([r.roots[0]?.error?.code, textOf(withId(t, `rift-re:s0:${shortTop}`))[0], r.atFirst(r.source())],
      ["no_commit", "short: no commit that far back", true], "one back of one commit: none that far back, and that counts as past the first");
    host.execs = []; r.note = null;
    keys("H"); await settle(); draw();
    assert.deepEqual([r.note?.text, host.shared.get("ram.rift.source"), runsOf3("scan")],
      ["No commit that far back: L goes back to a newer one", { kind: "show", back: 1 }, []], "H: stays, says so, asks for nothing");
    keys("L"); await settle(); draw();
    assert.deepEqual([host.shared.get("ram.rift.source"), r.roots[0]?.commit?.subject], [{ kind: "show", back: 0 }, "c1 of 1"], "L: the one commit");
    host.shared.delete("ram.rift.source");
  });

  await ok("R6: show's memory is the commit's: f.txt open at the last commit, one back and forward again brings it back; a commit made meanwhile (HEAD another commit) brings nothing back", async () => {
    host.spaces = [{ id: "s0", name: "two", index: 1, active: true, machine: null, folder: two, tabs: [{ id: "t-two", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-two", pane: null });
    host.shared.set("ram.rift.source", { kind: "show", back: 0 });
    const { r, draw, keys } = panel({ s0: [two] });
    draw(); await settle(); draw();
    const twoTop = realpathSync(two), F = `rf:s0\u0000${twoTop}\u0000f.txt`;
    const headWas = r.roots[0]?.commit?.id;
    assert(headWas && r.rows.some(x => x.id === F), "(the last commit, its file)");
    r.moveTo(r.rows.findIndex(x => x.id === F), cx); keys("l"); await settle(); draw();
    assert(r.opened.get(F)?.diff, "f.txt's diff open");
    keys("H"); await settle(); draw();
    assert.deepEqual([host.shared.get("ram.rift.source").back, r.opened.size], [1, 0], "one back: its own view, nothing open");
    keys("L"); await settle(); draw();
    assert.deepEqual([[...r.opened.keys()], r.row()?.id], [[F], F], "forward again, the same commit: f.txt open again, the cursor on it");
    keys("H"); await settle(); draw();
    writeFileSync(join(two, "f.txt"), "v3\n");
    await gitRun(two, "add", "-A"); await gitRun(two, "commit", "-qm", "c3 of 3");
    keys("L"); await settle(); draw();
    const headNow = r.roots[0]?.commit?.id;
    assert(headNow && headNow !== headWas && r.roots[0]?.commit?.subject === "c3 of 3", "(HEAD is the new commit)");
    assert.deepEqual([r.opened.size, r.comeBack], [0, null], "another commit now: what was open at the old HEAD doesn't come back");
    // And a commit the list already knows of as you come back (it read again first: the
    // HEAD it knows moved, so the view's memory waits for the scan, bringBack()): the scan
    // names another commit, and nothing comes back either.
    r.moveTo(r.rows.findIndex(x => x.id === F), cx); keys("l"); await settle(); draw();
    assert(r.opened.get(F)?.diff, "(f.txt's diff open at that commit)");
    keys("H"); await settle(); draw();
    writeFileSync(join(two, "f.txt"), "v4\n");
    await gitRun(two, "add", "-A"); await gitRun(two, "commit", "-qm", "c4 of 4");
    r.load(cx, "again"); await settle(); draw();
    assert.equal(r.roots[0]?.commit?.subject, "c3 of 3", "(one back, read again: the list knows of the new HEAD)");
    keys("L"); await settle(); draw();
    assert.deepEqual([r.roots[0]?.commit?.subject, r.opened.size, r.comeBack], ["c4 of 4", 0, null],
      "a commit the list knew of as you came back: what was open at the old HEAD doesn't come back");
    host.shared.delete("ram.rift.source");
  });

  const G = await import(load("git.js"));
  await ok("N1 (git.js over real git): a file's state is both of git's columns, so staging it outside Rift (git add) changes the mark Rift reads, though its letter and counts stay the same", async () => {
    const g = new G.Git(), key = JSON.stringify([null, two]);
    writeFileSync(join(two, "f.txt"), "v3\nmore\n");
    await g.check(key, cx);
    const was = g.git[key].files.find(f => f.path === "f.txt");
    assert.deepEqual([was.xy, was.state, was.status], ["M", ".M", "M"], "changed, not staged: .M");
    host.spaces = [{ id: "s0", name: "two", index: 1, active: true, machine: null, folder: two, tabs: [{ id: "t-two", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-two", pane: null });
    host.shared.delete("ram.rift.source");
    const view = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {}, gitInfo: g };
    const r = new R.Rift(view, { level: () => "meta" });
    if (RIFT) r.bins[""] = RIFT;
    const draw = () => r.render(view.size.width, view.size.height, cx);
    draw(); await settle(); draw();
    const markWas = r.gitMark();
    await gitRun(two, "add", "f.txt");
    await g.check(key, cx);
    const now = g.git[key].files.find(f => f.path === "f.txt");
    assert.deepEqual([now.xy, now.state, now.add, now.del], [was.xy, "M.", was.add, was.del], "staged: M., the letter and the counts the same");
    assert.notEqual(r.gitMark(), markWas, "the mark Rift reads changed");
    host.execs = [];
    r.tick(cx); await settle();
    assert.equal(runsOf3("scan").length, 1, "and Rift read the list again");
    await gitRun(two, "reset", "-q", "f.txt");
    await g.check(key, cx);
    assert.equal(g.git[key].files.find(f => f.path === "f.txt").state, ".M", "unstaged again: .M");
  });

  await ok("R1 (git.js over real git): Herdr's own temp files (shared.json.tmp.*), which the repo's .gitignore covers, bring no new stamp (git check-ignore answers through sh: it takes -z only with --stdin); a batch with one real file among them does", async () => {
    const r1 = join(TMP3, "r1");
    mkdirSync(join(r1, "src"), { recursive: true });
    await gitRun(r1, "init", "-q", "-b", "main", ".");
    // (Only the repo's own rules: no excludes file of yours.)
    await gitRun(r1, "config", "core.excludesFile", "/dev/null");
    writeFileSync(join(r1, ".gitignore"), "shared.json.tmp.*\n");
    writeFileSync(join(r1, "src", "app.ts"), "export const a = 1;\n");
    await gitRun(r1, "add", "-A"); await gitRun(r1, "commit", "-qm", "first");
    const g = new G.Git(), key = JSON.stringify([null, r1]);
    await g.check(key, cx);
    const info = g.git[key];
    assert(info?.top, "(a repo)");
    // What git ignores there, learned once as its watch does (no temp file yet).
    g.common.learn(info.top, cx, g); await settle();
    assert.deepEqual([...g.common.tree(info.top).files], [], "(nothing ignored yet: the temp files come later)");
    const entry = { repo: info.repo, top: info.top, git: JSON.parse(info.repo)[1], w: null };
    const stamp = () => g.stamp[info.repo] ?? 0, was = stamp();
    const at = (...rels) => rels.map(p => join(info.top, p));
    host.execs = [];
    // (A batch's new paths wait for git's answer until the tick: g.settle(), the tick's first step.)
    g.changed(info.top, entry, at("shared.json.tmp.4121.17", "shared.json.tmp.4121.18", "shared.json.tmp.4121.19"), cx); await settle(); g.settle();
    const asked = host.execs.filter(e => [e.command, ...e.args].some(a => String(a).includes("check-ignore")));
    assert.equal(asked.length, 1, "git asked once for the batch");
    assert.equal(stamp(), was, "Herdr's temp files, all ignored: no new stamp (Rift reads nothing again)");
    g.changed(info.top, entry, at("shared.json.tmp.4121.17"), cx); await settle(); g.settle();
    assert.equal(stamp(), was, "(learned: the same path again isn't a change)");
    g.changed(info.top, entry, at("shared.json.tmp.4121.20", "src/app.ts"), cx); await settle(); g.settle();
    assert.equal(stamp(), was + 1, "one real file among them: a new stamp");
  });

  await ok("round 17 batch 5 (git.js over real git): a new file git doesn't track yet has none of its lines counted (? 0 0, however it's edited), so a change to it is told by RAM's watch seeing it written: the agent working then made it; reviewing it (git add: A, its lines counted from then on) is nobody's change", async () => {
    const u5 = join(TMP3, "u5");
    mkdirSync(u5);
    await gitRun(u5, "init", "-q", "-b", "main", ".");
    await gitRun(u5, "config", "core.excludesFile", "/dev/null");
    writeFileSync(join(u5, "app.ts"), "export const a = 1;\n");
    await gitRun(u5, "add", "-A"); await gitRun(u5, "commit", "-qm", "first");
    writeFileSync(join(u5, "notes.md"), "one\n");
    const g = new G.Git(), key = JSON.stringify([null, u5]);
    await g.check(key, cx);
    const info = g.git[key], notes = () => g.git[key].files.find(f => f.path === "notes.md");
    assert.deepEqual([notes()?.xy, notes()?.add, notes()?.del], ["?", 0, 0], "a new file git doesn't track: ?, none of its lines counted");
    const spacesWas = host.spaces;
    host.spaces = [{ id: "s0", name: "u5", index: 1, active: true, machine: null, folder: u5, tabs: [{ id: "t-u5", active: true }] }];
    host.agents = [];
    const view = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {}, gitInfo: g, draws: 0 };
    const r = new R.Rift(view, { level: () => "meta" });
    // (Each tick as after a draw: Rift reads Herdr then.)
    const tick = () => { view.draws++; r.tick(cx); };
    const who = () => r.whoOf({ root: info.top, repo: { top: info.top } }, { path: "notes.md" }).map(a => a.name);
    tick();
    host.agents = [{ address: "kiro", space: "s0", status: "working", app: null, program: { key: "kiro", name: "Kiro", agent: true } }];
    tick();
    writeFileSync(join(u5, "notes.md"), "one\ntwo\nthree\n");
    await g.check(key, cx);
    assert.deepEqual([notes()?.xy, notes()?.add, notes()?.del], ["?", 0, 0], "written again: still ?, none counted");
    tick();
    assert.deepEqual(who(), [], "(what git says of it didn't move: on that alone, nobody's)");
    // RAM's watch hands on the batch it saw (notes.md written), as its watch does.
    g.common.learn(info.top, cx, g); await settle();
    const entry = { repo: info.repo, top: info.top, git: JSON.parse(info.repo)[1], w: null };
    g.changed(info.top, entry, [join(info.top, "notes.md")], cx); await settle(); g.settle();
    tick();
    assert.deepEqual(who(), ["Kiro"], "RAM's watch saw notes.md written while Kiro worked: Kiro's change");
    // Reviewed while Codex works (Kiro stopped long ago): git add, A, its 3 lines counted.
    host.agents = [{ address: "codex", space: "s0", status: "working", app: null, program: { key: "codex", name: "Codex", agent: true } }];
    for (const m of r.working.values()) for (const k of m.keys()) m.set(k, Date.now() - 60000);
    tick();
    await gitRun(u5, "add", "notes.md");
    await g.check(key, cx);
    assert.deepEqual([notes()?.xy, notes()?.add], ["A", 3], "reviewed (git add): A, its 3 lines counted now");
    tick();
    assert.deepEqual(who(), ["Kiro"], "a review is nobody's change: still Kiro's alone");
    host.agents = []; host.spaces = spacesWas;
  });

  await ok("Round 17 part 2c, G (git.js over real git): three copies handed Herdr's writes in its own home (a repo, as the owner's is) ask git nothing; handed a batch of new paths in another repo, one of them asks once and every copy learns it", async () => {
    const hh = join(TMP3, "herdr-home");
    mkdirSync(join(hh, "layouts", ".state"), { recursive: true });
    await gitRun(hh, "init", "-q", "-b", "main", ".");
    await gitRun(hh, "config", "core.excludesFile", "/dev/null");
    // As the owner's home: everything ignored but what's kept in the repo.
    writeFileSync(join(hh, ".gitignore"), "/*\n!/.gitignore\n!/layouts/\nlayouts/.state/\n");
    writeFileSync(join(hh, "layouts", "main.json"), "{}\n");
    await gitRun(hh, "add", "-A"); await gitRun(hh, "commit", "-qm", "first");
    host.appHome = hh;
    const common = new G.Common(), copies = [0, 1, 2].map(i => new G.Git({ polls: i === 1, common }));
    const key = JSON.stringify([null, hh]);
    for (const g of copies) await g.check(key, cx, Date.now() - 1000);
    await settle();
    const info = copies[0].git[key];
    assert(copies.every(g => g.git[key]?.top === info.top), "(every copy knows the repo)");
    common.learn(info.top, cx, copies[0]); await settle();
    const entry = { repo: info.repo, top: info.top, git: JSON.parse(info.repo)[1], w: null };
    const at = (...rels) => rels.map(p => join(info.top, p));
    const stamps = () => copies.map(g => g.stamp[info.repo] ?? 0), was = stamps();
    const asks = () => host.execs.filter(e => [e.command, ...e.args].some(a => String(a).includes("check-ignore")));
    // (Each question: sh -c SCRIPT sh PATH...)
    const checkIgnores = () => asks().length, asked = () => asks().map(e => e.args.slice(3));
    host.execs = [];
    // Herdr writes shared.json, a layout's state and a mod's file (write, then rename), each copy handed the batch.
    writeFileSync(join(hh, "shared.json"), "{}\n");
    const herdrs = at("shared.json.tmp.4121.17", "shared.json", "layouts/.state/ram.json.tmp.4121.18", "layouts/.state/ram.json", ".herdr-app-write-1764800000123456789");
    for (const g of copies) g.changed(info.top, entry, herdrs, cx);
    await settle();
    for (const g of copies) g.settle();
    // (shared.json itself is new to the list learned before it was there: asked about, once for all three.)
    assert.deepEqual([checkIgnores(), asked(), stamps()], [1, [["shared.json"]], was],
      "Herdr's own writes in its home: its temp names asked about by no copy, the new file once, nothing counted");
    for (const g of copies) g.changed(info.top, entry, herdrs, cx);
    await settle();
    assert.equal(checkIgnores(), 1, "the same again: learned by every copy, nothing asked");
    // Another repo (Herdr's home is somewhere else): the same names are anyone's, asked about once for the three.
    const other = join(TMP3, "r1");
    const okey = JSON.stringify([null, other]);
    for (const g of copies) await g.check(okey, cx, Date.now() - 1000);
    await settle();
    const oinfo = copies[0].git[okey], oentry = { repo: oinfo.repo, top: oinfo.top, git: JSON.parse(oinfo.repo)[1], w: null };
    host.execs = [];
    const paths = [join(oinfo.top, "shared.json.tmp.9.1"), join(oinfo.top, "shared.json.tmp.9.2")];
    const ostamps = () => copies.map(g => g.stamp[oinfo.repo] ?? 0), owas = ostamps();
    for (const g of copies) g.changed(oinfo.top, oentry, paths, cx);
    await settle();
    for (const g of copies) g.settle();
    assert.deepEqual([checkIgnores(), asked(), ostamps()], [1, [["shared.json.tmp.9.1", "shared.json.tmp.9.2"]], owas],
      "another repo: three copies handed the same new paths, git asked once, about both (ignored there: nothing counted)");
    assert(paths.every(p => common.tree(oinfo.top).ignored(p.slice(oinfo.top.length + 1))), "(every copy learned them)");
    host.appHome = null;
  });

  await ok("round 18, the PC's R4 and R5 (git.js and the rift program over real git): a worktree whose repository was deleted (its .git file names a git folder that isn't there: git 2.56 says \"gitfile does not point to a valid repository\", older gits \"not a git repository\"): git.js says no repository for good (not unsure: no look by the clock), and Rift draws no row of its own for it (no red error row), as for any folder in no repository", async () => {
    const gm = join(TMP3, "gone-main"), gw = join(TMP3, "gone-wt");
    mkdirSync(gm);
    await gitRun(gm, "init", "-q", "-b", "main", ".");
    writeFileSync(join(gm, "a.txt"), "one\n");
    await gitRun(gm, "add", "-A"); await gitRun(gm, "commit", "-qm", "one");
    await gitRun(gm, "worktree", "add", "-q", "--detach", gw);
    writeFileSync(join(gw, "a.txt"), "ONE\n");
    rmSync(gm, { recursive: true, force: true });
    const said = (await host.exec("git", ["status"], { cwd: gw })).stderr.trim();
    const g = new G.Git(), key = JSON.stringify([null, gw]);
    await g.check(key, cx);
    assert.deepEqual([g.git[key], g.unsure.has(key)], [null, false], `git.js: no repository, for good (this git said: ${said})`);
    host.spaces = [{ id: "s0", name: "gone", index: 1, active: true, machine: null, folder: gw, tabs: [{ id: "t-gone", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-gone", pane: null });
    host.shared.delete("ram.rift.source");
    const { r, draw } = panel({ s0: [gw] });
    draw(); await settle(); const t = draw();
    assert.deepEqual([r.roots.map(x => [x.repo ?? null, x.error?.code ?? null, x.error?.message ?? null]), withId(t, `rift-re:s0:${realpathSync(gw)}`) ?? null, r.error],
      [[[null, null, null]], null, null], `Rift: the folder in no repository (rift: no repo, no error), no row of its own, nothing at the bottom (this git said: ${said})`);
  });

  await ok("F2: a file added with git add -N (intent to add): the scan says A and not staged; d says it's deleted, as rift discard does, and it is, gone from the index too", async () => {
    writeFileSync(join(two, "meant.md"), "one\ntwo\n");
    await gitRun(two, "add", "-N", "meant.md");
    host.spaces = [{ id: "s0", name: "two", index: 1, active: true, machine: null, folder: two, tabs: [{ id: "t-two", active: true }] }];
    host.shared.set("ram.sp", { space: "s0", tab: "t-two", pane: null });
    host.shared.delete("ram.rift.source");
    const { r, draw, keys } = panel({ s0: [two] });
    draw(); await settle(); draw();
    const twoTop = realpathSync(two), M = `rf:s0\u0000${twoTop}\u0000meant.md`;
    const f = r.rows.find(x => x.id === M)?.f;
    assert.deepEqual([f?.status, f?.staged, f?.untracked], ["A", false, false], "the scan: A, not staged, not untracked");
    r.moveTo(r.rows.findIndex(x => x.id === M), cx); host.overlays = [];
    keys("d"); await settle();
    const ask = host.overlays.at(-1)?.props;
    assert.deepEqual([ask?.role, ask?.text, ask?.note], ["rift-ask", "Delete meant.md?", "It's new, so throwing its change away deletes it. u undoes this."],
      "d: deleted, and it says so");
    host.shared.set("ram.rift.do", { at: Date.now(), action: "yes", arg: null });
    draw(); await settle(); draw(); await settle(); draw();
    assert.deepEqual([existsSync(join(two, "meant.md")), (await gitRun(two, "status", "--porcelain=v2")).includes("meant.md")], [false, false],
      "yes: the file is gone, and so is its intent to add");
    keys("u"); await settle(); draw();
    assert.deepEqual([existsSync(join(two, "meant.md")), (await gitRun(two, "status", "--porcelain=v2")).includes("1 .A ")], [true, true], "u: back, meant to be added again");
    await gitRun(two, "reset", "-q", "meant.md"); unlinkSync(join(two, "meant.md"));
  });
} finally {
  // (As Part 2b's: what Rift's last draw set off lands first.)
  await settle();
  rmSync(TMP3, { recursive: true, force: true });
}

process.env.TMPDIR = TMP; delete process.env._ZO_DATA_DIR;
assert.deepEqual(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.") && !before.has(f)), [], "nothing left in $TMPDIR");
console.log(`all ${checks} end-to-end checks passed`);
delete globalThis.__rift;
