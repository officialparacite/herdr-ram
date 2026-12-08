// How wide GPUI lays out a run of text in a monospaced font (Rift's diff
// lines: rift.js rowsOf()), exactly as Herdr 0.1.20's text systems do, so
// Rift wraps a line where GPUI would fit it, not a character early or late.
// Every character is one glyph of the font's advance.
//   Linux (GPUI's cosmic-text 0.19.0, vendor/gpui-pre-wgpu
//   cosmic_text_system.rs): a glyph's advance is the font size times its
//   advance in ems (its font units over the font's units per em), each in
//   f32; a word's width is the f32 running sum of its glyphs', and the
//   text's the f32 running sum of its words', where cosmic-text's words are
//   the text cut where Unicode's line breaking (UAX #14, the
//   unicode-linebreak crate) allows a break, each whitespace character at a
//   word's end a word of its own. So 80 characters of 7.0875 px are
//   566.9999 px, not 567.0002, and a run of 2000 is 14175.25, not 14175.
//   The Mac (CoreText, vendor/gpui-pre-apple text_system.rs): the advances
//   summed in f64, the width converted to f32 once.
// GPUI then rounds a text's width up to a whole window px
// (elements/text.rs), and that up to whole screen pixels (taffy.rs).

const f32 = Math.fround;

// A run of N glyphs of the font: its advance (G: Linux's f32 one; the
// Mac's f64), the running sums (Linux) kept as they're asked for. Made by
// fitRun() from what the probe measured, or guess() before that.
export class Run {
  constructor(mac, adv, pairs = null) {
    this.mac = mac;
    this.adv = adv;
    this.pairs = pairs;
    this.sums = [0];
  }
  // N glyphs in one word: Linux's f32 running sum, the Mac's f32 of the f64 product.
  sum(n) {
    if (this.mac) return f32(n * this.adv);
    const s = this.sums;
    while (s.length <= n) s.push(f32(s[s.length - 1] + this.adv));
    return s[n];
  }
  // The window px CPS[FROM, FROM + N) (code points) are as a text of their own.
  width(cps, from = 0, n = cps.length - from) {
    if (this.mac || n <= 0) return this.sum(Math.max(0, n));
    let w = 0;
    for (const len of words(cps, from, n, this.pairs)) w = f32(w + this.sum(len));
    return w;
  }
  // That width rounded up to a whole window px, as GPUI sizes the text's
  // element (elements/text.rs), cheaply: summed as one word, and as words
  // only when that could round up otherwise. Each sum adds the same N
  // advances in N - 1 steps, each step off by at most half an f32 step of
  // the total, so the two differ by under N such steps (D): only a whole
  // number of px within D of the one-word sum can lie between them.
  whole(cps, from = 0, n = cps.length - from) {
    if (n <= 0) return 0;
    const plain = this.sum(n);
    if (this.mac) return Math.ceil(plain);
    const d = n * 2 ** (Math.floor(Math.log2(plain)) - 22);
    if (Math.ceil(plain - d) === Math.ceil(plain + d)) return Math.ceil(plain);
    return Math.ceil(this.width(cps, from, n));
  }
}

// A text's width in screen pixels on a screen of scale S, as GPUI lays it
// out: up to a whole window px (whole()), then to whole screen pixels (taffy.rs).
export const screenPx = (w, s) => Math.ceil(f32(Math.ceil(w) * s));

// The probe's characters (rift.js draws PROBE_N of them, hidden): its width
// over that many glyphs pins the advance down to a few ten-thousandths of a
// px, and a monospaced font's advance is whole font units over its units
// per em, 1000 or 2048: the one that sums to the probe's width, as GPUI sums
// it, is the font's. (More kinds of units per em would let a wrong one fit
// as often as not: 1219 of 2000 for a 9 px font at 14.77 px.)
export const PROBE_N = 2000;
const UPEM = [1000, 2048];

// The run whose probe of PROBE_N glyphs GPUI lays out as I whole window px
// (the probe's width without the screen's rounding), for a font of SIZE
// window px (its design size times the zoom, in f32, as Herdr scales it):
// the advance of whole font units over a units per em that gives I, else
// the widest advance that gives I (never narrower than GPUI's).
export function fitRun(I, size, mac, font) {
  const F = f32(size), pairs = pairsOf(font, mac);
  const fits = adv => Math.ceil(new Run(mac, adv).sum(PROBE_N)) === I;
  for (const upem of UPEM) {
    const u0 = Math.round(I * upem / (PROBE_N * F));
    for (const u of [u0, u0 - 1, u0 + 1]) {
      if (u <= 0) continue;
      const adv = mac ? u * F / upem : f32(F * f32(u / upem));
      if (fits(adv)) return new Run(mac, adv, pairs);
    }
  }
  if (mac) return new Run(mac, I / PROBE_N, pairs);
  // The widest f32 advance whose PROBE_N glyphs come to I (their sum grows
  // with the advance): found by halving between its float bits.
  const bits = x => { const b = new Float32Array([x]); return new Uint32Array(b.buffer)[0]; };
  const of = b => new Float32Array(new Uint32Array([b]).buffer)[0];
  let lo = bits(f32((I - 2) / PROBE_N)), hi = bits(f32((I + 1) / PROBE_N));
  if (!(Math.ceil(new Run(false, of(lo)).sum(PROBE_N)) <= I)) return new Run(false, I / PROBE_N, pairs);
  while (lo < hi) {
    const mid = lo + Math.ceil((hi - lo) / 2);
    if (Math.ceil(new Run(false, of(mid)).sum(PROBE_N)) <= I) lo = mid; else hi = mid - 1;
  }
  return new Run(false, of(lo), pairs);
}
// Before the probe is measured: ADV window px a character, counted plainly.
export const guess = adv => new Run(true, adv);

// ---------------------------------------------------------------- cosmic-text's words

// The lengths of the words cosmic-text cuts CPS[FROM, FROM + N) into
// (shape.rs ShapeSpan::build): at each break UAX #14 allows (breaks()),
// unless the two characters around it are ASCII punctuation the font draws
// as one ligature or an alternate pair (PAIRS: cosmic-text shapes the pair
// to see), the piece before it is a word, less its whitespace at the end,
// whose characters are a word each.
export function words(cps, from, n, pairs = null) {
  const brk = breaks(cps, from, n), out = [];
  let start = 0;
  for (let end = 1; end <= n; end++) {
    if (!brk[end]) continue;
    if (end < n && pairs && pairs.has(`${cps[from + end - 1]},${cps[from + end]}`)) continue;
    let lb = end;
    while (lb > start && WHITE.has(cps[from + lb - 1])) lb--;
    if (start < lb) out.push(lb - start);
    for (let k = lb; k < end; k++) out.push(1);
    start = end;
  }
  return out;
}
// Unicode's White_Space (Rust's char::is_whitespace).
const WHITE = new Set([9, 10, 11, 12, 13, 32, 0x85, 0xa0, 0x1680, ...Array.from({ length: 11 }, (_, i) => 0x2000 + i),
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000]);

// Where UAX #14 allows a break in CPS[FROM, FROM + N): BRK[i] before
// character i, BRK[N] at the end (always). unicode-linebreak 0.1.5's own
// table (its PAIR_TABLE, as cosmic-text 0.19.0 runs it: one state a
// character), cut down to the classes below and the states they reach.
// Classes: BK CR LF CM NL WJ ZW GL SP ZWJ B2 BA BB HY CL CP EX IN NS OP QU IS
// NU PO PR SY AI AL ID XX, then the end of the text; each cell two hex
// digits: 0x80 a break allowed there, 0x40 one there must be, the rest the
// state it goes to.
function breaks(cps, from, n) {
  const out = new Uint8Array(n + 1);
  let state = LB_SOT, zwj = false;
  for (let i = 0; i <= n; i++) {
    const c = i < n ? lbClass(cps[from + i]) : LB_EOT;
    const v = LB_CELLS[state * LB_COLS + c];
    out[i] = (v & 0x80) && (!zwj || (v & 0x40)) ? 1 : 0;
    state = v & 0x3f;
    zwj = c === LB_ZWJ;
  }
  return out;
}
const B36 = "0123456789abcdefghijklmnopqrstuvwxyz";
// A code point's class: ASCII's, Latin-1's and General Punctuation's as
// unicode-linebreak has them; combining marks CM; East Asian scripts and
// emoji ID; the rest AL (letters and symbols, as most of them are).
function lbClass(cp) {
  if (cp < 0x80) return LB_ASCII_CLASS[cp];
  if (cp < 0x100) return B36.indexOf(LB_LATIN1[cp - 0x80]);
  if (cp >= 0x2000 && cp < 0x2070) return B36.indexOf(LB_PUNCT[cp - 0x2000]);
  if ((cp >= 0x300 && cp < 0x370) || (cp >= 0xfe00 && cp < 0xfe10)) return LB_CM;
  if ((cp >= 0x2e80 && cp < 0xa4d0) || (cp >= 0xac00 && cp < 0xd7b0) || (cp >= 0xf900 && cp < 0xfb00) || (cp >= 0xff00 && cp < 0xff61)
    || (cp >= 0x1f000 && cp < 0x1fb00) || (cp >= 0x20000 && cp < 0x40000)) return LB_ID;
  return LB_AL;
}
const LB_CM = 3, LB_ZWJ = 9, LB_AL = 27, LB_ID = 28, LB_EOT = 30, LB_SOT = 26;
const LB_ASCII = "333333333b20013333333333333333338gkronrkjfroldlpmmmmmmmmmmllrrrgrrrrrrrrrrrrrrrrrrrrrrrrrrrjofrrrrrrrrrrrrrrrrrrrrrrrrrrrrrjber3";
const LB_LATIN1 = "333334333333333333333333333333337jnooorqqrqkrbrrnoqqcrqqqqqkqqqjrrrrrrrrrrrrrrrrrrrrrrrqrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrqrrrrrrrr";
const LB_PUNCT = "bbbbbbb7bbb63933b7bbaqqrkkjkkkjkqqrrhhhb00333337nnnnnnnnrkkqiirrrrrrljeiiirrrrrrrrrrrrbnbbbbrbbb5rrrrt3333333333";
const LB_TABLE = [
  "c0c1c2d8c3c4c5c6c7d8c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d8d9d8c0",
  "c0c102d8c3c4c5c6c7d8c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d8d9d8c0",
  "c0c1c2d8c3c4c5c6c7d8c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d8d9d8c0",
  "c0c1c2d8c3c4c5c6c7d8c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d8d9d8c0",
  "0001020403040506070408090a0b0c0d0e0f101112131415161718181918c0",
  "00010298038405861b9888898a8b8c8d8e8f909192939495969798989998c0",
  "0001020603040506070608090a0b0c0d0e0f101112131415161718181918c0",
  "0001029803040586079888898a8b0c0d0e8f909192139495961798989998c0",
  "0001020803040506200808098a0b0c0d0e0f109112139495961798989998c0",
  "0001020903040586070988098a0b0c0d0e0f109112139495961798989998c0",
  "0001020a03040506070a08090a0b0c0d0e0f101112131415161718181918c0",
  "0001020b03040586070b88098a0b0c0d0e0f109112131495961798989998c0",
  "0001020c030405061e0c88098a0b0c0d0e0f109112139415161798989998c0",
  "0001020d030405061f0d88098a0b0c0d0e0f109112131415161718189918c0",
  "0001020e03040506070e88098a0b0c0d0e0f109112139495961798989998c0",
  "0001020f03040506070f88098a0b0c0d0e0f109112139495961798989998c0",
  "0001021003040506071088098a0b0c0d0e0f109112139495961798989998c0",
  "00010211030405061c1108090a0b0c0d0e0f101112131415161718181918c0",
  "00010212030405061d1208090a0b0c0d0e0f101112131415161718181918c0",
  "0001021303040506071388098a0b0c0d0e0f109112131495961718189918c0",
  "0001021403040506071488098a0b0c0d0e0f101112131415161718189918c0",
  "0001021503040506071588098a0b0c0d0e0f101112131495961718189918c0",
  "0001021603040506071688098a0b0c0d0e0f101112131495961718181918c0",
  "0001021703040506071788098a0b0c0d0e0f109112131495961798989998c0",
  "0001021803040506071888098a0b0c0d0e0f101112131415161718189918c0",
  "0001021903040506071988098a0b0c0d0e0f109112139415961798989998c0",
  "0001021803040506071808090a0b0c0d0e0f10111213141516171818191800",
  "00010298038405861b9888898a8b8c8d8e8f909192939495969798989998c0",
  "00010218030405061c1808090a0b0c0d0e0f101112131415161718181918c0",
  "00010298030405861d9888898a8b0c0d0e8f901192139495961798989998c0",
  "00010298030405861e9888898a8b0c0d0e8f109192139495961798989998c0",
  "00010298030405861f9888898a8b0c0d0e8f109192139495961798989998c0",
  "0001029803040586209808898a8b0c0d0e8f909192139495961798989998c0",
];
// (The table and ASCII's classes as numbers, once.)
const LB_COLS = 31, LB_CELLS = Uint8Array.from(LB_TABLE.flatMap(r => r.match(/../g).map(x => parseInt(x, 16))));
const LB_ASCII_CLASS = Uint8Array.from([...LB_ASCII].map(c => B36.indexOf(c)));
// The pairs of ASCII punctuation JetBrains Mono (the font Herdr ships, with
// GPUI's default features) draws as a ligature or an alternate pair, so
// cosmic-text keeps them in one word (found by shaping each pair).
const JETBRAINS_PAIRS = new Set(("!! != #! ## #( #: #= #? #[ #_ #{ $> && &= */ *> ++ +> -- -< -> -| -~ .. .= .? /* // /= /> :: :< := :> :? ;; "
  + "<$ <* <+ <- </ <: << <= <> <| <~ =: == => >- >: >= >> >] ?. ?: ?= ?? @_ [< [| ]# ^= __ `` {{ {| |- |= |> |] || |} }} ~- ~> ~@ ~~")
  .split(" ").map(p => `${p.codePointAt(0)},${p.codePointAt(1)}`));
// Every name GPUI finds JetBrains Mono's ligatures under: a font is found by
// its family name exactly as fontdb reads it from the file (Herdr 0.1.20,
// vendor/gpui-pre-wgpu cosmic_text_system.rs load_family), and JetBrains'
// own files and Nerd Fonts' patched copies of them (Omarchy's usual font)
// keep exactly those 79 pairs; their NL ("no ligatures") variants keep none:
// "JetBrains Mono NL", "JetBrainsMonoNL Nerd Font" (Mono, Propo), "JetBrainsMonoNL NF" (NFM, NFP).
// (Checked by shaping every pair in each file: JetBrains Mono 2.304, Nerd
// Fonts 3.5.1.) Herdr's font_ligatures setting is the terminals' own (its
// terminal.rs sets calt and liga for terminal cells only); a mod's text gets
// GPUI's default font features, which leave the font's ligatures on.
const JETBRAINS = new Set(["JetBrains Mono", "JetBrainsMono Nerd Font", "JetBrainsMono Nerd Font Mono", "JetBrainsMono Nerd Font Propo",
  "JetBrainsMono NF", "JetBrainsMono NFM", "JetBrainsMono NFP"]);
// The pairs cosmic-text keeps together in FONT (a family name), on Linux;
// none on the Mac, where CoreText lays a line out whole (no words summed).
export const pairsOf = (font, mac) => !mac && JETBRAINS.has(font) ? JETBRAINS_PAIRS : null;
