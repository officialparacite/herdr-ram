// Files' keys: yazi's (github.com/sxyazi/yazi, its default keymap), with
// RAM's own few and Finder's ⌘ keys beside them. One table says what each
// key does (files.js run()), what the which-key box lists after a first key,
// and what RAM's key list shows (keys.js). They only work while Files has
// the keyboard (a click in it, ^b F or ^b h). Each entry: [keys, action,
// words, group]. A key is written as spell() spells an event: "j", "G"
// (shift-g), "?" (the character typed), "ctrl-d", "cmd-c", "space", "enter",
// "escape", "f1"; two keys with a space between ("g g"). LINUX_ONLY: keys
// for Linux (^Insert, ⇧Insert and ^x: its universal copy, paste and cut);
// the key list leaves them out on a Mac. MAC_ONLY: keys that never reach
// Herdr on Linux, where Omarchy keeps them for itself (Super+Backspace: d
// does the same there); the key list leaves them out on Linux. ON: the
// keys an entry has on one system only, where the other gives that key to
// another entry (rowKeys()): on Linux ^c copies and ^v pastes (^x cuts),
// as Linux's file managers have them, and Omarchy sends a person's Super-C,
// Super-V and Super-X to Herdr's window as those (round 17 fix4c: the PC's
// run 4c, its clipboard binds); on a Mac ^c goes back to the terminal, as
// q does (⌘C copies there). On screen a key is as keyText() writes it
// (ui.js, keytext.js).
import { keyText, isMac } from "./ui.js";

export const LINUX_ONLY = new Set(["ctrl-insert", "shift-insert", "ctrl-x"]);
export const MAC_ONLY = new Set(["cmd-backspace"]);
export const ON = { linux: { yank: ["ctrl-c"], paste: ["ctrl-v"] }, mac: { quit: ["ctrl-c"] } };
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
  [["@"], "machines", "another machine", "CATALYST"],
  [["t t"], "terminal", "a terminal here", "CATALYST"],
  [["t s"], "space", "this folder as a new space", "CATALYST"],
  [["~", "f1"], "keys", "Files' keys (^b ? has every key)", "Other"],
  [["q"], "quit", "back to the terminal", "Other"],
];

// The first keys of two-key commands: after one, the which-key box lists the rest.
export const CHORDS = { g: "go", c: "copy", ",": "sort", t: "open" };
// An event's key, spelled as FILE_KEYS writes it: the character typed when
// there is one (so shift-slash is "?" and shift-2 is "@"), else the key's own
// name ("space", "enter", "down"), with cmd-, ctrl- or alt- in front.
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
// Entry X's keys on this system (MAC: a Mac's), from its table's ON: its
// own, with that system's own after the first.
export function keysOn(x, on, mac = isMac()) {
  const more = on[mac ? "mac" : "linux"]?.[x[1]];
  return more ? [x[0][0], ...more, ...x[0].slice(1)] : x[0];
}
export const rowKeys = (x, mac = isMac()) => keysOn(x, ON, mac);
// The entry KEY (one spelling, or "g h") runs on this system, or null.
export const entryOf = (key, mac = isMac()) => FILE_KEYS.find(x => rowKeys(x, mac).includes(key)) ?? null;
// After first key FIRST: [second key, words] for each command it starts.
export const chordKeys = first => FILE_KEYS.flatMap(x => x[0].filter(k => k.startsWith(`${first} `))
  .map(k => [k.slice(first.length + 1), x[2]]));

// [key, words] pairs with each key written for the screen (keyText()).
export const written = pairs => pairs.map(([k, what]) => [keyText(k), what]);
// The hint bar's keys (the main ones; ^b ? has them all), by what's going on.
export function barKeys(state) {
  if (state.typing === "find") return written([["enter", "keep it (n N: next, previous)"], ["escape", "stop typing"]]);
  if (state.typing === "filter") return written([["enter", "keep the filter"], ["escape", "stop typing (Esc again clears it)"]]);
  if (state.typing) return written([["enter", "done"], ["escape", "cancel"]]);
  if (state.chord) return written([[state.chord, `${CHORDS[state.chord]}: a second key (the box lists them)`], ["escape", "cancel"]]);
  if (state.visual) return written([["j k", state.visual === "unset" ? "unmark as you move" : "mark as you move"], ["y", "copy"], ["x", "cut"],
    ["d", "trash"], ["escape", "done"]]);
  if (state.find) return written([["n N", "next, previous match"], ["escape", "stop finding"], ["j k", "move"], ["space", "mark"], ["y", "copy"],
    ["d", "trash"], ["~", "Files' keys"]]);
  return written([["j k", "move"], ["h l", "out/in"], ["space", "mark"], ["y", "copy"], ["x", "cut"], ["p", "paste"], ["d", "trash"],
    ["a", "new"], ["r", "rename"], ["u", "undo"], ["/", "find"], ["z", "jump"], ["c", "copy path\u2026"], ["g", "go\u2026"],
    ["~", "Files' keys"], ["q", "back"]]);
}
