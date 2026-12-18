// The strict stub of Herdr that RAM's checks run in: verify.mjs, and
// bench-render.mjs and same-picture.mjs, which render the same states with it.
// STUB is the code of the herdr, gpui-kit and gpui-base modules every mod file
// imports (as a data: URL); it reads its HOST from globalThis.__ramFixture once,
// when it first loads. harness(HOST) makes the cx Herdr hands a call, with
// Herdr's rules for it (verify.mjs says which). loader() reads a copy's mod
// files with their imports swapped for a stub.
export const url = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
export const STUB = `
  const host = globalThis.__ramFixture;
  // Herdr puts the call's name (in backquotes, "herdr.exec" and so on, then a
  // colon) before every host error's own words (its v0.1.21 crates/herdr-shell/
  // src/engine/quickjs/host_modules.rs): what these stand-ins throw or reject
  // with says it so, a test's hook too (a hook gives only the words).
  const QUOTE = "\\u0060";
  const named = (fn, e) => new Error(QUOTE + "herdr." + fn + QUOTE + ": " + (e?.message ?? e));
  const hosted = (fn, f) => async (...a) => { try { return await f(...a); } catch (e) { throw named(fn, e); } };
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
  // Every picture drawn (svg, image) is kept in host.assets: the last check
  // finds each one, in RAM's folders or in what Herdr ships.
  const drawn = x => { (host.assets ??= new Set()).add(x); return x; };
  export const div = () => node("div"), svg = x => node("svg").child(drawn(x)), image = x => node("image").child(drawn(x));
  export const h_flex = () => node("h_flex"), v_flex = () => node("v_flex");
  // State made during render: Herdr refuses it ("cannot run during render").
  const made = what => { if (host.phase === "render") throw new Error(what + " cannot run during render (Herdr)"); };
  // A scroll position: the rows a test asked it to reveal (host.scrolls, and
  // the handle's own asked); where it is scrolled to is what a test sets as
  // its y (Herdr's scrolling: offset()), its viewport's and content's
  // heights vh and ch; every one made is in host.scrollHandles.
  const scrollHandle = () => {
    const h = { x: 0, y: 0, vh: 0, ch: 0, asked: [], released: false,
      scroll_to_item(i) { if (h.released) throw new Error("this scroll handle has been released"); (host.scrolls ??= []).push(i); h.asked.push(i); },
      offset() { if (h.released) throw new Error("this scroll handle has been released"); return { x: h.x, y: h.y }; },
      viewport_size: () => ({ width: 0, height: h.vh }), content_size: () => ({ width: 0, height: h.ch }),
      release() { h.released = true; return true; } };
    (host.scrollHandles ??= []).push(h);
    return h;
  };
  export const ScrollHandle = { new: () => { made("ScrollHandle.new()"); return scrollHandle(); } };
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
  // readTextFile: host.files[path], else what Herdr says of what isn't a file
  // there (host.fileErrors[path]: a folder's "Not a regular file"), else
  // "no such file" (Herdr: null). host.readHook answers first for what it
  // keeps (Rift's folder: verify.mjs).
  export const readTextFile = hosted("readTextFile", async (path, opts) => { (host.reads ??= []).push({ path, opts });
    if (host.readHook) { const hooked = host.readHook(path, opts); if (hooked !== undefined) return hooked; }
    if (host.fileErrors?.[path]) throw new Error(host.fileErrors[path]);
    if (host.files?.[path] !== undefined) return host.files[path]; throw new Error("no such file"); });
  export const appHome = () => "/home/tester/.config/herdr-app";
  // As Herdr's: writes only if the file still matches EXPECTED. host.staleOnce changes the file
  // under it once (someone else wrote it meanwhile). host.writeHook answers first for the files it
  // keeps (Rift's folder: verify.mjs).
  export const writeTextFile = hosted("writeTextFile", async (path, text, expected) => {
    if (host.writeHook) { const hooked = host.writeHook(path, text, expected); if (hooked !== undefined) return hooked; }
    if (host.staleOnce !== undefined) { host.files[path] = host.staleOnce; host.staleOnce = undefined; }
    if ((host.files?.[path] ?? null) !== expected) throw new Error("stale snapshot");
    (host.writes ??= []).push({ path, text }); (host.files ??= {})[path] = text; return null; });
  // spaces(): host.spaces; with host.freshSpaces, new objects each call, as Herdr's are.
  export const spaces = () => host.freshSpaces ? JSON.parse(JSON.stringify(host.spaces)) : host.spaces, panes = () => host.panes, agents = () => host.agents, terminals = () => host.raw;
  export const props = () => host.props;
  // theme() and settings() each build their object anew in Herdr: how often a draw asks (host.hostCalls).
  export const theme = () => { (host.hostCalls ??= { theme: 0, settings: 0 }).theme++; return host.colors; };
  export const settings = () => { (host.hostCalls ??= { theme: 0, settings: 0 }).settings++; return { zoom: host.zoom ?? 1, font_family: host.font ?? "JetBrains Mono", font_ligatures: host.ligatures ?? false }; };
  export const keys = () => host.keys;
  // Herdr's own list of the machines ({ name, layout }: its documents), as a test sets it.
  export const machines = () => host.herdrMachines ?? [];
  // A folder watch fires when a test says so (host.watchers' r(paths)); the folders watched are kept.
  // Its cancel() answers [] (host.cancels says which); host.watchRefuse(path) true: refused, as Linux
  // refuses a tree of over 4096 folders.
  export const watchFolder = path => {
    (host.watches ??= []).push(path);
    if (host.watchRefuse && host.watchRefuse(path)) { const no = Promise.reject(named("watchFolder", new Error("too many folders to watch"))); no.catch(() => {}); no.cancel = () => {}; return no; }
    let done = null;
    const p = new Promise(r => { done = r; (host.watchers ??= []).push({ path, r }); });
    p.cancel = () => { (host.cancels ??= []).push(path); done([]); };
    return p;
  };
  // Each copy's command loop waits here; a test resolves the last one to send it a command.
  export const nextCommand = () => new Promise(r => (host.waiting ??= []).push(r));
  // shared(k): what's stored; with host.freshShared, a new object each call, as Herdr's is (a value read twice is
  // two objects: code that tells two reads apart by identity never matches there).
  export const shared = k => { const v = host.shared.get(k); return host.freshShared && v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v; };
  export const setShared = (k, v) => host.shared.set(k, v);
  export const setAgentOrder = x => host.order = x;
  export const window = () => ({ active: host.active, platform: host.platform, buttons: host.buttons });
  // layout(): the live layout tree (host.layout); layout.resize, show, hide and
  // toggle change it, as Herdr does, unless host.layoutLag holds it back.
  export const layout = () => host.layout ?? null;
  // layouts(): the names of the layouts there are, main first, as Herdr's
  // (a test sets host.layouts; else Herdr's own, comet's and RAM's).
  export const layouts = () => host.layouts ?? ["main", "comet", "ram"];
  // herdr-app check runs init for real: host.checking true is a check (ui.js editorEarly() asks nothing then).
  export const checking = () => host.checking === true;
  const findNode = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => findNode(c, id)).find(Boolean) ?? null;
  const LAYOUT_CMDS = ["layout.resize", "layout.show", "layout.hide", "layout.toggle"];
  // host.events: runs, overlays opened (by role, else mod) and overlay closes in the order they happened.
  // run() refuses at once what Herdr's validate_args refuses (src/commands.rs):
  // arguments that aren't an object, and an id, pane, space, terminal or
  // target that isn't a string (or null).
  export const run = (name, args) => {
    if (args !== undefined && args !== null && (typeof args !== "object" || Array.isArray(args)))
      throw named("run", new Error(name + ": arguments must be an object (Herdr)"));
    for (const k of ["id", "pane", "space", "terminal", "target"])
      if (args && args[k] !== undefined && args[k] !== null && typeof args[k] !== "string")
        throw named("run", new Error(name + ": argument " + k + " must be a string (or null to omit it) (Herdr)"));
    host.calls.push({ name, args }); (host.events ??= []).push("run " + name); host.onRun?.(name, args);
    // (Comet's part CAP-2Cg) Herdr runs a queued command later, in order
    // (v0.1.21 src/mods.rs "run": validate_args, then Request::Run; window.rs
    // run()): pane.close takes the pane out of its model at once (remove_pane)
    // while panes() lists it until Herdr publishes its model again, so a
    // second close of one pane fails as Herdr runs it, never in run() itself:
    // Herdr's red toast (command_error), "pane.close failed", body no pane
    // and the id in quotes. Each listed pane a close took out is kept (by its
    // object: host.panes still lists it, as Herdr's panes() does), and each
    // such toast in host.herdrToasts, which fails the next PASS line; so does
    // a close of a pane host.panes doesn't list ((comet's part CAP-2Ch,
    // REV-CAP-2Cg's Nit) one a close took out that Herdr no longer lists, or
    // one it never listed: its tab_of finds no tab, the same toast). A pane
    // alone in its space's only tab isn't taken out (Herdr asks "Close
    // space?" first: tab.close, then space.close), and a test that sets
    // host.panes anew has a new Herdr, where nothing was closed yet.
    if (name === "pane.close" && typeof args?.pane === "string") {
      const all = host.panes ?? [], p = all.find(x => x && x.pane === args.pane);
      if (host.panesClosedIn !== host.panes) { host.panesClosed = new WeakSet(); host.panesClosedIn = host.panes; }
      const sp = p ? (host.spaces ?? []).find(s => (s.tabs ?? []).some(t => t.id === p.tab)) : null;
      // ((Comet's part CAP-2Cm, REV-CAP-2Ck's probe 49) Herdr's model lets a
      // closed pane go at once, and its tab with it when it was the tab's only
      // one (window.rs "pane.close" → "tab.close", remove_tab): a tab-mate a
      // close took out doesn't count, nor a tab whose every listed pane one
      // took out (a tab listing none counts). The close of a pane alone in
      // its space's only tab so counted is Herdr's "Close space?" (space.close,
      // which asks a person): host.closeSpace keeps each.)
      const stays = x => x && x !== p && !host.panesClosed.has(x), listed = t => all.filter(x => x && x.tab === t.id);
      const tabs = (sp?.tabs ?? []).filter(t => t.id === p?.tab || !listed(t).length || listed(t).some(stays)).length;
      const lone = Boolean(p) && !all.some(x => stays(x) && x.tab === p.tab) && (sp ? tabs : 1) <= 1;
      if (!p || host.panesClosed.has(p)) (host.herdrToasts ??= []).push({ title: "pane.close failed", body: "no pane " + JSON.stringify(args.pane), level: "error" });
      else if (!lone) host.panesClosed.add(p);
      else if (sp) (host.closeSpace ??= []).push({ pane: args.pane, space: sp.id, mod: p.mod ?? null });
    }
    const n = LAYOUT_CMDS.includes(name) && host.layout && !host.layoutLag ? findNode(host.layout, args.id) : null;
    if (n && name === "layout.resize") n.size = args.px !== undefined ? { px: args.px } : { weight: args.weight };
    else if (n) n.hidden = name === "layout.hide" || (name === "layout.toggle" && n.hidden !== true); };
  export const openOverlay = spec => { host.overlays.push(spec); (host.events ??= []).push("open " + (spec.props?.role ?? spec.mod));
    return "o" + host.overlays.length; };
  export const notify = n => host.notes.push(n);
  export const closeOverlay = id => { (host.closed ??= []).push(id); (host.events ??= []).push("close " + id); }, commands = () => host.commands ?? [], focused = () => host.focused ?? null, home = () => "/home/tester";
  export const hc = hosted("hc", async args => { host.hcs.push(args);
    // A test's own answers first (host.hcHook returns one, or nothing for the rest).
    const hooked = host.hcHook && host.hcHook(args);
    if (hooked) return hooked;
    if (args[0] === "read" && host.readOut != null) return { code: 0, stdout: host.readOut };
    if (args[0] === "machine") return { code: 0, stdout: JSON.stringify({ machines: host.machines ?? [] }) };
    return args[0] === "read" ? { code: 0, stdout: "\\x1b[32mone\\x1b[0m\\ntwo   \\n\\n" } : { code: 0, stdout: "" }; });
  export const exec = hosted("exec", async (command, args, opts) => { host.execs.push({ command, args, opts });
    // (Before a test's own answers.) Which editor a machine has (ui.js EDITOR_ASK, through its login
    // shell): host.editor ("": neither set) or one, after a newline as the
    // ask prints it; host.editorFails: the ask fails, with those words. Each
    // ask's machine is kept (host.editorAsks), and its script (host.editorScripts).
    // The second ask (ui.js EDITOR_ASK_AS, as a tab's shell starts: TERM=dumb):
    // host.editorShell when a test sets it (what only an interactive shell
    // has), else the same answer; host.editorHold (a promise) holds every answer.
    if (command === "sh" && args[0] === "-c" && typeof args[1] === "string" && args[1].indexOf("RAM_ASK=") === 0) {
      (host.editorAsks ??= []).push(opts?.on ?? null);
      (host.editorScripts ??= []).push(args[1]);
      if (host.editorHold) await host.editorHold;
      if (host.editorFails) return { code: 1, stdout: "", stderr: host.editorFails };
      if (host.editorShell === null && args[1].indexOf(" TERM=dumb ") > 0) return { code: 1, stdout: "", stderr: "" };
      if (host.editorShell !== undefined && args[1].indexOf(" TERM=dumb ") > 0) return { code: 0, stdout: "\\n" + host.editorShell, stderr: "" };
      return { code: 0, stdout: host.editorOut ?? "\\n" + (host.editor ?? "nvim"), stderr: "" };
    }
    // A test's own answers first (host.execHook returns one, or nothing for the rest).
    const hooked = host.execHook && host.execHook(command, args, opts);
    if (hooked) return hooked;
    // Herdr's status (herdr-app status): its overlays, each one's mod, bottom to top, as a test sets
    // them (host.statusOverlays; none when it sets none). host.statusHold (a promise) holds the answer.
    if (command === "herdr-app" && args[0] === "status") {
      if (host.statusHold) await host.statusHold;
      return { code: 0, stdout: JSON.stringify({ space: "s0", overlays: host.statusOverlays ?? [], errors: [] }), stderr: "" };
    }
    if (command === "herdr-app") return { code: 0, stdout: JSON.stringify({ space: "s0", tab: "tabNEW", terminal: "tNEW" }), stderr: "" };
    // A scripted repo per folder (host.repoOut[cwd]), for git.js's parsing.
    // git.js runs check-ignore through sh, to give git a stdin (sh -c
    // 'printf "%s\\0" "$@" | exec git ARGS' sh PATH...): then git's arguments
    // are the script's after "exec git ", and what it reads is each path with
    // a NUL after it.
    const PIPED = 'printf "%s\\\\0" "$@" | exec git ';
    const piped = command === "sh" && args[0] === "-c" && typeof args[1] === "string" && args[1].startsWith(PIPED);
    // git --version: each machine's (host.gitVersions[machine], "" this computer).
    if (command === "git" && args[0] === "--version") {
      (host.versionAsks ??= []).push(opts?.on ?? null);
      return { code: 0, stdout: "git version " + ((host.gitVersions ?? {})[opts?.on ?? ""] ?? "2.54.0") + "\\n", stderr: "" };
    }
    const fake = (command === "git" || piped) && host.repoOut?.[opts?.cwd];
    // A fake repo's git (fake.git, a version: the newest when none): before
    // 2.15 it refuses --no-optional-locks; before 2.31 it prints
    // --path-format=absolute back, and paths relative to where it ran.
    const below = least => Boolean(fake && fake.git) && String(fake.git).split(".").map(Number)
      .reduce((o, x, i) => o !== 0 ? o : x - (least[i] ?? 0), 0) < 0;
    const said = piped ? args[1].split(" ") : args;
    if (fake && below([2, 15]) && said.includes("--no-optional-locks"))
      return { code: 129, stdout: "", stderr: "Unknown option: --no-optional-locks\\nusage: git [--version] [--help] [-C <path>] [-c name=value]\\n" };
    if (fake) {
      const argv = piped ? args[1].slice(PIPED.length).split(" ") : args;
      // check-ignore as git takes it: -z only with --stdin (without, git
      // refuses it: exit 128), the paths from its stdin or after --, never
      // both. The paths asked about are kept (host.checkIgnores);
      // fake.checkIgnore(path) says which git ignores.
      if (argv.includes("check-ignore")) {
        const z = argv.includes("-z"), stdin = argv.includes("--stdin"), named = argv.includes("--") ? argv.slice(argv.indexOf("--") + 1) : [];
        if (z && !stdin) return { code: 128, stdout: "", stderr: "fatal: -z only makes sense with --stdin\\n" };
        if (stdin && named.length) return { code: 128, stdout: "", stderr: "fatal: cannot specify pathnames with --stdin\\n" };
        const fed = piped ? args.slice(3).map(p => p + "\\0").join("") : "";
        const rels = stdin ? fed.split(z ? "\\0" : "\\n").filter(Boolean) : named, ign = rels.filter(p => fake.checkIgnore?.(p));
        (host.checkIgnores ??= []).push(rels);
        return fake.checkIgnoreFails ? { code: 128, stdout: "", stderr: "fatal: no" }
          : { code: ign.length ? 0 : 1, stdout: ign.map(p => p + (z ? "\\0" : "\\n")).join(""), stderr: "" };
      }
      if (piped) return { code: 127, stdout: "", stderr: "sh: only check-ignore is asked this way" };
      if (args.includes("status")) { (host.statuses ??= []).push(opts.cwd); return { code: 0, stdout: fake.status, stderr: "" }; }
      if (args.includes("ls-files")) { (host.ignores ??= []).push(opts.cwd); return { code: 0, stdout: fake.ignored ?? "", stderr: "" }; }
      // rev-parse: each thing asked for on its own line, in the order asked
      // (--show-prefix: where it ran, below the top; --git-common-dir:
      // absolute after --path-format=absolute, else relative to where it
      // ran; a git before 2.31 prints --path-format=absolute back).
      if (args.includes("--git-common-dir") || args.includes("--show-toplevel")) {
        (host.revParses ??= []).push(opts.cwd);
        const cwd = String(opts.cwd), top = String(fake.top);
        const prefix = cwd.startsWith(top + "/") ? cwd.slice(top.length + 1) + "/" : "";
        const relTo = (from, to) => {
          const a = from.split("/").filter(Boolean), b = to.split("/").filter(Boolean);
          let i = 0;
          while (i < a.length && i < b.length && a[i] === b[i]) i++;
          return a.slice(i).map(() => "..").concat(b.slice(i)).join("/") || ".";
        };
        const out = [];
        let abs = false;
        for (const a of args) {
          if (a === "--show-toplevel") out.push(top);
          else if (a === "--show-prefix") out.push(prefix);
          else if (a === "--path-format=absolute") { if (below([2, 31])) out.push(a); else abs = true; }
          else if (a === "--git-common-dir") out.push(abs || String(fake.common).indexOf(top + "/") !== 0 ? fake.common : relTo(cwd, fake.common));
        }
        return { code: 0, stdout: out.map(x => x + "\\n").join(""), stderr: "" };
      }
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
    return { code: 1, stdout: "", stderr: "fatal: not a git repository" }; });
`;

// A mod file as a data: URL, its herdr/gpui imports swapped for STUBURL's and its
// own ./x.js imports for theirs (loaded the same way, once each). READ(path): the
// file's text. TAG: a comment each file gets, so two copies' identical files stay
// two modules (each with its own state) when both copies are loaded in one process.
export function loader(read, stubURL, tag = "") {
  const swap = src => src.replaceAll('"gpui-kit"', JSON.stringify(stubURL)).replaceAll('"gpui-base"', JSON.stringify(stubURL))
    .replaceAll('"herdr"', JSON.stringify(stubURL));
  const loaded = new Map();
  async function load(path) {
    if (loaded.has(path)) return loaded.get(path);
    let src = swap(await read(path));
    const dir = path.replace(/[^/]*$/, "");
    for (const [, rel] of src.matchAll(/from "\.\/([a-z]+\.js)"/g))
      src = src.replaceAll(`"./${rel}"`, JSON.stringify(await load(`${dir}${rel}`)));
    if (/from "(?:herdr|gpui-kit|gpui-base|\.\/[a-z]+\.js)"/.test(src)) throw new Error(`an import left unswapped in ${path}`);
    const u = url(tag ? `${src}\n// ${tag}\n` : src);
    loaded.set(path, u);
    return u;
  }
  return load;
}

// The cx Herdr hands a call, for HOST (the one its stub reads): cx (the
// tests' own, the async kind), scoped(base) (a cx for one call, stale after
// it), HOST.call (a call as Herdr makes it) and strictRender(View class) (its
// render runs as Herdr runs it: in the render phase, with a cx of its own).
// HOST.phase and HOST.errors must be set first.
export function harness(host) {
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
    // The phase of whatever call is running (Herdr's cx.phase(): the scope's,
    // not the cx's own, so a cx from an earlier call says it too).
    phase() { return host.phase === "render" || host.phase === "event" ? host.phase : "none"; },
    // Key bindings a view installs (cx.bind_keys), and the clipboard. (host.clipRefuses(text):
    // the write does nothing, as a Wayland window's in the back; host.clipReads(): what a read
    // says instead, as Wayland's until the compositor's word on a write has come.)
    bind_keys(list) { if (host.phase === "render") throw inRender("cx.bind_keys()"); (host.bindings ??= []).push(...list); return list.length; },
    write_to_clipboard(text) { if (host.clipRefuses?.(text)) return; host.clipboard = text; },
    read_from_clipboard() { return host.clipReads ? host.clipReads() : host.clipboard; },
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
    // (Herdr answers phase() on any cx, a stale one too: it's the call's, not the cx's.)
    c.phase = () => (base.phase ?? cx.phase)();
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

  function strictRender(C) {
    const r0 = C.prototype.render;
    C.prototype.render = function (given) {
      const { c, end } = scoped(given && typeof given.notify === "function" ? given : cx), was = host.phase;
      host.phase = "render";
      try { return r0.call(this, c); } finally { host.phase = was; end(); }
    };
  }
  return { cx, scoped, strictRender };
}
