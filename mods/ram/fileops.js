// Files' parts that don't draw (files.js draws): reading a folder, sorting and
// naming its entries, and the shell scripts every action runs where the files
// are (this Mac or another machine), so each says exactly what it did. The
// guard rails live in the scripts: nothing is overwritten unless asked (a
// taken name gets _1, as yazi names it), the Trash is the system's (macOS'
// trash command; elsewhere the standard trash folder, ~/.local/share/Trash),
// and every script prints where each thing went, which is what undo puts back.

// ---------------------------------------------------------------- listing

// One folder's entries, in one command, on any machine with sh: on BSD (a
// Mac) stat's type, size, time and path per line, then the links that point
// at folders; on GNU find's own record per entry, NUL-separated. It says why
// it can't (exit 3), in words for the footer.
export const LIST = [
  'd=$1',
  'if [ ! -e "$d" ]; then echo "No such folder" >&2; exit 3; fi',
  'if [ ! -d "$d" ]; then echo "Not a folder" >&2; exit 3; fi',
  'if [ ! -r "$d" ] || [ ! -x "$d" ]; then echo "Permission denied" >&2; exit 3; fi',
  'if stat -f %z / >/dev/null 2>&1; then',
  "  printf 'bsd\\n'",
  "  find -H \"$d\" -mindepth 1 -maxdepth 1 -exec stat -f '%HT%t%z%t%m%t%N' {} +",
  "  printf '\\001\\n'",
  '  find -H "$d" -mindepth 1 -maxdepth 1 -type l -exec test -d {} \\; -print',
  'else',
  "  printf 'gnu\\000'",
  "  find -H \"$d\" -mindepth 1 -maxdepth 1 -printf '%y%Y\\t%s\\t%T@\\t%f\\000'",
  'fi',
].join("\n");

// The Mac's clipboard, run as `osascript -l JavaScript -e CLIP_FILES BOARD
// TEXT PATH...`: the files themselves, as Finder copies them, with TEXT as
// their words. BOARD "" is the clipboard; a name is a private board of that
// name (the tests', so a test never touches yours). After it, ⌘V in Slack or
// Mail attaches the files, Finder copies them, a Herdr terminal types their
// paths (it pastes copied files as their paths) and a text field gets TEXT.
// The words go on last, on the first file as Finder puts them (put on first,
// they'd be an item of their own ahead of the files), and in a finally: the
// board is cleared first, so a failure putting the files on would otherwise
// leave it empty instead of holding the words.
export const CLIP_FILES = [
  'ObjC.import("AppKit");',
  "function run(argv) {",
  "  const board = argv[0], text = argv[1], paths = argv.slice(2);",
  "  const pb = board ? $.NSPasteboard.pasteboardWithName(board) : $.NSPasteboard.generalPasteboard;",
  "  pb.clearContents;",
  "  try {",
  "    const urls = $.NSMutableArray.array;",
  "    for (const p of paths) urls.addObject($.NSURL.fileURLWithPath(p));",
  '    if (!pb.writeObjects(urls)) throw new Error("the clipboard took no files");',
  "  } finally {",
  "    pb.setStringForType($(text), $.NSPasteboardTypeString);",
  "  }",
  '  return "ok";',
  "}",
].join("\n");

// LIST's output: [{ name, dir, link, size, mtime (ms) }]. A link counts as a
// folder when it points at one.
export function parseList(out) {
  const text = String(out ?? "");
  if (text.startsWith("gnu\0")) return text.slice(4).split("\0").flatMap(rec => {
    const m = /^(\S)(\S)\t(\d+)\t([\d.]+)\t([\s\S]+)$/.exec(rec);
    if (!m) return [];
    const link = m[1] === "l";
    return [{ name: m[5], dir: m[1] === "d" || (link && m[2] === "d"), link, size: Number(m[3]), mtime: Math.round(Number(m[4]) * 1000) }];
  });
  if (!text.startsWith("bsd\n")) return [];
  const cut = text.indexOf("\n\u0001\n"), body = cut >= 0 ? text.slice(4, cut) : text.slice(4);
  const dirLinks = new Set(cut >= 0 ? text.slice(cut + 3).split("\n").filter(Boolean) : []), rows = [];
  for (const line of body.split("\n")) {
    const m = /^([A-Za-z ]+)\t(\d+)\t(\d+)\t(.*)$/.exec(line);
    // A line that isn't a record goes on the last one's name (a name with a newline).
    if (!m) { if (rows.length && line !== "") rows[rows.length - 1].path += `\n${line}`; continue; }
    rows.push({ type: m[1], size: Number(m[2]), mtime: Number(m[3]) * 1000, path: m[4] });
  }
  // Each path is the folder's own, then the name (which has no /).
  return rows.map(r => {
    const link = r.type === "Symbolic Link";
    return { name: r.path.slice(r.path.lastIndexOf("/") + 1), dir: r.type === "Directory" || (link && dirLinks.has(r.path)), link,
      size: r.size, mtime: r.mtime };
  }).filter(e => e.name);
}

// ---------------------------------------------------------------- sorting

// Names in the order people expect: numbers by their value (file2 before
// file10), case only breaking ties. A sort works out each name's key once
// (naturalKey(): its chunks, lower-cased and split at runs of digits, and
// each run without its leading zeros) and compares keys (byKeys()), the same
// steps natural() takes for two names (a name split again for every
// comparison took ~59 ms for 1000 names in Herdr's engine, over its 50 ms
// for a render).
const chunks = s => s.toLowerCase().split(/(\d+)/);
export function naturalKey(name) {
  const parts = chunks(name);
  return { name, parts, nums: parts.map((p, k) => k % 2 ? p.replace(/^0+/, "") : null) };
}
function byKeys(x, y) {
  const a = x.parts, b = y.parts;
  for (let k = 0; k < Math.min(a.length, b.length); k++) {
    if (a[k] === b[k]) continue;
    if (k % 2) {
      const nx = x.nums[k], ny = y.nums[k];
      if (nx.length !== ny.length) return nx.length - ny.length;
      if (nx !== ny) return nx < ny ? -1 : 1;
      continue;
    }
    return a[k] < b[k] ? -1 : 1;
  }
  return a.length - b.length || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
}
export const natural = (a, b) => byKeys(naturalKey(a), naturalKey(b));
// Letter by letter, case aside (yazi's alphabetical: file10 before file2).
const byLower = (x, xl, y, yl) => xl < yl ? -1 : xl > yl ? 1 : x < y ? -1 : x > y ? 1 : 0;
export const alpha = (a, b) => byLower(a, a.toLowerCase(), b, b.toLowerCase());
export const extOf = name => { const i = name.lastIndexOf("."); return i > 0 ? name.slice(i + 1).toLowerCase() : ""; };
// The sorts (yazi's , keys): their words, for the footer and the keys list.
export const SORTS = { natural: "name", alpha: "name, letter by letter", size: "size", date: "date", ext: "extension" };
// Folders first, then by SORT ({ key, desc }; "name" is step 1's natural), the
// name breaking ties. A folder's size says nothing, so folders sorted by size
// go by name. What each entry is compared by is worked out once.
export function sortEntries(list, sort) {
  const key = sort?.key === "name" ? "natural" : SORTS[sort?.key] ? sort.key : "natural", flip = sort?.desc ? -1 : 1;
  const keyed = list.map(e => {
    const ext = key === "ext" ? extOf(e.name) : "";
    return { e, n: naturalKey(e.name), lower: key === "alpha" ? e.name.toLowerCase() : "", ext, extLower: ext.toLowerCase() };
  });
  const primary = {
    natural: (a, b) => byKeys(a.n, b.n),
    alpha: (a, b) => byLower(a.e.name, a.lower, b.e.name, b.lower),
    size: (a, b) => a.e.dir ? 0 : a.e.size - b.e.size,
    date: (a, b) => a.e.mtime - b.e.mtime,
    ext: (a, b) => byLower(a.ext, a.extLower, b.ext, b.extLower),
  }[key];
  return keyed.sort((a, b) => Number(b.e.dir) - Number(a.e.dir) || flip * primary(a, b) || byKeys(a.n, b.n)).map(x => x.e);
}

// ---------------------------------------------------------------- formatting

// A size as Finder writes it, in steps of 1024: 999 B, 1.5 KB, 12 MB.
export function bytes(n) {
  if (!Number.isFinite(n) || n < 0) return "";
  if (n < 1000) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024, u = 0;
  while (v >= 1000 && u < units.length - 1) { v /= 1024; u++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[u]}`;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad2 = n => String(n).padStart(2, "0");
// When it changed, short: today 14:05, this week Tue, this year 12 Nov, else 12 Nov 24.
export function dateText(ms, now = Date.now()) {
  if (!ms) return "";
  const d = new Date(ms), n = new Date(now);
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(n) - day(d)) / 86400000);
  if (days === 0) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (days > 0 && days < 7) return DAYS[d.getDay()];
  if (d.getFullYear() === n.getFullYear()) return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
}
// In full, for hints: 12 Nov 2026, 14:05.
export const fullDate = ms => {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

// What a file is, for its icon: folder, image, archive, doc, code or file.
const KIND = {};
for (const [kind, exts] of Object.entries({
  image: "png jpg jpeg gif webp svg bmp tif tiff ico icns heic avif psd",
  archive: "zip tar gz tgz bz2 xz zst 7z rar dmg pkg deb rpm jar war iso",
  doc: "md markdown txt rst adoc pdf doc docx rtf odt pages csv tsv log",
  code: "js mjs cjs ts tsx mts cts jsx json jsonc py rb go rs java kt kts swift c h cc cpp hpp m mm cs php sh bash zsh fish "
    + "lua vim sql html htm css scss sass less xml yaml yml toml ini conf cfg env lock gradle mk cmake tf hcl proto graphql "
    + "vue svelte ex exs erl hs ml scala clj r pl nix zig dart",
})) for (const e of exts.split(" ")) KIND[e] = kind;
const BY_NAME = { makefile: "code", dockerfile: "code", gemfile: "code", rakefile: "code", justfile: "code",
  license: "doc", readme: "doc", notice: "doc", changelog: "doc", authors: "doc" };
export function kindOf(name, dir = false) {
  if (dir) return "folder";
  const low = String(name).toLowerCase(), dot = low.lastIndexOf(".");
  return BY_NAME[low] ?? BY_NAME[dot > 0 ? low.slice(0, dot) : ""] ?? (dot > 0 ? KIND[low.slice(dot + 1)] : null) ?? "file";
}
export const ICONS = "mods/ram/icons/";
export const icon = name => `${ICONS}${name}.svg`;
const KIND_ICON = { folder: "folder", image: "file-image", archive: "file-archive", doc: "file-text", code: "file-code", file: "file" };
export const iconOf = (name, dir) => icon(KIND_ICON[kindOf(name, dir)]);

// A word for the shell: as is when it's safe, else in single quotes.
export const q = s => /^[A-Za-z0-9_@%+=:,./-]+$/.test(String(s)) ? String(s) : `'${String(s).replace(/'/g, "'\\''")}'`;
export const join = (dir, name) => dir === "/" ? `/${name}` : `${dir}/${name}`;
export const clean = p => String(p ?? "").replace(/(.)\/+$/, "$1");
export const parentOf = p => { const c = clean(p), i = c.lastIndexOf("/"); return i <= 0 ? "/" : c.slice(0, i); };
export const baseName = p => clean(p).split("/").pop() || clean(p);
// The name without its extension (a folder's whole name; .zshrc stays whole).
export const stemOf = (name, dir = false) => { const i = dir ? -1 : name.lastIndexOf("."); return i > 0 ? name.slice(0, i) : name; };
// A path as the footer writes it: "." for DIR itself, a bare name in it, ~/… under HOME.
export function shownPath(path, dir, homeDir) {
  const p = clean(path);
  if (dir && p === clean(dir)) return ".";
  if (dir && parentOf(p) === clean(dir)) return baseName(p);
  if (homeDir && p === homeDir) return "~";
  if (homeDir && p.startsWith(`${homeDir}/`)) return `~/${p.slice(homeDir.length + 1)}`;
  return p;
}
// TO as seen from folder FROM (for a relative link): ../x/y.
export function relPath(from, to) {
  const a = clean(from).split("/").filter(Boolean), b = clean(to).split("/").filter(Boolean);
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  return [...a.slice(k).map(() => ".."), ...b.slice(k)].join("/") || ".";
}
// The path's parts, each clickable: ~ (or /) then every folder down to DIR.
export function crumbParts(dir, homeDir) {
  const d = clean(dir);
  const under = homeDir && (d === homeDir || d.startsWith(`${homeDir}/`));
  const root = under ? { label: "~", path: homeDir } : { label: "/", path: "/" };
  const rest = (under ? d.slice(homeDir.length) : d).split("/").filter(Boolean);
  return [root, ...rest.map((label, i) => ({ label, path: join(root.path, rest.slice(0, i + 1).join("/")) }))];
}
// A path typed in (g Space): ~ and ~/x under HOME, relative to DIR otherwise.
export function typedPath(text, dir, homeDir) {
  const t = String(text ?? "").trim();
  if (!t) return "";
  if (t === "~") return homeDir;
  if (t.startsWith("~/")) return clean(join(homeDir, t.slice(2)));
  return clean(t.startsWith("/") ? t : join(dir, t));
}
// Yazi's smart case: a query with a capital matches case and all; else not.
export function matcher(query) {
  const qv = String(query ?? "");
  if (!qv) return () => false;
  return /[A-Z]/.test(qv) ? s => s.includes(qv) : (low => s => s.toLowerCase().includes(low))(qv.toLowerCase());
}
// S cut where QUERY matches it (the same smart case), for lighting the
// matches: [[text, lit], ...], every match lit. A name whose lower case is a
// different length (a few scripts' letters) is matched case and all.
export function splitMatches(s, query) {
  const text = String(s ?? ""), qv = String(query ?? "");
  if (!qv) return [[text, false]];
  const exact = /[A-Z]/.test(qv) || text.toLowerCase().length !== text.length;
  const hay = exact ? text : text.toLowerCase(), needle = exact ? qv : qv.toLowerCase();
  const out = [];
  let at = 0;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, at)) {
    if (i > at) out.push([text.slice(at, i), false]);
    out.push([text.slice(i, i + needle.length), true]);
    at = i + needle.length;
  }
  if (at < text.length || !out.length) out.push([text.slice(at), false]);
  return out;
}
// Text (file --mime-type): opens in $EDITOR and previews in RAM's window.
export const isText = mime => /^(text\/|inode\/x-empty$|application\/(json|xml|javascript|x-sh|x-shellscript|x-ndjson|toml|yaml|x-yaml)$)/
  .test(String(mime ?? "").trim());

// ---------------------------------------------------------------- the scripts

// trash_one PATH: into the Trash, printing where it went. On a Mac, macOS'
// own trash command (15 and later; Finder can put things back), else
// ~/.Trash; elsewhere the standard trash folder with its .trashinfo (what
// yazi does there). RAM_TRASH, when set, is a trash folder to use instead (the
// tests'). A name taken there gets _1.
const TRASH_FN = [
  'trash_one() {',
  '  p=$1',
  '  if [ -z "$RAM_TRASH" ] && [ "$(uname)" = Darwin ] && [ -x /usr/bin/trash ]; then',
  '    out=$(/usr/bin/trash -v -s "$p" 2>&1) || { printf \'%s\\n\' "$out" >&2; return 1; }',
  '    out=${out##* to \\"}; printf \'%s\\n\' "${out%\\"}"; return 0',
  '  fi',
  '  if [ -z "$RAM_TRASH" ] && [ "$(uname)" = Darwin ]; then F=$HOME/.Trash; I=',
  '  else T=${RAM_TRASH:-${XDG_DATA_HOME:-$HOME/.local/share}/Trash}; F=$T/files; I=$T/info; fi',
  '  mkdir -p "$F" ${I:+"$I"} || return 1',
  '  b=${p##*/}; n=$b; k=1',
  '  while [ -e "$F/$n" ] || [ -L "$F/$n" ] || { [ -n "$I" ] && [ -e "$I/$n.trashinfo" ]; }; do n=${b}_$k; k=$((k+1)); done',
  '  if [ -n "$I" ]; then',
  '    printf \'[Trash Info]\\nPath=%s\\nDeletionDate=%s\\n\' "$(trash_enc "$p")" "$(date +%Y-%m-%dT%H:%M:%S)" > "$I/$n.trashinfo" || return 1',
  '  fi',
  '  mv -- "$p" "$F/$n" || { [ -n "$I" ] && rm -f -- "$I/$n.trashinfo"; return 1; }',
  '  printf \'%s\\n\' "$F/$n"',
  '}',
  // The path as the trash spec writes it: every byte but A-Z a-z 0-9 / . - _ ~ as %XX.
  'trash_enc() {',
  '  printf \'%s\' "$1" | od -An -v -tx1 | awk \'function hv(h, d) { d = "0123456789abcdef"; return (index(d, substr(h, 1, 1)) - 1) * 16 + index(d, substr(h, 2, 1)) - 1 }',
  '    { for (i = 1; i <= NF; i++) { n = hv($i); if ((n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 97 && n <= 122) || n == 47 || n == 46 || n == 45 || n == 95 || n == 126) printf "%c", n; else printf "%%%s", toupper($i) } }\'',
  '}',
].join("\n");
// The paths to the Trash; prints "path<TAB>where it went" for each.
export const TRASH = [TRASH_FN, 'for src; do w=$(trash_one "$src") || exit 1; printf \'%s\\t%s\\n\' "$src" "$w"; done'].join("\n");

// free: a name in $dest for $name (of $src) that isn't taken: name_1.ext,
// name_2.ext (a folder: name_1), as yazi names them. Sets $target.
const FREE_FN = [
  'free() {',
  '  base=$name ext=',
  '  if [ "$isdir" != 1 ]; then case $name in ?*.*) base=${name%.*} ext=.${name##*.};; esac; fi',
  '  i=1; while [ -e "$dest/${base}_$i$ext" ] || [ -L "$dest/${base}_$i$ext" ]; do i=$((i+1)); done',
  '  target=$dest/${base}_$i$ext',
  '}',
].join("\n");

// PUT cp|mv FORCE DEST PATH...: copies (cp -R) or moves the paths into DEST.
// A name that's taken there gets _1 (FORCE 1: what's there goes to the Trash
// first); one copied into its own folder too. A folder never goes inside
// itself (exit 5). Prints "put<TAB>from<TAB>to" for each, and before a
// replaced one "old<TAB>its path<TAB>where it went".
export const PUT = [TRASH_FN, FREE_FN,
  'mode=$1 force=$2 dest=${3%/}; shift 3',
  'for src; do',
  '  name=${src##*/}; target=$dest/$name; isdir=0; { [ -d "$src" ] && [ ! -L "$src" ]; } && isdir=1',
  '  if [ "$src" = "$target" ]; then',
  '    [ "$mode" = mv ] && continue',
  '    free',
  '  else',
  '    case $target/ in "$src"/*) printf \'%s cannot go inside itself\\n\' "$name" >&2; exit 5;; esac',
  '    if [ -e "$target" ] || [ -L "$target" ]; then',
  '      if [ "$force" = 1 ]; then w=$(trash_one "$target") || exit 1; printf \'old\\t%s\\t%s\\n\' "$target" "$w"; else free; fi',
  '    fi',
  '  fi',
  '  if [ "$mode" = mv ]; then mv -- "$src" "$target"; else cp -R -- "$src" "$target"; fi || exit 1',
  '  printf \'put\\t%s\\t%s\\n\' "$src" "$target"',
  'done',
].join("\n");

// NAMES FORCE DEST KIND NAME...: where each NAME (KIND d for a folder, f for
// anything else) would go in DEST, as PUT names it, for a copy that comes
// from another machine (scp). Prints "to<TAB>path" for each (and "old" lines,
// as PUT does, for what FORCE sent to the Trash).
export const NAMES = [TRASH_FN, FREE_FN,
  'force=$1 dest=${2%/}; shift 2',
  'while [ "$#" -ge 2 ]; do',
  '  isdir=0; [ "$1" = d ] && isdir=1; name=$2; shift 2; target=$dest/$name',
  '  if [ -e "$target" ] || [ -L "$target" ]; then',
  '    if [ "$force" = 1 ]; then w=$(trash_one "$target") || exit 1; printf \'old\\t%s\\t%s\\n\' "$target" "$w"; else free; fi',
  '  fi',
  '  printf \'to\\t%s\\n\' "$target"',
  'done',
].join("\n");

// LINK DEST TARGET NAME...: a symlink in DEST to each TARGET, named NAME (_1
// when taken). Prints "put<TAB>target<TAB>the link" for each.
export const LINK = [FREE_FN,
  'dest=${1%/}; shift',
  'while [ "$#" -ge 2 ]; do',
  '  to=$1 name=$2; shift 2; target=$dest/$name; isdir=0',
  '  if [ -e "$target" ] || [ -L "$target" ]; then free; fi',
  '  ln -s -- "$to" "$target" || exit 1',
  '  printf \'put\\t%s\\t%s\\n\' "$to" "$target"',
  'done',
].join("\n");

// CREATE DIR NAME: NAME in DIR (a folder when it ends with /), with the
// folders on its way; never over something that's there (exit 4). Prints the
// first part that's new (what undo takes away).
export const CREATE = [
  'd=${1%/} name=$2 isdir=0',
  'case $name in */) isdir=1; name=${name%/};; esac',
  'target=$d/$name',
  'if [ -e "$target" ] || [ -L "$target" ]; then printf \'%s is there already\\n\' "$name" >&2; exit 4; fi',
  'at=$d rest=$name first=',
  'while :; do part=${rest%%/*}; at=$at/$part; [ -z "$first" ] && [ ! -e "$at" ] && first=$at; [ "$part" = "$rest" ] && break; rest=${rest#*/}; done',
  'if [ "$isdir" = 1 ]; then mkdir -p -- "$target"; else mkdir -p -- "${target%/*}" && touch -- "$target"; fi || exit 1',
  'printf \'%s\\n\' "$first"',
].join("\n");

// RENAME FROM TO FORCE: mv, never over a name that's taken (exit 4) unless
// FORCE 1, which sends what's there to the Trash first ("old" line, as PUT).
export const RENAME = [TRASH_FN,
  'from=$1 to=$2 force=$3',
  'if [ -e "$to" ] || [ -L "$to" ]; then',
  '  [ "$force" = 1 ] || { printf \'%s is there already\\n\' "${to##*/}" >&2; exit 4; }',
  '  w=$(trash_one "$to") || exit 1; printf \'old\\t%s\\t%s\\n\' "$to" "$w"',
  'fi',
  'mv -- "$from" "$to" || exit 1',
  'printf \'put\\t%s\\t%s\\n\' "$from" "$to"',
].join("\n");

// BACK FROM TO...: undo's moves, each FROM back to TO (out of the Trash, or
// back where it was), never over something that's there now (exit 4). A
// standard trash folder's .trashinfo goes with it (its own folder has an
// "info" beside "files"; macOS' Trash has neither).
export const BACK = [
  'while [ "$#" -ge 2 ]; do',
  '  from=$1 to=$2; shift 2',
  '  if [ -e "$to" ] || [ -L "$to" ]; then printf \'%s is in the way\\n\' "${to##*/}" >&2; exit 4; fi',
  '  mkdir -p -- "${to%/*}" 2>/dev/null',
  '  mv -- "$from" "$to" || exit 1',
  '  case $from in',
  '    */files/*) t=${from%/files/*}; [ -d "$t/info" ] && rm -f -- "$t/info/${from##*/}.trashinfo" ;;',
  '  esac',
  'done',
].join("\n");

// Total bytes of the given files/folders (missing paths contribute 0 so
// destination progress probes stay safe before the first file is created).
// Uses GNU `du -sb` on Linux for exact byte counts, falling back to `du -sk` * 1024 on BSD/macOS.
export const BYTES = [
  'tot=0',
  'for p; do',
  '  [ -e "$p" ] || [ -L "$p" ] || continue',
  '  if n=$(du -sb -- "$p" 2>/dev/null); then',
  '    n=${n%%\t*}',
  '    tot=$((tot + n))',
  '  elif n=$(du -sk -- "$p" 2>/dev/null); then',
  '    n=${n%%\t*}',
  '    tot=$((tot + n * 1024))',
  '  fi',
  'done',
  'printf \'%s\\n\' "$tot"',
].join("\n");

// A script's lines: [kind, a, b] (put, old, to).
export const lines = out => String(out ?? "").split("\n").filter(Boolean).map(l => l.split("\t"));
