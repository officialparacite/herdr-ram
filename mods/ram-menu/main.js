// RAM's right-click menus. For a terminal (the layout's terminal_menu): Copy
// and Paste first, as cmd-c and cmd-v do (ctrl-shift-c and ctrl-shift-v on
// Linux), then Herdr's own items (its menu mod's: split, zoom, where
// right-clicks go, back to the parent, close). Each says its key on the
// right. Herdr opens it as a popup with props
// { tab: "pane", target: { pane, terminal } }: the terminal right-clicked, which
// every item acts on (never just the focused one). For a space (RAM's STACK
// rows, the main stick's, the sticks: { tab: "space", target: { id } }):
// Herdr's own items for it (its menu mod's: rename, the worktree dialog's
// three when the space is in a git checkout, close), and "Watch in comet"
// (it marks the space: comet shows it) or, on the space marked, "Stop
// watching in comet" (it clears the mark), before Close. For a HEAP row
// (RAM's side column, either view: { tab: "heap", target: { space,
// terminal, label } }): "Track in comet" (comet marks its space and shows
// that terminal's family: comet's contract, shared comet.track), or, on the
// terminal tracked, "Stop tracking in comet". Up/down (or j, k) move, Enter
// runs, Esc closes.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, terminals, panes, spaces, window, exec, shared, setShared } from "herdr";
import { writeKey } from "./keytext.js";

// Comet's mark (comet's contract: shared comet.mark, { space, at } or null),
// and where a pick for it goes: RAM's strip takes shared ram.comet.do
// ({ at, n, action: mark | unmark, space }) and asks comet-core (RAM's
// comet.js: this popup's copy closes as it picks, which would cancel an exec
// started here). N counts this file's picks ("menu-N": never one of the
// strip's own numbers).
export const COMET_MARK = "comet.mark", COMET_DO = "ram.comet.do", COMET_TRACK = "comet.track";
let picks = 0;
const cometPick = (action, space, extra = {}) => setShared(COMET_DO, { at: Date.now(), n: `menu-${++picks}`, action, space, ...extra });
// Herdr's own dialogs a pick opens: its rename prompt and its "Close space?"
// (as prefix's HERDR_OPENS; part L-RAM7, the last review's issue 3). Closed
// in the same moment, the menu let Herdr's restore_focus() give the new one's
// frame the keyboard (v0.1.21 window.rs:1947-1973): the prompt's field had it
// again only 0.6 s on, the question's Enter not at all. So the menu stays
// until the keyboard has left it and a frame has drawn the new one (render():
// its timer 0 runs after that frame's paint), at most OPENS_WAIT_MS.
const HERDR_OPENS = new Set(["space.rename", "space.close"]);
const OPENS_WAIT_MS = 400;

// Whether closing PANE closes its space, which Herdr asks about first
// ("Close space?"): the only pane of its space's only tab (v0.1.21 window.rs:
// pane.close on a tab's only pane closes the tab, tab.close on a space's only
// tab the space, and space.close asks a person first). Close pane then waits
// as Close does (choose(); part L-RAM8).
export function lastPane(pane) {
  const all = panes(), tab = all.find(p => p.pane === pane)?.tab;
  if (!tab || all.filter(p => p.tab === tab).length !== 1) return false;
  return spaces().find(s => (s.tabs ?? []).some(t => t.id === tab))?.tabs?.length === 1;
}

// A HEAP row's item (T: { space, terminal, label }): comet tracks its
// terminal (RAM's strip marks its space first), or stops on the one tracked.
export function heapItems(t) {
  const on = shared(COMET_TRACK)?.terminal === t.terminal;
  return [on ? { label: "Stop tracking in comet", icon: "mods/ram/comet.svg", track: "untrack" }
    : { label: "Track in comet", icon: "mods/ram/comet.svg", track: "track" }];
}

// Where a space is now (as Herdr's menu has it): its first terminal's live
// folder, else where it was made.
function place(s) {
  const tabs = new Set((s.tabs ?? []).map(c => c.id));
  return panes().find(p => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
// A space's checkout (as Herdr's menu has it): "main" (a repo's own),
// "linked" (a worktree), or null.
async function checkout(folder, on) {
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on });
  const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: folder, on });
  if (top.code !== 0 || common.code !== 0) return null;
  return common.stdout.trim() === `${top.stdout.trim()}/.git` ? "main" : "linked";
}

// A space's items (ID its id, GIT its checkout as checkout() says).
export function spaceItems(id, git) {
  const icon = name => `mods/workspace-chrome/${name}.svg`;
  const marked = shared(COMET_MARK)?.space === id;
  const worktree = (label, action) => ({ label, icon: icon("git-branch"), dialog: { space: id, action } });
  return [
    { label: "Rename", icon: icon("square-pen"), steps: [["space.rename", { id }]], key: "space.rename" },
    ...(git ? [worktree("New worktree", "new"), worktree("Open worktree", "open")] : []),
    ...(git === "linked" ? [worktree("Remove worktree", "remove")] : []),
    marked
      ? { label: "Stop watching in comet", icon: "mods/ram/comet.svg", comet: "unmark", line: true }
      : { label: "Watch in comet", icon: "mods/ram/comet.svg", comet: "mark", line: true },
    { label: "Close", icon: icon("x"), steps: [["space.close", { id }]], key: "space.close", line: true },
  ];
}

// An item: { label, icon, steps: [[command, args]...], key: the command its
// key runs; dialog: the worktree dialog's props instead; comet: a pick for
// comet's mark instead }.
export function items(p, git = null) {
  if (p?.tab === "space") return typeof p.target?.id === "string" ? spaceItems(p.target.id, git) : [];
  if (p?.tab === "heap") return typeof p.target?.space === "string" && typeof p.target?.terminal === "string" ? heapItems(p.target) : [];
  const tg = p?.target ?? {};
  const all = terminals();
  const term = all.find(t => t.address === tg.terminal);
  const parent = term?.parent && all.find(t => t.address === term.parent);
  // Once they go to the program, Shift+right-click still opens this menu.
  const toProgram = term?.labels?.["herdr.right-click"] === "program";
  // A terminal shown outside a tab (a layout terminal block) has no pane to
  // split, zoom or close: its pane is the block's id.
  const inTab = panes().some(pane => pane.pane === tg.pane);
  // terminal.copy and terminal.paste act on the focused terminal, so the one
  // right-clicked is focused first (a click on it would have done the same).
  const focus = ["pane.focus", inTab ? { pane: tg.pane } : { terminal: tg.terminal }];
  const icon = name => `mods/workspace-chrome/${name}.svg`;
  return [
    ...(term ? [
      { label: "Copy", icon: "mods/ram-menu/copy.svg", steps: [focus, ["terminal.copy", {}]], key: "terminal.copy" },
      { label: "Paste", icon: "mods/ram-menu/paste.svg", steps: [focus, ["terminal.paste", {}]], key: "terminal.paste" },
    ] : []),
    ...(inTab ? [
      { label: "Split right", icon: icon("panel-right"), steps: [["pane.split", { direction: "right", pane: tg.pane }]], key: "pane.split:right", line: true },
      { label: "Split down", icon: icon("panel-right"), steps: [["pane.split", { direction: "down", pane: tg.pane }]], key: "pane.split:down" },
      { label: "Zoom", icon: icon("square"), steps: [["pane.zoom", { pane: tg.pane }]], key: "pane.zoom" },
    ] : []),
    ...(term ? [toProgram
      ? { label: "Use Herdr right-click menu", icon: icon("terminal"), steps: [["terminal.right_click", { terminal: term.address, to: "menu" }]] }
      : { label: "Send right-clicks to pane", icon: icon("terminal"), steps: [["terminal.right_click", { terminal: term.address, to: "program" }]] }] : []),
    ...(parent ? [{ label: `Send back to ${parent.name || parent.address}`, icon: icon("terminal"), steps: [["terminal.park", { terminal: term.address }]] }] : []),
    ...(inTab ? [{ label: "Close pane", icon: icon("x"), steps: [["pane.close", { pane: tg.pane }]], key: "pane.close", line: true, asks: lastPane(tg.pane) }] : []),
  ];
}

// How RAM writes a key: ⌘C for cmd-c, ^⇧C for ctrl-shift-c, ^b for ctrl-b; on
// Linux Super-C (Herdr's cmd- is the Super key there) and Alt-X. keytext.js
// is RAM's own (mods/ram/keytext.js: a mod can't import another mod's files,
// so this folder has the same file).
export const pretty = k => writeKey(k, window()?.platform === "macos");

// The key that runs COMMAND, from keys.json: a direct one (on a Mac its cmd-
// one; elsewhere none of the cmd- ones while it has another, since the
// desktop keeps Super: Omarchy sends Super+C to a terminal as Ctrl+Insert;
// then the shortest with a letter: ctrl-shift-c over ctrl-insert), else the
// key bar's: its key, then the second key (^b v).
export function hint(command) {
  if (!command) return "";
  const all = keys(), mac = window()?.platform === "macos";
  const direct = all.filter(k => (k.section === "global" || k.section === "terminal") && k.action === command).map(k => k.keys)
    .sort((a, b) => a.length - b.length);
  const pool = mac ? direct : direct.filter(k => !/(^|-)cmd-/.test(k));
  const from = pool.length ? pool : direct;
  const own = from.find(k => mac && k.startsWith("cmd-")) ?? from.find(k => /-[a-z]$/.test(k)) ?? from[0];
  if (own) return pretty(own);
  for (const k of all) {
    const bar = k.section.startsWith("mod:") ? k.section.slice(4) : "";
    if (!bar || k.action !== `${bar}.${command}` || k.keys.startsWith("shift-")) continue;
    const open = all.find(o => o.section === "global" && o.action === `mod.open:${bar}`);
    if (open) return pretty(`${open.keys} ${k.keys}`);
  }
  return "";
}

export default class RamMenu extends View {
  init(_props, cx) {
    this.at = 0;
    this.git = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
    // When a pick that opens one of Herdr's ran (choose()); and whether the
    // menu has gone after it (goAfterOpen()).
    this.leaving = 0;
    this.leftOpen = false;
    // A space's: whether it's in a git checkout, for the worktree items (as Herdr's menu asks).
    const p = props(), space = p?.tab === "space" && spaces().find(s => s.id === p.target?.id);
    const folder = space && place(space);
    if (folder) cx.spawn(async cx => {
      this.git = await checkout(folder, space.machine).catch(() => null);
      cx.notify();
    });
  }

  // Run the item's steps, then close: closing hands the keyboard back to the
  // focused pane, so it goes last (the right-clicked one is focused by then).
  // The worktree dialog and comet's picks after the close, as Herdr's menu
  // opens its dialog. A pick that opens one of Herdr's (HERDR_OPENS, or Close
  // pane on a space's last pane: its "Close space?", asks) keeps the menu up
  // until that has the keyboard and is drawn; once only (a second Enter while
  // it waits would run the rename again, and Herdr closes an open prompt on a
  // second rename).
  choose(i, cx) {
    if (this.leaving) return;
    const it = items(props(), this.git)[i], space = props()?.target?.id;
    if (!it) return;
    for (const [name, args] of it.steps ?? []) run(name, args);
    if (cx && (it.asks || (it.steps ?? []).some(([name]) => HERDR_OPENS.has(name)))) {
      this.leaving = Date.now();
      cx.timer.after(OPENS_WAIT_MS, () => this.goAfterOpen());
      cx.notify();
      return;
    }
    closeOverlay(props()?.overlay);
    if (it.dialog) openOverlay({ mod: "worktree", kind: "dialog", ...(it.dialog.action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }), props: it.dialog });
    if (it.comet) cometPick(it.comet, space);
    if (it.track) {
      const tg = props()?.target ?? {};
      cometPick(it.track, tg.space, { terminal: tg.terminal, label: typeof tg.label === "string" ? tg.label : "" });
    }
  }

  // Once, after a pick that opens one of Herdr's: from render() or at OPENS_WAIT_MS.
  goAfterOpen() {
    if (this.leftOpen) return;
    this.leftOpen = true;
    closeOverlay(props()?.overlay);
  }

  render(cx) {
    // After a pick that opened one of Herdr's: once the keyboard has left the
    // menu, this frame draws the new one too, and the menu goes after its
    // paint (timer 0); until then it looks again a frame on.
    if (this.leaving && !this.leftOpen) {
      if (!this.handle.is_focused?.()) cx.timer.after(0, () => this.goAfterOpen());
      else if (!this.looking) { this.looking = true; cx.timer.after(16, (cx) => { this.looking = false; cx.notify(); }); }
    }
    const t = theme(), list = items(props(), this.git);
    this.at = Math.max(0, Math.min(this.at, list.length - 1));
    return v_flex().id("ram-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (this.leaving) return;
        if (!list.length) { if (e.key === "escape") closeOverlay(props()?.overlay); return; }
        if (e.key === "down" || e.key === "j") this.at = (this.at + 1) % list.length;
        else if (e.key === "up" || e.key === "k") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(this.at, cx);
        else if (e.key === "escape") closeOverlay(props()?.overlay);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(list.map((it, i) => v_flex()
        .when(i > 0 && Boolean(it.line), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`ram-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center().justify_between()
          .text_color(t.foreground)
          .when(i === this.at, el => el.bg(t.selected))
          .hover(s => s.bg(t.hover))
          .on_click((_e, cx) => this.choose(i, cx))
          .child(svg(it.icon).size(14).flex_none().text_color(t.muted))
          .child(div().flex_1().min_w(0).truncate().child(it.label))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(hint(it.key))))));
  }
}
