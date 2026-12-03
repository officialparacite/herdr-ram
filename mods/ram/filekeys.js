// Files' keys: yazi's (github.com/sxyazi/yazi, its default keymap), with
// RAM's own few and Finder's ⌘ keys beside them. One table says what each
// key does (files.js run()), what the which-key box lists after a first key,
// and what RAM's key list shows (keys.js). They only work while Files has
// the keyboard (a click in it, ^b F or ^b h). Each entry: [keys, action,
// words, group]. A key is written as spell() spells an event: "j", "G"
// (shift-g), "?" (the character typed), "ctrl-d", "cmd-c", "space", "enter",
// "escape", "f1"; two keys with a space between ("g g"). LINUX_ONLY: keys
// for Linux, where Omarchy sends Super-C, Super-V and Super-X to a terminal
// app as Ctrl-Insert, Shift-Insert and Ctrl-X (its universal copy and paste);
// the key list leaves them out on a Mac.
export const LINUX_ONLY = new Set(["ctrl-insert", "shift-insert", "ctrl-x"]);
export const FILE_KEYS = [
  [["j", "down"], "next", "down", "Move"],
  [["k", "up"], "prev", "up", "Move"],
  [["g g", "home"], "top", "to the top", "Move"],
  [["G", "end"], "bottom", "to the bottom", "Move"],
  [["ctrl-u", "shift-pageup"], "halfup", "half a page up", "Move"],
  [["ctrl-d", "shift-pagedown"], "halfdown", "half a page down", "Move"],
  [["pageup"], "pageup", "a page up", "Move"],
  [["pagedown", "ctrl-f"], "pagedown", "a page down", "Move"],
  [["h", "left"], "leave", "out, to the folder above", "Move"],
  [["l", "right"], "enter", "into the folder", "Move"],
  [["H"], "back", "back to the last folder", "Move"],
  [["L"], "forward", "forward again", "Move"],
  [["space"], "toggle", "mark it, then down", "Select"],
  [["v"], "visual", "mark as you move", "Select"],
  [["V"], "unset", "unmark as you move", "Select"],
  [["ctrl-a", "cmd-a"], "all", "mark all", "Select"],
  [["ctrl-r"], "invert", "flip the marks", "Select"],
  [["escape"], "escape", "stop, unmark, then back to the terminal", "Select"],
  [["o", "enter"], "open", "open", "Open"],
  [["O", "shift-enter"], "openwith", "open with…", "Open"],
  [["tab"], "preview", "preview", "Open"],
  [["y", "cmd-c", "ctrl-insert"], "yank", "copy", "Copy and paste"],
  [["x", "cmd-x", "ctrl-x"], "cut", "cut", "Copy and paste"],
  [["p", "cmd-v", "shift-insert"], "paste", "paste (a taken name gets _1)", "Copy and paste"],
  [["P"], "pasteover", "paste over what's there (asks first)", "Copy and paste"],
  [["Y", "X"], "unyank", "forget what was copied", "Copy and paste"],
  [["-"], "link", "link to it here", "Copy and paste"],
  [["_"], "linkrel", "link to it here, by a relative path", "Copy and paste"],
  [["c c"], "copypath", "copy its path", "Copy and paste"],
  [["c d"], "copydir", "copy its folder's path", "Copy and paste"],
  [["c f"], "copyname", "copy its name", "Copy and paste"],
  [["c n"], "copystem", "copy its name without the extension", "Copy and paste"],
  [["a"], "create", "new file (end with / for a folder)", "Change"],
  [["r"], "rename", "rename", "Change"],
  [["d", "cmd-backspace"], "trash", "to the Trash (asks first)", "Change"],
  [["D"], "delete", "delete for good (asks first)", "Change"],
  [["u", "cmd-z"], "undo", "undo", "Change"],
  [[";"], "shell", "run a command here", "Change"],
  [[":"], "shelltab", "run a command here, in a new tab", "Change"],
  [["."], "hidden", "show or hide hidden files", "View"],
  [[", m"], "sort:date", "by date", "View"],
  [[", M"], "sort:date:desc", "by date, newest", "View"],
  [[", s"], "sort:size", "by size", "View"],
  [[", S"], "sort:size:desc", "by size, biggest", "View"],
  [[", a"], "sort:alpha", "letter by letter", "View"],
  [[", A"], "sort:alpha:desc", "letter by letter, Z to A", "View"],
  [[", n"], "sort:natural", "by name", "View"],
  [[", N"], "sort:natural:desc", "by name, Z to A", "View"],
  [[", e"], "sort:ext", "by extension", "View"],
  [[", E"], "sort:ext:desc", "by extension, Z to A", "View"],
  [["/"], "find", "find", "Find"],
  [["?"], "findback", "find, backwards", "Find"],
  [["n"], "findnext", "next found", "Find"],
  [["N"], "findprev", "previous found", "Find"],
  [["f"], "filter", "filter", "Find"],
  [["s"], "searchnames", "search names (the search window)", "Find"],
  [["S"], "searchtext", "search contents (the search window)", "Find"],
  [["z"], "fzf", "jump to a file or folder (fzf)", "Jump"],
  [["Z"], "zoxide", "jump to a folder you use (zoxide)", "Jump"],
  [["g h"], "go:home", "home", "Go"],
  [["g s"], "go:space", "the space's folder (home with no space open)", "Go"],
  [["g c"], "go:config", "~/.config", "Go"],
  [["g d"], "go:downloads", "~/Downloads", "Go"],
  [["g t"], "go:trash", "the Trash", "Go"],
  [["g space"], "goto", "a path you type", "Go"],
  [["g f"], "follow", "where a link points", "Go"],
  [["@"], "machines", "another machine", "RAM"],
  [["t t"], "terminal", "a terminal here", "RAM"],
  [["t s"], "space", "this folder as a new space", "RAM"],
  [["~", "f1"], "keys", "Files' keys (^b ? has every key)", "Other"],
  [["q", "ctrl-c"], "quit", "back to the terminal", "Other"],
];

// The first keys of two-key commands: after one, the which-key box lists the rest.
export const CHORDS = { g: "go", c: "copy", ",": "sort", t: "open" };
// An event's key, spelled as FILE_KEYS writes it: the character typed when
// there is one (so shift-slash is "?" and shift-2 is "@"), else the key's own
// name ("space", "enter", "down"), with ⌘, ^ and ⌥ in front.
export function spell(e) {
  const k = String(e?.key ?? ""), m = e?.modifiers ?? {}, ch = e?.key_char;
  const typed = typeof ch === "string" && ch.length === 1 && ch !== " " && !/[\x00-\x1f\x7f]/.test(ch) ? ch : null;
  if (m.platform) return `cmd-${k}`;
  if (m.control) return `ctrl-${k}`;
  if (m.alt) return `alt-${k}`;
  if (typed) return typed;
  if (k.length > 1) return m.shift ? `shift-${k}` : k;
  return m.shift && /^[a-z]$/.test(k) ? k.toUpperCase() : k;
}
// The entry KEY (one spelling, or "g h") runs, or null.
export const entryOf = key => FILE_KEYS.find(x => x[0].includes(key)) ?? null;
// After first key FIRST: [second key, words] for each command it starts.
export const chordKeys = first => FILE_KEYS.flatMap(x => x[0].filter(k => k.startsWith(`${first} `))
  .map(k => [k.slice(first.length + 1), x[2]]));
// How the hint bar and the which-key box write a key: space → Space, ctrl-d → ^d.
export const keyWord = k => k.split(" ").map(p => ({ space: "Space", enter: "\u23ce", escape: "Esc", tab: "Tab", f1: "F1",
  up: "\u2191", down: "\u2193", left: "\u2190", right: "\u2192", pageup: "PgUp", pagedown: "PgDn", home: "Home", end: "End",
  "shift-enter": "\u21e7\u23ce", "shift-pageup": "\u21e7PgUp", "shift-pagedown": "\u21e7PgDn", "cmd-backspace": "\u2318\u232b" }[p]
  ?? p.replace(/^ctrl-/, "^").replace(/^cmd-([a-z])$/, (_, c) => `\u2318${c.toUpperCase()}`))).join(" ");

// The hint bar's keys (the main ones; ^b ? has them all), by what's going on.
export function barKeys(state) {
  if (state.typing === "find") return [["\u23ce", "keep it (n N: next, previous)"], ["Esc", "stop typing"]];
  if (state.typing === "filter") return [["\u23ce", "keep the filter"], ["Esc", "stop typing (Esc again clears it)"]];
  if (state.typing) return [["\u23ce", "done"], ["Esc", "cancel"]];
  if (state.chord) return [[keyWord(state.chord), `${CHORDS[state.chord]}: a second key (the box lists them)`], ["Esc", "cancel"]];
  if (state.visual) return [["j k", state.visual === "unset" ? "unmark as you move" : "mark as you move"], ["y", "copy"], ["x", "cut"],
    ["d", "trash"], ["Esc", "done"]];
  if (state.find) return [["n N", "next, previous match"], ["Esc", "stop finding"], ["j k", "move"], ["Space", "mark"], ["y", "copy"],
    ["d", "trash"], ["~", "Files' keys"]];
  return [["j k", "move"], ["h l", "out/in"], ["Space", "mark"], ["y", "copy"], ["x", "cut"], ["p", "paste"], ["d", "trash"],
    ["a", "new"], ["r", "rename"], ["u", "undo"], ["/", "find"], ["z", "jump"], ["c", "copy path\u2026"], ["g", "go\u2026"],
    ["~", "Files' keys"], ["q", "back"]];
}
