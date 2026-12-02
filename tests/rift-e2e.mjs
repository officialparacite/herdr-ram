// Rift end to end: the panel (mods/ram/rift.js) driving the real rift
// program over real git repositories in $TMPDIR. Nothing about the reading
// is stubbed: git runs, the program runs, and what the panel draws is
// compared with what the repository actually holds. Only the window is a
// stand-in (no GPUI).
//   node tests/rift-e2e.mjs                                  (Node 22+, a Mac or Linux)
//   RAM_HOME=~/.config/herdr-app node tests/rift-e2e.mjs     an installed copy
//   RIFT_BIN=~/Repos/rift/target/release/rift node tests/rift-e2e.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, realpathSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = (process.env.RAM_HOME ?? fileURLToPath(new URL("..", import.meta.url))).replace(/\/+$/, "");
const TMP = realpathSync((process.env.TMPDIR ?? "/tmp").replace(/\/+$/, ""));
const RIFT = process.env.RIFT_BIN ?? null;
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const before = new Set(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.")));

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
const themeFile = JSON.parse(await import("node:fs").then(fs => fs.promises.readFile(`${HOME}/themes/ram.json`, "utf8")));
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
  export const InputState = { new: (opts = {}) => ({ opts, on: () => true, value: () => "", set_value() {}, focus() {}, blur() {}, release: () => true }) };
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
  let src = swap(require$(`${HOME}/mods/ram/${name}`));
  for (const [, rel] of [...src.matchAll(/from "\.\/([a-z]+\.js)"/g)]) src = src.replaceAll(`"./${rel}"`, JSON.stringify(load(rel)));
  const u = url(src);
  loaded.set(name, u);
  return u;
}
function require$(path) { return require$.fs.readFileSync(path, "utf8"); }
require$.fs = await import("node:fs");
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

// ---- Two real repositories, and a folder that isn't one ----------------------------
const root = mkdtempSync(join(TMP, "ram-rift-e2e."));
const api = join(root, "api"), web = join(root, "web"), plain = join(root, "plain");
const git = async (cwd, ...args) => {
  const r = await host.exec("git", args, { cwd });
  assert.equal(r.code, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};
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

  host.spaces = [
    { id: "s0", name: "api", index: 1, active: true, machine: null, folder: api, tabs: [] },
    { id: "s1", name: "web", index: 2, active: false, machine: null, folder: web, tabs: [] },
    { id: "s2", name: "plain", index: 3, active: false, machine: null, folder: plain, tabs: [] },
  ];
  // The side column's stand-in: what Rift asks of it.
  const view = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
    gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
  const rift = new R.Rift(view, { level: () => "meta" });
  if (RIFT) rift.bins[""] = RIFT;
  const draw = () => rift.render(view.size.width, view.size.height, cx);
  const rows = () => { const t = draw(); return flatten(withId(t, "rift-list")).map(idOf).filter(id => id?.startsWith("rift-r")); };
  const fileRow = path => `rift-rf:s0\u0000${realpathSync(api)}\u0000${path}`;
  const press = (id, ev = {}) => { const n = withId(draw(), id); assert(n, `no ${id}`);
    n.handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 }, ...ev }, cx); };

  await ok("the program answers for every space's folder in one run", async () => {
    draw();
    await settle();
    draw();
    const scans = host.execs.filter(e => e.args[0] === "scan");
    assert.equal(scans.length, 1, `${scans.length} scans`);
    assert.deepEqual(scans[0].args.filter(a => a !== "--json"),
      ["scan", "--root", api, "--root", web, "--root", plain], "one run, every folder");
    assert.equal(rift.error, null, rift.error?.message);
  });

  await ok("the tree says what git says: the files, their letters and their counts", async () => {
    const porcelain = await git(api, "status", "--porcelain=v1", "-uall");
    // Not trim(): a line's first two characters are its status, and the
    // first line's can be a space (" M app.ts").
    const changed = porcelain.split("\n").filter(Boolean).map(l => l.slice(3));
    const shown = rows().filter(id => id.startsWith("rift-rf:")).map(id => id.split("\u0000")[2]);
    assert.deepEqual(shown.sort(), changed.sort(), `${shown} vs ${changed}`);
    const t = draw();
    assert.deepEqual(textOf(withId(t, fileRow("app.ts"))), ["M", "", "app.ts", "+2", "\u22121"]);
    assert.deepEqual(textOf(withId(t, fileRow("gone.md"))), ["D", "", "gone.md", "\u22121"]);
    assert.deepEqual(textOf(withId(t, fileRow("fresh.txt"))), ["A", "", "fresh.txt", "+2"]);
    // The spaces are in order, and the one with nothing changed says so.
    const spaceRows = rows().filter(id => id.startsWith("rift-rs:"));
    assert.deepEqual(spaceRows, ["rift-rs:s0", "rift-rs:s1", "rift-rs:s2"]);
    assert(textOf(draw()).includes("Nothing changed here"), "web");
    assert(textOf(draw()).some(x => x.startsWith("Not a repository")), "the folder that isn't a repository");
  });

  await ok("a click opens that file's diff right under it, coloured, with the changed words lit", async () => {
    press(fileRow("app.ts"));
    await settle();
    const t = draw();
    const ids = rows();
    assert.equal(ids[ids.indexOf(fileRow("app.ts")) + 1], "rift-rh:0", "the hunk comes right under the file");
    const lines = ids.filter(id => id.startsWith("rift-rl:"));
    assert.equal(lines.length, 5, `${lines.length} rows: 2 unchanged, 1 removed, 2 added`);
    assert.deepEqual(textOf(withId(t, "rift-rl:0:1")).slice(0, 2), ["2", "-"], "the removed line keeps its old number");
    assert.deepEqual(textOf(withId(t, "rift-rl:0:2")).slice(0, 2), ["2", "+"], "the added one its new number");
    assert.deepEqual(op(withId(t, "rift-rl:0:2"), "bg"), ["#0d2e18"], "and an added line's wash");
    // The pieces put the line back together, and only the word that changed is lit.
    const pieces = flatten(withId(t, "rift-rl:0:2")).filter(n => n.kids.some(k => typeof k === "string"));
    const text = pieces.slice(2).map(n => textOf(n)[0]).join("");
    assert.equal(text, "let x = 2;", `pieces: ${text}`);
    const lit = pieces.filter(n => op(n, "bg"));
    assert.deepEqual(lit.map(n => textOf(n)[0]), ["2"], "the word that changed");
    const colored = pieces.map(n => [textOf(n)[0], op(n, "text_color")?.[0]]);
    assert(colored.some(([text, color]) => text === "let" && color === host.colors.ansi5),
      `a keyword in the theme's colour: ${JSON.stringify(colored)}`);
    assert.equal(rift.diff.language, "JavaScript", "a .ts file reads as the nearest grammar there is");
  });

  await ok("a file nobody committed yet, a deleted one, and a file in a folder", async () => {
    press(fileRow("fresh.txt"));
    await settle();
    assert.deepEqual(flatten(draw()).map(idOf).filter(id => id?.startsWith("rift-rl:")).length, 2, "both new lines");
    press(fileRow("gone.md"));
    await settle();
    const t = draw();
    assert.deepEqual(textOf(withId(t, "rift-rl:0:0")).slice(0, 2), ["1", "-"], "the deleted file's line");
    writeFileSync(join(api, "src", "lib.rs"), "fn main() {\n    let v = 2;\n}\n");
    rift.load(cx);
    await settle();
    draw();
    const deep = withId(draw(), fileRow("src/lib.rs"));
    assert.deepEqual(textOf(deep), ["M", "src/", "lib.rs", "+1", "\u22121"], "a file in a folder shows its folder");
    press(fileRow("src/lib.rs"));
    await settle();
    assert.equal(rift.diff.language, "Rust");
    rift.close(cx);
  });

  await ok("a change on disk is picked up without a key", async () => {
    view.gitInfo.git[JSON.stringify([null, api])] = { top: api, branch: "main", dirty: 4, ahead: 0, behind: 0, files: [] };
    rift.gitSeen = rift.gitMark();
    host.execs = [];
    rift.tick(cx);
    await settle();
    assert.deepEqual(host.execs.filter(e => e.args[0] === "scan"), [], "nothing changed: nothing asked");
    view.gitInfo.git[JSON.stringify([null, api])].dirty = 5;
    rift.tick(cx);
    await settle();
    assert.equal(host.execs.filter(e => e.args[0] === "scan").length, 1, "a change git saw: one scan");
  });

  await ok("a commit's own change, and the diff of a file in it", async () => {
    await git(api, "add", "-A");
    await git(api, "commit", "-qm", "second");
    const head = (await git(api, "rev-parse", "--short", "HEAD")).trim();
    const out = await host.exec(rift.bins[""] ?? "rift", ["scan", "--root", api, "--source", "commit", "--rev", "HEAD", "--json"]);
    const scan = JSON.parse(out.stdout).roots[0];
    assert.equal(scan.commit.subject, "second");
    assert.equal(scan.commit.short, head);
    assert(scan.files.some(f => f.path === "app.ts" && f.status === "M"), JSON.stringify(scan.files));
    assert(scan.files.some(f => f.path === "gone.md" && f.status === "D"));
    // And the working tree is clean again, which the panel shows.
    rift.load(cx);
    await settle();
    draw();
    assert.deepEqual(rows().filter(id => id.startsWith("rift-rf:")), [], "nothing uncommitted");
    assert(textOf(draw()).includes("Nothing changed here"));
  });

  await ok("a folder that goes away says why on its own row, and the others still show", async () => {
    renameSync(web, `${web}-moved`);
    rift.load(cx);
    await settle();
    const t = draw();
    const said = textOf(t).find(x => x.startsWith("web:"));
    assert(said && said.includes("no such folder"), `${said}`);
    assert(withId(t, "rift-rs:s0") && withId(t, "rift-rs:s2"), "the rest of the tree is there");
    renameSync(`${web}-moved`, web);
    rift.load(cx);
    await settle();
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
    assert.equal(rift.open?.path, "huge.txt");
    assert(rift.diff.truncated, "the diff says it was cut");
    assert(rift.rows.some(r => r.kind === "note" && String(r.text).startsWith("Only the first part")),
      "and the panel has a row that says so, at the top of the diff");
    assert.equal(rift.rows.findIndex(r => r.id === "rd:cut") - rift.rows.findIndex(r => r.kind === "file" && r.f.path === "huge.txt"), 1,
      "right under the file");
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
    rift.close(cx);
  });

} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(`${web}-moved`, { recursive: true, force: true });
}

// ---- Part two: out and back in, for real ------------------------------------------
// (The first part's folder is gone; this makes its own repository and drives
// the panel through a whole round: copy some lines out, paste a change back,
// keep it, undo it.)
const TMP2 = mkdtempSync(join(TMP, "ram-rift-e2e."));
try {
  const api2 = join(TMP2, "api");
  mkdirSync(api2);
  const git2 = async (...args) => {
    const r = await host.exec("git", args, { cwd: api2 });
    assert.equal(r.code, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout;
  };
  await git2("init", "-q", "-b", "main", ".");
  writeFileSync(join(api2, "app.ts"), "const one = 1;\nlet x = 1;\nconsole.log(x);\n");
  await git2("add", "-A");
  await git2("commit", "-qm", "first");
  writeFileSync(join(api2, "app.ts"), "const one = 1;\nlet x = 2;\nconsole.log(x);\n");

  host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: api2, tabs: [] }];
  const view2 = { size: { width: 420, height: 600 }, kbOn: () => true, kbClaim() {}, kbLeave() {}, kbTake() {},
    gitInfo: { folders: s => [s.folder].filter(Boolean), summary: () => ({ marks: [] }), git: {} } };
  const rift2 = new R.Rift(view2, { level: () => "meta" });
  if (RIFT) rift2.bins[""] = RIFT;
  const draw2 = () => rift2.render(view2.size.width, view2.size.height, cx);
  const row2 = path => `rift-rf:s0\u0000${realpathSync(api2)}\u0000${path}`;
  const read = () => require$.fs.readFileSync(join(api2, "app.ts"), "utf8");
  draw2();
  await settle();
  draw2();
  withId(draw2(), row2("app.ts")).handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 } }, cx);
  await settle();
  draw2();

  await ok("the code and the JSON of a picked line, and the files a drag carries", async () => {
    // The changed line.
    rift2.marks = new Set(["rl:0:1"]);
    draw2();
    await settle();
    draw2();
    host.clipboard = null;
    rift2.copy("code", cx);
    assert.equal(host.clipboard, "let x = 1;", "the removed line's own text");
    rift2.copy("json", cx);
    const msg = JSON.parse(host.clipboard);
    assert.deepEqual(msg, { rift: 1, kind: "code", places: [{ file: "app.ts", lines: [2, 2],
      code: "let x = 1;", replace_with: null, note: null }] });
    // The files really are in /tmp, with what they say in them.
    assert(rift2.out?.path && rift2.out.codePath, JSON.stringify(rift2.out));
    assert.deepEqual(JSON.parse(require$.fs.readFileSync(rift2.out.path, "utf8")), msg, "the message's file");
    assert.equal(require$.fs.readFileSync(rift2.out.codePath, "utf8"), "let x = 1;\n", "the code's file");
    assert.match(rift2.out.codePath, /\.ts$/, "named so an agent can tell the language");
    // And the program reads that message back.
    const back = await host.exec(rift2.bins[""] ?? "rift", ["check", "--message", rift2.out.path, "--json"]);
    assert.equal(back.code, 0, back.stderr);
    assert.equal(JSON.parse(back.stdout).message, "code");
  });

  await ok("a whole round: an agent's answer pasted, kept, and undone", async () => {
    // The agent fills in the message it was given.
    const answered = { rift: 1, kind: "code", places: [{ file: "app.ts", lines: [2, 2],
      code: "let x = 2;", replace_with: "let x = 3;\nlet y = 4;", note: "two of them" }] };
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
    rift2.close(cx);
    rift2.load(cx);
    await settle();
    draw2();
    withId(draw2(), row2("app.ts")).handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 } }, cx);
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
    const stale = { rift: 1, kind: "code", places: [{ file: "app.ts", lines: [2, 2],
      code: "let x = 999;", replace_with: "let x = 1000;", note: null }] };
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
    await host.exec("git", ["add", "-A"], { cwd: api2 });
    await host.exec("git", ["commit", "-qm", "third"], { cwd: api2 });
    const patch = "--- a/app.ts\n+++ b/app.ts\n@@ -1,1 +1,1 @@\n-function go() {\n+function went() {\n"
      + "--- a/two.txt\n+++ b/two.txt\n@@ -1,1 +1,1 @@\n-two\n+TWO\n";
    host.clipboard = patch;
    rift2.close(cx);
    rift2.load(cx);
    await settle();
    draw2();
    rift2.paste("below", cx);
    await settle();
    draw2();
    assert.deepEqual(rift2.change.files.map(f => f.path).sort(), ["app.ts", "two.txt"]);
    rift2.tickFile("two.txt");
    rift2.keep(cx);
    await settle();
    assert.equal(read(), "function went() {\n  let x = 2;\n}\n", "the ticked file changed");
    assert.equal(require$.fs.readFileSync(join(api2, "two.txt"), "utf8"), "two\n", "the one ticked out didn't");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "function go() {\n  let x = 2;\n}\n");
  });

  // From here the file is "function go() {", "  let x = 2;", "}", committed.
  await host.exec("git", ["add", "-A"], { cwd: api2 });
  await host.exec("git", ["commit", "-qm", "fourth"], { cwd: api2 });
  const top2 = realpathSync(api2);
  const msgFile = async obj => {
    const path = join(TMP2, `m-${Math.random().toString(16).slice(2)}.json`);
    writeFileSync(path, JSON.stringify(obj));
    return path;
  };

  await ok("an agent's review (notes, no code) opens at its lines, where they are now", async () => {
    // The agent got lines 2-2 and answered with a note. Since then a line
    // went in above them, so they are line 3 now.
    writeFileSync(join(api2, "app.ts"), "// top\nfunction go() {\n  let x = 2;\n}\n");
    const review = { rift: 1, kind: "code", places: [
      { file: "app.ts", lines: [2, 2], code: "  let x = 2;", replace_with: null, note: "x never changes: make it const" }] };
    rift2.close(cx);
    host.clipboard = JSON.stringify(review);
    rift2.paste("below", cx);
    await settle();
    draw2();
    await settle();
    const t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-rq:head")).slice(0, 2), ["PLACES", "1 place in the message"]);
    assert.deepEqual(rift2.spots.items.map(q => [q.state, q.at]), [["moved", [3, 3]]]);
    assert.equal(rift2.open?.show?.join("-"), "3-3", "it opens where the code is now");
    // The real file, around the place: every line, numbered, as it is.
    const lines = rift2.diff.hunks.flatMap(h => h.lines.map(l => [l.new, l.text]));
    assert.deepEqual(lines, [[1, "// top"], [2, "function go() {"], [3, "  let x = 2;"], [4, "}"]]);
    assert.deepEqual([...rift2.marks], ["rl:0:2"], "its own line marked");
    const ids = flatten(t).map(idOf).filter(Boolean);
    assert.equal(ids[ids.indexOf("rift-rl:0:2") + 1], "rift-rqn:0:0", "the note right under it");
    // Pasting the fix onto that line is the usual way in, through the
    // program: the place's lines are a diff like any other.
    host.clipboard = "const x = 2;";
    rift2.marks = new Set(["rl:0:2"]);
    rift2.paste("over", cx);
    rift2.keep(cx);
    await settle();
    assert.equal(read(), "// top\nfunction go() {\n  const x = 2;\n}\n", "the fix, at the indent of the line it replaced");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "// top\nfunction go() {\n  let x = 2;\n}\n", "and undone");
    rift2.drop(cx);
    rift2.spots = null;
    rift2.close(cx);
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
    assert.deepEqual(rift2.diff.hunks[0].lines.map(l => l.text), ["function go() {", "  let x = 2;", "}"]);
    assert(withId(t, "rift-rqn:0:0"), "the note under its line");
    rift2.copy("json", cx);
    assert.deepEqual(JSON.parse(host.clipboard).places[0], { file: "app.ts", lines: [2, 2], code: "  let x = 2;",
      replace_with: null, note: null }, "and its JSON, to send back");
    rift2.spots = null;
    rift2.close(cx);
  });

  await ok("a change sent with rift propose says who it's from; one change of a file can be left out", async () => {
    // Two changes far apart in one file, so they are two hunks.
    const long = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
    writeFileSync(join(api2, "long.txt"), `${long.join("\n")}\n`);
    await host.exec("git", ["add", "-A"], { cwd: api2 });
    await host.exec("git", ["commit", "-qm", "long"], { cwd: api2 });
    const changed = [...long];
    changed[1] = "LINE 2";
    changed[27] = "LINE 28";
    writeFileSync(join(api2, "long.txt"), `${changed.join("\n")}\n`);
    const diff = (await host.exec("git", ["diff", "--", "long.txt"], { cwd: api2 })).stdout;
    await host.exec("git", ["checkout", "--", "long.txt"], { cwd: api2 });
    const diffPath = join(TMP2, "two-hunks.diff");
    writeFileSync(diffPath, diff);
    const sent = await host.exec(rift2.bins[""] ?? "rift", ["propose", "--root", api2, "--patch", diffPath,
      "--from", "Kiro", "--note", "shout two lines", "--json"]);
    assert.equal(sent.code, 0, sent.stderr);
    host.clipboard = await msgFile(JSON.parse(sent.stdout));
    rift2.paste("below", cx);
    await settle();
    let t = draw2();
    assert.deepEqual(textOf(withId(t, "rift-rx:head")).slice(0, 2), ["WAITING", "1 file from Kiro"]);
    assert.deepEqual(textOf(withId(t, "rift-rx:note:0")), ["shout two lines"]);
    assert.equal(rift2.change.files[0].hunks.length, 2);
    // Leave the second change out, keep the first.
    withId(t, "rift-rxh:long.txt:1").handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 } }, cx);
    t = draw2();
    rift2.keep(cx);
    await settle();
    const now = require$.fs.readFileSync(join(api2, "long.txt"), "utf8").split("\n");
    assert.deepEqual([now[1], now[27]], ["LINE 2", "line 28"], "only the ticked change went in");
    rift2.undo(cx);
    await settle();
    assert.equal(require$.fs.readFileSync(join(api2, "long.txt"), "utf8"), `${long.join("\n")}\n`, "undone exactly");
  });

  await ok("a folder that isn't a repository takes a pasted change, and gives it back", async () => {
    const plain = join(TMP2, "notes");
    mkdirSync(plain);
    writeFileSync(join(plain, "todo.md"), "- one\n- two\n");
    const was = host.spaces;
    host.spaces = [{ id: "s1", name: "notes", index: 1, active: true, machine: null, folder: plain, tabs: [] },
      { id: "s0", name: "api", index: 2, active: false, machine: null, folder: api2, tabs: [] }];
    rift2.spaces = [];
    rift2.load(cx);
    await settle();
    const t = draw2();
    assert(flatten(t).some(n => textOf(n).includes("Not a repository: changes come in through Rift")));
    host.clipboard = "--- a/todo.md\n+++ b/todo.md\n@@ -1,2 +1,2 @@\n - one\n-- two\n+- two, done\n";
    // On the plain space's row: its folder, not the other space's repository.
    rift2.moveTo(rift2.rows.findIndex(r => r.id === "rs:s1"), cx);
    rift2.paste("below", cx);
    await settle();
    draw2();
    assert.equal(rift2.change?.lands, true, JSON.stringify(rift2.change?.why ?? rift2.error));
    rift2.keep(cx);
    await settle();
    assert.equal(require$.fs.readFileSync(join(plain, "todo.md"), "utf8"), "- one\n- two, done\n");
    rift2.undo(cx);
    await settle();
    assert.equal(require$.fs.readFileSync(join(plain, "todo.md"), "utf8"), "- one\n- two\n");
    host.spaces = was;
  });

  // Rift's question, answered the way its dialog answers: through RIFT_DO.
  const answer = async yes => {
    host.shared.set("ram.rift.do", { at: Date.now() + 1, action: yes ? "yes" : "no", arg: null });
    draw2();
    await settle();
  };
  const fileRowOf = path => rift2.rows.findIndex(r => r.kind === "file" && r.f.path === path);

  await ok("reviewed: since you last looked shows only what changed after, in the real repository", async () => {
    host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: api2, tabs: [] }];
    rift2.spaces = [];
    host.shared.delete("ram.rift.source");
    rift2.close(cx);
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 5;\n}\n");
    rift2.load(cx);
    await settle();
    draw2();
    rift2.moveTo(fileRowOf("app.ts"), cx);
    rift2.run("seen", cx);
    await settle();
    draw2();
    const seen = (await host.exec("git", ["rev-parse", "-q", "--verify", "refs/worktree/rift/seen^{tree}"], { cwd: api2 })).stdout.trim();
    assert.equal(seen.length, 40, "the record is a tree in the worktree's own ref");
    // Since you last looked: nothing, until the file changes again.
    rift2.run("base", cx);
    await settle();
    draw2();
    assert.equal(rift2.source().kind, "seen");
    assert.equal(fileRowOf("app.ts"), -1, "reviewed as it is: not in the list");
    writeFileSync(join(api2, "app.ts"), "function go() {\n  let x = 5;\n  return x;\n}\n");
    rift2.load(cx);
    await settle();
    draw2();
    const i = fileRowOf("app.ts");
    assert(i >= 0, "changed again: back in the list");
    assert.deepEqual([rift2.rows[i].f.add, rift2.rows[i].f.del], [1, 0], "with only the new line");
    rift2.openFile(rift2.rows[i].p, rift2.rows[i].r, rift2.rows[i].f, cx);
    await settle();
    const changed = rift2.diff.hunks.flatMap(h => h.lines).filter(l => l.kind !== " ").map(l => `${l.kind}${l.text}`);
    assert.deepEqual(changed, ["+  return x;"], "its diff, since you looked");
    // u puts the review back as it was (there was none).
    rift2.close(cx);
    rift2.undo(cx);
    await settle();
    const gone = await host.exec("git", ["rev-parse", "-q", "--verify", "refs/worktree/rift/seen"], { cwd: api2 });
    assert.notEqual(gone.code, 0, "u: forgotten again");
    host.shared.delete("ram.rift.source");
    rift2.load(cx);
    await settle();
    draw2();
  });

  await ok("throwing a change away asks first, puts the file back as it was, and u brings the change back", async () => {
    const was = read();
    rift2.moveTo(fileRowOf("app.ts"), cx);
    host.overlays = [];
    rift2.run("discard", cx);
    assert.equal(host.overlays.at(-1)?.props?.role, "rift-ask");
    await answer(false);
    assert.equal(read(), was, "no: nothing moved");
    rift2.moveTo(fileRowOf("app.ts"), cx);
    rift2.run("discard", cx);
    await answer(true);
    await settle();
    const head = (await host.exec("git", ["show", "HEAD:app.ts"], { cwd: api2 })).stdout;
    assert.equal(read(), head, "yes: as it was at the last commit");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), was, "u: the change back, exactly");
    // A new file thrown away goes, and comes back.
    writeFileSync(join(api2, "brand-new.md"), "# new\n");
    rift2.load(cx);
    await settle();
    draw2();
    rift2.moveTo(fileRowOf("brand-new.md"), cx);
    rift2.run("discard", cx);
    assert(host.overlays.at(-1).props.items[0].includes("the file goes"));
    await answer(true);
    await settle();
    assert(!require$.fs.existsSync(join(api2, "brand-new.md")), "the new file is gone");
    rift2.undo(cx);
    await settle();
    assert.equal(require$.fs.readFileSync(join(api2, "brand-new.md"), "utf8"), "# new\n", "and back");
    require$.fs.unlinkSync(join(api2, "brand-new.md"));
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
    rift2.run("discard", cx);
    await answer(true);
    await settle();
    const head = (await host.exec("git", ["show", "HEAD:app.ts"], { cwd: api2 })).stdout;
    assert.equal(read(), head, "all of it, as it is now, gone");
    rift2.undo(cx);
    await settle();
    assert.equal(read(), "function go() {\n  let x = 8;\n  return x;\n}\n", "and back");
    writeFileSync(join(api2, "app.ts"), head);
  });

  await ok("a place of several lines shows them all, with their context, and marks each", async () => {
    const forty = Array.from({ length: 40 }, (_, i) => `row ${i + 1}`);
    writeFileSync(join(api2, "forty.txt"), `${forty.join("\n")}\n`);
    const review = { rift: 1, kind: "code", places: [
      { file: "forty.txt", lines: [10, 20], code: forty.slice(9, 20).join("\n"), replace_with: null, note: "all of these" }] };
    rift2.close(cx);
    host.clipboard = JSON.stringify(review);
    rift2.paste("below", cx);
    await settle();
    draw2();
    await settle();
    draw2();
    const shown = rift2.diff.hunks.flatMap(h => h.lines.map(l => l.new));
    assert.equal(shown[0], 10 - 6, "from six lines above");
    assert.equal(shown.at(-1), 20 + 6, "to six lines below");
    assert.equal(rift2.marks.size, 11, "lines 10 to 20, each marked");
    rift2.spots = null;
    rift2.close(cx);
    require$.fs.unlinkSync(join(api2, "forty.txt"));
  });

  await ok("in an open diff, d throws away only the change the cursor is in", async () => {
    const long = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
    const changed = [...long];
    changed[1] = "LINE 2";
    changed[27] = "LINE 28";
    writeFileSync(join(api2, "long.txt"), `${changed.join("\n")}\n`);
    rift2.load(cx);
    await settle();
    draw2();
    const i = fileRowOf("long.txt");
    rift2.openFile(rift2.rows[i].p, rift2.rows[i].r, rift2.rows[i].f, cx);
    await settle();
    draw2();
    // The cursor on the second change's added line.
    const k = rift2.rows.findIndex(r => r.kind === "line" && r.line.kind === "+" && r.line.text === "LINE 28");
    assert(k >= 0);
    rift2.moveTo(k, cx);
    rift2.run("discard", cx);
    assert.deepEqual(host.overlays.at(-1).props.items, ["long.txt: change 2"]);
    await answer(true);
    await settle();
    const now = require$.fs.readFileSync(join(api2, "long.txt"), "utf8").split("\n");
    assert.deepEqual([now[1], now[27]], ["LINE 2", "line 28"], "the second change gone, the first kept");
    rift2.undo(cx);
    await settle();
    assert.equal(require$.fs.readFileSync(join(api2, "long.txt"), "utf8"), `${changed.join("\n")}\n`);
    await host.exec("git", ["checkout", "--", "long.txt"], { cwd: api2 });
    rift2.close(cx);
  });

  await ok("each review is a round: since you looked shows the last one's changes, H the one before", async () => {
    host.shared.delete("ram.rift.source");
    const head = (await host.exec("git", ["show", "HEAD:app.ts"], { cwd: api2 })).stdout;
    const v1 = "function go() {\n  let x = 1;\n}\n", v2 = "function go() {\n  let x = 1;\n  let y = 2;\n}\n";
    const v3 = "function go() {\n  let x = 1;\n  let y = 2;\n  let z = 3;\n}\n";
    const review = async () => {
      rift2.load(cx);
      await settle();
      draw2();
      rift2.moveTo(fileRowOf("app.ts"), cx);
      rift2.run("seen", cx);
      await settle();
    };
    writeFileSync(join(api2, "app.ts"), v1);
    await review();
    writeFileSync(join(api2, "app.ts"), v2);
    await review();
    writeFileSync(join(api2, "app.ts"), v3);
    host.shared.set("ram.rift.source", { kind: "seen", back: 0 });
    rift2.load(cx);
    await settle();
    draw2();
    const added = async () => {
      const i = fileRowOf("app.ts");
      assert(i >= 0, "app.ts is in the list");
      rift2.openFile(rift2.rows[i].p, rift2.rows[i].r, rift2.rows[i].f, cx);
      await settle();
      const out = rift2.diff.hunks.flatMap(h => h.lines).filter(l => l.kind === "+").map(l => l.text.trim());
      rift2.close(cx);
      return out;
    };
    assert.deepEqual(await added(), ["let z = 3;"], "since the last review: only z");
    rift2.run("older", cx);
    await settle();
    draw2();
    assert.deepEqual(rift2.source(), { kind: "seen", back: 1 });
    assert.deepEqual(await added(), ["let y = 2;", "let z = 3;"], "since the review before: y and z");
    const rounds = JSON.parse((await host.exec(rift2.bins[""] ?? "rift", ["seen", "--root", api2, "--list", "--json"])).stdout).rounds;
    assert(rounds.length >= 2 && rounds[0].what === "reviewed app.ts", JSON.stringify(rounds));
    // Done: the record goes, and the file as it was.
    await host.exec(rift2.bins[""] ?? "rift", ["seen", "--root", api2, "--clear", "--json"]);
    writeFileSync(join(api2, "app.ts"), head);
    host.shared.delete("ram.rift.source");
    rift2.load(cx);
    await settle();
    draw2();
  });

  await ok("a saved search opens the lines the changes add that have it, in the real files", async () => {
    const head = (await host.exec("git", ["show", "HEAD:app.ts"], { cwd: api2 })).stdout;
    writeFileSync(join(api2, "app.ts"), head.replace("{\n", "{\n  console.log(\"here\"); // TODO take out\n"));
    rift2.load(cx);
    await settle();
    draw2();
    rift2.saved("todo", cx);
    await settle();
    draw2();
    await settle();
    assert.deepEqual(rift2.spots?.items.map(q => [q.path, q.lines, q.note]),
      [["app.ts", [2, 2], "console.log(\"here\"); // TODO take out"]]);
    assert.deepEqual([...rift2.marks].length, 1, "its line marked, ready to send");
    rift2.spots = null;
    rift2.close(cx);
    writeFileSync(join(api2, "app.ts"), head);
  });

  await ok("one commit's own change, and H to the one before it", async () => {
    host.shared.set("ram.rift.source", { kind: "commit", back: 0 });
    rift2.load(cx);
    await settle();
    let t = draw2();
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path), ["long.txt"], "the last commit added long.txt");
    assert(flatten(t).some(n => textOf(n).some(x => String(x).includes("long"))), "and says which commit");
    rift2.run("older", cx);
    await settle();
    draw2();
    assert.deepEqual(rift2.source(), { kind: "commit", back: 1 });
    const before = (await host.exec("git", ["show", "--name-only", "--format=", "HEAD~1"], { cwd: api2 })).stdout.trim().split("\n").sort();
    assert.deepEqual(rift2.rows.filter(r => r.kind === "file").map(r => r.f.path).sort(), before, "the files of the commit before, as git says");
    host.shared.delete("ram.rift.source");
    rift2.load(cx);
    await settle();
    draw2();
  });

  await ok("a drag file an agent changed in place is kept: the same pick again gets a file of its own", async () => {
    const was = read(), line = `const agentNote = ${Date.now()};`;
    writeFileSync(join(api2, "app.ts"), `${was}${line}\n`);
    rift2.close(cx); rift2.marks = new Set();
    rift2.load(cx); await settle(); draw2();
    withId(draw2(), row2("app.ts")).handlers["on_mouse_down:left"]({ click_count: 1, modifiers: {}, position: { x: 0, y: 0 } }, cx);
    await settle(); draw2();
    const added = rift2.rows.find(r => r.kind === "line" && r.line.kind === "+" && r.line.text === line);
    assert(added, "the added line");
    rift2.marks = new Set([added.id]); draw2(); await settle(); draw2();
    const first = rift2.out?.codePath;
    assert(first && require$.fs.readFileSync(first, "utf8") === `${line}\n`, String(first));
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
    assert.equal(require$.fs.readFileSync(first, "utf8"), `${line} // answered\n`, "the agent's answer is still there");
    assert.equal(require$.fs.readFileSync(again, "utf8"), `${line}\n`);
    unlinkSync(first); unlinkSync(again);
    writeFileSync(join(api2, "app.ts"), was);
    rift2.close(cx); rift2.marks = new Set(); rift2.load(cx); await settle(); draw2();
  });

  await ok("a space whose folder is spelled otherwise (a link to it) still gets its own answer", async () => {
    const link = join(TMP2, "api-link");
    require$.fs.symlinkSync(api2, link);
    const was = host.spaces;
    host.spaces = [{ id: "s0", name: "api", index: 1, active: true, machine: null, folder: link, tabs: [] }];
    rift2.close(cx); rift2.load(cx); await settle(); draw2();
    const roots = rift2.spaces[0]?.roots ?? [];
    assert.deepEqual([roots.length, roots[0]?.root, roots[0]?.error ?? null, roots[0]?.given], [1, realpathSync(api2), null, link]);
    host.spaces = was;
    rift2.load(cx); await settle(); draw2();
  });

} finally {
  rmSync(TMP2, { recursive: true, force: true });
}

assert.deepEqual(readdirSync(TMP).filter(f => f.startsWith("ram-rift-e2e.") && !before.has(f)), [], "nothing left in $TMPDIR");
console.log(`all ${checks} end-to-end checks passed`);
delete globalThis.__rift;
