// Files end to end: mods/ram/files.js (this repo's, or RAM_HOME's) with Herdr's
// exec done for real. It lists folders it makes in $TMPDIR with the real LIST
// script (files, folders, links to both and to nothing, hidden files, names
// with spaces, quotes, a newline or a leading dash, a folder it can't read) and
// compares that with what the file system says; then it runs every action
// for real there (touch, mkdir, mv, cp -R, the duplicate loop, rm, rm -r, a
// move by drag) and checks the folder after each. Only the window is a
// stand-in (no GPUI). It writes only under $TMPDIR and checks that nothing is
// left there.
//   node tests/files-e2e.mjs                                 (Node 22+, a Mac or Linux)
//   RAM_HOME=~/.config/herdr-app node tests/files-e2e.mjs    an installed copy
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, readFileSync, existsSync, symlinkSync, chmodSync, lstatSync,
  statSync, utimesSync, realpathSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = (process.env.RAM_HOME ?? fileURLToPath(new URL("..", import.meta.url))).replace(/\/+$/, "");
const TMP = realpathSync((process.env.TMPDIR ?? "/tmp").replace(/\/+$/, ""));
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const leftovers = () => readdirSync(TMP).filter(f => f.startsWith("ram-files-e2e.") || f.startsWith("ram-jump."));
const before = new Set(leftovers());

// ---- Herdr's calls: exec for real, the rest recorded --------------------------------
// Herdr puts the call's name before every host error's own words ("`herdr.exec`:
// cannot run git: ..."; its v0.1.21 crates/herdr-shell/src/engine/quickjs/
// host_modules.rs): these stand-ins' failures say it so.
const hostError = (fn, e) => new Error(`\`herdr.${fn}\`: ${e?.message ?? e}`);
let inflight = 0;
const host = globalThis.__files = {
  props: {}, shared: new Map(), calls: [], overlays: [], notes: [], spaces: [], inputs: [], clipboard: null, execs: [],
  exec(command, args = [], opts = {}) {
    host.execs.push({ command, args, opts });
    // Files' Mac clipboard (CLIP_FILES) on the clipboard itself (its board
    // argument ""): never for real, so a test never takes what you copied.
    // A board with a name (the tests' own) runs for real.
    if (command === "osascript" && args[4] === "") return Promise.resolve({ code: 0, stdout: "ok\n", stderr: "" });
    // RAM_TRASH points the scripts' Trash inside this test's own folder, and
    // zoxide's list is in there too (_ZO_DATA_DIR, set with the folder): a
    // program that would run without it, with your own list, stops here.
    const env = { ...process.env, ...(host.trash ? { RAM_TRASH: host.trash } : {}) };
    if (!env._ZO_DATA_DIR?.startsWith(`${TMP}/ram-files-e2e.`)) throw new Error(`${command} would run with your own zoxide list`);
    inflight++;
    let done = false;
    const over = () => { if (!done) { done = true; inflight--; } };
    return new Promise((resolve, reject) => {
      const p = spawn(command, args, { cwd: opts.cwd || process.env.HOME, env, stdio: ["ignore", "pipe", "pipe"] });
      const out = [], err = [];
      p.stdout.on("data", d => out.push(d));
      p.stderr.on("data", d => err.push(d));
      p.on("error", e => { over(); reject(hostError("exec", `cannot run ${command}: ${e.message}`)); });
      p.on("close", code => { over(); resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8") }); });
    });
  },
};
const themeFile = JSON.parse(readFileSync(`${HOME}/themes/ram.json`, "utf8"));
host.colors = { background: themeFile.background, foreground: themeFile.foreground, ...themeFile.colors,
  ...Object.fromEntries(themeFile.ansi.map((c, i) => [`ansi${i}`, c])) };
const stub = url(`
  const host = globalThis.__files;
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
  export const InputState = { new: (opts = {}) => {
    const s = { opts, handlers: {}, on(ev, fn) { s.handlers[ev] = fn; return true; }, value: () => s.v ?? opts.value ?? "",
      set_value(v) { s.v = v; }, set_selected_range(r) { s.range = r; }, focus() {}, blur() {}, release() { s.released = true; return true; } };
    host.inputs.push(s); return s; } };
  export const Input = { new: () => node("input") }, Editor = { new: () => node("editor") };
  export const EditorState = { new: opts => ({ opts, release: () => true }) };
  export const exec = (c, a, o) => host.exec(c, a, o), readTextFile = async () => null, writeTextFile = async () => null;
  export const watchFolder = () => Object.assign(new Promise(() => {}), { cancel() {} });
  export const props = () => host.props, theme = () => host.colors, settings = () => ({ zoom: 1, font_family: "JetBrains Mono" });
  export const shared = k => host.shared.get(k), setShared = (k, v) => { host.shared.set(k, v); return null; };
  export const run = (name, args) => { host.calls.push({ name, args }); return null; };
  export const closeOverlay = () => null, openOverlay = spec => { host.overlays.push(spec); return "o1"; }, notify = n => { host.notes.push(n); return "n1"; };
  export const home = () => process.env.HOME, keys = () => [], panes = () => [], focused = () => null, spaces = () => host.spaces;
  export const terminals = () => [], agents = () => [];
  export const window = () => ({ active: true, platform: host.platform, buttons: false });
`);
host.platform = process.platform === "darwin" ? "macos" : "linux";
const swap = s => s.replaceAll('"gpui-kit"', JSON.stringify(stub)).replaceAll('"gpui-base"', JSON.stringify(stub)).replaceAll('"herdr"', JSON.stringify(stub));
// Each of RAM's own modules, loaded once, with its imports swapped the same way.
const loaded = new Map();
function load(name) {
  if (loaded.has(name)) return loaded.get(name);
  let src = swap(readFileSync(`${HOME}/mods/ram/${name}`, "utf8"));
  for (const [, rel] of [...src.matchAll(/from "\.\/([a-z]+\.js)"/g)]) src = src.replaceAll(`"./${rel}"`, JSON.stringify(load(rel)));
  const u = url(src);
  loaded.set(name, u);
  return u;
}
const O = await import(load("fileops.js"));
const F = await import(load("files.js"));
const UI = await import(load("ui.js"));
// The tests' cx: a task's (good across awaits). A task that throws or
// rejects fails the run (host.errors, checked after each step), as it would
// be lost silently in the app.
host.errors = [];
const report = e => host.errors.push(e);
const cx = { notify() {}, spawn: fn => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } return { cancel() {} }; },
  stop_propagation() {}, write_to_clipboard(t) { host.clipboard = t; }, sleep: ms => new Promise(r => setTimeout(r, ms ?? 0)),
  timer: { after: (ms, fn) => setTimeout(() => { try { const p = fn(cx); if (p?.then) p.catch(report); } catch (e) { report(e); } }, 0), every: () => {} },
  focus_handle: () => ({ focus() {}, is_focused: () => false }) };
const settle = async () => { let quiet = 0; for (let i = 0; i < 3000 && quiet < 5; i++) { await sleep(2); quiet = inflight ? 0 : quiet + 1; } };
let checks = 0;
const ok = (what, fn) => fn().then(() => {
  if (host.errors.length) throw new Error(`a task failed in "${what}": ${host.errors.splice(0).map(e => e?.stack ?? e).join("\n---\n")}`);
  console.log(`ok ${++checks} - ${what}`);
});

// ---- A folder of every kind of entry -------------------------------------------------
const root = mkdtempSync(join(TMP, "ram-files-e2e."));
// The Trash the scripts use here (RAM_TRASH), inside this folder: the real one
// is never touched.
const TRASH = join(root, ".trash");
host.trash = TRASH;
// What the programs keep, in here too: zoxide's list (Files' go() runs its
// real `zoxide add` for every folder shown), and no fzf options of yours (a
// --history there would be written to).
const ZOXIDE = join(root, ".zoxide");
process.env._ZO_DATA_DIR = ZOXIDE;
delete process.env.FZF_DEFAULT_OPTS; delete process.env.FZF_DEFAULT_OPTS_FILE;
// The shell RAM asks for the editor (ui.js EDITOR_ASK: $SHELL -l, then
// EDITOR_ASK_AS: -l -i or -i): a stand-in that reads no file of yours (a
// plain sh after its flags) and, as an rc file does (the owner's EDITOR is
// set in ~/.zshrc only), sets the editor only when interactive
// (EDITOR=$RC_EDITOR, true here), unless a check takes it away.
const LOGIN = join(root, ".login-shell");
writeFileSync(LOGIN, '#!/bin/sh\ni=\nwhile :; do case "$1" in -l) shift;; -i) i=1; shift;; *) break;; esac; done\n'
  + '[ -n "$i" ] && [ -n "$RC_EDITOR" ] && EDITOR=$RC_EDITOR && export EDITOR\nexec /bin/sh "$@"\n', { mode: 0o755 });
process.env.SHELL = LOGIN; process.env.RC_EDITOR = "true"; delete process.env.EDITOR; delete process.env.VISUAL;
const at = (...p) => join(root, ...p);
writeFileSync(at("plain.txt"), "hello\n");
writeFileSync(at("with space.md"), "# hi\n");
writeFileSync(at("it's.txt"), "quote\n");
writeFileSync(at("-dash"), "dash\n");
writeFileSync(at(".hidden"), "");
writeFileSync(at("new\nline"), "nl\n");
writeFileSync(at("data.json"), "{\"a\": 1}\n");
writeFileSync(at("run.sh"), "#!/bin/sh\necho hi\n");
writeFileSync(at("pic.png"), Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3e2a9e30000000049454e44ae426082", "hex"));
mkdirSync(at("sub")); writeFileSync(at("sub", "inner.txt"), "inner\n");
mkdirSync(at("locked"));
symlinkSync("sub", at("link-to-sub"));
symlinkSync("plain.txt", at("link-to-file"));
symlinkSync("nothing-here", at("dangling"));
utimesSync(at("plain.txt"), 1700000000, 1700000000);
chmodSync(at("locked"), 0o000);
const LIST = dir => host.exec("sh", ["-c", O.LIST, "sh", dir]);
// What the file system says, as parseList should: name, folder (through a link), link, size, mtime (s).
const truth = dir => readdirSync(dir).map(name => {
  const l = lstatSync(join(dir, name));
  let isDir = false;
  try { isDir = statSync(join(dir, name)).isDirectory(); } catch (_) { isDir = false; }
  return { name, dir: isDir, link: l.isSymbolicLink(), size: l.size, mtime: Math.floor(l.mtimeMs / 1000) };
}).sort((a, b) => a.name < b.name ? -1 : 1);
const seen = (out, dir) => O.parseList(out).map(e => ({ ...e, mtime: Math.floor(e.mtime / 1000) })).sort((a, b) => a.name < b.name ? -1 : 1);

try {
  await ok("LIST on a real folder says what the file system says: folders through links, sizes, times, odd names", async () => {
    const r = await LIST(root);
    assert.equal(r.code, 0, r.stderr);
    assert(r.stdout.startsWith(process.platform === "darwin" ? "bsd\n" : "gnu\0"), "BSD's stat on a Mac, GNU's find elsewhere");
    assert.deepEqual(seen(r.stdout, root), truth(root));
    const e = Object.fromEntries(O.parseList(r.stdout).map(x => [x.name, x]));
    assert.deepEqual([e["link-to-sub"].dir, e["link-to-file"].dir, e.dangling.dir, e["new\nline"].size, e["plain.txt"].mtime],
      [true, false, false, 3, 1700000000000]);
  });
  await ok("LIST through a link to a folder, at the top, and an empty folder", async () => {
    assert.deepEqual(seen((await LIST(at("link-to-sub"))).stdout, at("link-to-sub")), truth(at("sub")));
    assert(O.parseList((await LIST("/")).stdout).some(x => x.name === "tmp" || x.name === "usr"), "/ lists its folders by name");
    mkdirSync(at("empty"));
    assert.deepEqual(O.parseList((await LIST(at("empty"))).stdout), []);
  });
  await ok("LIST says why it can't: no such folder, not a folder, permission denied", async () => {
    const said = async p => { const r = await LIST(p); return [r.code, r.stderr.trim()]; };
    assert.deepEqual(await said(at("nope")), [3, "No such folder"]);
    assert.deepEqual(await said(at("plain.txt")), [3, "Not a folder"]);
    if (process.getuid?.() !== 0) assert.deepEqual(await said(at("locked")), [3, "Permission denied"]);
  });
  await ok("file --mime-type: text files are text (empty, JSON, a script too); a picture isn't", async () => {
    const names = ["plain.txt", ".hidden", "data.json", "run.sh", "with space.md", "pic.png"];
    const r = await host.exec("file", ["-L", "-b", "--mime-type", "--", ...names.map(n => at(n))]);
    assert.deepEqual(r.stdout.trim().split("\n").map(O.isText), [true, true, true, true, true, false], r.stdout);
  });

  // ---- The actions, for real ---------------------------------------------------------
  const view = { size: { width: 340, height: 800 }, machines: [], kbOn: () => false, kbTake() {}, drag: null, spaceFolder: () => "" };
  const files = new F.Files(view, { level: () => "meta" });
  files.key0 = "meta"; files.shown = true;
  const show = async dir => { files.go(dir, cx); await settle(); };
  const mark = (...names) => { files.marks = new Set(names); };
  const names = dir => readdirSync(dir).sort();
  const ranOk = () => assert.equal(files.ran?.err, null, `${files.ran?.cmd}: ${files.ran?.err}`);
  // The line Files asks for (a name, a path), typed and submitted.
  const type = text => { const s = host.inputs.at(-1); s.set_value(text); s.handlers.submit({}, cx); };
  // What's in the Trash this test uses (RAM_TRASH keeps it inside the folder),
  // and what has arrived there since the last look (it fills up as we go).
  const inTrash = () => (existsSync(`${TRASH}/files`) ? readdirSync(`${TRASH}/files`) : []).sort();
  let seenTrash = [];
  const newInTrash = () => { const now = inTrash(), was = new Set(seenTrash); seenTrash = now; return now.filter(n => !was.has(n)); };
  // Every undo, newest first, as u does; it stops if one can't be done (the
  // step goes back on the list, so a loop would never end).
  const undoAll = async () => {
    for (let n = files.undos.length; n > 0; n--) {
      const was = files.undos.length;
      files.undo(cx);
      await settle();
      if (files.undos.length >= was) { assert.fail(`undo stuck: ${files.ran?.err}`); }
    }
  };
  await ok("the folder shown: listed, hidden files left out, folders first", async () => {
    await show(root);
    assert.deepEqual(files.list().map(e => e.name).slice(0, 5), ["empty", "link-to-sub", "locked", "sub", "-dash"]);
    assert(!files.list().some(e => e.name === ".hidden"));
  });
  await ok("programs keep what they keep in this test's folder: zoxide's list (_ZO_DATA_DIR), where Files' go() adds every folder shown, never yours", async () => {
    const r = await host.exec("sh", ["-c", 'printf "%s" "$_ZO_DATA_DIR"']);
    assert.equal(r.stdout, ZOXIDE, "the environment programs get here: zoxide's list in this test's own folder");
    assert(ZOXIDE.startsWith(`${root}/`), "(inside it)");
    if ((await host.exec("sh", ["-c", "command -v zoxide"])).code !== 0) return;
    await show(at("sub"));
    const q = await host.exec("zoxide", ["query", "--list"]);
    assert(existsSync(ZOXIDE) && q.stdout.split("\n").includes(at("sub")), `Files' zoxide add went to this test's own list (${q.stdout.trim()})`);
  });
  await ok("Enter on a link to a text file: $EDITOR on it (file looks through the link)", async () => {
    host.platform = "linux";  // (anything else would go to xdg-open: none here, so nothing opens)
    host.calls = [];
    await files.openFiles([at("link-to-file")], null, cx); await settle();
    assert.deepEqual(host.calls.map(c => [c.name, c.args?.argv?.at(-1)]), [["space.new", at("link-to-file")]]);
    host.platform = process.platform === "darwin" ? "macos" : "linux";
  });
  await ok("Enter on a text file with neither $VISUAL nor $EDITOR (the machine's shell asked for real, as a tab's starts too): no tab, \"no $EDITOR found\" said; $VISUAL alone is enough", async () => {
    host.platform = "linux";
    try {
      assert(UI.editorsFound.get("") === "true", "(the editor only the interactive shell sets was found, and kept)");
      delete process.env.RC_EDITOR; UI.editorsFound.clear();
      host.calls = [];
      await files.openFiles([at("plain.txt")], null, cx); await settle();
      assert.deepEqual([host.calls, files.ran?.err], [[], "no $EDITOR found"], "no editor: no tab, said where a failed command is");
      process.env.VISUAL = "true";
      await files.openFiles([at("plain.txt")], null, cx); await settle();
      assert.deepEqual(host.calls.map(c => c.name), ["space.new"], "$VISUAL set: the tab");
    } finally {
      delete process.env.VISUAL; process.env.RC_EDITOR = "true"; UI.editorsFound.clear();
      host.platform = process.platform === "darwin" ? "macos" : "linux";
    }
  });
  // Every action for real, with the Trash kept inside this folder (RAM_TRASH),
  // so nothing touches the real one. "b" is somewhere to paste into.
  mkdirSync(at("b"));
  await ok("a: a name typed makes it (a / makes a folder, with the folders on its way); never over something there", async () => {
    await show(root);
    files.create(cx);
    type("made.txt"); await settle();
    ranOk();
    assert.equal(readFileSync(at("made.txt"), "utf8"), "");
    files.create(cx); type("a/b/deep/"); await settle();
    assert(statSync(at("a/b/deep")).isDirectory(), "the folders on its way too");
    assert.deepEqual(files.undos.at(-1).made, [at("a")], "undo knows the first new part");
    files.create(cx); type("made.txt"); await settle();
    assert.match(String(files.ran.err), /there already/, "a name that's taken: it stops");
    assert.equal(readFileSync(at("made.txt"), "utf8"), "", "and the file is untouched");
  });
  await ok("r: mv, never over a name that's taken; with force, the old one goes to the Trash", async () => {
    await show(root);
    files.startRename(cx, "made.txt"); type("kept.txt"); await settle();
    ranOk();
    assert(existsSync(at("kept.txt")) && !existsSync(at("made.txt")));
    writeFileSync(at("other.txt"), "other\n");
    await show(root);
    files.startRename(cx, "other.txt"); type("kept.txt"); await settle();
    assert.match(String(files.ran.err), /there already/);
    assert.deepEqual([readFileSync(at("kept.txt"), "utf8"), readFileSync(at("other.txt"), "utf8")], ["", "other\n"], "both still there");
    files.doRename("other.txt", "kept.txt", true, cx); await settle();
    ranOk();
    assert.equal(readFileSync(at("kept.txt"), "utf8"), "other\n", "with force it replaces it");
    assert.deepEqual(newInTrash(), ["kept.txt"], "and the old one is in the Trash");
    files.undo(cx); await settle();
    assert.deepEqual([readFileSync(at("kept.txt"), "utf8"), readFileSync(at("other.txt"), "utf8"), newInTrash()], ["", "other\n", []],
      "u puts both back: the replaced file comes out of the Trash");
    await undoAll();
    assert(!existsSync(at("kept.txt")) && !existsSync(at("a")), "and every undo before it: the new file and folder go too");
  });
  await ok("y then p: cp -R; a taken name gets _1 (yazi's), and a copy in its own folder too", async () => {
    await show(root);
    mark("plain.txt", "sub");
    files.yank("copy", cx);
    // On a Mac the files go on the clipboard too: here only asked for (the
    // stand-in above never runs it on the clipboard itself), with their paths.
    if (host.platform === "macos") {
      const asked = host.execs.filter(x => x.command === "osascript").at(-1);
      assert.deepEqual(asked?.args.slice(4), ["", host.clipboard, at("sub"), at("plain.txt")],
        "the clipboard itself, the words, the files (in the list's order: folders first)");
    }
    await show(at("b"));
    files.paste(false, cx); await settle();
    ranOk();
    assert.deepEqual(names(at("b")), ["plain.txt", "sub"], "they land");
    files.paste(false, cx); await settle();
    assert.deepEqual(names(at("b")), ["plain.txt", "plain_1.txt", "sub", "sub_1"], "again: _1, nothing overwritten");
    assert.equal(readFileSync(at("b/sub_1/inner.txt"), "utf8"), "inner\n", "a folder's whole tree");
    writeFileSync(at("b/plain_1.txt"), "first copy\n");
    files.paste(false, cx); await settle();
    assert.deepEqual(names(at("b")), ["plain.txt", "plain_1.txt", "plain_2.txt", "sub", "sub_1", "sub_2"], "and again: _2");
    assert.equal(readFileSync(at("b/plain_1.txt"), "utf8"), "first copy\n", "the _1 untouched");
    await show(root);
    files.paste(false, cx); await settle();
    assert(existsSync(at("plain_1.txt")), "in its own folder: a copy beside it");
    await undoAll();
    assert(!existsSync(at("plain_1.txt")) && !existsSync(at("b/plain_1.txt")) && !existsSync(at("b/plain.txt")),
      "u takes every copy away (to the Trash, so they can still be fetched back)");
    assert(newInTrash().length > 0, "which is where they went");
  });
  await ok("P: paste over what's there, and the old one goes to the Trash", async () => {
    await show(root);
    writeFileSync(at("b/plain.txt"), "older\n");
    mark("plain.txt");
    files.yank("copy", cx);
    await show(at("b"));
    files.doPaste(true, cx); await settle();
    ranOk();
    assert.equal(readFileSync(at("b/plain.txt"), "utf8"), "hello\n", "replaced");
    assert.deepEqual(newInTrash().map(n => n.replace(/_\d+$/, "")), ["plain.txt"],
      "the old one is in the Trash (a name taken there gets _1 too)");
    await undoAll();
    assert.equal(readFileSync(at("b/plain.txt"), "utf8"), "older\n", "u brings it back");
  });
  await ok("x then p: mv, once; a folder never goes inside itself", async () => {
    await show(root);
    mark("it's.txt", "with space.md");
    files.yank("cut", cx);
    await show(at("sub"));
    files.paste(false, cx); await settle();
    ranOk();
    assert.deepEqual([existsSync(at("it's.txt")), names(at("sub")).includes("it's.txt"), files.clip], [false, true, null]);
    await show(root);
    files.moveInto(["sub"], at("sub/inner"), cx); await settle();
    assert.match(String(files.ran.err), /cannot go inside itself/);
    assert(existsSync(at("sub/it's.txt")), "and nothing moved");
    await undoAll();
    assert(existsSync(at("it's.txt")), "u moves them back");
  });
  await ok("a drag onto a folder: mv into it, a taken name _1", async () => {
    await show(root);
    writeFileSync(at("b/-dash"), "theirs\n");
    writeFileSync(at("dragged.txt"), "drag\n");
    await show(root);
    files.moveInto(["-dash", "dragged.txt"], at("b"), cx); await settle();
    ranOk();
    assert.deepEqual([existsSync(at("-dash")), names(at("b")).includes("-dash_1"), readFileSync(at("b/-dash"), "utf8"),
      readFileSync(at("b/dragged.txt"), "utf8")], [false, true, "theirs\n", "drag\n"],
    "a name starting with - is a name, and theirs is untouched");
    await undoAll();
    assert(existsSync(at("-dash")), "u moves it back");
  });
  await ok("- and _: a link here, by its whole path or a relative one", async () => {
    await show(at("sub"));
    mark("inner.txt");
    files.yank("copy", cx);
    await show(at("b"));
    files.link(false, cx); await settle();
    ranOk();
    assert.equal(readlinkSync(at("b/inner.txt")), at("sub/inner.txt"));
    files.link(true, cx); await settle();
    assert.equal(readlinkSync(at("b/inner_1.txt")), "../sub/inner.txt", "a relative one");
    assert.equal(readFileSync(at("b/inner_1.txt"), "utf8"), "inner\n", "which points at the file");
    await undoAll();
    assert(!existsSync(at("b/inner.txt")) && !existsSync(at("b/inner_1.txt")));
  });
  await ok("NAMES: where a copy from another machine lands, as PUT names it; with force, the old one goes to the Trash", async () => {
    mkdirSync(at("n")); writeFileSync(at("n/x.txt"), "x\n"); mkdirSync(at("n/d")); mkdirSync(at("n/v1.2"));
    seenTrash = inTrash();
    const r = await host.exec("sh", ["-c", O.NAMES, "sh", "0", at("n"), "f", "x.txt", "d", "d", "d", "v1.2", "f", "new.txt"]);
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(O.lines(r.stdout), [["to", at("n/x_1.txt")], ["to", at("n/d_1")], ["to", at("n/v1.2_1")], ["to", at("n/new.txt")]]);
    const f = await host.exec("sh", ["-c", O.NAMES, "sh", "1", at("n"), "f", "x.txt"]);
    assert.deepEqual(O.lines(f.stdout).map(l => l.slice(0, 2)), [["old", at("n/x.txt")], ["to", at("n/x.txt")]]);
    assert.deepEqual([existsSync(at("n/x.txt")), newInTrash()], [false, ["x.txt"]], "the old one is in the Trash");
  });
  await ok("d: the Trash (never rm), and u puts it back, with its info", async () => {
    await show(root);
    mark("plain.txt", "sub");
    files.doRemove(false, ["plain.txt", "sub", "with space.md"], cx); await settle();
    ranOk();
    const arrived = newInTrash().map(n => n.replace(/_\d+$/, ""));
    assert.deepEqual([existsSync(at("plain.txt")), existsSync(at("sub")), existsSync(at("with space.md"))], [false, false, false]);
    assert(arrived.includes("plain.txt") && arrived.includes("sub") && arrived.includes("with space.md"), arrived.join(" "));
    const info = readdirSync(`${TRASH}/info`).sort();
    assert(info.some(n => n.startsWith("plain.txt")) && info.some(n => n.startsWith("sub")), "the standard folder's info files");
    const said = info.map(n => readFileSync(`${TRASH}/info/${n}`, "utf8"));
    assert(said.some(s => s.includes(`Path=${at("plain.txt")}\n`)), "which say where it was");
    assert(said.some(s => s.includes(`Path=${root}/with%20space.md\n`)), "a space as %20, as the standard writes it");
    await undoAll();
    assert.deepEqual([readFileSync(at("plain.txt"), "utf8"), existsSync(at("sub/inner.txt")), existsSync(at("with space.md")), newInTrash()],
      ["hello\n", true, true, []], "u puts them back");
    assert(!readdirSync(`${TRASH}/info`).some(n => readFileSync(`${TRASH}/info/${n}`, "utf8").includes(`Path=${at("plain.txt")}`)),
      "and tidies its info away");
  });
  await ok("a name taken in the Trash gets _1 there too; D is a real rm", async () => {
    await show(root);
    writeFileSync(at("twice.txt"), "one\n");
    files.doRemove(false, ["twice.txt"], cx); await settle();
    writeFileSync(at("twice.txt"), "two\n");
    files.doRemove(false, ["twice.txt"], cx); await settle();
    assert.deepEqual(newInTrash(), ["twice.txt", "twice.txt_1"], "both are kept");
    const miss = await host.exec("sh", ["-c", O.TRASH, "sh", at("nope.txt")]);
    assert.notEqual(miss.code, 0, "nothing there: it fails");
    assert(!readdirSync(`${TRASH}/info`).some(n => n.startsWith("nope.txt")), "and leaves no info file behind");
    writeFileSync(`${TRASH}/info/stale.txt.trashinfo`, "[Trash Info]\n"); writeFileSync(at("stale.txt"), "s\n");
    const stale = await host.exec("sh", ["-c", O.TRASH, "sh", at("stale.txt")]);
    assert.deepEqual(O.lines(stale.stdout), [[at("stale.txt"), `${TRASH}/files/stale.txt_1`]], "a name with an info file there is taken too");
    files.undos = [];
    writeFileSync(at("gone.txt"), "x\n");
    files.doRemove(true, ["gone.txt"], cx); await settle();
    ranOk();
    assert.deepEqual([existsSync(at("gone.txt")), inTrash().includes("gone.txt"), files.undos.length], [false, false, 0],
      "D deletes it, and it can't be undone");
    seenTrash = inTrash();
  });
  await ok("u stops instead of overwriting something that's in the way", async () => {
    await show(root);
    writeFileSync(at("busy.txt"), "mine\n");
    files.doRemove(false, ["busy.txt"], cx); await settle();
    writeFileSync(at("busy.txt"), "newer\n");
    files.undo(cx); await settle();
    assert.match(String(files.ran.err), /in the way/);
    assert.deepEqual([readFileSync(at("busy.txt"), "utf8"), inTrash().includes("busy.txt")], ["newer\n", true],
      "the newer file stays, and the old one waits in the Trash");
  });
  await ok("on a Mac: macOS' own trash command (a stand-in here, never the real one), else ~/.Trash; u takes it back out", async () => {
    if (process.platform !== "darwin") return;
    // HOME is a folder in here and RAM_TRASH unset, so the script goes the
    // Mac's way; /usr/bin/trash becomes a stand-in that says where it moved
    // each file, as the real one does with -v.
    const home = at("home"), fake = at("fake-trash"), env = { ...process.env, HOME: home };
    delete env.RAM_TRASH;
    mkdirSync(join(home, ".Trash"), { recursive: true });
    writeFileSync(fake, ["#!/bin/sh", '[ "$1 $2" = "-v -s" ] || exit 2; shift 2',
      'for p; do mv -- "$p" "$HOME/.Trash/${p##*/}" || exit 1; printf \'%s\\n\' "$p" >> "$HOME/asked";',
      '  printf \'# Moved "%s" to "%s"\\n\' "$p" "$HOME/.Trash/${p##*/}"; done', ""].join("\n"));
    chmodSync(fake, 0o755);
    const sh = (script, args) => new Promise(resolve => {
      const p = spawn("sh", ["-c", script, "sh", ...args], { env, stdio: ["ignore", "pipe", "pipe"] }), out = [], err = [];
      p.stdout.on("data", d => out.push(d)); p.stderr.on("data", d => err.push(d));
      p.on("close", code => resolve({ code, stdout: Buffer.concat(out).toString(), stderr: Buffer.concat(err).toString() }));
    });
    writeFileSync(at("mac file.txt"), "mac\n");
    const r = await sh(O.TRASH.replaceAll("/usr/bin/trash", fake), [at("mac file.txt")]);
    assert.deepEqual([r.code, r.stdout, r.stderr], [0, `${at("mac file.txt")}\t${home}/.Trash/mac file.txt\n`, ""], "where it says it went");
    assert.equal(readFileSync(join(home, "asked"), "utf8"), `${at("mac file.txt")}\n`, "macOS' command did it (not the script itself)");
    const b = await sh(O.BACK, [`${home}/.Trash/mac file.txt`, at("mac file.txt")]);
    assert.deepEqual([b.code, readFileSync(at("mac file.txt"), "utf8")], [0, "mac\n"], "and back");
    assert.notEqual((await sh(O.TRASH.replaceAll("/usr/bin/trash", fake), [at("nope.txt")])).code, 0, "when it fails, so does the Trash");
    // An older macOS (no trash command): ~/.Trash itself, _1 when taken, no info files.
    writeFileSync(join(home, ".Trash", "mac file.txt"), "older\n");
    const o = await sh(O.TRASH.replaceAll("/usr/bin/trash", at("no-such-trash")), [at("mac file.txt")]);
    assert.deepEqual([o.code, o.stdout], [0, `${at("mac file.txt")}\t${home}/.Trash/mac file.txt_1\n`]);
    assert.deepEqual(readdirSync(join(home, ".Trash")).sort(), ["mac file.txt", "mac file.txt_1"]);
  });
  await ok("z: everything under the folder (fd: hidden files too, never .git), ranked by fzf in the list's own order; its file goes with it", async () => {
    const jd = at("jump");
    mkdirSync(join(jd, ".git"), { recursive: true }); writeFileSync(join(jd, ".git", "HEAD"), "ref\n");
    mkdirSync(join(jd, "deep", "er"), { recursive: true });
    for (const f of [".secret", "deep/er/far.txt", "near.txt"]) writeFileSync(join(jd, f), "");
    const want = [".secret", "deep", "deep/er", "deep/er/far.txt", "near.txt"].map(p => join(jd, p));
    const has = async tool => (await host.exec("sh", ["-c", `command -v ${tool}`])).code === 0;
    // Every list file a window made, removed at the end even if a check fails.
    const made = [], path = process.env.PATH;
    const open = async () => {
      host.props = { role: "file-jump", kind: "fzf", dir: jd, machine: null, overlay: "oJ" };
      const j = new F.FileJump(cx); await settle(); if (j.file) made.push(j.file); return j;
    };
    try {
      let j = await open();
      assert.deepEqual(j.all.map(r => r.replace(/\/$/, "")).sort(), want, j.note ?? "");
      if (await has("fd")) assert(j.all.includes(`${join(jd, "deep")}/`), "fd marks a folder with a /");
      assert.deepEqual(readFileSync(j.file, "utf8").split("\n").filter(Boolean), j.all, "its file has the same lines, for fzf");
      if (await has("fzf")) {
        // fzf ranks against the list's file, keeping its order (--no-sort:
        // zoxide's most used first), not by how well each line matches.
        const listFile = j.file, ours = at("order.txt");
        writeFileSync(ours, "/x/q-long/q/z-path/z.txt\n/qqzz\n/nothing\n");
        j.file = ours;
        j.input.set_value("qqzz"); await j.filter(cx);
        assert.deepEqual(j.rows, ["/x/q-long/q/z-path/z.txt", "/qqzz"]);
        j.file = listFile;
      }
      const f1 = j.file;
      j.close(); await settle();
      assert(!existsSync(f1), "closed: its file goes");
      // Without fd and fzf (another machine): find, and the window's own filter.
      process.env.PATH = "/usr/bin:/bin";
      const fd = await has("fd"), fzf = await has("fzf");
      j = await open();
      assert.deepEqual(j.all.map(r => r.replace(/\/$/, "")).sort(), want, j.note ?? "");
      j.input.set_value("near"); await j.filter(cx);
      if (!fzf) assert.deepEqual(j.rows, [join(jd, "near.txt")], "the lines that contain it");
      if (!fd) assert(!j.all.some(r => r.endsWith("/")), "(find's)");
      const f2 = j.file; j.close(); await settle();
      assert(!existsSync(f2));
    } finally { process.env.PATH = path; host.props = {}; for (const f of made) rmSync(f, { force: true }); }
  });
  // The Mac's clipboard script (CLIP_FILES) for real, on a board of this
  // test's own (never the clipboard itself): what Finder, Slack and Herdr's
  // terminal read back is the files, and a text field gets their words.
  await ok("on a Mac: the clipboard script puts the files and their words on a board (the test's own, never yours)", async () => {
    if (process.platform !== "darwin") return;
    mkdirSync(at("clip dir"), { recursive: true });
    const board = `ram-files-e2e-${process.pid}`, files = [at("with space.md"), at("clip dir")];
    const text = files.map(O.q).join(" ");
    const w = await host.exec("osascript", ["-l", "JavaScript", "-e", O.CLIP_FILES, board, text, ...files]);
    assert.equal(w.code, 0, w.stderr);
    const READ = ['ObjC.import("AppKit");', "function run(argv) {", "  const pb = $.NSPasteboard.pasteboardWithName(argv[0]);",
      "  const urls = pb.readObjectsForClassesOptions($([$.NSURL]), $({}));", "  const files = [];",
      "  for (let i = 0; i < urls.count; i++) files.push(ObjC.unwrap(urls.objectAtIndex(i).path));",
      "  const types = ObjC.deepUnwrap(pb.types), items = pb.pasteboardItems;",
      "  const first = Number(items.count) ? ObjC.deepUnwrap(items.objectAtIndex(0).types) : [];",
      "  const out = JSON.stringify({ files, text: ObjC.unwrap(pb.stringForType($.NSPasteboardTypeString)), filenames: types.includes(\"NSFilenamesPboardType\"),",
      "    items: Number(items.count), first: [\"public.file-url\", \"public.utf8-plain-text\"].filter(t => first.includes(t)) });",
      "  pb.releaseGlobally;", "  return out;", "}"].join("\n");
    const r = await host.exec("osascript", ["-l", "JavaScript", "-e", READ, board]);
    assert.equal(r.code, 0, r.stderr);
    // Laid out as Finder lays out a copy (what Slack attaches from): one item
    // per file, the words on the first, not an item of their own.
    assert.deepEqual(JSON.parse(r.stdout), { files, text, filenames: true, items: 2, first: ["public.file-url", "public.utf8-plain-text"] },
      "the files (as Finder's copy: Herdr's terminal reads NSFilenamesPboardType as files) and the words, quoted where they must be");
    // macOS refusing the files (here a path it can't make a file address of:
    // the empty one) after the board was cleared: the words still go on, as
    // when osascript can't run at all, so ⌘V never pastes nothing.
    const board2 = `${board}-b`;
    const f = await host.exec("osascript", ["-l", "JavaScript", "-e", O.CLIP_FILES, board2, "the words", ""]);
    assert.notEqual(f.code, 0, "it says it failed");
    const r2 = await host.exec("osascript", ["-l", "JavaScript", "-e", READ, board2]);
    assert.equal(r2.code, 0, r2.stderr);
    assert.deepEqual(JSON.parse(r2.stdout), { files: [], text: "the words", filenames: false, items: 1, first: ["public.utf8-plain-text"] },
      "the board holds the words, and no files");
    rmSync(at("clip dir"), { recursive: true });
  });
  await ok("; runs a command in the folder shown", async () => {
    await show(root);
    files.runShell("printf hi > ran.txt", false, cx); await settle();
    ranOk();
    assert.equal(readFileSync(at("ran.txt"), "utf8"), "hi");
  });
  await ok("a folder that goes away while shown: said, not crashed", async () => {
    mkdirSync(at("brief"));
    await show(at("brief"));
    rmSync(at("brief"), { recursive: true });
    files.load(cx); await settle();
    assert.deepEqual([files.error, files.list()], ["No such folder", []]);
  });
  await ok("BYTES measures exact bytes for folders with spaces and ignores missing paths", async () => {
    const dir = at("Srivatsa + Tamilselvi Wedding HD");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "clip 01 + HD.mp4"), Buffer.alloc(4096, 0x41));
    writeFileSync(join(dir, "clip 02.mp4"), Buffer.alloc(2048, 0x42));
    const r = await host.exec("sh", ["-c", O.BYTES, "sh", join(dir, "clip 01 + HD.mp4"), join(dir, "clip 02.mp4"), join(dir, "does-not-exist.mp4")]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(Number(r.stdout.trim()), 6144);
    const rd = await host.exec("sh", ["-c", O.BYTES, "sh", dir]);
    assert.equal(rd.code, 0, rd.stderr);
    assert(Number(rd.stdout.trim()) >= 6144, `dir bytes=${rd.stdout.trim()}`);
  });
  await ok("multi-job progress bar renders active jobs, +N badge, and survives concurrent finish", async () => {
    await show(root);
    const findId = (n, id) => {
      if (!n || typeof n !== "object") return null;
      if (n.ops?.some(op => op[0] === "id" && op[1] === id)) return n;
      for (const k of n.kids ?? []) { const f = findId(k, id); if (f) return f; }
      return null;
    };
    const textsOf = n => {
      if (typeof n === "string") return [n];
      if (!n || typeof n !== "object") return [];
      return (n.kids ?? []).flatMap(textsOf);
    };
    // Idle: no progress bar
    assert.equal(findId(files.render(340, 500, cx), "files-progress"), null);
    // Start a slow job #1 (0.9s) and a quick job #2 concurrently
    host.notes = [];
    const p1 = files.runCmd("cp -R big .", ["sh", "-c", "sleep 0.9"], {
      what: "Copying 1 item", reload: false, notifyDone: true, doneTitle: "Copy", dest: root,
    }, cx);
    const p2 = files.runCmd("mv a b", ["sh", "-c", "sleep 0.05"], {
      what: "Moving 1 item", reload: false, notifyDone: true, doneTitle: "Move", dest: root,
    }, cx);
    assert.equal(files.jobs.length, 2, "both concurrent jobs tracked");
    files.jobs[0].totalBytes = 10 * 1024 * 1024;
    files.jobs[0].doneBytes = 4 * 1024 * 1024;
    files.jobs[0].pct = 40;
    files.jobs[0].bps = 2 * 1024 * 1024;
    const tree2 = files.render(340, 500, cx);
    const prog2 = findId(tree2, "files-progress");
    assert(prog2, "files-progress rendered while jobs active");
    assert(findId(prog2, "files-progress-fill"), "progress bar fill rendered");
    const txt2 = textsOf(prog2).join(" ");
    assert(txt2.includes("+1") && txt2.includes("40%"), `expected +1 and 40% in ${txt2}`);
    await p2;
    assert.equal(files.jobs.length, 1, "finishing job #2 must NOT clear running job #1");
    assert.equal(files.job, files.jobs[0], "primary job stays job #1");
    assert.equal(host.notes.length, 0, "quick 50ms move must not spam completion toast");
    await p1;
    assert.deepEqual([files.jobs.length, files.job], [0, null], "all jobs cleared when finished");
    assert.equal(findId(files.render(340, 500, cx), "files-progress"), null, "progress bar hidden when idle");
    assert.equal(host.notes.length, 1, "slow copy fires completion toast");
    assert.equal(host.notes[0].title, "Copy complete");
    assert.equal(host.notes[0].level, "info");
    // Failure notification on a failing transfer
    host.notes = [];
    await files.runCmd("cp -R nope .", ["sh", "-c", "echo 'disk full' >&2; exit 1"], {
      what: "Copying 1 item", reload: false, notifyDone: true, doneTitle: "Copy", dest: root,
    }, cx);
    assert.equal(host.notes.length, 1, "failed transfer fires error toast");
    assert.equal(host.notes[0].title, "Copy failed");
    assert.equal(host.notes[0].level, "error");
    assert(host.notes[0].body.includes("disk full"), host.notes[0].body);
  });
  await ok("live progress probe tracks bytes on a real copy", async () => {
    const srcDir = at("prog-src"), dstDir = at("prog-dst");
    mkdirSync(srcDir, { recursive: true });
    mkdirSync(dstDir, { recursive: true });
    writeFileSync(join(srcDir, "payload.bin"), Buffer.alloc(6 * 1024 * 1024, 0x5a));
    await show(srcDir);
    files.marks = new Set(["payload.bin"]);
    files.yank("copy", cx);
    await show(dstDir);
    host.notes = [];
    files.paste(false, cx);
    await settle();
    ranOk();
    assert.equal(statSync(join(dstDir, "payload.bin")).size, 6 * 1024 * 1024);
    assert.deepEqual([files.jobs.length, files.job], [0, null]);
  });
} finally {
  try { chmodSync(at("locked"), 0o755); } catch (_) { /* gone */ }
  rmSync(root, { recursive: true, force: true });
}
assert.deepEqual(leftovers().filter(f => !before.has(f)), [], "nothing left in $TMPDIR");
console.log(`all ${checks} end-to-end checks passed`);
delete globalThis.__files;
