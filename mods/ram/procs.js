// Commands running in your tabs' shells, for HEAP (main.js, all.js): a build, a
// test run, a dev server, an `ls`. A shell's terminal runs a command while its
// foreground program isn't the shell (Herdr's terminals(): `program`, from the
// foreground's argv). It shows, working, the moment RAM sees it, however short
// (a quick one flickers in and out). When it ends while you aren't looking at
// its tab it stays, done (finished, unseen), until you look at that tab or peek
// at it. Agents (they report a status), sub-agents, RAM's tool tabs and programs
// that wait for you (editors, pagers, lazygit, top, ssh, a REPL) aren't
// commands here; a program that runs as a plain process until its first
// report (a script, an agent Herdr doesn't know by name) is an agent from
// then on: its entry goes, it never shows as a command that ended.
// The strip's copy keeps them in shared PROCS, { address: { pid, name, since,
// done, line } }: done is when it ended (null while it runs), line its last
// output line then. Each copy that shows them reads the running ones' last
// lines itself (Tail), so nothing is written for every line a build prints.
import { hc } from "herdr";

export const PROCS = "ram.procs";
const TOOL_LABELS = ["ram.lazygit"];
// Programs that wait for you rather than work: by Herdr's program key, or the
// command's own name.
export const WAITING = new Set(["nvim", "vim", "hx", "emacs", "nano", "micro", "fresh", "lazygit", "less", "htop", "tmux", "ssh",
  "psql", "mysql", "sqlite3", "redis-cli", "mongosh", "ghci", "iex", "erl", "irb", "fzf", "hunk", "rg-fzf", "watch",
  "yazi", "ranger", "lf", "nnn", "k9s"]);
// Interpreters: a REPL when they run with nothing after them.
const REPL = new Set(["python", "node", "ruby", "lua", "julia", "R", "scala", "ocaml", "deno", "bun", "php", "perl"]);
const SHELL_BUILTINS = new Set(["cd", "clear", "exit", "zi", "ff"]);
const CMD_WRAPPERS = new Set(["env", "command", "nohup", "time"]);
const base = s => String(s ?? "").split("/").pop().replace(/^-+/, "");
function realCmdToken(cmdText) {
  const parts = String(cmdText ?? "").trim().split(/\s+/);
  for (const p of parts) {
    if (!p || /^[A-Za-z_][A-Za-z0-9_]*=/.test(p) || CMD_WRAPPERS.has(p)) continue;
    return base(p);
  }
  return "";
}
// An agent's terminal (it reports a state: Herdr lists it in agents()), one
// whose program Herdr names an agent, or a sub-agent's.
export const agentish = t => Boolean(t && (t.status || t.parent || t.program?.agent));

// Whether T is running the `comet-core shell` PTY wrapper (treated as a shell
// rather than a permanently "Working" command in HEAP).
export function isCometShell(t) {
  if (!t) return false;
  const fg = t.foreground ?? {};
  const argv = Array.isArray(fg.argv) && fg.argv.length ? fg.argv : Array.isArray(t.argv) ? t.argv : [];
  const first = base(argv[0]);
  const key = base(t.program?.key || t.program?.name || first);
  if (key !== "comet-core" && first !== "comet-core") return false;
  return !argv[1] || argv[1] === "shell";
}

// What a terminal runs as a command: { pid, name }, or null.
export function command(t) {
  if (!t || t.state === "finished" || t.parent || t.status) return null;
  const p = t.program;
  if (!p?.key || p.shell || p.agent) return null;
  if (TOOL_LABELS.some(k => t.labels?.[k])) return null;
  if (isCometShell(t)) return null;
  const fg = t.foreground ?? {};
  const argv = Array.isArray(fg.argv) && fg.argv.length ? fg.argv : Array.isArray(t.argv) ? t.argv : [];
  const first = base(argv[0]);
  if (WAITING.has(p.key) || WAITING.has(first)) return null;
  if (REPL.has(p.key) && argv.length <= 1) return null;
  return { pid: fg.pid ?? t.pid ?? null, name: p.name || first || "command" };
}

// A terminal's command line, as the chip names it (comet.js trackLabel()):
// its foreground program's argv, the program by its own name; "" unknown.
export function commandLine(t) {
  const fg = t?.foreground ?? {};
  const argv = Array.isArray(fg.argv) && fg.argv.length ? fg.argv : Array.isArray(t?.argv) ? t.argv : [];
  return execLine(argv);
}
// An argv as a command line: the program by its own name, then its words.
export const execLine = argv => Array.isArray(argv) && argv.length ? [base(argv[0]), ...argv.slice(1).map(String)].join(" ") : "";

// Commands comet saw start (R4h, Dec 11 2026; the owner: "heap takes time to
// show right and comet shows in almost real time ... If something is faster
// we should do that instead"): while comet's watcher runs, the strip's copy
// asks comet-core which programs started in the terminals of the spaces
// comet records (main.js execsJob()), each { pid, ppid, name, argv, argc, at,
// ended } as comet-core gives it (each command line whole). A terminal whose
// shell Herdr still has at its prompt (ATPROMPT) shows its shell's own child
// (ppid: the shell, Herdr's foreground then) as its command at once (HELD:
// { address: { pid, name, cmd, at, alive } }, main.js takeExecs()), in
// PROCS with `comet: true`, until Herdr names what runs there (then it's
// Herdr's, from when comet saw it start), an agent, or nothing runs: once
// it ended (comet-core listed it ended), or Herdr, given time to name it,
// still has the shell at its prompt (it ended before Herdr saw it, or it
// was the prompt's own helper), it leaves at once, never kept as Done.
// Herdr's terminals() stays the truth for which terminals there are.
export function atPrompt(t) {
  return Boolean(t && t.state !== "finished" && !agentish(t) && t.program?.shell === true
    && !TOOL_LABELS.some(k => t.labels?.[k]) && Number.isInteger(t.foreground?.pid));
}
// Whether comet's exec E counts as a command (command()'s rules by its
// name: not a program that waits for you, nor an interpreter alone, nor a
// shell started with only its flags: Herdr has that one at its prompt too;
// nor a hook the shell runs by itself, HOOKS).
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "fish", "ksh", "tcsh", "csh", "nu", "pwsh"]);
// What a shell runs by itself at each prompt or cd, by the program and its
// first word (null: any): mise's hook-env (every prompt and cd), zoxide's
// add (a cd), starship (the prompt), direnv's export, atuin's history (before
// and after each command), fnm's use (a cd). Herdr never has one in front.
const HOOKS = new Map([["mise", ["hook-env", "hook-not-found"]], ["zoxide", ["add"]], ["starship", null], ["direnv", ["export"]],
  ["atuin", ["history"]], ["fnm", ["use"]]]);
export function execCounts(e) {
  const first = base(e?.argv?.[0] ?? e?.name), name = base(e?.name), bare = s => s.replace(/[\d.]+$/, "");
  if (!first && !name) return false;
  const hook = HOOKS.has(first) ? HOOKS.get(first) : HOOKS.has(name) ? HOOKS.get(name) : undefined;
  if (hook === null || hook?.includes(String(e?.argv?.[1] ?? ""))) return false;
  if (WAITING.has(first) || WAITING.has(name) || WAITING.has(bare(first))) return false;
  const alone = (Number(e?.argc) || e?.argv?.length || 0) <= 1, words = e?.argv ?? [], cut = Number(e?.argc) > words.length;
  if ((SHELLS.has(bare(first)) || SHELLS.has(bare(name))) && !cut && words.slice(1).every(a => String(a).startsWith("-"))) return false;
  return !((REPL.has(bare(first)) || REPL.has(bare(name))) && alone);
}

// The next PROCS from PREV (shared), TERMS (terminals()) and PANES. SHOWN: the
// tab ids on screen now (their commands that ended are seen). LINES: the last
// output lines read (Tail), kept with a command when it ends. HELD: the
// commands comet saw start that Herdr hasn't named yet (atPrompt()), by
// terminal, or null. SHELL_CMDS: running non-TUI commands reported by
// `comet-core running-cmds` for `comet-core shell` tabs, by terminal, or null.
export function track(prev, terms, paneList, shown, lines, now, held = null, shellCmds = null) {
  const tabOf = new Map(paneList.filter(p => p.terminal).map(p => [p.terminal, p.tab]));
  const next = {};
  for (const t of terms) {
    const tab = tabOf.get(t.address);
    if (!tab) continue;
    // An agent (it reports a state, or Herdr names its program one) or a
    // sub-agent is never a command: one that ran as a plain process until
    // its first report (a script, an agent Herdr doesn't know by name) is
    // dropped then, never kept as a command that ended.
    if (agentish(t)) continue;
    let run = command(t);
    if (!run && isCometShell(t) && shellCmds?.[t.address]) {
      const sc = shellCmds[t.address];
      const cmdText = String(sc.cmd ?? "").trim();
      const tok = realCmdToken(cmdText);
      if (tok && !WAITING.has(tok) && !SHELL_BUILTINS.has(tok)) {
        run = {
          pid: sc.pid ?? -Number(sc.id || 0),
          name: tok,
          cmd: cmdText,
          since: Number(sc.since) || now,
          line: typeof sc.line === "string" && sc.line ? sc.line : null,
          shell: true,
        };
      }
    }
    const was = prev?.[t.address];
    if (run) {
      // (One comet showed first is Herdr's now: its name and line, from when comet saw it start.)
      const early = was && !was.done && was.comet ? was : null;
      const cmdStr = run.cmd ?? commandLine(t);
      const lineStr = run.shell ? (run.line ?? null) : (lines?.[t.address] ?? null);
      next[t.address] = was && !was.done && was.pid === run.pid && was.cmd === cmdStr && !early
        ? (was.line !== lineStr ? { ...was, line: lineStr } : was)
        : {
          pid: run.pid, name: run.name, cmd: cmdStr,
          since: early?.pid === run.pid ? early.since : (run.since ?? now),
          done: null, line: lineStr,
          ...(run.shell ? { shell: true } : {}),
        };
      continue;
    }
    const e = held?.get(t.address);
    if (e && atPrompt(t)) {
      const early = was && !was.done && was.comet ? was : null;
      next[t.address] = early && early.pid === e.pid && early.name === e.name && early.cmd === e.cmd ? early
        : { pid: e.pid, name: e.name, cmd: e.cmd, since: early?.pid === e.pid ? early.since : e.at, done: null, line: lines?.[t.address] ?? null, comet: true };
      continue;
    }
    // Ended (or ended earlier) while you were looking at its tab: seen. One
    // only comet saw: it leaves (never Done).
    if (!was || shown.has(tab) || was.comet) continue;
    next[t.address] = was.done ? was : { ...was, done: now, line: lines?.[t.address] ?? was.line ?? null };
  }
  return next;
}

// Whether two PROCS say the same (key order aside).
export function sameProcs(a, b) {
  const flat = x => JSON.stringify(Object.keys(x ?? {}).sort().map(k => [k, x[k]]));
  return flat(a) === flat(b);
}

// HEAP rows for STATE (PROCS), shaped like an agent's (model.js): status
// working or done, title its last output line (running: LINES, the copy's own).
// AGENTS: the scene's agents and sub-agents by address (model.js mapped):
// a terminal among them is an agent's, never a command's row, whatever
// PROCS (the strip's copy keeps it) still says.
export function procRows(state, spaceList, paneList, lines = {}, agents = null) {
  const out = [], entries = Object.entries(state ?? {});
  if (!entries.length) return out;
  // (Each terminal's pane, and each tab's space and place, found once for
  // every row: not a look through every pane and space for each one.)
  const paneOf = new Map(), tabAt = new Map();
  for (const p of paneList) if (!paneOf.has(p.terminal)) paneOf.set(p.terminal, p);
  for (const s of spaceList) (s.tabs ?? []).forEach((t, i) => { if (!tabAt.has(t.id)) tabAt.set(t.id, { s, i }); });
  for (const [address, e] of entries) {
    if (agents?.has(address)) continue;
    const p = paneOf.get(address), where = p && tabAt.get(p.tab);
    if (!where) continue;
    const s = where.s, at = where.i, tab = s.tabs[at];
    out.push({ address, pane: p.pane, space: s.id, space_name: s.name, machine: s.machine ?? null,
      tab: tab.id, tab_name: tab.name, tab_index: at + 1, status: e.done ? "done" : "working",
      title: (e.done || e.shell ? e.line : lines[address] ?? e.line) ?? "", program: { name: e.name }, cmd: typeof e.cmd === "string" ? e.cmd : "",
      proc: true, child: false, since: e.since ?? 0, focused: false });
  }
  return out;
}

// A terminal's last line of output: its screen without colors, the last line
// that isn't empty, without its indent, cut at 160 characters.
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]/g;
export function lastLine(text) {
  const lines = String(text ?? "").replace(ANSI, "").split("\n")
    .map(l => l.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "").replace(/\s+$/, "")).filter(Boolean);
  const line = (lines.at(-1) ?? "").trim();
  return line.length > 160 ? line.slice(0, 160) : line;
}

// The last output lines of the commands a copy shows, read when it asks
// (its timer, every 2 s while the window is active).
export class Tail {
  constructor() { this.lines = {}; this.reading = false; }

  // Read ADDRESSES; forget lines of terminals not in KEEP.
  tick(addresses, keep, cx) {
    for (const a of Object.keys(this.lines)) if (!keep.has(a)) delete this.lines[a];
    if (this.reading || !addresses.length) return;
    this.reading = true;
    cx.spawn(async cx => {
      let changed = false;
      for (const a of addresses) {
        try {
          const r = await hc(["read", a]);
          if (r.code !== 0) continue;
          const line = lastLine(r.stdout);
          if (this.lines[a] !== line) { this.lines[a] = line; changed = true; }
        } catch (_) { /* keep what it showed */ }
      }
      this.reading = false;
      if (changed) cx.notify();
    });
  }
}
