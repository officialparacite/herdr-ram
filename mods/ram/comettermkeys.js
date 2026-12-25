// comet-term's keys: shown in RAM's key list (^b ?), under the "comet-term"
// section. Each entry: [keys, words, group]. Keys are written in keytext.js's
// canonical form ("ctrl-e", "shift-enter", "ctrl-x ctrl-e", "escape") so
// writeKey() formats them identically across the key list and the hint bar.
export const COMET_TERM_KEYS = [
  [["enter", "ctrl-j", "ctrl-m"], "run command", "Prompt"],
  [["shift-enter"], "insert newline (multi-line prompt)", "Prompt"],
  [["ctrl-x ctrl-e", "alt-v"], "edit prompt in $EDITOR (or v in Normal)", "Prompt"],
  [["ctrl-c"], "dismiss suggestions, stop command, or clear prompt", "Prompt"],
  [["ctrl-d"], "delete char forward (or exit shell on empty prompt)", "Prompt"],
  [["ctrl-l"], "clear command blocks", "Prompt"],
  [["ctrl-g"], "dismiss suggestions or block focus", "Prompt"],
  [["ctrl-b t"], "toggle classic Ghostty / modern comet-term view", "Prompt"],

  [["tab"], "complete / next suggestion", "Completion & Ghost Text"],
  [["shift-tab"], "previous suggestion", "Completion & Ghost Text"],
  [["ctrl-e", "right"], "accept full ghost suggestion (or end of line)", "Completion & Ghost Text"],
  [["ctrl-f", "ctrl-right"], "accept next ghost word (or forward char)", "Completion & Ghost Text"],

  [["ctrl-r"], "fuzzy history search (loads into prompt)", "Pickers & History"],
  [["ctrl-t"], "fuzzy file search (inserts absolute path)", "Pickers & History"],
  [["up", "ctrl-p"], "previous command in history (or line up)", "Pickers & History"],
  [["down", "ctrl-n"], "next command in history (or line down)", "Pickers & History"],

  [["ctrl-a", "home"], "start of line", "Line Editing"],
  [["ctrl-e", "end"], "end of line", "Line Editing"],
  [["ctrl-h", "backspace"], "delete char backward", "Line Editing"],
  [["ctrl-w", "ctrl-backspace", "alt-backspace"], "delete word backward", "Line Editing"],
  [["ctrl-u"], "kill to start of line", "Line Editing"],
  [["ctrl-k"], "kill to end of line", "Line Editing"],
  [["ctrl-y"], "yank (paste) last killed text", "Line Editing"],
  [["ctrl-_"], "undo", "Line Editing"],

  [["escape", "ctrl-["], "enter vi Normal mode (or dismiss popup)", "Vi Normal Mode"],
  [["i", "a", "I", "A", "o", "O"], "return to Insert mode (here / after / line / newline)", "Vi Normal Mode"],
  [["h", "j", "k", "l"], "move left / down / up / right", "Vi Normal Mode"],
  [["w", "b", "e", "0", "^", "$"], "word & line motions", "Vi Normal Mode"],
  [["v"], "edit prompt in $EDITOR", "Vi Normal Mode"],
  [["d", "c", "y", "p", "P", "x", "X"], "delete / change / yank to clipboard / paste", "Vi Normal Mode"],
  [["u"], "undo", "Vi Normal Mode"],
];
