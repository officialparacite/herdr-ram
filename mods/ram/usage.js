// The CPU and memory gauge (the strip, left of the clipboard's button) and its
// window of the busiest programs (role "usage": a click on the gauge or ^b u,
// ram.usage, which closes it again). This computer's programs only (the one
// Herdr's window runs on: spaces on other machines aren't counted), on a Mac
// and on Linux alike: one script checks the system as it runs (USAGE_SH).
//   The strip's copy reads every USAGE_MS while Herdr's window is in front
// (main.js usageJob(), a job on its one timer), nothing while it's behind;
// what it reads is parsed as it lands (never in render):
//   bars       the totals: CPU (a Mac: iostat's, over its last two seconds;
//              Linux: /proc/stat before and after `sleep 1`), so a program
//              that lives less than a second counts too, and memory (a Mac:
//              vm_stat, Activity Monitor's "Memory Used": app memory + wired
//              + compressed, its bar colored by macOS's own memory pressure,
//              sysctl's kern.memorystatus_vm_pressure_level, as a Mac uses
//              most of its memory at rest; Linux: MemTotal - MemAvailable,
//              colored as CPU is). A Mac's come
//              from a sampler (SAMPLE_SH: iostat and vm_stat left running
//              while the window is in front, their lines read from files:
//              one exec a reading cost a Mac 30 to 40 ms of CPU, iostat's
//              start alone 15 to 25); Linux's from one exec of USAGE_SH a
//              reading (two cats and a sleep: a few ms)
//   programs   every program's CPU time and memory too (a Mac: ps; Linux:
//              each /proc/<pid>/stat, its name by /proc/<pid>/exe), one exec of USAGE_SH a reading, only
//              while someone looks: the gauge under the pointer or the
//              window open (a Mac's ps of ~800 programs costs 20 to 40 ms)
// A program's CPU is what its CPU time grew by between two samples, over the
// time between them, the same way on both systems (ps's own %cpu means a
// decaying average on a Mac and the whole life's average on Linux): its
// baseline is the last programs reading while that's at most BASE_MS old,
// else the reading takes a first sample of its own a second before its
// second ("programs2"). Programs started in Herdr's terminals (a terminal's
// shell among their ancestors) show their space and tab and can be stopped
// (d, or Stop: it asks first, UsageAsk); the others are only shown, folded
// by name. The copies share what the strip's copy read through this
// module's scope (GAUGE, as git.js COMMON shares the repos): shared state
// would draw every copy again and write shared.json every two seconds.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { closeOverlay, openOverlay } from "herdr";
import { AMBER, CYAN, RED, U, stop, textW, hint, hintLine, keyText, props, theme, window, shared, setShared, settings, Ticker } from "./ui.js";

// The pace (a reading starts every USAGE_MS while the window is in front), a
// programs reading's baseline at most BASE_MS old, the busiest said from a
// programs reading at most FRESH_MS old, the rows the window lists.
export const USAGE_MS = 2000, BASE_MS = 3500, FRESH_MS = 6000, ROWS = 10;
// The bars' colors: amber over AMBER_AT %, red over RED_AT % (as their numbers
// say them); a Mac's memory by its pressure (PRESSURE) instead.
export const AMBER_AT = 60, RED_AT = 85;
// macOS's memory pressure, as kern.memorystatus_vm_pressure_level says it (the
// levels Activity Monitor's Memory Pressure graph draws green, yellow, red):
// its word, and its bar's color (normal: plain).
export const PRESSURE = { 1: "normal", 2: "warning", 4: "critical" };
// A program asked to end is looked at again STOP_WAIT after; what Stop did
// shows NOTE_MS on the hint bar and in the window.
export const STOP_WAIT = 3000, NOTE_MS = 10000;
// The question's answer ({ at, pid, start, comm, name, where }: the strip's
// copy takes it) and what Stop did ({ at, text, level: info, warn, error }).
export const USAGE_STOP = "ram.usage.stop", USAGE_NOTE = "ram.usage.note";
// The newest window's time (openUsage()); a window that isn't the newest
// leaves (^b u again makes none the newest).
export const USAGE_TOP = "ram.usage.top";
// Stop's question closed ({ at, n }: when, and a count; UsageAsk.close(),
// however it went: y, n, Enter, Esc, a click outside). Herdr gives the
// keyboard back to the top dialog left, to its frame, not to what that
// dialog's mod holds (v0.1.21 src/window.rs remove_overlay() and
// restore_focus()), so the window under the question takes it back itself
// (UsageView.render()).
export const USAGE_ASKED = "ram.usage.asked";

// What every copy of RAM knows of the readings (the strip's copy writes it):
// reading { at, system, cpu, cores, mem, error, programs (when the rows were
// read, or 0) }, rows (the busiest, at most ROWS), groups (every row there
// is, by key: a list held under the pointer finds its rows there), seq (one
// more per reading), window (the open window's time, or null).
export const GAUGE = { reading: null, rows: [], groups: new Map(), seq: 0, window: null };

// ---------------------------------------------------------------- the reading

// $1: bars, programs or programs2 (programs with a first sample of its own);
// $2: 1 when the machine's fixed numbers are known (a Mac's memory and cores,
// Linux's page size and clock ticks); $3 none: a Mac's programs only (its
// sampler has the bars: SAMPLE_SH; then programs2's second is a sleep, and
// programs' one sample is taken at once). A Mac's memory comes with its
// pressure (@pressure). Its own pid first (@self: what it starts isn't
// counted), then the system (@linux, @mac) and what it read, section by
// section, then @end. LC_ALL=C:
// ps writes its start times so, and no number gets a thousands separator.
// RAM_PROC: where Linux keeps /proc (the checks point it at a folder of
// their own).
export const USAGE_SH = [
  "export LC_ALL=C",
  "PATH=$PATH:/usr/sbin:/sbin",
  "P=${RAM_PROC:-/proc}",
  'echo "@self $$"',
  'if [ -r "$P/stat" ]; then',
  "  echo @linux",
  '  [ "$2" = 1 ] || echo "@fixed $(getconf PAGESIZE 2>/dev/null) $(getconf CLK_TCK 2>/dev/null)"',
  "  echo @a",
  '  if [ "$1" = programs2 ]; then cat "$P/uptime" "$P/stat" "$P"/[0-9]*/stat 2>/dev/null; else cat "$P/uptime" "$P/stat" 2>/dev/null; fi',
  "  sleep 1",
  "  echo @b",
  '  if [ "$1" = bars ]; then cat "$P/uptime" "$P/stat" "$P/meminfo" 2>/dev/null',
  '  else cat "$P/uptime" "$P/stat" "$P/meminfo" "$P"/[0-9]*/stat 2>/dev/null; echo @exe; ls -l "$P"/[0-9]*/exe 2>/dev/null; fi',
  "else",
  "  echo @mac",
  '  [ "$2" = 1 ] || { echo @fixed; sysctl -n hw.memsize hw.logicalcpu; }',
  '  if [ "$1" = programs2 ]; then echo @a; ps -A -o pid=,time=,lstart=; fi',
  '  if [ "$3" = none ]; then [ "$1" = programs2 ] && sleep 1',
  "  else echo @cpu; iostat -n 0 -C -c 2 -w 1; fi",
  '  if [ "$1" != bars ]; then echo @b; ps -A -o pid=,ppid=,rss=,time=,lstart=,comm=; fi',
  '  [ "$3" = none ] || { echo @mem; vm_stat; echo @pressure; sysctl -n kern.memorystatus_vm_pressure_level; }',
  "fi",
  "echo @end"].join("\n");

// A Mac's bars while the window is in front: a sampler (iostat's CPU and
// vm_stat's memory every USAGE_MS, SAMPLES times: a minute; the memory's
// pressure with every other row of vm_stat's, every PRESSURE_EVERY s), in the
// background of one exec into a folder of its own (cpu, mem; pid: its
// group; end once both ended), read with readTextFile: a reading by exec
// costs a Mac 30 to 40 ms of CPU (iostat's start alone 15 to 25), each of
// the sampler's samples next to nothing (a sysctl for the pressure 4 to 5).
// $1 $2: the sampler before (its process group, its folder), stopped first
// and its folder removed, only while that folder is there without its end
// (as RAM's search stops its runs: one whose folder is gone ended long ago,
// and its group's number may be another's by now); $3 stop: only that; $4
// sweep: also folders a copy before this one left (over two minutes old: a
// sampler lives one), the sampler of one without its end stopped first
// while its group still runs iostat or vm_stat (a copy that closed as its
// sampler started, a Mac asleep through one). Else it says its group, its
// folder, the memory's size and the cores, and returns at once.
export const SAMPLES = 31, PRESSURE_EVERY = 4;
// A sampler whose file gains no line for this long has stopped (it was
// killed, or the system put it to sleep): another is started. (Long: a
// system that throttles a program in the back stretches its 2 s, three
// times over through Herdr's core, `hc exec`; a sampler started again
// before its second line would never show a number. Meanwhile the hint
// says how old the numbers are.)
export const SAMPLER_STALE = 15000;
export const SAMPLE_SH = [
  "export LC_ALL=C",
  "PATH=$PATH:/usr/sbin:/sbin",
  "old=$1 olddir=$2",
  'case $old in ""|*[!0-9]*) old=0 ;; esac',
  'if [ "$old" -gt 1 ] && [ -d "$olddir" ] && [ ! -e "$olddir/end" ]; then kill -s TERM -- "-$old" 2>/dev/null; fi',
  'case $olddir in */ram-gauge.??????) rm -rf -- "$olddir" 2>/dev/null ;; esac',
  '[ "$3" = stop ] && exit 0',
  'if [ "$4" = sweep ]; then (',
  '  find "${TMPDIR:-/tmp}" -maxdepth 1 -type d -name "ram-gauge.??????" -mmin +2 | while IFS= read -r f; do',
  '    p=; read -r p < "$f/pid"',
  '    case $p in ""|*[!0-9]*) ;; *) [ "$p" -gt 1 ] && [ ! -e "$f/end" ] && pgrep -g "$p" -x "iostat|vm_stat" > /dev/null && kill -s TERM -- "-$p" ;; esac',
  '    rm -rf -- "$f"',
  "  done",
  ") < /dev/null > /dev/null 2>&1 & fi",
  'd=$(mktemp -d "${TMPDIR:-/tmp}/ram-gauge.XXXXXX") || exit 1',
  'echo "$$" > "$d/pid"',
  'echo "$$"',
  'echo "$d"',
  "sysctl -n hw.memsize hw.logicalcpu",
  "(",
  `  iostat -n 0 -C -w 2 -c ${SAMPLES} > "$d/cpu" 2>&1 &`,
  `  vm_stat -c ${SAMPLES} 2 2>&1 | { n=0; while IFS= read -r l; do printf '%s\\n' "$l"; case $l in *[!0-9KMG\\ ]*|"") ;; *[0-9]*)`,
  `    if [ $((n % ${PRESSURE_EVERY / 2})) = 0 ]; then printf 'pressure '; sysctl -n kern.memorystatus_vm_pressure_level 2>&1; fi; n=$((n + 1)) ;; esac; done; } > "$d/mem" &`,
  "  wait",
  '  : > "$d/end"',
  ") < /dev/null > /dev/null 2>&1 &"].join("\n");
// What a sampler's files say (CPU and MEM, as read; MEM_TOTAL: the memory's
// size): { cpu (% busy over its newest 2 s; null before its second line,
// the first is since the computer started), rows (iostat's lines of
// numbers so far), said (what the CPU file says in place of iostat's lines:
// iostat couldn't run; else null), mem ({ used, total, pressure (its newest:
// 1, 2 or 4, or null) }, or null), pressureLost (sysctl answered something
// else) }. vm_stat's columns are found by their names (its header comes
// again now and then). Only whole lines count (one still being written has
// no line end yet).
const IOSTAT_ROW = /^ *(\d+) +(\d+) +(\d+)(?: [^\n]*)?\n/gm, VM_ROW = /^ *\d+[KMG]?(?: +\d+[KMG]?)+ *$/;
const IOSTAT_HEAD = /^ *(?:cpu\b.*load average|us +sy +id\b)/m, PRESSURE_LINE = /^pressure (.*)$/;
export function parseSamples(cpuText, memText, memTotal) {
  const cpuAll = String(cpuText ?? ""), rows = [...cpuAll.matchAll(IOSTAT_ROW)];
  const cpuWhole = cpuAll.slice(0, cpuAll.lastIndexOf("\n") + 1);
  const said = !rows.length && !IOSTAT_HEAD.test(cpuWhole) && cpuWhole.trim() ? cpuWhole.trim().split("\n")[0] : null;
  const out = { cpu: rows.length >= 2 ? Math.min(100, Math.max(0, 100 - Number(rows.at(-1)[3]))) : null, rows: rows.length, said, mem: null,
    pressureLost: false };
  const text = String(memText ?? ""), page = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
  const lines = text.split("\n");
  lines.pop();
  // Its newest pressure line (a sysctl that answered something else: lost).
  let pressure = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = PRESSURE_LINE.exec(lines[i]);
    if (!m) continue;
    if (/^\d+$/.test(m[1].trim())) pressure = Number(m[1]); else out.pressureLost = true;
    break;
  }
  // Its newest header, then its newest whole row of as many columns.
  let h = lines.length - 1;
  while (h >= 0 && !(lines[h].includes("anonymous") && lines[h].includes("wired"))) h--;
  const head = h >= 0 ? lines[h].trim().split(/\s+/) : null;
  let last = null;
  for (let i = lines.length - 1; head && i >= 0 && !last; i--) {
    if (i === h || !VM_ROW.test(lines[i])) continue;
    const w = lines[i].trim().split(/\s+/);
    if (w.length === head.length) last = w;
  }
  if (head && last && page > 0 && memTotal > 0) {
    const v = name => { const x = last[head.indexOf(name)] ?? ""; return Number.parseInt(x, 10) * ({ K: 1e3, M: 1e6, G: 1e9 }[x.slice(-1)] ?? 1); };
    const [anon, purge, wired, comp] = ["anonymous", "prgable", "wired", "cmprssor"].map(v);
    if ([anon, purge, wired, comp].every(Number.isFinite))
      out.mem = { used: Math.min(memTotal, (Math.max(0, anon - purge) + wired + comp) * page), total: memTotal, pressure };
  }
  return out;
}

// A Mac's ps lines, each by one regex (Herdr's engine splits and joins slowly:
// an 850-program sample took 10 ms so): FULL (pid ppid rss time lstart comm),
// else (pid time lstart). The time is [[dd-]hh:]mm:ss.cc; lstart five words
// (ps writes them the same way in both, so they're compared as written).
const MAC_FULL = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(\S.*?)\s*$/;
const MAC_LITE = /^\s*(\d+)\s+(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s*$/;
const secs = (d, h, m, s) => (d ? Number(d) * 86400 : 0) + (h ? Number(h) * 3600 : 0) + Number(m) * 60 + Number(s);
// A Mac's ps line as its fields: FULL { pid, ppid, rss (bytes), cpu
// (seconds), start, comm, name (comm's last part) }; else { pid, cpu, start }.
// Null for a line that isn't one.
function macProc(line, full) {
  if (!full) {
    const m = MAC_LITE.exec(line);
    return m ? { pid: Number(m[1]), cpu: secs(m[2], m[3], m[4], m[5]), start: m[6] } : null;
  }
  const m = MAC_FULL.exec(line);
  if (!m) return null;
  const comm = m[9], slash = comm.lastIndexOf("/", comm.length - 2);
  return { pid: Number(m[1]), ppid: Number(m[2]), rss: Number(m[3]) * 1024, cpu: secs(m[4], m[5], m[6], m[7]), start: m[8], comm,
    name: (slash >= 0 ? comm.slice(slash + 1) : comm).replace(/\/$/, "") || comm };
}
// A /proc/<pid>/stat line (pid (comm) state ppid ...: the name may hold
// spaces and parentheses, so it ends at the last ") "), with PAGE and HZ:
// { pid, ppid, rss, cpu, start (ticks since boot), comm, name }, or null.
// After the name: state, ppid, 9 more, utime, stime, 6 more, starttime,
// vsize, rss.
const LINUX_REST = /^\S+ (\d+)(?: \S+){9} (\d+) (\d+)(?: \S+){6} (\d+) \d+ (\d+)/;
function linuxProc(line, page, hz) {
  const open = line.indexOf(" ("), close = line.lastIndexOf(") ");
  if (open < 1 || close < open) return null;
  const m = LINUX_REST.exec(line.slice(close + 2)), pid = Number(line.slice(0, open));
  if (!m || !Number.isInteger(pid)) return null;
  const name = line.slice(open + 2, close);
  return { pid, ppid: Number(m[1]), rss: Number(m[5]) * page, cpu: (Number(m[2]) + Number(m[3])) / hz, start: m[4], comm: name, name };
}
// An `ls -l` line of /proc/<pid>/exe ("... /proc/1234/exe -> /usr/bin/node"):
// [pid, the executable's name (its path's last part, without the " (deleted)"
// Linux adds once the file is gone)], or null (another user's program, whose
// link can't be read: no "->"; a kernel thread's: none either).
const EXE_LINE = /\/(\d+)\/exe -> (.+)$/;
function exeOf(line) {
  const m = EXE_LINE.exec(line);
  if (!m) return null;
  const path = m[2].replace(/ \(deleted\)$/, ""), name = path.slice(path.lastIndexOf("/") + 1);
  return name ? [Number(m[1]), name] : null;
}
// /proc/stat's cpu line: [busy, all] ticks, or null.
function cpuTicks(line) {
  const n = line.trim().split(/\s+/).slice(1).map(Number);
  if (n.length < 4 || n.some(x => !Number.isFinite(x))) return null;
  const [user, nice, system, idle, iowait = 0, irq = 0, softirq = 0, steal = 0] = n;
  const busy = user + nice + system + irq + softirq + steal;
  return [busy, busy + idle + iowait];
}
const UPTIME = /^\d+(?:\.\d+)?\s+\d+(?:\.\d+)?$/;

// What a reading's output (OUT) says: { system ("mac", "linux" or null),
// self (the script's pid), fixed (what $2 asked for: a Mac's { memTotal,
// cores }, Linux's { page, hz }; else null), cpu (% of all the cores over
// the second, or null), cores, mem ({ used, total } bytes, a Mac's with its
// pressure: 1, 2, 4 or null; or null), a and b (the program samples: { t
// (seconds: Linux's uptime; a Mac's from the script's start: A 0, B 1 when
// a second went by before it, else 0 too), procs }, or null), done (it ran
// to its end), missing (what couldn't be read, in words) }. FIXED: an
// earlier reading's.
export function parseReading(out, fixed = null) {
  const r = { system: null, self: null, fixed: null, cpu: null, cores: null, mem: null, a: null, b: null, done: false, missing: [] };
  const parts = new Map();
  let at = null;
  for (const line of String(out ?? "").split("\n")) {
    if (line.startsWith("@")) {
      const [head, ...rest] = line.split(" ");
      at = head.slice(1);
      if (at === "self") r.self = Number(rest[0]) || null;
      else if (at === "linux" || at === "mac") r.system = at;
      else if (at === "end") r.done = true;
      if (!parts.has(at)) parts.set(at, at === "fixed" && rest.length ? [rest.join(" ")] : []);
      continue;
    }
    if (at && line.trim()) parts.get(at).push(line);
  }
  const lines = k => parts.get(k) ?? [];
  if (r.system === "linux") {
    const f = parts.has("fixed") ? String(lines("fixed")[0] ?? "").trim().split(/\s+/).map(Number) : null;
    r.fixed = f && f[0] > 0 && f[1] > 0 ? { page: f[0], hz: f[1] } : null;
    const page = r.fixed?.page ?? fixed?.page ?? 4096, hz = r.fixed?.hz ?? fixed?.hz ?? 100;
    const sample = k => {
      if (!parts.has(k)) return null;
      const s = { t: null, ticks: null, cores: 0, procs: [], mem: {} };
      for (const l of lines(k)) {
        if (UPTIME.test(l.trim())) s.t = Number(l.trim().split(/\s+/)[0]);
        else if (l.startsWith("cpu ")) s.ticks = cpuTicks(l);
        else if (/^cpu\d/.test(l)) s.cores++;
        else if (/^\d+ \(/.test(l)) { const p = linuxProc(l, page, hz); if (p) s.procs.push(p); }
        else { const m = /^(MemTotal|MemAvailable|MemFree|Buffers|Cached):\s+(\d+)/.exec(l); if (m) s.mem[m[1]] = Number(m[2]) * 1024; }
      }
      return s;
    };
    const a = sample("a"), b = sample("b");
    // A program's name: its executable's (/proc/<pid>/exe), as node 24 and 26
    // rename their main thread, which is what comm says ("MainThread",
    // "node-MainThread"); comm's where exe can't be read. comm stays as it is:
    // Stop checks who a pid is by it.
    const exe = new Map(lines("exe").map(exeOf).filter(Boolean));
    for (const s of [a, b]) for (const p of s?.procs ?? []) if (exe.has(p.pid)) p.name = exe.get(p.pid);
    if (a?.ticks && b?.ticks && b.ticks[1] > a.ticks[1]) r.cpu = Math.min(100, Math.max(0, 100 * (b.ticks[0] - a.ticks[0]) / (b.ticks[1] - a.ticks[1])));
    else r.missing.push("/proc/stat's CPU");
    r.cores = b?.cores || a?.cores || null;
    const m = b?.mem ?? {};
    if (m.MemTotal) r.mem = { used: Math.max(0, m.MemTotal - (m.MemAvailable ?? (m.MemFree ?? 0) + (m.Buffers ?? 0) + (m.Cached ?? 0))), total: m.MemTotal };
    else r.missing.push("/proc/meminfo's memory");
    if (a?.procs.length && a.t !== null) r.a = { t: a.t, procs: a.procs };
    if (b?.procs.length && b.t !== null) r.b = { t: b.t, procs: b.procs };
  } else if (r.system === "mac") {
    const f = lines("fixed").map(Number);
    r.fixed = parts.has("fixed") && f[0] > 0 && f[1] > 0 ? { memTotal: f[0], cores: f[1] } : null;
    const memTotal = r.fixed?.memTotal ?? fixed?.memTotal ?? null;
    r.cores = r.fixed?.cores ?? fixed?.cores ?? null;
    // iostat: a line of numbers since the computer started, then one over the second; its idle.
    // (No @cpu or @mem: not asked, the sampler has them.)
    const rows = lines("cpu").map(l => l.trim().split(/\s+/)).filter(w => w.length >= 3 && w.slice(0, 3).every(x => /^\d+$/.test(x)));
    if (rows.length >= 2) r.cpu = Math.min(100, Math.max(0, 100 - Number(rows[1][2])));
    else if (parts.has("cpu")) r.missing.push("iostat's CPU");
    const vm = {};
    let pageSize = null;
    for (const l of lines("mem")) {
      const size = /page size of (\d+) bytes/.exec(l);
      if (size) pageSize = Number(size[1]);
      const m = /^"?([^:"]+)"?:\s+(\d+)\.?$/.exec(l.trim());
      if (m) vm[m[1]] = Number(m[2]);
    }
    const anon = vm["Anonymous pages"], wired = vm["Pages wired down"], comp = vm["Pages occupied by compressor"];
    // Its pressure (sysctl's answer: 1, 2 or 4).
    const said = String(lines("pressure")[0] ?? "").trim(), pressure = /^\d+$/.test(said) ? Number(said) : null;
    if (pageSize && memTotal && [anon, wired, comp].every(Number.isFinite))
      r.mem = { used: Math.min(memTotal, (Math.max(0, anon - (vm["Pages purgeable"] ?? 0)) + wired + comp) * pageSize), total: memTotal, pressure };
    else if (parts.has("mem")) r.missing.push(memTotal ? "vm_stat's memory" : "sysctl's memory size");
    if (r.mem && parts.has("pressure") && pressure === null) r.missing.push("sysctl's memory pressure");
    // (Each sample timed from the script's start: A at once; B a second on
    // when iostat's second or a sleep came before it, else at once too.)
    if (parts.has("a")) { const procs = lines("a").map(l => macProc(l, false)).filter(Boolean); if (procs.length) r.a = { t: 0, procs }; }
    if (parts.has("b")) {
      const procs = lines("b").map(l => macProc(l, true)).filter(Boolean);
      if (procs.length) r.b = { t: parts.has("a") || parts.has("cpu") ? 1 : 0, procs };
    }
  }
  return r;
}

// The busiest of sample B against baseline A ({ t, procs }; A's procs need
// { pid, cpu, start }), DT seconds apart. SHELLS: this machine's Herdr
// terminals by their shells' pids (Map pid -> { address, where }). SELF: the
// reading's own script (it and what it starts aren't counted). Each
// program's CPU is % of one core: what its CPU time grew by over DT; one
// whose pid is new since A, or whose start differs (its pid was used
// again), started since: all its CPU time is the growth. Under a terminal's
// shell each program is a row of its own (key p:<pid>:<start>, stop true;
// the shell itself too, never stopped); the others fold by name (key
// n:<name>, N of them, no pid). { rows (the busiest ROWS: by CPU, then
// memory, then name), groups (every row, by key) }.
export function busiest(a, b, dt, shells, self = null) {
  const was = new Map();
  for (const p of a?.procs ?? []) was.set(p.pid, p);
  const parent = new Map();
  for (const p of b.procs) parent.set(p.pid, p.ppid);
  // Each pid's terminal (the shell it's under, or that shell itself), found
  // once a pid: up to the first pid already known (or a shell, or the top),
  // then each pid on the way gets what was found.
  const under = new Map();
  const shellOf = pid => {
    let q = pid, found = null;
    for (let i = 0; i < 64 && q > 1; i++) {
      const known = under.get(q);
      if (known !== undefined) { found = known; break; }
      if (shells.has(q)) { found = q; break; }
      q = parent.get(q) ?? 0;
    }
    for (let x = pid, i = 0; i < 64 && x > 1 && !under.has(x); i++) {
      under.set(x, found);
      if (x === found) break;
      x = parent.get(x) ?? 0;
    }
    return found;
  };
  const groups = new Map();
  for (const p of b.procs) {
    if (self !== null && (p.pid === self || p.ppid === self)) continue;
    const w = was.get(p.pid), grew = w && w.start === p.start ? p.cpu - w.cpu : p.cpu;
    const cpu = dt > 0 ? Math.max(0, grew) / dt * 100 : 0;
    const shell = shellOf(p.pid), term = shell !== null ? shells.get(shell) : null;
    const key = term ? `p:${p.pid}:${p.start}` : `n:${p.name}`;
    const g = groups.get(key);
    if (g) { g.cpu += cpu; g.rss += p.rss; g.n++; g.pid = null; g.start = null; g.comm = null; continue; }
    groups.set(key, { key, name: p.name, n: 1, cpu, rss: p.rss, pid: p.pid, start: p.start, comm: p.comm,
      term, stop: Boolean(term) && shell !== p.pid });
  }
  // (Only the busy ones sorted, most of a second's programs used none; the
  // rest only when they're too few: then by memory.)
  const order = (x, y) => y.cpu - x.cpu || y.rss - x.rss || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
  const busy = [], idle = [];
  for (const g of groups.values()) (g.cpu > 0 ? busy : idle).push(g);
  busy.sort(order);
  const rows = busy.length >= ROWS ? busy.slice(0, ROWS) : busy.concat(idle.sort(order).slice(0, ROWS - busy.length));
  return { rows, groups };
}

// ---------------------------------------------------------------- stopping one

// $1: stop or check; $2: the pid; $3 its start and $4 its comm, as the
// reading saw them; the rest: the shells' pids of this machine's Herdr
// terminals. The process now (same(): a Mac: ps, its words compared one
// space apart, as ps pads a day under 10; Linux: /proc/<pid>/stat): gone (no
// such pid), other (another program has that pid now: pids get used again),
// check: there. Stop also wants it under one of those shells still (loose:
// not), then asks it to end (kill -TERM): sent, or failed and why. Its
// parents are walked first and it's looked at last, right before the kill
// (a pid used again while they were walked is still caught). set -f: a * or
// ? in a name is only a character.
export const STOP_SH = [
  "export LC_ALL=C",
  "set -f",
  "PATH=$PATH:/usr/sbin:/sbin",
  "P=${RAM_PROC:-/proc}",
  "mode=$1 pid=$2 start=$3 name=$4",
  "shift 4",
  'shells=" $* "',
  'case "$pid" in ""|*[!0-9]*) echo gone; exit 0 ;; esac',
  '[ "$pid" -gt 1 ] || { echo gone; exit 0; }',
  'if [ -r "$P/stat" ]; then',
  "  same() {",
  '    read -r line < "$P/$pid/stat" 2>/dev/null || { echo gone; exit 0; }',
  '    comm=${line#*\\(}; comm=${comm%) *}',
  "    set -- ${line##*) }",
  '    [ "$comm" = "$name" ] && [ "${20}" = "$start" ] || { echo other; exit 0; }',
  "    ppid=$2",
  "  }",
  "  same",
  '  [ "$mode" = check ] && { echo there; exit 0; }',
  "  q=$ppid i=0 under=",
  '  while [ "$i" -lt 64 ] && [ "$q" -gt 1 ]; do',
  '    case "$shells" in *" $q "*) under=1; break ;; esac',
  '    read -r l < "$P/$q/stat" 2>/dev/null || break',
  "    set -- ${l##*) }",
  "    q=$2 i=$((i + 1))",
  "  done",
  "else",
  "  same() {",
  '    now=$(ps -o lstart= -o comm= -p "$pid" 2>/dev/null)',
  '    [ -n "$now" ] || { echo gone; exit 0; }',
  "    set -- $now",
  '    got="$1 $2 $3 $4 $5"',
  "    shift 5",
  '    [ "$got" = "$start" ] && [ "$*" = "$name" ] || { echo other; exit 0; }',
  "  }",
  '  set -- $start; start="$*"',
  '  set -- $name; name="$*"',
  '  [ "$mode" = check ] && { same; echo there; exit 0; }',
  "  under=$(ps -A -o pid=,ppid= | awk -v p=\"$pid\" -v s=\"$shells\" " +
    "'{ up[$1] = $2 } END { q = up[p]; for (i = 0; i < 64 && q > 1; i++) { if (index(s, \" \" q \" \")) { print 1; exit } q = up[q] } }')",
  "fi",
  "same",
  '[ -n "$under" ] || { echo loose; exit 0; }',
  'if err=$(kill -TERM "$pid" 2>&1); then echo sent; else echo "failed $err"; fi'].join("\n");

// ---------------------------------------------------------------- words and numbers

// The computer, in words: "this Mac", "this computer" (Linux, as RAM's
// Monitor section and Files say it), as the reading said, else as the
// window's platform says.
export const machineWord = (system, platform) => (system ?? (platform === "macos" ? "mac" : "linux")) === "mac" ? "this Mac" : "this computer";
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// A bar's color at P %, as its number says it (rounded): amber over
// AMBER_AT, red over RED_AT, else none (plain).
export function levelColor(p) {
  if (p === null || p === undefined) return null;
  const n = Math.round(p);
  return n > RED_AT ? RED : n > AMBER_AT ? AMBER : null;
}
// The memory bar's color for reading R: a Mac's by its pressure (warning
// amber, critical red, normal or not known plain: a Mac keeps most of its
// memory in use, so how full it is says little), Linux's as CPU's.
export function memColor(r) {
  if (!r || r.error || !r.mem) return null;
  if (r.system !== "mac") return levelColor(memPct(r.mem));
  return r.mem.pressure === 4 ? RED : r.mem.pressure === 2 ? AMBER : null;
}
// Memory in GB (binary, as Activity Monitor writes them): 14.9, 18; under one, MB.
export function bytesWord(n) {
  const gb = n / 1073741824;
  if (gb >= 1) { const one = Math.round(gb * 10) / 10; return `${Number.isInteger(one) ? one : one.toFixed(1)} GB`; }
  return `${Math.max(0, Math.round(n / 1048576))} MB`;
}
const gbOf = n => { const one = Math.round(n / 1073741824 * 10) / 10; return Number.isInteger(one) ? String(one) : one.toFixed(1); };
// A program's CPU (% of one core): whole numbers from 10, a tenth below (8%, 0.4%).
export function shareWord(p) {
  if (p >= 9.95) return `${Math.round(p)}%`;
  if (p < 0.05) return "0%";
  const one = Math.round(p * 10) / 10;
  return `${Number.isInteger(one) ? one : one.toFixed(1)}%`;
}
// The memory's share of all of it, for its bar.
export const memPct = mem => mem && mem.total > 0 ? Math.min(100, 100 * mem.used / mem.total) : null;
// How long ago (MS), short.
const agoWord = ms => ms < 60000 ? `${Math.round(ms / 1000)} s` : ms < 3600000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 3600000)} h`;
// A row's name, and how many when it's several (×3).
export const rowName = g => g.n > 1 ? `${g.name} \u00d7${g.n}` : g.name;
// CPU and memory as words: "CPU 34% of 11 cores", "memory 14.9 of 18 GB"
// (a Mac's with its pressure: ", pressure normal"); "CPU ?" for one that
// couldn't be read (the reading's missing says which program didn't
// answer), "CPU …" for one not read yet (a sampler just started has no
// second yet).
const lostCpu = r => Boolean(r?.error) || (r?.missing ?? []).some(m => m.includes("CPU"));
const lostMem = r => Boolean(r?.error) || (r?.missing ?? []).some(m => m.includes("memory"));
const cpuWords = r => r.cpu === null ? `CPU ${lostCpu(r) ? "?" : "\u2026"}` : `CPU ${Math.round(r.cpu)}%${r.cores ? ` of ${r.cores} cores` : ""}`;
const pressureWords = r => r.system === "mac" && PRESSURE[r.mem?.pressure] ? `, pressure ${PRESSURE[r.mem.pressure]}` : "";
const memWords = r => r.mem ? `memory ${gbOf(r.mem.used)} of ${gbOf(r.mem.total)} GB${pressureWords(r)}` : `memory ${lostMem(r) ? "?" : "\u2026"}`;
const missingWords = r => r.missing?.length ? ` \u00b7 couldn't read ${r.missing.join(" or ")}` : "";
// The gauge's hint: the computer, CPU and memory, the busiest three (from a
// programs reading at most FRESH_MS old; reading… while one is wanted), and
// what a click does. R: GAUGE.reading; ROWS: GAUGE.rows.
export function gaugeWords(r, rows, platform, now = Date.now(), want = false) {
  const where = cap(machineWord(r?.system ?? null, platform));
  if (!r) return `${where}: CPU and memory: reading\u2026 \u00b7 Click: the busiest programs`;
  if (r.error) return `${where}: CPU and memory couldn't be read (${r.error}) \u00b7 Click: the busiest programs`;
  const age = now - r.at > 6000 ? ` (read ${agoWord(now - r.at)} ago)` : "";
  const fresh = r.programs && now - r.programs <= FRESH_MS ? rows : null;
  const top = (fresh ?? []).slice(0, 3).map((g, i) => `${rowName(g)} ${shareWord(g.cpu)}${i === 0 ? " of a core" : ""}`);
  const busy = top.length ? ` \u00b7 busiest: ${top.join(", ")}` : want ? " \u00b7 busiest: reading\u2026" : "";
  return `${where}${age}: ${cpuWords(r)} \u00b7 ${memWords(r)}${busy}${missingWords(r)} \u00b7 Click: the busiest programs`;
}
// What Stop did, while it's fresh (NOTE_MS), else null.
export const freshNote = (note, now = Date.now()) => note?.text && now - (Number(note.at) || 0) < NOTE_MS ? note : null;
// A note's color: red for what failed, amber for what didn't end, else muted.
export const noteColor = (n, t) => n.level === "error" ? RED : n.level === "warn" ? AMBER : t.muted;

// ---------------------------------------------------------------- the window

// The window (a dialog over the window), from the strip's copy: a click on
// the gauge, ^b u. As wide as its rows want (USAGE_WIN_W), or most of a
// window too narrow for that (STRIP_W: the strip's width, the window's); W
// in its props: that width in px, until it measures its own. As tall as
// what it holds (up to most of the window, as Herdr opens a dialog with no
// height: its rows scroll in a short one).
export const USAGE_WIN_W = 600;
export function openUsage(stripW = 0) {
  const at = Date.now();
  setShared(USAGE_TOP, at);
  const share = stripW > 0 && stripW < USAGE_WIN_W / 0.94;
  openOverlay({ mod: "ram", kind: "dialog", width: share ? 0.94 : USAGE_WIN_W, props: { role: "usage", at, w: share ? stripW * 0.94 : USAGE_WIN_W } });
}
// Whether the window is open: its copy says so here, and it's the newest.
export const usageOpen = () => GAUGE.window !== null && GAUGE.window === shared(USAGE_TOP);

// How often the open window looks for a newer reading (it can't be told:
// another copy's task can't draw it).
export const POLL_MS = 250;
const NAME_W = 190 * U, CPU_W = 46 * U, MEM_W = 62 * U, STOP_W = 50 * U, ROW_H = 24 * U;
// What a row takes besides its name and its place: its columns, their gaps,
// the list's padding and its own. The name gives way to a narrow window
// (down to nothing, never past the window's edge); the place takes what's left.
const LIST_PX = 10 * U, ROW_PX = 6 * U, COL_GAP = 8 * U;
export const USAGE_FIXED_W = 2 * (LIST_PX + ROW_PX) + CPU_W + MEM_W + STOP_W + 4 * COL_GAP;
export const usageNameW = width => Math.max(0, Math.min(NAME_W, width - USAGE_FIXED_W));

export class UsageView {
  constructor(cx) {
    this.at = props()?.at ?? 0;
    GAUGE.window = this.at;
    this.leaving = false;
    this.closed = false;
    // The lit row, by its key (rows move every 2 s: a key stays with its
    // program); the press's row (its click acts on what it pressed).
    this.lit = null;
    this.pressed = null;
    // The lit row as last drawn ({ key, at: its place, -1 not there }; while
    // the rows are held, as last drawn unheld): a re-sort that moves it brings
    // it into view (render()).
    this.litSeen = null;
    // While the pointer is on the list its order holds (HELD: its keys as
    // they were as the pointer came on), so no row moves under it.
    this.held = null;
    this.names = null;
    // What d couldn't do ({ at, text }), for a moment.
    this.say = null;
    this.seen = -1;
    // Its width (design px): as it opened (less Herdr's frame), then as Herdr lays it out.
    this.width = (Number(props()?.w) || USAGE_WIN_W) - 4;
    this.scroller = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.ticks = new Ticker("usage", cx => this.poll(cx));
    this.ticks.wake(cx, Date.now() + POLL_MS);
  }
  // The keyboard back (main.js keepKeys()).
  takeKeys() { if (!this.leaving) this.handle.focus(); }
  // A newer reading: drawn again. While it's open and the window in front:
  // again a moment on (behind, no reading comes; its draw as the window
  // comes to the front wakes it: render()).
  poll(cx) {
    if (this.leaving) return Infinity;
    if (GAUGE.seq !== this.seen) cx.notify();
    return window()?.active ? Date.now() + POLL_MS : Infinity;
  }
  // The ✕, q, ^b u again, a newer window: it goes. (Esc is Herdr's: it
  // closes the dialog, and close() runs.)
  leave() {
    this.leaving = true;
    if (this.closed) return;
    this.closed = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }
  close() {
    this.leaving = true;
    this.ticks.stop();
    try { this.scroller?.release(); } catch (_) { /* gone */ }
    if (GAUGE.window === this.at) GAUGE.window = null;
  }
  // The rows: the busiest, in order; while held, the held ones in their
  // order, each as the newest reading has it (one that ended: { gone }).
  shown() {
    const rows = GAUGE.rows ?? [];
    if (!this.held) return rows;
    return this.held.map(k => GAUGE.groups.get(k) ?? { key: k, gone: true, name: this.names?.get(k) ?? "", n: 1, cpu: 0, rss: 0 });
  }
  hold(on, cx) {
    if (on && !this.held) {
      const rows = GAUGE.rows ?? [];
      this.held = rows.map(g => g.key);
      this.names = new Map(rows.map(g => [g.key, g.name]));
    } else if (!on && this.held) {
      this.held = null;
      this.names = null;
      cx.notify();
    }
  }
  // The lit row's place in ROWS (none lit, or not there: -1).
  litAt(rows) { return this.lit === null ? -1 : rows.findIndex(g => g.key === this.lit); }
  move(by, rows) {
    if (!rows.length) return;
    const i = this.litAt(rows), to = i < 0 ? (by > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + by));
    this.lit = rows[to].key;
    // (Where j or k put it is where it was last shown: the hold's end
    // compares with that place, not the one drawn before the hold; part
    // L-RAM6, the re-review's issue 2: k at the held list's top, then a
    // reading put the row back below the view, and nothing brought it in.)
    this.litSeen = { key: this.lit, at: to };
    // (In a short window the rows scroll: the lit one into view.)
    try { this.scroller.scroll_to_item(to); } catch (_) { /* not laid out yet */ }
  }
  // d, or a row's Stop: the question, for a program started in a terminal
  // of yours (else it says why not).
  ask(g, cx) {
    if (!g || g.gone || !g.stop) {
      this.say = { at: Date.now(), level: "warn", text: !g ? "Light a program started in one of your terminals first (j k)"
        : g.gone ? `${g.name || "That program"} ended: nothing to stop`
          : `${rowName(g)} wasn't started in one of your terminals: CATALYST only shows it (stopping a system's program is risky)` };
      cx.notify();
      return;
    }
    openOverlay({ mod: "ram", kind: "dialog", width: 0.44,
      props: { role: "usage-ask", pid: g.pid, start: g.start, comm: g.comm, name: g.name, where: g.term?.where ?? "a terminal" } });
  }
  key(e, cx) {
    const k = e.key, ks = e.keystroke ?? k, rows = this.shown();
    if (k === "down" || ks === "j") this.move(1, rows);
    else if (k === "up" || ks === "k") this.move(-1, rows);
    else if (ks === "d") this.ask(rows[this.litAt(rows)], cx);
    else if (ks === "q") this.leave();
    else return;
    cx.stop_propagation();
    cx.notify();
  }
  render(cx) {
    const t = theme(), w = window();
    if (this.at && shared(USAGE_TOP) !== this.at && !this.leaving) { this.leaving = true; cx.timer.after(0, () => this.leave()); }
    // Its question closed since it opened (USAGE_ASKED): the keyboard back
    // here, once a close, after this draw (a draw can't take it).
    const asked = shared(USAGE_ASKED), askedId = asked ? `${asked.at}:${asked.n}` : null;
    if (asked?.at >= this.at && askedId !== this.askedId) { this.askedId = askedId; cx.timer.after(0, () => this.takeKeys()); }
    // (Its look for a newer reading stops while the window is behind; this draw, in front again, starts it.)
    if (!this.leaving && w?.active) this.ticks.wake(cx, Date.now() + POLL_MS);
    this.seen = GAUGE.seq;
    const r = GAUGE.reading, rows = this.shown(), lit = this.litAt(rows), nameW = usageNameW(this.width);
    // (A re-sort moved the lit row with its program, as rows move every 2 s
    // while the pointer isn't on them, and as it leaves them: into view as j
    // and k bring it. Herdr reveals a row only when it's out of view, taking
    // the request at this draw's layout. Not for a row j, k or a click lit,
    // nor while the pointer holds the rows, as the list would scroll under it
    // (part L-RAM4). Held, the place last drawn unheld is kept for the hold's
    // end: hold() takes the newest reading's order, which can be newer than
    // the one drawn, so the held rows may have moved it already.)
    if (lit >= 0 && !this.held && this.lit === this.litSeen?.key && lit !== this.litSeen.at) {
      try { this.scroller.scroll_to_item(lit); } catch (_) { /* gone */ }
    }
    if (!this.held || this.lit !== this.litSeen?.key) this.litSeen = { key: this.lit, at: lit };
    const close = hint(div().id("usage-close").size(24 * U).flex_none().flex().items_center().justify_center().rounded(3)
      .text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "usage-close", "Close the window", "escape")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.leave(); })
      .child(svg("mods/pane/close.svg").size(14 * U));
    const head = h_flex().id("usage-head").h(40 * U).flex_none().px(16 * U).gap(10 * U).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(13 * U).font_semibold().text_color(t.foreground).child("Busiest programs"))
      .child(div().id("usage-summary").flex_1().min_w(0).truncate().text_size(11 * U).text_color(t.muted).child(this.summary(r, w?.platform)))
      .child(close);
    const cols = h_flex().id("usage-cols").h(18 * U).flex_none().px(LIST_PX + ROW_PX).gap(COL_GAP).items_center().text_size(10 * U).text_color(t.dim)
      .child(div().w(nameW).flex_none().truncate().child("program"))
      .child(div().flex_1().min_w(0).truncate().child("where"))
      .child(hint(div().id("usage-col-cpu").w(CPU_W).flex_none().flex().justify_end(), "usage-col-cpu",
        "CPU: each program's share of one core over the last second (100% is a whole core)").child("CPU"))
      .child(div().w(MEM_W).flex_none().flex().justify_end().child("memory"))
      .child(div().w(STOP_W).flex_none());
    // (In a short window the rows give way and scroll; the rest stays: the
    // root is a column that can shrink, as Herdr's own dialogs are.)
    const list = v_flex().id("usage-rows").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroller).px(LIST_PX).py(2 * U)
      .on_hover((on, cx) => this.hold(on, cx))
      .children(rows.map((g, i) => this.row(g, i === lit, t, nameW)));
    const lost = r?.error ?? r?.missing?.find(m => m.endsWith("programs")) ?? null;
    const empty = rows.length ? null : div().id("usage-empty").flex_none().px(16 * U).py(10 * U).text_size(11.5 * U).text_color(t.dim)
      .child(lost ? `Couldn't read the programs (${lost})` : "Reading the programs\u2026");
    const note = this.noteLine(t);
    return v_flex().id("ram-usage-window").size_full().min_h(0).bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .on_size_change((size, cx) => {
        const width = size.width / (settings()?.zoom || 1);
        if (Math.abs(width - this.width) >= 1) { this.width = width; cx.notify(); }
      })
      .child(head).child(cols).child(list)
      .children(empty ? [empty] : [])
      .children(note ? [note] : [])
      .child(div().flex_none().px(12 * U).pb(6 * U)
        .child(hintLine([["j k", "move"], ["d", "stop the lit one (asks first)"], ["escape", "close"]])));
  }
  // The head's line: the computer (PLATFORM: the window's), CPU and memory, as the gauge's hint says them.
  summary(r, platform) {
    const where = cap(machineWord(r?.system ?? null, platform));
    if (!r) return `${where} \u00b7 reading\u2026`;
    if (r.error) return `${where} \u00b7 couldn't read them (${r.error})`;
    return `${where} \u00b7 ${cpuWords(r)} \u00b7 ${memWords(r)}${missingWords(r)}`;
  }
  // What Stop did (shared USAGE_NOTE, while fresh), else what d couldn't do (for 6 s).
  noteLine(t) {
    const n = freshNote(shared(USAGE_NOTE)) ?? (this.say && Date.now() - this.say.at < 6000 ? this.say : null);
    return n ? div().id("usage-note").flex_none().px(16 * U).py(4 * U).text_size(11 * U).text_color(noteColor(n, t)).child(n.text) : null;
  }
  row(g, lit, t, nameW = NAME_W) {
    const id = `usage-row-${g.key}`, can = Boolean(g.stop) && !g.gone, where = g.term?.where ?? "";
    const tip = g.gone ? `${g.name}: it ended` : `${rowName(g)}: ${shareWord(g.cpu)} of a core, ${bytesWord(g.rss)}`
      + (g.n > 1 ? ` (${g.n} programs of that name)` : ` \u00b7 pid ${g.pid}`)
      + (where ? ` \u00b7 in ${where}` : " \u00b7 not started in one of your terminals: only shown") + " \u00b7 Click: light it";
    const stopId = `usage-stop-${g.key}`;
    const stopButton = can ? hint(h_flex().id(stopId).w(STOP_W).h(18 * U).flex_none().gap(4 * U).items_center().justify_center()
      .rounded(2).border(1).border_color(t.input).text_size(10.5 * U).text_color(t.muted).cursor_pointer()
      .hover(st => st.border_color(RED).text_color(RED)), stopId, `Stop ${g.name} (pid ${g.pid}) \u00b7 Click: it asks first`, "d", 1)
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.pressed = `stop:${g.key}`; })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        const was = this.pressed;
        this.pressed = null;
        if (was !== `stop:${g.key}`) return;
        this.lit = g.key;
        // (One that ended since this row was drawn: said so, nothing asked.)
        this.ask(GAUGE.groups.get(g.key) ?? { ...g, gone: true }, cx);
        cx.notify();
      })
      .child(div().child("stop")).child(div().text_size(9.5 * U).text_color(t.dim).child(keyText("d")))
      : div().w(STOP_W).flex_none();
    return hint(h_flex().id(id).h(ROW_H).flex_none().px(ROW_PX).gap(COL_GAP).items_center().rounded(2)
      .when(lit, el => el.bg(t.selected)).when(!lit, el => el.hover(st => st.bg(t.hover))).cursor_pointer(), id, tip)
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.pressed = g.key; })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        const was = this.pressed;
        this.pressed = null;
        if (was === g.key) { this.lit = g.key; cx.notify(); }
      })
      .child(div().w(nameW).flex_none().truncate().text_size(11.5 * U).text_color(g.gone ? t.dim : t.foreground).child(rowName(g)))
      .child(div().flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(CYAN).child(where))
      .child(div().w(CPU_W).flex_none().flex().justify_end().text_size(11 * U).text_color(g.gone ? t.dim : t.foreground)
        .child(g.gone ? "ended" : shareWord(g.cpu)))
      .child(div().w(MEM_W).flex_none().flex().justify_end().text_size(11 * U).text_color(t.muted).child(g.gone ? "" : bytesWord(g.rss)))
      .child(stopButton);
  }
}

// ---------------------------------------------------------------- the question before Stop

// How many questions closed (every copy shares this module): two closes in
// one millisecond are two (USAGE_ASKED).
let asksClosed = 0;

// As Rift's question (rift.js RiftAsk): what will happen, to what; y or
// Enter stops it, n, Esc or a click outside keeps it. The answer goes to the
// strip's copy (USAGE_STOP), which looks at the program once more before it
// asks it to end.
export class UsageAsk {
  constructor(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.answered = false;
  }
  answer(yes) {
    if (this.answered) return;
    this.answered = true;
    const p = props() ?? {};
    if (yes) setShared(USAGE_STOP, { at: Date.now(), pid: p.pid, start: p.start, comm: p.comm, name: p.name, where: p.where });
    if (p.overlay) closeOverlay(p.overlay);
  }
  // Esc is Herdr's (it closes the dialog), and so is a click outside it: both
  // keep it. However it closes, the window under it takes the keyboard back.
  close() {
    this.answered = true;
    setShared(USAGE_ASKED, { at: Date.now(), n: ++asksClosed });
  }
  key(e, cx) {
    const k = e.key, ch = e.key_char;
    if (k === "enter" || ch === "y") this.answer(true);
    else if (k === "escape" || ch === "n") this.answer(false);
    else return;
    cx.stop_propagation();
  }
  render() {
    const t = theme(), p = props() ?? {};
    const button = (id, label, key, yes) => hint(h_flex().id(id).h(26 * U).px(12 * U).gap(6 * U).flex_none().items_center().rounded(3)
      .bg(yes ? RED : t.raised).text_color(yes ? "#2a0f14" : t.foreground)
      .cursor_pointer().hover(st => st.opacity(0.85)), id, `${label} \u00b7 Click: ${yes ? `ask ${p.name} to end` : "leave it running"}`, key)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.answer(yes); })
      .child(div().text_size(12 * U).font_semibold().child(label))
      .child(div().text_size(10.5 * U).opacity(0.75).child(key));
    return v_flex().id("ram-usage-ask").size_full().bg(t.popover).track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(v_flex().flex_none().p(16 * U).gap(8 * U)
        .child(div().id("usage-ask-text").flex_none().text_size(13.5 * U).font_semibold().text_color(t.foreground)
          .child(`Stop ${p.name ?? ""} (pid ${p.pid ?? "?"}, in ${p.where ?? "a terminal"})?`))
        .child(div().id("usage-ask-note").flex_none().text_size(11 * U).text_color(t.dim)
          .child("It's asked to end (SIGTERM): most programs save what they must and quit. Its terminal stays open."))
        .child(h_flex().flex_none().gap(8 * U).items_center()
          .child(button("usage-ask-yes", "Stop", "y", true))
          .child(button("usage-ask-no", "Keep it", "n", false))))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(hintLine([["y", "stop it"], ["n", "keep it"], ["escape", "keep it"]])));
  }
}

// ---------------------------------------------------------------- the gauge in the strip

// Its widths: whole (CPU over MEM, each with its bar and its number), the
// words and numbers without the bars, the numbers alone (the strip gives
// way: main.js strip()). Each text's box is a px wider than 0.6 em a
// character, as GPUI rounds a run of glyphs up.
const LABEL_T = 8.5 * U, NUM_T = 9 * U, PAD = 5 * U, GAP = 3 * U;
export const GAUGE_LABEL_W = Math.ceil(textW("MEM", LABEL_T)) + 1, GAUGE_NUM_W = Math.ceil(textW("100%", NUM_T)) + 1, GAUGE_BAR_W = 30 * U;
export const GAUGE_W = {
  full: 2 + 2 * PAD + GAUGE_LABEL_W + GAP + GAUGE_BAR_W + GAP + GAUGE_NUM_W,
  numbers: 2 + 2 * PAD + GAUGE_LABEL_W + GAP + GAUGE_NUM_W,
  tiny: 2 + 2 * PAD + GAUGE_NUM_W,
};
// The gauge (FORM: full, numbers or tiny) for reading R: CPU over MEM, each
// a bar (its fill as wide as its share) and its number, amber over AMBER_AT
// and red over RED_AT (a Mac's memory by its pressure: memColor()); … before
// the first reading, ? for one that couldn't be read. TIP: its hint, KEY ^b
// u's; ON_HOVER and ON_CLICK.
export function gauge(r, form, tip, key, onHover, onClick) {
  const t = theme();
  const cpu = r && !r.error ? r.cpu : null, mem = r && !r.error ? memPct(r.mem) : null;
  const row = (id, label, p, lost, color) => {
    const el = h_flex().id(id).h(10 * U).flex_none().gap(GAP).items_center();
    if (form !== "tiny") el.child(div().w(GAUGE_LABEL_W).flex_none().text_size(LABEL_T).text_color(t.dim).child(label));
    if (form === "full") el.child(div().id(`${id}-bar`).w(GAUGE_BAR_W).h(3 * U).flex_none().rounded(1).bg(t.raised).overflow_hidden()
      .child(div().id(`${id}-fill`).h_full().w(p === null ? 0 : GAUGE_BAR_W * Math.min(100, Math.max(0, p)) / 100).bg(color ?? t.muted)));
    return el.child(div().id(`${id}-num`).w(GAUGE_NUM_W).flex_none().flex().justify_end().text_size(NUM_T)
      .text_color(color ?? (p === null ? t.dim : t.muted)).child(p === null ? (lost ? "?" : "\u2026") : `${Math.round(p)}%`));
  };
  return hint(v_flex().id("ram-usage").w(GAUGE_W[form]).h(26 * U).flex_none().px(PAD).justify_center().gap(2 * U).rounded(2)
    .border(1).border_color(t.input).cursor_pointer().hover(st => st.bg(t.hover)), "ram-usage", tip, key, 0, onHover)
    .on_mouse_down("left", stop)
    .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
    .child(row("ram-usage-cpu", "CPU", cpu, lostCpu(r), levelColor(cpu)))
    .child(row("ram-usage-mem", "MEM", mem, lostMem(r), mem === null ? null : memColor(r)));
}
