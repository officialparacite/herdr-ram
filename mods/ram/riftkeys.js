// Rift's keys. They follow Files' (yazi's) wherever the two do the same
// thing, so one key means one thing everywhere in RAM: j k move, h l out and
// in, Space marks, v marks as you move, f filters, S searches the content,
// @ picks where to look, Esc takes one thing off at a time, q goes back, ~
// lists Rift's keys. Rift's own few are for its diff: m reviews (stages), d
// throws away what isn't reviewed, b goes round diff, todo and show, w wraps
// long lines and | puts the diff side by side.
//   One table says what each key does (rift.js run()), what the box after a
//   first key lists, what the window's hint bar shows, and what RAM's key
//   list (^b ?) says. Each entry: [keys, action, words, group]; a key is
//   spelled as filekeys.js spells an event, and two keys have a space
//   between them.
import { spell, keyWord } from "./filekeys.js";

export const RIFT_KEYS = [
  [["j", "down"], "next", "down", "Move"],
  [["k", "up"], "prev", "up", "Move"],
  [["g g", "home"], "top", "to the top", "Move"],
  [["G", "end"], "bottom", "to the bottom", "Move"],
  [["ctrl-u", "shift-pageup"], "halfup", "half a page up", "Move"],
  [["ctrl-d", "shift-pagedown"], "halfdown", "half a page down", "Move"],
  [["pageup"], "pageup", "a page up", "Move"],
  [["pagedown", "ctrl-f"], "pagedown", "a page down", "Move"],
  [["h", "left"], "leave", "close the diff, or fold the space", "Move"],
  [["l", "right", "o"], "open", "open the file's diff, or a place's lines (again: close it); several stay open", "Move"],
  [["space"], "toggle", "mark it, then down (in a change: tick it in or out)", "Select"],
  [["v"], "visual", "mark as you move", "Select"],
  [["V"], "unset", "unmark as you move", "Select"],
  [["ctrl-a", "cmd-a"], "all", "mark every line of the open diffs (none open: every file)", "Select"],
  [["ctrl-r"], "invert", "flip the marks", "Select"],
  [["escape"], "escape", "stop, unmark, put places away, close the diffs, then back to the terminal", "Select"],
  [["y", "cmd-c", "ctrl-insert"], "yank", "copy the code", "Send and bring back"],
  [["c j"], "copyjson", "copy the JSON (the code, and where it is)", "Send and bring back"],
  [["c m"], "copymsg", "copy the path of the JSON's file", "Send and bring back"],
  [["c y"], "copycode", "copy the path of the code's file", "Send and bring back"],
  [["c c"], "copypath", "copy the file's path", "Send and bring back"],
  [["c d"], "copydir", "copy its folder's path", "Send and bring back"],
  [["c f"], "copyname", "copy its name", "Send and bring back"],
  [["p", "cmd-v", "shift-insert"], "paste", "paste below this line (a diff or a message anywhere: the whole change; file:line text on the list: those places)", "Send and bring back"],
  [["P", "shift-cmd-v"], "pasteabove", "paste above this line (over marked lines: each run gets its own copy)", "Send and bring back"],
  [["J"], "movedown", "the waiting code a line down", "Send and bring back"],
  [["K"], "moveup", "the waiting code a line up", "Send and bring back"],
  [["enter"], "keep", "keep what's waiting (Esc drops it); with nothing waiting, open as l does", "Send and bring back"],
  [["u", "cmd-z"], "undo", "undo the last thing Rift did (a change, a review, a throw-away)", "Send and bring back"],
  [["m"], "review", "reviewed: stage the change (the marked lines, or the file); again: take the review back", "Review"],
  [["d"], "discard", "throw away what isn't reviewed, after asking (the change, the marked lines, or the file)", "Review"],
  [["b"], "base", "compare: diff (not committed), todo (not reviewed), show (a commit)", "Review"],
  [["H"], "older", "an older commit (in show)", "Review"],
  [["L"], "newer", "a newer commit (in show)", "Review"],
  [["@"], "links", "the spaces shown beside this one", "Review"],
  [["/"], "find", "find (a file's path, a line's code, a place, a note)", "Find"],
  [["?"], "findback", "find, backwards", "Find"],
  [["n"], "findnext", "next found", "Find"],
  [["N"], "findprev", "previous found", "Find"],
  [["f"], "filter", "only the files whose path has these letters, in order (fuzzy)", "Find"],
  [["S"], "search", "search the lines the changes add (smart case), as places", "Find"],
  [["w"], "wrap", "wrap long lines (or scroll them sideways)", "View"],
  [["|"], "split", "side by side (a wide column)", "View"],
  [["~", "f1"], "keys", "Rift's keys (^b ? has every key)", "Other"],
  [["q", "ctrl-c"], "quit", "back to the terminal", "Other"],
];

// The first keys of two-key commands, as Files has them: after one, the box
// at the bottom lists the second keys.
export const RIFT_CHORDS = { g: "go", c: "copy" };

// A key as the table spells it. Files' spelling, except that ⇧ with ⌘ and a
// letter is kept (GPUI sends ⇧⌘V as v with both held, which Files' spelling
// reads as ⌘V): ⇧⌘V pastes above, as P does.
export const riftSpell = e => {
  const m = e?.modifiers ?? {}, k = String(e?.key ?? "");
  return m.platform && m.shift && !m.control && !m.alt && /^[a-z]$/.test(k) ? `shift-cmd-${k}` : spell(e);
};
export const riftKeyWord = keyWord;
/// The entry KEY (one spelling, or "g g") runs, or null.
export const riftEntry = key => RIFT_KEYS.find(x => x[0].includes(key)) ?? null;
/// After first key FIRST: [second key, words] for each command it starts.
export const riftChordKeys = first => RIFT_KEYS.flatMap(x => x[0].filter(k => k.startsWith(`${first} `))
  .map(k => [k.slice(first.length + 1), x[2]]));

// The hint bar's keys (the main ones; ^b ? has them all), by what's going on.
export function riftBarKeys(state) {
  if (state.typing === "find") return [["\u23ce", "keep it (n N: next, previous)"], ["Esc", "stop typing (Esc again clears it)"]];
  if (state.typing === "filter") return [["\u23ce", "keep the filter"], ["Esc", "stop typing (Esc again clears it)"]];
  if (state.chord) return [[riftKeyWord(state.chord), "a second key (the box lists them)"], ["Esc", "cancel"]];
  if (state.visual) return [["j k", state.visual === "unset" ? "unmark as you move" : "mark as you move"],
    ["Esc", "done"]];
  if (state.waiting) return state.files
    ? [["\u23ce", "keep it"], ["Esc", "drop it"], ["Space", "tick a file or a change"], ["u", "undo the last one"]]
    : [["\u23ce", "keep it"], ["Esc", "drop it"], ["J K", "move it"], ["Space", "mark"], ["u", "undo the last one"]];
  if (state.typing === "search") return [["\u23ce", "keep the places"], ["Esc", "stop typing (Esc again puts them away)"]];
  if (state.places && !state.open) return [["j k", "move"], ["\u23ce", "show its lines"], ["Esc", "put the places away"],
    ["c c", "copy its path"], ["~", "Rift's keys"], ["q", "back"]];
  if (state.show) return [["j k", "move"], ["l", "its diff"], ["H L", "older, newer"], ["b", "compare"],
    ["y", "copy"], ["~", "Rift's keys"], ["q", "back"]];
  if (state.open) return [["j k", "move"], ["Space", "mark"], ["m", "review"], ["d", "throw away"], ["y", "copy the code"],
    ["c j", "the JSON"], ["p", "paste"], ["h", "close the diff"], ["~", "Rift's keys"], ["q", "back"]];
  return [["j k", "move"], ["l", "its diff"], ["m", "review"], ["d", "throw away"], ["b", "compare"],
    ["f", "filter"], ["S", "search"], ["p", "paste a change"], ["u", "undo"], ["~", "Rift's keys"], ["q", "back"]];
}
