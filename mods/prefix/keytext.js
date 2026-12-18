// How RAM writes a key, and how a line you type in takes keys. The same file
// sits in every mod folder that writes keys or takes typing (mods/ram,
// mods/ram-menu and the ctrl-b bar's): a mod can't import another mod's
// files, so each has this copy, and verify.mjs checks the copies are the
// same. It imports nothing: what it answers depends only on what it's given,
// and MAC (a Mac's spelling when true, Linux's otherwise).
//
// A key comes as keys.json and RAM's key tables spell it: modifiers ctrl-,
// alt-, shift-, cmd- (Herdr's name for the Mac's ⌘ and for Linux's Super) and
// fn-, then the key: a character ("j", "G", "?", "-") or a name ("enter",
// "escape", "pageup", "f1"). Keys one after another (a prefix key and its
// second key, a two-key command) have a space between them: "ctrl-b d", "g g".
// Text already written (Esc, ⌘C, ^b d) comes back as it is.
//
// The symbols (writeKey: the hint bars, the which-key boxes, the menus' key
// columns, the key list, the dialogs' hint lines and the buttons): modifiers
// in Herdr's own order (ctrl, alt, shift, cmd: a Mac's ⌃⌥⇧⌘), on a Mac
// ^ ⌥ ⇧ ⌘ and on Linux ^ Alt- ⇧ Super- (Herdr's cmd- is the Super key
// there). A letter after ⌥, ⇧ or ⌘ (Alt- or Super-) is a capital, a shifted
// letter alone just its capital (G), after ^ alone it stays small (^b, as the
// user asked). Named keys: ⏎ Esc Tab Space ⌫ Del Insert ← → ↑ ↓ PgUp PgDn
// Home End F1. Arrows one after another go together (↑↓).
// The words (writeKeyWords: the search window, which writes keys as rg-fzf's
// help does): Ctrl-, Alt-, Shift- and Cmd- (Super- on Linux), the key's name
// as a word (Enter, Backspace, PageUp) and a character in capitals: Ctrl-O.

const MODS = ["ctrl", "alt", "shift", "cmd", "fn"];
// Other names keys.json takes for a modifier (GPUI's).
const ALIAS = { control: "ctrl", option: "alt", super: "cmd", win: "cmd", platform: "cmd", function: "fn" };
const STROKE = /^((?:(?:ctrl|control|alt|option|shift|cmd|super|win|platform|fn|function)-)*)(.+)$/;
// Each modifier's sign: a Mac's, and Linux's (Herdr's cmd- is the Super key there).
const SIGNS = {
  mac: { ctrl: "^", alt: "\u2325", shift: "\u21e7", cmd: "\u2318", fn: "Fn-" },
  linux: { ctrl: "^", alt: "Alt-", shift: "\u21e7", cmd: "Super-", fn: "Fn-" },
};
const NAMES = { backspace: "\u232b", delete: "Del", enter: "\u23ce", escape: "Esc", tab: "Tab", space: "Space", insert: "Insert",
  left: "\u2190", right: "\u2192", up: "\u2191", down: "\u2193", pageup: "PgUp", pagedown: "PgDn", home: "Home", end: "End" };
const WORDS = { ctrl: "Ctrl", alt: "Alt", shift: "Shift", fn: "Fn" };
const NAME_WORDS = { backspace: "Backspace", delete: "Delete", enter: "Enter", escape: "Esc", tab: "Tab", space: "Space",
  insert: "Insert", left: "Left", right: "Right", up: "Up", down: "Down", pageup: "PageUp", pagedown: "PageDown", home: "Home",
  end: "End" };
const ARROW = /^[\u2190-\u2193]$/;

// One keystroke taken apart: its modifiers (in MODS' order) and its key; or
// null for text that isn't one (already written, or empty).
function parse(stroke) {
  const m = STROKE.exec(stroke);
  if (!m || !m[2]) return null;
  const held = new Set(m[1].split("-").filter(Boolean).map(x => ALIAS[x] ?? x));
  return { mods: MODS.filter(x => held.has(x)), key: m[2] };
}

function writeStroke(stroke, mac) {
  const p = parse(stroke);
  if (!p) return stroke;
  let { mods, key } = p;
  if (/^[a-z]$/.test(key)) {
    if (mods.length === 1 && mods[0] === "shift") { key = key.toUpperCase(); mods = []; }
    else if (mods.some(x => x !== "ctrl")) key = key.toUpperCase();
  } else key = NAMES[key] ?? (/^f\d{1,2}$/.test(key) ? key.toUpperCase() : key);
  const signs = SIGNS[mac ? "mac" : "linux"];
  return mods.map(x => signs[x]).join("") + key;
}

// K written as RAM writes keys (see the top). "" for none.
export function writeKey(k, mac) {
  const out = [];
  for (const s of String(k ?? "").split(" ")) {
    const w = writeStroke(s, mac);
    if (out.length && ARROW.test(w) && /^[\u2190-\u2193]+$/.test(out[out.length - 1])) out[out.length - 1] += w;
    else out.push(w);
  }
  return out.join(" ");
}

// K in words, as the search window writes keys: Ctrl-O, Alt-Shift-W, Esc.
export function writeKeyWords(k, mac) {
  return String(k ?? "").split(" ").map(s => {
    const p = parse(s);
    if (!p) return s;
    const key = NAME_WORDS[p.key] ?? (/^f\d{1,2}$/.test(p.key) ? p.key.toUpperCase() : [...p.key].length === 1 ? p.key.toUpperCase() : p.key);
    return [...p.mods.map(x => x === "cmd" ? (mac ? "Cmd" : "Super") : WORDS[x]), key].join("-");
  }).join(" ");
}

// ---------------------------------------------------------------- a line you type in

const isLow = c => c >= 0xdc00 && c <= 0xdfff;
const before = (v, at) => (at > 1 && isLow(v.charCodeAt(at - 1)) ? at - 2 : Math.max(0, at - 1));
const after = (v, at) => (at < v.length - 1 && isLow(v.charCodeAt(at + 1)) ? at + 2 : Math.min(v.length, at + 1));
const WORD = /[\p{L}\p{N}_]/u;
// Where the word before AT starts, and where the word from AT ends.
export function wordBack(v, at) {
  let i = at;
  while (i > 0 && !WORD.test(v[i - 1])) i--;
  while (i > 0 && WORD.test(v[i - 1])) i--;
  return i;
}
export function wordOn(v, at) {
  let i = at;
  while (i < v.length && !WORD.test(v[i])) i++;
  while (i < v.length && WORD.test(v[i])) i++;
  return i;
}
// The key that clears a line to its start: ⌘⌫ on a Mac; on Linux
// Ctrl-Shift-Backspace (Super+Backspace is Omarchy's own there).
export const clearKey = mac => mac ? "cmd-backspace" : "ctrl-shift-backspace";
// A key E (a key event: keystroke, key, key_char, modifiers) in a line: V
// with the cursor AT, after it. Returns { value, at }, or null when the key
// isn't the line's. PASTE: the clipboard's text. On a Mac: ⌘V pastes, ⌘⌫
// clears to the start, ⌥⌫ (or ^W) takes a word. On Linux also Linux's own:
// Shift-Insert pastes (what Omarchy sends for Super+V, a window it treats as
// a terminal), and so do Ctrl-V and Ctrl-Shift-V; Ctrl-Backspace takes a
// word; Ctrl-Shift-Backspace clears to the start (Super+Backspace is
// Omarchy's own, and Ctrl-U is the search window's preview half a page up);
// Ctrl-Left and Ctrl-Right move a word (⌥ on a Mac). Ctrl-V isn't paste on a
// Mac. Line breaks and tabs pasted become spaces.
export function editLine(v, at, e, mac, paste = () => "") {
  const ks = e.keystroke, m = e.modifiers ?? {};
  at = Math.max(0, Math.min(at, v.length));
  if (ks === "backspace") { const b = before(v, at); return { value: v.slice(0, b) + v.slice(at), at: b }; }
  if (ks === "delete") return { value: v.slice(0, at) + v.slice(after(v, at)), at };
  if (ks === "alt-backspace" || ks === "ctrl-w" || (!mac && ks === "ctrl-backspace")) { const b = wordBack(v, at); return { value: v.slice(0, b) + v.slice(at), at: b }; }
  if (ks === "cmd-backspace" || (!mac && ks === "ctrl-shift-backspace")) return { value: v.slice(at), at: 0 };
  if (ks === "left") return { value: v, at: before(v, at) };
  if (ks === "right") return { value: v, at: after(v, at) };
  if (ks === "alt-left" || (!mac && ks === "ctrl-left")) return { value: v, at: wordBack(v, at) };
  if (ks === "alt-right" || (!mac && ks === "ctrl-right")) return { value: v, at: wordOn(v, at) };
  if (ks === "home" || ks === "cmd-left") return { value: v, at: 0 };
  if (ks === "end" || ks === "cmd-right") return { value: v, at: v.length };
  if (ks === "cmd-v" || (!mac && (ks === "shift-insert" || ks === "ctrl-v" || ks === "ctrl-shift-v"))) {
    const t = String(paste() ?? "").replace(/[\r\n\t]+/g, " ");
    return { value: v.slice(0, at) + t + v.slice(at), at: at + t.length };
  }
  const ch = e.key_char;
  // With Option as Alt (Herdr's default on US layouts) an alt key carries its
  // plain letter: it types nothing. Where Option types (π, ≈), that's typed.
  if (m.alt && typeof ch === "string" && ch.toLowerCase() === String(e.key ?? "").toLowerCase()) return null;
  if (typeof ch === "string" && ch && !m.control && !m.platform && !/[\x00-\x1f\x7f]/.test(ch))
    return { value: v.slice(0, at) + ch + v.slice(at), at: at + ch.length };
  return null;
}
