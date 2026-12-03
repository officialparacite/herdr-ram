// The main stick, "0x00 @": meta's side column, every space at once (the
// space sticks are under the terminal). It never follows (follow moves the
// selection, the terminal and the space sticks' highlight). It shows one
// thing, memory:
//   STACK: every space as a tree of its changed files, as the Changes panel
//   lists them (M/A/D, folder/name, +added -removed; the arrow folds a
//   space); + makes a new space, a double-click renames one, and a space
//   dragged onto another moves there (as in the space level's stack). HEAP:
//   every agent from every space and every command running in their tabs
//   (procs.js), the oldest at the bottom; under it, the git marks of all the
//   repos together.
// The diffs are Rift's now (rift.js, ^b d or the switch at the column's top):
// the rift button here opens it, and so does a click on a changed file,
// which opens that file's diff there.
import { div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { theme, panes, shared, setShared, run } from "herdr";
import { AMBER, CYAN, GOLD, GREEN, RED, U, ADDR, REF, STATUS, stop, led, marks, tipOf, navigating, finished, fault, DONE_BG,
  hint, shortcut, terse } from "./ui.js";

const HEADER_H = 19 * U, LABEL_H = 13 * U, STACK_H = 18 * U, SPACE_ROW = 20 * U, REPO_ROW = 15 * U, FILE_ROW = 17 * U;
const HEAP_ROW = 19 * U, BOTTOM_H = 21 * U, PINS_H = 6 * U;
// Room between HEAP's label and the totals line, as the space sticks have
// between theirs and their git line.
const HEAP_GAP = 8 * U;
// Files the tree lists per repo (the rest are "+n more files").
const TREE_FILES = 150;
const LETTER = { A: GREEN, D: RED, U: RED, R: CYAN, M: AMBER };
// The tree's indents: a space's address starts TREE_X in (its row's padding,
// the fold arrow and the gap after it); its repos and files go TREE_STEP
// further in, and a repo's files another TREE_STEP, so they read as the
// space's own rows, not more spaces.
const TREE_X = (6 + 11 + 5) * U, TREE_STEP = 12 * U;
// Each kind of tree row's height, for sizing its box.
const ROW_H = { space: SPACE_ROW, repo: REPO_ROW, file: FILE_ROW, more: FILE_ROW };
const minus = n => `\u2212${n}`;

function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback; } catch (_) { return fallback; }
}

export class AllStick {
  // VIEW: the RAM side column copy (its gitInfo, go(), open(), menu(), mini(),
  // marker(), and its drag: grab(), droppable(), dragMarks(), moveSpace()).
  constructor(view) {
    this.view = view;
    this.fold = new Set(stored("ram.all.fold", []));
    // The tree's scroll position, so the keyboard can bring a row into view.
    this.treeScroll = ScrollHandle.new();
  }

  toggleFold(id) {
    if (this.fold.has(id)) this.fold.delete(id); else this.fold.add(id);
    localStorage.setItem("ram.all.fold", JSON.stringify([...this.fold]));
  }

  // The tree: each space, then (unless folded) its repos' changed files. In
  // the changes view, only the spaces with changes.
  tree(data) {
    const git = this.view.gitInfo, ps = panes(), out = [];
    data.spaces.forEach((s, k) => {
      const repos = git ? git.repos(s, ps) : [];
      const count = repos.reduce((n, r) => n + r.dirty, 0);
      out.push({ kind: "space", key: `s:${s.id}`, s, i: k + 1, count });
      if (this.fold.has(s.id)) return;
      for (const r of repos) {
        if (!r.dirty) continue;
        // One repo: its files are the space's children; more: each repo's are its own.
        const depth = repos.length > 1 ? 2 : 1;
        if (depth === 2) out.push({ kind: "repo", key: `r:${s.id}:${r.top}`, s, r });
        const files = r.files.slice(0, TREE_FILES);
        for (const f of files) out.push({ kind: "file", key: `f:${s.id}:${r.top}:${f.path}`, s, r, f, depth });
        if (r.dirty > files.length) out.push({ kind: "more", key: `m:${s.id}:${r.top}`, n: r.dirty - files.length, depth });
      }
    });
    return out;
  }

  // Every repo once (spaces can share one), for the totals.
  repos(data) {
    const git = this.view.gitInfo, ps = panes(), all = new Map();
    for (const s of data.spaces) for (const r of git ? git.repos(s, ps) : []) all.set(r.top, r);
    return [...all.values()];
  }

  // A click on a changed file opens its diff in Rift (rift.js), which the
  // column shows in its place; the file it opened is the one you clicked.
  pick(s2, r, f, cx) {
    this.view.openInRift?.({ space: s2.id, root: r.top, path: f.path, machine: s2.machine ?? null }, cx);
  }

  // ---------------------------------------------------------------- drawing

  render(data, width, height, cx) {
    const t = theme();
    // rift: the diffs, in this column's place (rift.js). Its key is ^b d.
    const key = this.view.key("ram.changes");
    const open = cx2 => this.view.openRift?.(cx2);
    const toggle = this.view.reach(h_flex().id("ram-all-toggle").h(15 * U).px(5 * U).gap(4 * U).flex_none().items_center().rounded(2)
      .border(1).border_color(t.input)
      .cursor_pointer().hover(st => st.bg(t.hover))
      .when(true, el => hint(el, "ram-all-toggle", "Rift: what changed in every space, file by file \u00b7 Click: show it",
        terse(shortcut("ram.changes"))))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); open(cx); })
      .children(key ? [div().text_size(10 * U).font_semibold().text_color(AMBER).child(key)] : [])
      .child(div().text_size(10 * U).text_color(t.muted).child("rift")),
      "ram-all-toggle", { open: cx => open(cx), hint: "rift" });
    const header = h_flex().id("ram-all-head").h(HEADER_H).flex_none().px(6 * U).gap(6 * U).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(11 * U).text_color(CYAN).child(ADDR(0)))
      .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(t.foreground).child("@"))
      .child(toggle);
    const body = this.memory(data, height, t);
    void width;
    void cx;
    const box = v_flex().relative().w(width).flex_1().min_h(0).rounded(2).bg("#0b1311").border(1).border_color(CYAN + "55")
      .overflow_hidden().child(header).children(body);
    const n = Math.max(0, Math.floor((width - 16) / 6)), notch = Math.floor(n * 0.4);
    const pins = h_flex().h(PINS_H).flex_none().px(8 * U).gap(3 * U)
      .children(Array.from({ length: n }, (_, k) => div().w(3 * U).h(PINS_H).flex_none().bg(k === notch || k === notch + 1 ? "#00000000" : GOLD)));
    return v_flex().id("ram-all").w(width).h(height).flex_none().child(box).child(pins);
  }

  // The tree in a box of HEIGHT px that scrolls. Each space and its rows (its
  // repos and files) are one group, the spot a dragged space is dropped on: it
  // lands before or after all of that space. A plain list, not a virtual one:
  // its rows need click handlers, which a virtual list's rows can't have (and
  // it's at most a few hundred rows: files are capped per repo).
  treeList(rows, height, data, t) {
    const v = this.view, order = data.spaces.map(x => x.id), groups = [];
    for (const r of rows) {
      if (r.kind === "space") groups.push({ s: r.s, rows: [] });
      groups.at(-1)?.rows.push(r);
    }
    return v_flex().id("ram-all-tree").w_full().h(height).flex_none().overflow_y_scrollbar().track_scroll(this.treeScroll)
      .children(groups.map(({ s, rows: own }, gi) => {
        this.group = gi;
        const group = v_flex().id(`all-group-${s.id}`).relative().flex_none().children(own.map(r => this.row(r, data, t)));
        return v.dragMarks(v.droppable(group, "space", s.id, s.machine ?? "", from => v.moveSpace(from, s.id)),
          "space", s.id, order, "y");
      }));
  }

  row(r, data, t) {
    if (r.kind === "space") return this.spaceRow(r, data, t);
    if (r.kind === "repo") return h_flex().h(REPO_ROW).flex_none().pl(TREE_X + TREE_STEP).pr(6 * U).items_center().text_size(10 * U).text_color(t.dim)
      .child(div().min_w(0).truncate().child(`${r.r.name} \u00b7 ${r.r.branch ?? "detached"}`));
    if (r.kind === "more") return div().h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP * r.depth + 2 * U).flex().items_center().text_size(10 * U).text_color(t.dim)
      .child(`+${r.n} more files`);
    return this.fileRow(r, t);
  }

  // A space: a click shows it (meta stays), a double-click renames it, and a
  // press that moves onto another space (same machine) drags it there.
  spaceRow({ s, i, count }, data, t) {
    const v = this.view, sum = v.gitInfo?.summary(s, panes());
    const open = !this.fold.has(s.id), blocked = data.blockers.filter(a => a.space === s.id).length;
    const done = [...data.list, ...(data.procs ?? [])].filter(a => a.space === s.id && a.status === "done" && !a.child).length;
    const hunks = v.marker(s.id), gi = this.group, scroll = () => this.treeScroll?.scroll_to_item(gi);
    const fold = want => { if (count > 0 && open !== want) this.toggleFold(s.id); };
    return v.reach(h_flex().id(`all-space-${s.id}`).h(SPACE_ROW).flex_none().px(6 * U).gap(5 * U).items_center().cursor_pointer()
      .when(s.active, el => el.bg(AMBER + "14")).hover(st => st.bg(t.hover))
      // ^b w's navigate mode is on it.
      .when(navigating() === s.id, el => el.border(1).border_color(CYAN))
      .when(true, el => hint(el, `all-space-${s.id}`, `${ADDR(i)} ${s.name}: ${sum?.tip ?? "no git"}`
        + " \u00b7 Click: show it \u00b7 Double-click: rename \u00b7 Drag: move it \u00b7 Right-click: its menu"))
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        v.grab("space", s.id, s.machine ?? "");
        if (e.click_count === 2) run("space.rename", { id: s.id });
      })
      .on_click((_e, cx) => { cx.stop_propagation(); v.go(s.id); })
      .on_mouse_down("right", (_e, cx) => v.menu({ height: 260, props: { tab: "space", target: { id: s.id } } }, cx))
      // The arrow is a button of its own: pressing it doesn't drag the space
      // or count toward a double-click.
      .child(div().id(`all-fold-${s.id}`).w(11 * U).flex_none().text_size(10 * U).text_color(t.dim)
        .when(count > 0, el => hint(el.cursor_pointer().hover(st => st.text_color(AMBER)), `all-fold-${s.id}`,
          open ? "Click: fold its files" : "Click: unfold its files", "", 1)
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.toggleFold(s.id); cx.notify(); }))
        .child(count > 0 ? (open ? "\u25be" : "\u25b8") : ""))
      .child(div().flex_none().text_size(10.5 * U).text_color(s.active ? AMBER : CYAN).child(ADDR(i)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5 * U).font_semibold().text_color(s.active ? AMBER : t.foreground).child(s.name))
      .children(hunks ? [hunks] : [])
      .children(sum?.repo ? marks(sum, 10.5 * U) : [])
      .when(blocked > 0, el => el.child(fault(blocked, true, `allfault-${s.id}`)))
      .when(done > 0, el => el.child(finished(done, `alldone-${s.id}`))),
      `all-space-${s.id}`, { open: () => v.go(s.id), rename: () => run("space.rename", { id: s.id }),
        fold: count > 0 ? want => fold(want) : null, scroll, hint: "show" });
  }

  fileRow({ s, r, f, depth }, t) {
    // Rift has its diff open (several can be).
    const open = shared("ram.rift.open");
    const here = Array.isArray(open) && open.some(o => o.root === r.top && o.path === f.path);
    const gi = this.group, scroll = () => this.treeScroll?.scroll_to_item(gi);
    const parts = f.path.split("/"), name = parts.pop(), dir = parts.length ? parts.join("/") + "/" : "";
    const lines = f.binary ? "binary" : `+${f.add ?? 0} ${minus(f.del ?? 0)}`;
    return this.view.reach(h_flex().id(`all-file-${s.id}:${f.path}`).h(FILE_ROW).flex_none().pl(TREE_X + TREE_STEP * depth).pr(6 * U).gap(6 * U).items_center()
      .cursor_pointer().when(here, el => el.bg(t.selected)).hover(st => st.bg(t.hover))
      .when(true, el => hint(el, `all-file-${s.id}:${f.path}`, `${f.path}: ${f.fresh ? "new file" : lines}`
        + " \u00b7 Click: its diff in Rift"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.pick(s, r, f, cx); })
      .child(div().w(9 * U).flex_none().text_size(10.5 * U).text_color(LETTER[f.status] ?? AMBER).child(f.status))
      .child(h_flex().flex_1().min_w(0).text_size(11 * U)
        .child(div().min_w(0).truncate().text_color(t.dim).child(dir))
        .child(div().flex_none().max_w(170 * U).truncate().text_color(here ? AMBER : t.foreground).child(name)))
      .when(f.add > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(GREEN).child(`+${f.add}`)))
      .when(f.del > 0, el => el.child(div().flex_none().text_size(10 * U).text_color(RED).child(minus(f.del)))),
      `all-file-${s.id}:${f.path}`, { open: cx => this.pick(s, r, f, cx), scroll, hint: "its diff in Rift" });
  }

  // memory: the tree (STACK) above every agent and running command (HEAP,
  // procs.js), then the totals.
  memory(data, height, t) {
    const rows = this.tree(data);
    const born = a => a.proc ? a.since : data.rawByAddress.get(a.address)?.created_ms ?? 0;
    const heap = [...data.list, ...(data.procs ?? [])].filter(a => !a.hunk).sort((a, b) => born(b) - born(a));
    const label = text => div().h(LABEL_H).flex_none().px(6 * U).text_size(10 * U).text_color(t.dim).child(text);
    // STACK's label, as the space level's: it counts the spaces, + pushes a new one.
    const stack = h_flex().h(STACK_H).flex_none().px(6 * U).gap(5 * U).items_center()
      .child(div().flex_1().text_size(10 * U).text_color(t.dim).child(`STACK \u2193  ${data.spaces.length}`))
      .child(this.view.mini("ram-all-space-new", "+", "Push: new space", () => run("space.new")));
    // The heap gets up to 40% of the room, the tree the rest (it scrolls).
    const room = Math.max(0, height - (HEADER_H + STACK_H + LABEL_H + HEAP_GAP + BOTTOM_H + PINS_H + 14 * U));
    let heapRows = Math.min(heap.length, Math.max(0, Math.floor(room * 0.4 / HEAP_ROW)));
    const hidden = heap.length - heapRows;
    if (hidden > 0 && heapRows > 0) heapRows -= 1;
    const keep = new Set([...new Set([...heap.filter(a => a.status === "blocked"), ...heap])].slice(0, heapRows));
    const shown = heap.filter(a => keep.has(a));
    const treeH = Math.max(SPACE_ROW, room - shown.length * HEAP_ROW - (heap.length > shown.length ? FILE_ROW : 0));
    const fits = rows.reduce((n, r) => n + ROW_H[r.kind], 0);
    const active = data.spaces.find(s => s.active);
    const totals = this.totals(data);
    return [
      stack,
      this.treeList(rows, Math.min(treeH, Math.max(SPACE_ROW, fits)), data, t),
      div().flex_1().min_h(2 * U).flex().items_center().px(12 * U)
        .child(div().w_full().h(0).border_t(1).border_dashed().border_color(t.border)),
      ...shown.map(a => this.heapRow(a, active, t)),
      ...(heap.length > shown.length ? [div().h(FILE_ROW).flex_none().px(6 * U).flex().items_center().text_size(10 * U).text_color(t.dim)
        .child(`+${heap.length - shown.length} more blocks`)] : []),
      label(`HEAP \u2191${heap.length ? "  " + heap.length : ""}`),
      div().id("ram-all-heap-gap").h(HEAP_GAP).flex_none(),
      h_flex().id("ram-all-totals").h(BOTTOM_H).flex_none().px(6 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
        .text_size(11 * U)
        .when(true, el => hint(el, "ram-all-totals", `@: ${totals.tip}`))
        .child(div().flex_none().text_color(t.dim).child("@"))
        .children(marks(totals)),
    ];
  }

  // Every repo's marks added up, each repo once.
  totals(data) {
    const all = this.repos(data);
    const sum = k => all.reduce((n, r) => n + (r[k] || 0), 0);
    const ahead = sum("ahead"), behind = sum("behind"), dirty = sum("dirty");
    const local = all.filter(r => !r.upstream && r.branch !== "(detached)").length;
    const m = [];
    if (ahead) m.push({ kind: "push", short: `\u2191${ahead}`, text: `${ahead} to push` });
    if (behind) m.push({ kind: "pull", short: `\u2193${behind}`, text: `${behind} to pull` });
    if (dirty) m.push({ kind: "dirty", short: `\u00b1${dirty}`, text: `${dirty} uncommitted` });
    if (local) m.push({ kind: "local", short: local === 1 ? "\u2302" : `\u2302${local}`, text: `${local} without a remote` });
    if (!m.length && all.length) m.push({ kind: "clean", short: "\u2713", text: "clean" });
    return { marks: m, tip: `${all.length} repos: ${m.map(x => x.text).join(", ") || "none"}` };
  }

  heapRow(a, active, t) {
    const red = a.status === "blocked", fin = a.status === "done", mine = a.space === active?.id && a.tab === active?.tabs.find(x => x.active)?.id;
    return this.view.reach(h_flex().id(`all-heap-${a.address}`).h(HEAP_ROW).flex_none().px(6 * U).gap(5 * U).items_center().cursor_pointer()
      .when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa")).hover(st => st.bg(red ? "#3a1520" : t.hover))
      .when(true, el => hint(el, `all-heap-${a.address}`, tipOf(a)))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.view.open(a); })
      .child(led(a, 6, this.view.motion()))
      .child(div().w(70 * U).flex_none().truncate().text_size(10.5 * U).text_color(a.space === active?.id ? AMBER : t.dim).child(a.space_name ?? ""))
      .child(div().flex_none().text_size(10.5 * U).text_color(mine ? AMBER : t.dim).child(REF(a.tab_index, mine)))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(red ? "#ffd0d4" : t.foreground)
        .child(`${a.program?.name || "agent"}${a.child ? " \u21b3" : ""}`))
      .child(div().flex_none().text_size(10 * U).when(fin, el => el.font_semibold()).text_color(red ? RED : fin ? CYAN : t[a.status] ?? t.dim)
        .child(STATUS[a.status] ?? "")), `all-heap-${a.address}`, { open: () => this.view.open(a), hint: a.proc ? "peek" : "show" });
  }
}
