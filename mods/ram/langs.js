// LANG: a repo's languages, as GitHub's Languages section shows them, for the
// space level (under GIT, main.js langRegion). The files are git's: HEAD's tree,
// each path and its size (`git ls-tree -r -l`), so what's committed counts. A
// file's language comes from its extension (or its name: Makefile, Dockerfile),
// and a language's share is of the bytes counted. Programming and markup count,
// as on GitHub; data (JSON, YAML...), prose (Markdown, text) and extensions the
// table doesn't know count once you include them in the picker (LangView's ext
// mode), kept as shared "ram.lang.include" for every repo. A file with no
// extension that LANG can't name by its name (LICENSE, a script called deploy)
// always counts, as one gray "no extension" piece, so it stands out: the habit
// is to name files with their extension. A dotfile (.gitignore, .env) is named
// as it should be: its name is its kind, counted once you include it. Vendored
// and generated files (node_modules/, vendor/, lock files, *.min.js) never count.
import { div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { exec, closeOverlay, run, notify } from "herdr";
import { AMBER, CYAN, U, stop, hint, hintLine, EDITOR_SH, editorOn, editorTrouble, props, theme, shared, setShared, settings, newTab } from "./ui.js";
import { READ } from "./git.js";
import { byText } from "./model.js";

export const INCLUDE = "ram.lang.include";
// Kinds that count without being included, as on GitHub.
const COUNTED = new Set(["programming", "markup"]);
// GitHub's grey, for text and extensions the table doesn't know.
const GREY = "#8b949e";
const P = "programming", M = "markup", D = "data", T = "prose";
// [name, GitHub's color, kind, extensions, file names]
const TABLE = [
  ["JavaScript", "#f1e05a", P, ["js", "mjs", "cjs", "jsx"]],
  ["TypeScript", "#3178c6", P, ["ts", "mts", "cts"]],
  ["TSX", "#3178c6", P, ["tsx"]],
  ["Python", "#3572A5", P, ["py", "pyi", "pyw"]],
  ["Rust", "#dea584", P, ["rs"]],
  ["Go", "#00ADD8", P, ["go"]],
  ["Java", "#b07219", P, ["java"]],
  ["Kotlin", "#A97BFF", P, ["kt", "kts"]],
  ["Swift", "#F05138", P, ["swift"]],
  ["C", "#555555", P, ["c", "h"]],
  ["C++", "#f34b7d", P, ["cpp", "cc", "cxx", "c++", "hpp", "hh", "hxx", "h++"]],
  ["C#", "#178600", P, ["cs"]],
  ["Objective-C", "#438eff", P, ["m"]],
  ["Objective-C++", "#6866fb", P, ["mm"]],
  ["Ruby", "#701516", P, ["rb", "rake", "gemspec"], ["Rakefile", "Gemfile"]],
  ["PHP", "#4F5D95", P, ["php"]],
  ["Shell", "#89e051", P, ["sh", "bash", "zsh", "ksh"], [".bashrc", ".bash_profile", ".profile", ".zshrc", ".zprofile", ".zshenv"]],
  ["fish", "#4aae47", P, ["fish"]],
  ["PowerShell", "#012456", P, ["ps1", "psm1", "psd1"]],
  ["Batchfile", "#C1F12E", P, ["bat", "cmd"]],
  ["Lua", "#000080", P, ["lua"]],
  ["Vim Script", "#199f4b", P, ["vim"], [".vimrc"]],
  ["Emacs Lisp", "#c065db", P, ["el"]],
  ["Perl", "#0298c3", P, ["pl", "pm"]],
  ["R", "#198CE7", P, ["r"]],
  ["Julia", "#a270ba", P, ["jl"]],
  ["Dart", "#00B4AB", P, ["dart"]],
  ["Scala", "#c22d40", P, ["scala", "sc"]],
  ["Groovy", "#4298b8", P, ["groovy", "gradle"]],
  ["Haskell", "#5e5086", P, ["hs"]],
  ["Elixir", "#6e4a7e", P, ["ex", "exs"]],
  ["Erlang", "#B83998", P, ["erl", "hrl"]],
  ["Clojure", "#db5855", P, ["clj", "cljs", "cljc"]],
  ["OCaml", "#ef7a08", P, ["ml", "mli"]],
  ["F#", "#b845fc", P, ["fs", "fsi", "fsx"]],
  ["Elm", "#60B5CC", P, ["elm"]],
  ["Zig", "#ec915c", P, ["zig"]],
  ["Nix", "#7e7eff", P, ["nix"]],
  ["HCL", "#844FBA", P, ["tf", "tfvars", "hcl"]],
  ["Assembly", "#6E4C13", P, ["asm", "s"]],
  ["Common Lisp", "#3fb68b", P, ["lisp", "lsp"]],
  ["Scheme", "#1e4aec", P, ["scm"]],
  ["Racket", "#3c5caa", P, ["rkt"]],
  ["Makefile", "#427819", P, ["mk", "mak"], ["Makefile", "makefile", "GNUmakefile"]],
  ["Dockerfile", "#384d54", P, ["dockerfile"], ["Dockerfile", "Containerfile"]],
  ["CMake", "#DA3434", P, ["cmake"], ["CMakeLists.txt"]],
  ["HTML", "#e34c26", M, ["html", "htm", "xhtml"]],
  ["CSS", "#663399", M, ["css"]],
  ["SCSS", "#c6538c", M, ["scss"]],
  ["Sass", "#a53b70", M, ["sass"]],
  ["Less", "#1d365d", M, ["less"]],
  ["Vue", "#41b883", M, ["vue"]],
  ["Svelte", "#ff3e00", M, ["svelte"]],
  ["Astro", "#ff5a03", M, ["astro"]],
  ["TeX", "#3D6117", M, ["tex"]],
  ["Jupyter Notebook", "#DA5B0B", M, ["ipynb"]],
  ["JSON", "#292929", D, ["json", "jsonc", "json5"]],
  ["YAML", "#cb171e", D, ["yml", "yaml"]],
  ["TOML", "#9c4221", D, ["toml"]],
  ["XML", "#0060ac", D, ["xml", "plist"]],
  ["SQL", "#e38c00", D, ["sql"]],
  ["GraphQL", "#e10098", D, ["graphql", "gql"]],
  ["CSV", "#237346", D, ["csv", "tsv"]],
  ["INI", "#d1dbe0", D, ["ini", "cfg"]],
  ["SVG", "#ff9900", D, ["svg"]],
  ["Markdown", "#083fa1", T, ["md", "markdown"]],
  ["reStructuredText", "#141414", T, ["rst"]],
  ["AsciiDoc", "#73a0c5", T, ["adoc", "asciidoc"]],
  ["Text", GREY, T, ["txt"]],
];
const BY_EXT = new Map(), BY_NAME = new Map();
for (const [name, color, kind, exts, names = []] of TABLE) {
  const lang = { name, color, kind, exts };
  for (const e of exts) BY_EXT.set(e, lang);
  for (const n of names) BY_NAME.set(n, lang);
}
const VENDORED = new RegExp([
  "(^|/)(node_modules|vendor|third_party|bower_components)/",
  "\\.min\\.(js|css)$",
  "(^|/)(package-lock\\.json|npm-shrinkwrap\\.json|yarn\\.lock|pnpm-lock\\.yaml|bun\\.lockb|Cargo\\.lock|go\\.sum|poetry\\.lock|Pipfile\\.lock|Gemfile\\.lock|composer\\.lock|flake\\.lock)$",
].join("|"));

export const base = path => path.split("/").pop();
// The key of the files with no extension that LANG can't name, and what it
// calls them. A name that starts with a dot (.gitignore, .env) isn't one of
// them: by convention that whole name is what the file is, so it is a kind
// of its own (its name is its key, as an unknown extension's is).
export const NO_EXT = "(no extension)", NO_EXT_NAME = "no extension";
// A file's language ({ name, color, kind, exts }), and the key the picker
// includes it by: the language's name, else its extension (".foo"), else a
// dotfile's own name (".env"), else "(no extension)".
export function langOf(path) {
  const name = base(path);
  if (BY_NAME.has(name)) return { lang: BY_NAME.get(name), key: BY_NAME.get(name).name };
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  if (ext && BY_EXT.has(ext)) return { lang: BY_EXT.get(ext), key: BY_EXT.get(ext).name };
  if (dot === 0 && name.length > 1) return { lang: null, key: name.toLowerCase() };
  return { lang: null, key: ext ? `.${ext}` : NO_EXT };
}

// `git ls-tree -r -l -z` (NUL after each "mode type object size<TAB>path"): the
// files (blobs, not symlinks or submodules) with their sizes, vendored ones out.
export function parseTree(text) {
  const out = [];
  for (const entry of String(text ?? "").split("\0")) {
    const tab = entry.indexOf("\t");
    if (tab < 0) continue;
    const [mode, type, , size] = entry.slice(0, tab).trim().split(/\s+/);
    const path = entry.slice(tab + 1);
    if (type !== "blob" || mode === "120000" || VENDORED.test(path)) continue;
    out.push({ path, size: Number(size) || 0, ...langOf(path) });
  }
  return out;
}

// Whether a file counts: its language is programming or markup, or you
// included it; a file with no extension always does.
const counts = (f, include) => f.lang ? COUNTED.has(f.lang.kind) || include.has(f.key) : f.key === NO_EXT || include.has(f.key);

// The languages that count, biggest first: { name, color, bytes, count, share,
// files, noExt } (noExt: the files with no extension, "no extension", gray).
export function summarize(files, include = []) {
  const inc = new Set(include), by = new Map();
  for (const f of files ?? []) {
    if (!counts(f, inc)) continue;
    const noExt = f.key === NO_EXT;
    const l = by.get(f.key) ?? { name: noExt ? NO_EXT_NAME : f.key, color: f.lang?.color ?? GREY, bytes: 0, count: 0, files: [], noExt };
    l.bytes += f.size; l.count += 1; l.files.push(f);
    by.set(f.key, l);
  }
  const list = [...by.values()].sort((a, b) => b.bytes - a.bytes || b.count - a.count || byText(a.name, b.name));
  const total = list.reduce((n, l) => n + l.bytes, 0);
  for (const l of list) {
    l.share = total ? l.bytes / total : 1 / list.length;
    l.files.sort((a, b) => b.size - a.size || byText(a.path, b.path));
  }
  return list;
}

// What the picker offers: the repo's data, prose and unknown file types, each
// with its files, its bytes and whether it's included. Biggest first. (Files
// with no extension always count, so they aren't offered.)
export function others(files, include = []) {
  const inc = new Set(include), by = new Map();
  for (const f of files ?? []) {
    if ((f.lang && COUNTED.has(f.lang.kind)) || f.key === NO_EXT) continue;
    const o = by.get(f.key) ?? { key: f.key, exts: f.lang ? f.lang.exts.map(e => "." + e) : [], color: f.lang?.color ?? GREY,
      bytes: 0, count: 0, on: inc.has(f.key) };
    o.bytes += f.size; o.count += 1;
    by.set(f.key, o);
  }
  return [...by.values()].sort((a, b) => b.bytes - a.bytes || byText(a.key, b.key));
}

// A language's share, as GitHub writes it: one decimal, "<0.1%" for less.
export const shareText = s => s > 0 && s < 0.0005 ? "<0.1%" : `${(Math.round(s * 1000) / 10).toFixed(1)}%`;
export const filesText = n => `${n} ${n === 1 ? "file" : "files"}`;
export function sizeText(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
// GitHub's colors are picked for a white page: the darkest ones (JSON, Lua,
// PowerShell) are lifted toward white here so they show on RAM's black.
export function visible(hex) {
  const v = parseInt(hex.slice(1), 16), c = [v >> 16, (v >> 8) & 255, v & 255];
  const lum = c.map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  if (0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2] >= 0.05) return hex;
  return "#" + c.map(x => Math.round(x + (255 - x) * 0.45).toString(16).padStart(2, "0")).join("");
}

// The bar: one segment per language, as wide as its share of WIDTH (at least
// 2 px so a small one still shows), 1 px apart, rounded ends.
export function langBar(id, list, width, height) {
  const gap = 1, room = Math.max(0, width - gap * Math.max(0, list.length - 1));
  return h_flex().id(id).w(width).h(height).flex_none().gap(gap).rounded(height / 2).overflow_hidden()
    .children(list.map((l, k) => div().id(`${id}-${k}`).h_full().flex_none().w(Math.max(2, l.share * room)).bg(visible(l.color))));
}

// A repo's files, read for the side column (main.js langJob(): it reads only
// when it must): a repo is read once, again when its HEAD moves, and a read
// git couldn't answer (the machine away) a minute later while it shows.
export class LangData {
  constructor() { this.repos = new Map(); }
  key(machine, top) { return JSON.stringify([machine ?? null, top]); }
  // The files, or undefined until the first read is back.
  files(machine, top) { return this.repos.get(this.key(machine, top))?.files; }
  // TOP's files read again when its HEAD (HEAD: the commit, or its branch
  // before the first one) is another than at the last read: they are
  // HEAD's tree, which nothing else changes. A read git couldn't answer is
  // tried again a minute later (due()).
  tick(machine, top, head, cx) {
    if (!top) return;
    const k = this.key(machine, top), have = this.repos.get(k);
    if (have && (have.busy || (have.head === head && !(have.failed && Date.now() - have.at >= 60000)))) return;
    const entry = have ?? { files: undefined };
    entry.busy = true;
    this.repos.set(k, entry);
    cx.spawn(async cx => {
      const files = await readFiles(machine, top);
      entry.files = files ?? entry.files ?? [];
      Object.assign(entry, { at: Date.now(), head, busy: false, failed: files === null });
      cx.notify();
    });
  }
  // A read git couldn't answer: when it's due again, for the repo at TOP on
  // MACHINE (the one LANG shows); Infinity when none is (one of a repo you
  // left waits until that repo shows again).
  dueAt(machine, top) {
    if (!top) return Infinity;
    const e = this.repos.get(this.key(machine, top));
    return e?.failed && !e.busy ? e.at + 60000 : Infinity;
  }
}
// HEAD's files at TOP (none before the first commit); null if git can't be asked.
export async function readFiles(machine, top) {
  try {
    const r = await exec("git", [...READ, "ls-tree", "-r", "-l", "-z", "--full-tree", "HEAD"], { cwd: top, on: machine ?? null });
    return r.code === 0 ? parseTree(r.stdout) : [];
  } catch (_) { return null; }
}

// A file in the editor ($VISUAL, else $EDITOR; its words as git reads them,
// ui.js EDITOR_SH), in a new tab at the repo's top, named after the file;
// quitting the editor closes the tab. MACHINE (the space's) is asked first
// whether it has one (ui.js editorOn()): none, no tab, RAM's notice says
// "no $EDITOR found". Then DONE (the window closes: an exec of a closed
// window's copy would go with it).
export function openFile(space, top, path, machine, cx, done = null) {
  cx.spawn(async cx => {
    try {
      const trouble = editorTrouble(await editorOn(machine ?? null, cx));
      if (trouble) notify({ title: `Couldn't open ${base(path)}`, body: trouble, level: "error" });
      else newTab({ space, folder: top, name: base(path), argv: ["exec", "sh", "-c", EDITOR_SH, "sh", path] });
    } finally { done?.(); }
  });
}

// The dialog (role "lang"; props: space, top, machine, repo, mode, lang). Modes:
// "list" every language that counts, and the files with no extension (a click
// shows a language's files), "files" one language's files (a click opens one
// in $EDITOR), "ext" the picker of what else counts. It reads the repo itself. The keyboard does what clicks do: ↑↓ pick a
// row, Enter acts on it, Backspace or ← goes back to every language, Esc closes.
// LANG_W wide: its widest hint line (a language's files: ↑↓ choose, Enter
// open in $EDITOR, ← all languages, Esc close) fits whole in it.
export const LANG_W = 540;
export class LangView {
  constructor(cx) {
    const p = props() ?? {};
    this.mode = p.mode ?? "list";
    this.lang = p.lang ?? null;
    this.files = undefined;
    this.width = LANG_W - 20;
    this.at = 0;
    this.acts = [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(50, () => this.handle.focus());
    this.scroller = ScrollHandle.new();
    cx.spawn(async cx => {
      this.files = await readFiles(p.machine, p.top) ?? [];
      cx.notify();
    });
  }

  close() {
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.scroller?.release?.(); } catch (_) { /* gone */ }
  }

  // A mode, from the start of its list.
  to(mode, lang = this.lang) { this.mode = mode; this.lang = lang; this.at = 0; }

  key(e, cx) {
    const k = e.key, n = this.acts.length;
    if (k === "down") this.at = Math.max(0, Math.min(n - 1, this.at + 1));
    else if (k === "up") this.at = Math.max(0, this.at - 1);
    else if (k === "enter") this.acts[this.at]?.(cx);
    else if ((k === "backspace" || k === "left") && this.mode !== "list") this.to("list");
    else if (k === "escape") { const o = props()?.overlay; if (o) closeOverlay(o); }
    else return;
    cx.stop_propagation();
    this.scroller.scroll_to_item(this.at);
    cx.notify();
  }

  render() {
    const t = theme(), p = props() ?? {}, include = shared(INCLUDE) ?? [];
    const close = () => { if (p.overlay) closeOverlay(p.overlay); };
    this.acts = [];
    const act = (fn, el) => {
      const k = this.acts.length;
      this.acts.push(fn);
      return k === this.at ? el.bg(AMBER + "1f") : el;
    };
    const box = v_flex().id("lang-view").size_full().p(10 * U).gap(6 * U).bg(t.popover)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .on_size_change((size, cx) => {
        const w = size.width / (settings()?.zoom || 1);
        if (Math.abs(w - this.width) >= 1) { this.width = w; cx.notify(); }
      });
    const head = (title, extra) => h_flex().id("lang-head").h(20 * U).flex_none().gap(6 * U).items_center()
      .child(div().flex_none().text_size(12.5 * U).font_semibold().text_color(CYAN).child(title))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).text_color(t.muted).child(extra));
    const note = text => div().flex_none().text_size(10.5 * U).text_color(t.dim).child(text);
    const scroll = rows => v_flex().id("lang-rows").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroller).children(rows);
    if (this.files === undefined) return box.child(head("LANG", p.repo ?? "")).child(note("Reading the repo\u2026")).child(div().flex_1())
      .child(hintLine([["escape", "close"]]));
    if (this.mode === "ext") return this.picker(box, head, note, scroll, include, act);
    const list = summarize(this.files, include);
    const one = this.mode === "files" ? list.find(l => l.name === this.lang) : null;
    if (one) {
      const rows = one.files.map((f, k) => act(cx => openFile(p.space, p.top, f.path, p.machine, cx, close),
        h_flex().id(`lang-file-${k}`).h(20 * U).flex_none().px(6 * U).gap(8 * U).items_center()
        .rounded(2).cursor_pointer().hover(st => st.bg(t.hover))
        .when(true, el => hint(el, `lang-file-${k}`, `${f.path}: ${sizeText(f.size)} \u00b7 Click: open it in $EDITOR, in a new tab`))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); openFile(p.space, p.top, f.path, p.machine, cx, close); })
        .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).text_color(t.foreground).child(f.path))
        .child(div().flex_none().text_size(10.5 * U).text_color(t.dim).child(sizeText(f.size)))));
      return box
        .child(head(one.name, `${shareText(one.share)} \u00b7 ${filesText(one.count)} \u00b7 ${p.repo ?? ""}`)
          .child(div().id("lang-back").flex_none().px(6 * U).h(16 * U).flex().items_center().rounded(2).border(1).border_color(t.input)
            .text_size(10.5 * U).text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER))
            .when(true, el => hint(el, "lang-back", "All languages \u00b7 Click: back to the list", "left")).on_mouse_down("left", stop)
            .on_click((_e, cx) => { cx.stop_propagation(); this.to("list"); cx.notify(); }).child("\u2190 all")))
        .child(scroll(rows))
        .child(hintLine([["up down", "choose"], ["enter", "open in $EDITOR"], ["left", "all languages"], ["escape", "close"]]));
    }
    const rows = list.map((l, k) => act(() => this.to("files", l.name),
      h_flex().id(`lang-row-${k}`).h(22 * U).flex_none().px(6 * U).gap(8 * U).items_center()
      .rounded(2).cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `lang-row-${k}`, `${l.name}: ${shareText(l.share)}, ${filesText(l.count)} \u00b7 Click: its files`))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.to("files", l.name); cx.notify(); })
      .child(div().size(8 * U).flex_none().rounded_full().bg(visible(l.color)))
      .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(t.foreground).child(l.name))
      .child(div().w(52 * U).flex_none().text_size(11 * U).text_color(t.muted).child(shareText(l.share)))
      .child(div().w(64 * U).flex_none().text_size(10.5 * U).text_color(t.dim).child(filesText(l.count)))));
    return box
      .child(head("LANG", `${p.repo ?? ""} \u00b7 by size`))
      .when(list.length > 0, el => el.child(langBar("lang-view-bar", list, Math.max(40, this.width - 20 * U), 8 * U)))
      .child(list.length ? scroll(rows) : note("No code here yet: include more file types with ext"))
      .child(hintLine([["up down", "choose"], ["enter", "its files"], ["escape", "close"]]));
  }

  // ext: the repo's data, prose and unknown file types; a click includes one in
  // every repo's LANG, or leaves it out again.
  picker(box, head, note, scroll, include, act) {
    const t = theme(), list = others(this.files, include);
    const toggle = key => {
      const now = new Set(shared(INCLUDE) ?? []);
      if (now.has(key)) now.delete(key); else now.add(key);
      setShared(INCLUDE, [...now].sort());
    };
    const rows = list.map((o, k) => act(() => toggle(o.key), h_flex().id(`lang-ext-${k}`).h(22 * U).flex_none().px(6 * U).gap(8 * U).items_center()
      .rounded(2).cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `lang-ext-${k}`, o.on ? `${o.key} counts \u00b7 Click: leave it out` : `${o.key} doesn't count \u00b7 Click: count it too`))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); toggle(o.key); cx.notify(); })
      .child(div().size(12 * U).flex_none().flex().items_center().justify_center().rounded(2).border(1)
        .border_color(o.on ? AMBER : t.input).when(o.on, el => el.bg(AMBER + "1f"))
        .text_size(10 * U).text_color(AMBER).child(o.on ? "\u2713" : ""))
      .child(div().size(8 * U).flex_none().rounded_full().bg(visible(o.color)))
      .child(div().flex_none().text_size(12 * U).font_semibold().text_color(o.on ? AMBER : t.foreground).child(o.key))
      .child(div().flex_1().min_w(0).truncate().text_size(10.5 * U).text_color(t.dim).child(o.exts.join(" ")))
      .child(div().w(64 * U).flex_none().text_size(10.5 * U).text_color(t.dim).child(filesText(o.count)))
      .child(div().w(56 * U).flex_none().text_size(10.5 * U).text_color(t.dim).child(sizeText(o.bytes)))));
    // (Its title in two short lines: at the PC's font the one line of both
    // was wider than the window, and cut.)
    return box
      .child(head("LANG", "what else counts, in every repo"))
      .child(div().id("lang-ext-note").flex_none().text_size(10.5 * U).text_color(t.dim).child("Code and markup always count."))
      .child(list.length ? scroll(rows) : note("Everything in this repo counts already"))
      .child(hintLine([["up down", "choose"], ["enter", "count it or not"], ["escape", "close"]]));
  }
}
