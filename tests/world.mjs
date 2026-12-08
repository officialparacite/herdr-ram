// A world for RAM's render checks (bench-render.mjs, same-picture.mjs): one
// copy of RAM (its mods/ram, keys.json and themes) loaded into the strict
// Herdr stub verify.mjs uses (stub.mjs), with a host that answers as Herdr
// does: every spaces(), panes(), agents(), terminals(), keys(), theme(),
// props(), layout() and shared() call builds its objects anew (Herdr converts
// its snapshot for each call: src/mods.rs read()), and each call is counted
// (host.reads). Its state: 28 spaces (each 3-6 tabs, agents working, blocked,
// done and idle, sub-agents, a few commands running, a lazygit tab, a space on
// another machine, a few changed files), a fake `rift` with a big diff (five
// files, about 2000 lines, long lines among them) and a folder of 1000 entries
// for Files. Everything is made from fixed numbers, so two worlds built alike
// are alike (same-picture.mjs builds one per copy of RAM and compares them).
import { readFile } from "node:fs/promises";
import { STUB, harness, loader, url } from "./stub.mjs";

// The time every world starts at, and the step a world's clock() moves by
// (same-picture.mjs runs on this clock; the bench on the real one).
export const T0 = 1764800000000;

const NAMES = ["api", "web", "ops", "docs", "core", "cli", "infra", "mobile", "data", "auth", "search", "billing", "notify",
  "media", "admin", "sdk", "proto", "bench", "site", "build", "lab", "edge", "queue", "cache", "store", "gate", "logs", "maps"];
const PROGRAMS = [
  { key: "claude", name: "Claude", icon: null, tint: true, color: "#f1cf83", shell: false, agent: true },
  { key: "kiro", name: "Kiro", icon: null, tint: true, color: "#9d7cff", shell: false, agent: true },
  { key: "codex", name: "Codex", icon: null, tint: true, color: "#7fd1ff", shell: false, agent: true },
];
const SHELL = { key: "zsh", name: "zsh", icon: null, tint: false, color: null, shell: true, agent: false };
const STATES = ["working", "blocked", "idle", "working", "done", "idle", "working", "idle"];
const TITLES = ["refactor the parser", "fix the flaky test in ci", "write the release notes", "port the cache to the new api",
  "review the open pull request and answer the questions", "/repo/web", "add tracing to the queue workers", "update the docs"];

// The 28 spaces (or N): Herdr's spaces(), panes(), agents() and terminals()
// as RAM reads them, and the folders' git as RAM's git.js keeps it.
export function scene28(n = 28, now = T0) {
  const spaces = [], panes = [], agents = [], raw = [], git = {};
  let created = 1000, agentN = 0;
  for (let i = 0; i < n; i++) {
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? String(i) : "");
    const machine = i === n - 1 ? "remote" : null, folder = machine ? `/srv/${name}` : `/repo/${name}`;
    const s = { id: `s${i}`, name, index: i + 1, machine, active: i === 0, folder, tabs: [] };
    spaces.push(s);
    const tabs = 3 + (i % 4);
    for (let j = 0; j < tabs; j++) {
      const count = j % 3 === 1 ? 2 : 1;
      const tab = { id: `tab${i}-${j}`, name: j === 1 ? "server" : String(j + 1), named: j === 1, index: j + 1, active: j === 0,
        settled: false, status: null, panes: count, zoomed: false };
      s.tabs.push(tab);
      for (let k = 0; k < count; k++) {
        const address = `${machine ? "remote/" : ""}t${i}_${j}_${k}`, pane = `p${i}_${j}_${k}`;
        // The second space's folders: two repos (its last tab is in another one).
        const cwd = i === 1 && j === tabs - 1 ? "/repo/web-tools" : folder;
        // Space 3's second tab runs lazygit (a tool's tab).
        const lazygit = i === 3 && j === 1 && k === 0;
        const agent = !lazygit && (i + j + k) % 3 === 0;
        const status = agent ? STATES[agentN % STATES.length] : null;
        const program = lazygit ? { key: "lazygit", name: "lazygit", icon: null, tint: false, color: null, shell: false, agent: false }
          : agent ? PROGRAMS[agentN % PROGRAMS.length] : SHELL;
        const title = agent ? TITLES[agentN % TITLES.length] : lazygit ? "lazygit" : "zsh";
        panes.push({ pane, terminal: address, tab: tab.id, title, status, program, focused: k === 0, cwd, mod: null });
        raw.push({ address, status, state: "live", status_ms: agent ? now - (agentN + 1) * 61000 : null, created_ms: created++,
          labels: lazygit ? { "ram.lazygit": folder } : {}, program, pid: 4000 + created,
          foreground: { argv: lazygit ? ["lazygit"] : [program.key], cwd, name: program.key, pid: 5000 + created } });
        if (agent) {
          agents.push({ address, pane, space: s.id, space_name: s.name, tab: tab.id, tab_name: tab.name, tab_index: tab.index,
            status, title, program, focused: i === 0 && j === 0 && k === 0, since: now - (agentN + 1) * 61000 });
          // Every fifth agent has a sub-agent.
          if (agentN % 5 === 2) raw.push({ address: `${address}.sub`, parent: address, state: "live", status: agentN % 2 ? "working" : "error",
            title: "check the tests", status_ms: now - 5000, created_ms: created++, program, labels: {} });
          agentN++;
        }
      }
    }
    // Its repo: a few changed files in every third space.
    if (!machine) {
      const files = i % 3 === 0 ? Array.from({ length: 2 + (i % 5) }, (_, f) => ({
        xy: f % 4 === 3 ? "?" : "M", state: f % 4 === 3 ? "??" : ".M", status: f % 4 === 3 ? "A" : "M", fresh: f % 4 === 3,
        path: f % 2 ? `src/part${f}/module${f}.ts` : `lib${f}.rs`, add: 3 + f * 7, del: f * 2, binary: false })) : [];
      git[JSON.stringify([null, folder])] = { name, branch: i % 5 === 0 ? "feat-x" : "main", ahead: i % 3, behind: i % 4 === 0 ? 1 : 0,
        dirty: files.length, upstream: i % 6 !== 0, initial: false, top: folder, repo: JSON.stringify([null, `${folder}/.git`]),
        files, stamp: 0 };
    }
  }
  git[JSON.stringify([null, "/repo/web-tools"])] = { name: "web-tools", branch: "main", ahead: 0, behind: 0, dirty: 1, upstream: true,
    initial: false, top: "/repo/web-tools", repo: JSON.stringify([null, "/repo/web-tools/.git"]), stamp: 0,
    files: [{ xy: "M", state: ".M", status: "M", path: "index.js", add: 4, del: 1, binary: false }] };
  return { spaces, panes, agents, raw, git };
}

// The commands running in some shells (procs.js PROCS): two running, one done.
export function procs28(sc, now = T0) {
  const shells = sc.panes.filter(p => p.program.shell).map(p => p.terminal);
  return { [shells[0]]: { pid: 1, name: "cargo", since: now - 9000, done: null, line: "Compiling ram v0.1.0" },
    [shells[7]]: { pid: 2, name: "npm", since: now - 4000, done: null, line: "> vite build" },
    [shells[12]]: { pid: 3, name: "make", since: now - 30000, done: now - 2000, line: "make: Nothing to be done for 'all'." } };
}

// ---------------------------------------------------------------- the big diff

// A line's pieces as rift sends them: what each part of the text is.
const part = (text, cls = null, word = false) => ({ text, class: cls, word });
function codeLine(seed, long) {
  const id = `value${seed % 97}`, n = String(seed % 1000);
  const parts = [part("    "), part("let", "keyword"), part(` ${id} = `), part("compute", "function"), part("("),
    part(`"key-${seed}"`, "string"), part(", "), part(n, "number"), part(");")];
  if (long) parts.push(part(" // " + "the reason this is done here and not in the caller is that the caller does not know the size ".repeat(1 + (seed % 3)), "comment"));
  return parts;
}
// FILE's hunks: HUNKS of them, LINES lines each, every 9th line long (some
// past 300 characters), a few words changed in each replaced line; TABS: the
// file's lines start with tabs (a Makefile's).
function hunksOf(file, hunks, lines, tabs = false) {
  const out = [];
  let old = 1, now = 1;
  for (let h = 0; h < hunks; h++) {
    old += 20; now += 20;
    const list = [], o0 = old, n0 = now;
    for (let l = 0; l < lines; l++) {
      const seed = file.length * 1000 + h * 100 + l, long = l % 9 === 4;
      const kind = l % 7 === 2 ? "-" : l % 7 === 3 || l % 7 === 4 ? "+" : " ";
      let parts = codeLine(seed, long);
      if (tabs) parts = [part("\t"), ...parts.slice(1)];
      if (kind !== " ") parts = parts.map((p, k) => k === 5 ? { ...p, word: true } : p);
      const text = parts.map(p => p.text).join("");
      list.push({ kind, old: kind === "+" ? null : old, new: kind === "-" ? null : now, text, cut: false,
        reviewed: kind === " " ? null : l % 11 === 0, parts });
      if (kind !== "+") old++;
      if (kind !== "-") now++;
    }
    out.push({ header: `@@ -${o0},${old - o0} +${n0},${now - n0} @@ fn part${h}`, section: `fn part${h}`, old_start: o0,
      old_lines: old - o0, new_start: n0, new_lines: now - n0, lines: list });
  }
  return out;
}
export const DIFF_FILES = [
  { path: "src/engine.rs", hunks: 12, lines: 58, language: "Rust" },
  { path: "src/view.ts", hunks: 10, lines: 50, language: "TypeScript" },
  { path: "docs/guide.md", hunks: 6, lines: 50, language: "Markdown" },
  { path: "test/cases.json", hunks: 6, lines: 50, language: "JSON" },
  { path: "Makefile", hunks: 4, lines: 50, language: "Makefile", tabs: true },
];
export function bigDiff() {
  const files = {}, scanFiles = [];
  for (const f of DIFF_FILES) {
    const hunks = hunksOf(f.path, f.hunks, f.lines, f.tabs);
    const all = hunks.flatMap(h => h.lines), add = all.filter(l => l.kind === "+").length, del = all.filter(l => l.kind === "-").length;
    const changed = add + del, reviewed = all.filter(l => l.kind !== " " && l.reviewed).length;
    const file = { path: f.path, old_path: null, status: "M", add, del, binary: false, untracked: false, conflict: false,
      staged: reviewed > 0, todo: reviewed < changed, changed, reviewed };
    scanFiles.push(file);
    files[f.path] = { file, hunks, language: f.language };
  }
  return { files, scanFiles };
}

// A folder of N entries (Files' LIST output, GNU's form): folders first, then files.
export function bigFolder(n = 1000) {
  const recs = [];
  for (let i = 0; i < n; i++) {
    const dir = i % 10 === 0, name = dir ? `folder-${String(i).padStart(4, "0")}` : `file-${String(i).padStart(4, "0")}.${["ts", "rs", "md", "json", "png"][i % 5]}`;
    recs.push(`${dir ? "dd" : "ff"}\t${dir ? 4096 : 100 + i * 37}\t${1764000000 + i * 60}\t${i % 50 === 7 ? "." : ""}${name}`);
  }
  return "gnu\0" + recs.join("\0") + "\0";
}

// A Map whose reads count and copy, as Herdr's shared() and setShared() do (a
// value is stored and read as JSON).
class SharedMap extends Map {
  constructor(host) { super(); this.host = host; }
  get(k) { this.host.reads.shared++; const v = super.get(k); return v === undefined ? undefined : structuredClone(v); }
  set(k, v) { return super.set(k, v === undefined ? undefined : structuredClone(v)); }
}

// One copy of RAM at HOME (a file: URL ending in /), in the stub, its host
// HOST. TAG: a comment every file it loads gets, so two worlds in one process
// are two sets of modules. FRESH: host reads build new objects each call (as
// Herdr's) and count; off, they're the same objects (as verify.mjs's).
// TRANSFORM(path, text): a file's text as loaded (same-picture.mjs has hint()
// report what it's given).
export async function makeWorld({ home, tag = "", fresh = true, n = 28, transform = null } = {}) {
  const read = async p => { const text = await readFile(new URL(p, home), "utf8"); return transform ? transform(p, text) : text; };
  const themeFile = JSON.parse(await read("themes/ram.json"));
  const keysFile = JSON.parse(await read("keys.json"));
  const keyList = Object.entries(keysFile).flatMap(([section, m]) =>
    typeof m === "object" && m ? Object.entries(m).map(([keys, action]) => ({ section, keys, action: String(action) })) : []);
  const colors = { background: themeFile.background, foreground: themeFile.foreground, ...themeFile.colors,
    ...Object.fromEntries(themeFile.ansi.map((c, i) => [`ansi${i}`, c])) };
  const sc = scene28(n);
  const host = { calls: [], overlays: [], execs: [], hcs: [], notes: [], active: true, platform: "macos", buttons: false,
    timers: [], storage: new Map(), reads: { spaces: 0, panes: 0, agents: 0, terminals: 0, keys: 0, theme: 0, props: 0, layout: 0, shared: 0 } };
  const data = { spaces: sc.spaces, panes: sc.panes, agents: sc.agents, raw: sc.raw, keys: keyList, colors, props: {}, layout: null };
  const copy = v => fresh ? structuredClone(v) : v;
  // spaces(): the stub copies them itself (host.freshSpaces).
  Object.defineProperty(host, "spaces", { get() { host.reads.spaces++; return data.spaces; }, set(v) { data.spaces = v; } });
  for (const [k, count] of [["panes", "panes"], ["agents", "agents"], ["raw", "terminals"], ["keys", "keys"], ["colors", "theme"],
    ["props", "props"], ["layout", "layout"]])
    Object.defineProperty(host, k, { get() { host.reads[count]++; return copy(data[k]); }, set(v) { data[k] = v; } });
  host.freshSpaces = fresh;
  host.shared = fresh ? new SharedMap(host) : new Map();
  host.data = data;
  host.scene = sc;
  globalThis.__ramFixture = host;
  globalThis.localStorage = { getItem: k => host.storage.get(k) ?? null, setItem: (k, v) => host.storage.set(k, v) };
  const stubURL = url(tag ? `${STUB}\n// ${tag}\n` : STUB);
  host.phase = "idle"; host.errors = [];
  const { cx, scoped, strictRender } = harness(host);
  const load = loader(read, stubURL, tag);
  const main = await import(await load("mods/ram/main.js"));
  // A copy of RAM whose jobs make their timers through ui.js's WAKE: kept
  // here (host.wakes) and never run by themselves, as the stub's
  // timer.every never runs (the idle bench puts its own clock's in).
  const UI = await import(await load("mods/ram/ui.js"));
  if (UI.WAKE) UI.WAKE.after = (_cx, ms, fn, name) => {
    const t = { ms, fn, name, at: Date.now() + ms, dead: false, cancel() { t.dead = true; }, is_done: () => t.dead };
    (host.wakes ??= []).push(t);
    return t;
  };
  const stub = await import(stubURL);
  const Ram = main.default;
  strictRender(Ram);
  const view = (role = {}) => { host.props = role; const v = new Ram(); v.init({}, cx); return v; };
  const R = (v, role, given = cx) => { host.props = role; return v.render(given); };
  const settle = async (n2 = 8) => { for (let i = 0; i < n2; i++) await new Promise(r => setTimeout(r, 0)); };
  return { host, data, sc, cx, scoped, load, main, stub, Ram, view, R, settle, read, keyList, colors };
}

// The recorder's tree: every node in it, and helpers to look at it.
export const flatten = tree => typeof tree === "object" && tree ? [tree, ...tree.kids.flatMap(flatten)] : [];
export const idOf = n => n?.ops?.find(([key]) => key === "id")?.[1];
export const withId = (tree, id) => flatten(tree).find(n => idOf(n) === id);

// A world's state set up the way RAM's copies see the SP view with 28 spaces:
// SP on api's first tab, the frame api, the commands running, every copy's git
// known (git.js keeps it per copy; its polling never runs here).
export function seedShared(w, now = T0) {
  const { host, sc } = w;
  host.shared.set("ram.zoom", "meta");
  host.shared.set("ram.sp", { space: "s0", tab: "tab0-0", pane: null });
  host.shared.set("ram.frame", "s0");
  host.shared.set("ram.bp", Object.fromEntries(sc.spaces.map(s => [s.id, s.tabs[0].id])));
  host.shared.set("ram.procs", procs28(sc, now));
}
export function seedGit(copy, sc) {
  if (!copy.gitInfo) return;
  copy.gitInfo.tick = () => {};
  for (const [k, g] of Object.entries(sc.git)) copy.gitInfo.git[k] = structuredClone(g);
}

// The fake `rift` program (as verify.mjs's, cut down to scan and diff) and
// Files' folder listing. RIFT.root's files are the big diff's.
export function fakePrograms(w) {
  const { host } = w;
  const big = bigDiff(), folder = bigFolder(1000);
  const repo = { name: "api", top: "/repo/api", branch: "feat-x", detached: false, initial: false, upstream: true, ahead: 2, behind: 1, head: "abc1234" };
  const argOf = (args, k) => args.includes(k) ? args[args.indexOf(k) + 1] : null;
  const argsOf = (args, k) => args.filter((_a, i) => args[i - 1] === k);
  const json = x => ({ code: 0, stdout: JSON.stringify(x), stderr: "" });
  host.rift = { big, reads: 0 };
  host.execHook = (command, args) => {
    if (command === "sh" && String(args[1]).includes("rift-out")) return { code: 0, stdout: "/tmp/rift-out", stderr: "" };
    // Files' LIST: the big folder, or an empty one.
    if (command === "sh" && String(args[1]).includes("-mindepth 1 -maxdepth 1") && args[3] !== undefined)
      return { code: 0, stdout: args[3] === "/repo/big" ? folder : "gnu\0", stderr: "" };
    if (command === "sh" && args[1] === 'printf "%s" "$HOME"') return { code: 0, stdout: "/home/tester", stderr: "" };
    if (!/(^|\/)rift$/.test(command)) return null;
    switch (args[0]) {
      case "version": return json({ rift: 1, kind: "version", version: "0.2.0" });
      case "scan": return json({ rift: 1, kind: "scan", roots: argsOf(args, "--root").map(r => r === "/repo/api"
        ? { root: r, given: r, ok: true, repo, files: big.scanFiles.map(f => ({ ...f })), add: big.scanFiles.reduce((n, f) => n + f.add, 0),
          del: big.scanFiles.reduce((n, f) => n + f.del, 0), error: null }
        : { root: r, given: r, ok: true, repo: { ...repo, name: r.split("/").pop(), top: r }, files: [], add: 0, del: 0, error: null }) });
      case "diff": {
        const path = argOf(args, "--path"), f = big.files[path];
        host.rift.reads++;
        // Each read answers new objects, as the program's JSON does (with
        // host.rift.edit, the first line's text changed: an agent's edit).
        const hunks = structuredClone(f?.hunks ?? []);
        if (host.rift.edit && hunks[0]) { const l = hunks[0].lines[0]; l.text = l.parts[0].text = `${host.rift.edit}`; }
        return json({ rift: 1, kind: "diff", root: "/repo/api", repo, file: f?.file ?? null, language: f?.language ?? null, binary: false,
          truncated: false, error: null, hunks, patch: `--- a/${path}\n+++ b/${path}\n${host.rift.edit ?? ""}` });
      }
    }
    return { code: 2, stdout: "", stderr: `rift: no such command: ${args[0]}\n` };
  };
}
