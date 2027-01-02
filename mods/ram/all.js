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
//   repos together. STACK and HEAP are two halves of one height, the dashed
//   divider halfway, each scrolling on its own (halves.js).
// The diffs are Rift's now (rift.js: ^b d, or the Stack | Rift switch at
// the column's top). A click on a changed file opens that file's diff there
// (one of another space: SP goes to that space first, as a click on its row
// does).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { run } from "herdr";
import { AMBER, CYAN, GREEN, RED, U, ADDR, REF, STATUS, stop, led, marks, tipOf, navigating, finished, fault, DONE_BG,
  hint, theme, panes, shared, setShared, settings, textW, once } from "./ui.js";
import { Half, half, divider, DIVIDER_H, goldPins } from "./halves.js";
import { COMET_MARK, COMET_TRACK, COMET_ICON, markOf, trackOf } from "./comet.js";
import { faultsIn, doneIn } from "./model.js";

const HEADER_H = 19 * U, LABEL_H = 13 * U, STACK_H = 18 * U, SPACE_ROW = 20 * U, REPO_ROW = 15 * U, FILE_ROW = 17 * U;
const HEAP_ROW = 19 * U, BOTTOM_H = 21 * U, PINS_H = 6 * U;
// Room between HEAP's label and the totals line, as the space sticks have
// between theirs and their git line.
const HEAP_GAP = 8 * U;
// Files the tree lists per repo (the rest are "+n more files").
const TREE_FILES = 150;
// The most rows the tree draws whole (treeList()); a longer one draws the
// groups on screen and those within two usual groups' height each way.
const TREE_WHOLE = 200;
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
  // and its drag: grab(), droppable(), dragMarks(), moveSpace()).
  constructor(view) {
    this.view = view;
    this.fold = new Set(stored("ram.all.fold", []));
    // Each half's scroll position (halves.js): the tree's (STACK) and HEAP's,
    // made here (one can't be made while drawing).
    this.treeHalf = new Half(ScrollHandle.new());
    this.heapHalf = new Half(ScrollHandle.new());
  }

  close() {
    try { this.treeHalf?.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.heapHalf?.handle?.release?.(); } catch (_) { /* gone */ }
  }

  toggleFold(id) {
    if (this.fold.has(id)) this.fold.delete(id); else this.fold.add(id);
    localStorage.setItem("ram.all.fold", JSON.stringify([...this.fold]));
  }

  // The tree: each space, then (unless folded) its repos' changed files. In
  // the changes view, only the spaces with changes.
  tree(data) {
    const out = [];
    data.spaces.forEach((s, k) => {
      const repos = this.reposIn(data, s);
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
    const all = new Map();
    for (const s of data.spaces) for (const r of this.reposIn(data, s)) all.set(r.top, r);
    return [...all.values()];
  }
  // A space's repos (git.js repos()), found once a scene: the tree and the
  // totals both ask for every space's.
  reposIn(data, s) {
    const by = data.reposBy ??= new Map();
    let list = by.get(s);
    if (!list) { const git = this.view.gitInfo; by.set(s, list = git ? git.repos(s, panes()) : []); }
    return list;
  }

  // A click on a changed file opens its diff in Rift (rift.js), which the
  // column shows in its place; the file it opened is the one you clicked.
  pick(s2, r, f, cx) {
    this.view.openInRift?.({ space: s2.id, root: r.top, path: f.path, machine: s2.machine ?? null }, cx);
  }

  // ---------------------------------------------------------------- drawing

  render(data, width, height, cx) {
    const t = theme();
    // The space comet shows (shared comet.mark), once a draw: its row shows comet's icon.
    this.marked = markOf(shared(COMET_MARK))?.space ?? null;
    // Its name, 0x00 @ (Rift is the Stack | Rift switch above it, and ^b d).
    const header = h_flex().id("ram-all-head").h(HEADER_H).flex_none().px(6 * U).gap(6 * U).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(11 * U).text_color(CYAN).child(ADDR(0)))
      .child(div().flex_1().min_w(0).truncate().text_size(12 * U).font_semibold().text_color(t.foreground).child("@"));
    const body = this.memory(data, width, height, t);
    void cx;
    const box = v_flex().relative().w(width).flex_1().min_h(0).rounded(2).bg("#0b1311").border(1).border_color(CYAN + "55")
      .overflow_hidden().child(header).children(body);
    // Its gold pins (halves.js goldPins(): as many as fit inside its border on the screen's pixels).
    const pins = goldPins(width, PINS_H, settings()?.zoom, this.view.screen?.scale);
    return v_flex().id("ram-all").w(width).h(height).flex_none().child(box).child(pins);
  }

  // The tree, STACK's half (halves.js). Each space and its rows (its repos
  // and files) are one group, the spot a dragged space is dropped on: it
  // lands before or after all of that space. A plain list, not a virtual one:
  // its rows need click handlers, which a virtual list's rows can't have.
  // Up to TREE_WHOLE rows it draws every row (files are capped per repo), as
  // it did when it scrolled under a fixed height before; a longer tree (many
  // spaces: each row costs about 0.06 ms in Herdr's engine, so 400 spaces
  // cost a draw ~25 ms on the Mac's, more on a slower computer, where
  // Herdr's 50 ms cut it off) draws only the groups on screen and those
  // within two usual groups' height each way (the median group's: a space
  // with 150 changed files makes no more rows drawn past the edges; on
  // screen it's drawn whole), the others as empty rows of the same heights,
  // their rows still the keyboard's (each group's entries: groupKbs()). The
  // space you're in (navigate mode's while it's on one) comes into view as
  // you move there.
  treeList(rows, room, data, t) {
    const v = this.view, order = data.spaces.map(x => x.id), groups = [];
    for (const r of rows) {
      if (r.kind === "space") groups.push({ s: r.s, rows: [] });
      groups.at(-1)?.rows.push(r);
    }
    const windowing = rows.length > TREE_WHOLE;
    const nav = navigating(), here = nav && data.spaces.some(x => x.id === nav) ? nav : data.spaces.find(x => x.active)?.id;
    return half(this.treeHalf, { id: "ram-all-tree", room, zoom: settings()?.zoom, scale: v.screen?.scale, view: v, windowing,
      target: here ? `g:${here}` : null,
      items: groups.map(({ s, rows: own }) => ({ key: `g:${s.id}`, h: own.reduce((n, r) => n + ROW_H[r.kind], 0),
        ...(windowing ? { hs: own.map(r => ROW_H[r.kind]), kbs: () => this.groupKbs(own) } : {}), draw: () => {
        const group = v_flex().id(`all-group-${s.id}`).relative().flex_none().children(own.map(r => this.row(r, data, t)));
        return v.dragMarks(v.droppable(group, "space", s.id, s.machine ?? "", from => v.moveSpace(from, s.id)),
          "space", s.id, order, "y");
      } })) });
  }
  // A group not drawn (treeList()): the keyboard's entries its rows would
  // register as they draw (spaceRow(), fileRow()), in their order.
  groupKbs(own) {
    const out = [];
    for (const r of own) {
      if (r.kind === "space") out.push({ id: `all-space-${r.s.id}`, act: this.spaceAct(r) });
      else if (r.kind === "file") out.push({ id: `all-file-${r.s.id}:${r.f.path}`, act: this.fileAct(r) });
    }
    return out;
  }
  // What the keyboard does on a space's row, and on a changed file's.
  spaceAct({ s, count }) {
    const v = this.view, open = !this.fold.has(s.id);
    const fold = want => { if (count > 0 && open !== want) this.toggleFold(s.id); };
    return { open: () => v.go(s.id), rename: () => run("space.rename", { id: s.id }),
      fold: count > 0 ? want => fold(want) : null, scroll: () => this.treeHalf.want(`g:${s.id}`), hint: "show" };
  }
  fileAct({ s, r, f }) {
    return { open: cx => this.pick(s, r, f, cx), scroll: () => this.treeHalf.want(`g:${s.id}`), hint: "its diff in Rift" };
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
    const open = !this.fold.has(s.id), blocked = faultsIn(data, s.id);
    const done = doneIn(data, s.id), marked = this.marked === s.id;
    return v.reach(h_flex().id(`all-space-${s.id}`).h(SPACE_ROW).flex_none().px(6 * U).gap(5 * U).items_center().cursor_pointer()
      .when(s.active, el => el.bg(AMBER + "14")).hover(st => st.bg(t.hover))
      // ^b w's navigate mode is on it.
      .when(navigating() === s.id, el => el.border(1).border_color(CYAN))
      .when(true, el => hint(el, `all-space-${s.id}`, `${ADDR(i)} ${s.name}: ${sum?.tip ?? "no git"}${marked ? " \u00b7 Comet shows it (marked)" : ""}`
        + " \u00b7 Click: show it \u00b7 Double-click: rename \u00b7 Drag: move it \u00b7 Right-click: its menu"))
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        v.grab("space", s.id, s.machine ?? "");
        if (e.click_count === 2) run("space.rename", { id: s.id });
      })
      .on_click((_e, cx) => { cx.stop_propagation(); v.go(s.id); })
      .on_mouse_down("right", (_e, cx) => v.spaceMenu(s.id, cx))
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
      .when(marked, el => el.child(svg(COMET_ICON).id(`all-comet-${s.id}`).size(12 * U).flex_none().text_color(t.muted)))
      .children(sum?.repo ? marks(sum, 10.5 * U) : [])
      .when(blocked > 0, el => el.child(fault(blocked, true, `allfault-${s.id}`)))
      .when(done > 0, el => el.child(finished(done, `alldone-${s.id}`))),
      `all-space-${s.id}`, this.spaceAct({ s, count }));
  }

  fileRow({ s, r, f, depth }, t) {
    // Rift has its diff open (several can be).
    const open = shared("ram.rift.open");
    const here = Array.isArray(open) && open.some(o => o.root === r.top && o.path === f.path);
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
      `all-file-${s.id}:${f.path}`, this.fileAct({ s, r, f }));
  }

  // memory: the tree (STACK) over every agent and running command (HEAP,
  // procs.js), two halves of one height with the dashed divider halfway
  // (halves.js), then the totals. WIDTH, HEIGHT: the stick's, pins and all.
  memory(data, width, height, t) {
    const rows = this.tree(data);
    const born = a => a.proc ? a.since : data.rawByAddress.get(a.address)?.created_ms ?? 0;
    const heap = [...data.list, ...(data.procs ?? [])].sort((a, b) => born(b) - born(a));
    const label = text => div().h(LABEL_H).flex_none().px(6 * U).text_size(10 * U).text_color(t.dim).child(text);
    // STACK's label, as the space level's: it counts the spaces, + pushes a new one.
    const stack = h_flex().h(STACK_H).flex_none().px(6 * U).gap(5 * U).items_center()
      .child(div().flex_1().text_size(10 * U).text_color(t.dim).child(`STACK \u2193  ${data.spaces.length}`))
      .child(this.view.mini("ram-all-space-new", "+", "Push: new space", () => run("space.new")));
    // Each half's height: the box's inside (its border too) less the fixed
    // parts, shared out equally.
    const room = Math.max(0, height - PINS_H - 2 - (HEADER_H + STACK_H + DIVIDER_H + LABEL_H + HEAP_GAP + BOTTOM_H)) / 2;
    const active = data.spaces.find(s => s.active);
    const totals = this.totals(data);
    return [
      stack,
      this.treeList(rows, room, data, t),
      divider("ram-all-divider", t, 12 * U, this.view.screen, settings()?.zoom),
      this.heapList(heap, room, active, t, width - 2),
      label(`HEAP \u2191${heap.length ? "  " + heap.length : ""}`),
      div().id("ram-all-heap-gap").h(HEAP_GAP).flex_none(),
      h_flex().id("ram-all-totals").h(BOTTOM_H).flex_none().px(6 * U).gap(6 * U).items_center().border_t(1).border_color(t.border)
        .text_size(11 * U)
        .when(true, el => hint(el, "ram-all-totals", `@: ${totals.tip}`))
        .child(div().flex_none().text_color(t.dim).child("@"))
        .children(marks(totals)),
    ];
  }

  // HEAP's half (halves.js): every agent and command, growing up from its
  // label; a long one draws only the rows near what's on screen. The agent
  // of the tab SP shows comes into view as SP moves there (follow too: one
  // that needs you first). INNER: the box's width inside its border; every
  // row's columns fit it, each as wide as in the other rows (they line up):
  // in a narrow column the states' words go first (each row's light and
  // color still say it, its hint in words), then the spaces' names narrow.
  heapList(heap, room, active, t, inner) {
    // (The space and tab you're in, read once: not once a row.)
    const tab = active?.tabs.find(x => x.active)?.id ?? null, here = active?.id;
    const mine = heap.filter(a => a.space === here && a.tab === tab);
    const at = mine.find(a => a.status === "blocked") ?? mine[0] ?? null;
    const GAP = 5 * U, space = inner - 12 * U;
    const refW = Math.max(0, ...heap.map(a => textW(REF(a.tab_index, false), 10.5 * U)));
    const statusW = Math.max(0, ...heap.map(a => STATUS[a.status] ? textW(STATUS[a.status], 10 * U) : 0));
    const least = 6 * U + refW + textW("abc", 11 * U);
    const showStatus = statusW > 0 && least + 70 * U + 4 * GAP + statusW <= space;
    const cols = { gap: GAP, showStatus, spaceW: Math.max(0, Math.min(70 * U, space - least - (showStatus ? 4 * GAP + statusW : 3 * GAP))) };
    return half(this.heapHalf, { id: "ram-all-heap", room, zoom: settings()?.zoom, scale: this.view.screen?.scale, view: this.view, bottom: true,
      target: at ? `all-heap-${at.address}` : null,
      items: heap.map(a => ({ key: `all-heap-${a.address}`, h: HEAP_ROW, draw: () => this.heapRow(a, active, t, cols),
        kb: { id: `all-heap-${a.address}`, act: { open: () => this.view.open(a), hint: a.proc ? "peek" : "show",
          scroll: () => this.heapHalf.want(`all-heap-${a.address}`) } } })) });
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

  // A HEAP row: its light, its space, &n, the agent (comet's icon after it
  // on the terminal comet tracks: shared comet.track, read once a render)
  // and its state, in the columns COLS gives every row (heapList()).
  heapRow(a, active, t, cols = { gap: 5 * U, showStatus: true, spaceW: 70 * U }) {
    const red = a.status === "blocked", fin = a.status === "done", mine = a.space === active?.id && a.tab === active?.tabs.find(x => x.active)?.id;
    const tracked = once("comet.track", () => trackOf(shared(COMET_TRACK))?.terminal ?? null) === a.address;
    return h_flex().id(`all-heap-${a.address}`).h(HEAP_ROW).flex_none().px(6 * U).gap(cols.gap).items_center().cursor_pointer()
      .when(red, el => el.bg("#2a0f14")).when(fin, el => el.bg(DONE_BG + "aa")).hover(st => st.bg(red ? "#3a1520" : t.hover))
      .when(true, el => hint(el, `all-heap-${a.address}`, `${tipOf(a)}${tracked ? " \u00b7 Comet tracks it" : ""} \u00b7 Drag onto comet's icon: track it in comet \u00b7 Right-click: its menu`))
      .on_mouse_down("left", (e, cx) => this.view.heapPress(a, e, cx))
      .on_mouse_down("right", (_e, cx) => this.view.heapMenu(a, cx))
      .on_click((_e, cx) => { cx.stop_propagation(); if (!this.view.heapDrag?.moved) this.view.open(a); })
      .child(led(a, 6, this.view.motion()))
      .child(div().w(cols.spaceW).flex_none().truncate().text_size(10.5 * U).text_color(a.space === active?.id ? AMBER : t.dim).child(a.space_name ?? ""))
      .child(div().flex_none().text_size(10.5 * U).text_color(mine ? AMBER : t.dim).child(REF(a.tab_index, mine)))
      .child(div().flex_1().min_w(0).truncate().text_size(11 * U).text_color(red ? "#ffd0d4" : t.foreground)
        .child(`${a.program?.name || "agent"}${a.child ? " \u21b3" : ""}`))
      .when(tracked, el => el.child(svg(COMET_ICON).id(`all-heap-comet-${a.address}`).size(12 * U).flex_none().text_color(t.muted)))
      .when(cols.showStatus, el => el.child(div().flex_none().text_size(10 * U).when(fin, d => d.font_semibold())
        .text_color(red ? RED : fin ? CYAN : t[a.status] ?? t.dim).child(STATUS[a.status] ?? "")));
  }
}
