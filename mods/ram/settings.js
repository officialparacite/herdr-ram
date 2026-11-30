// RAM's settings (role "settings"), drawn the way Herdr's own Settings is: its
// sections on the left (View, Behavior, Notifications; more later), the picked
// one's settings on the right, grouped by view, each a row with what it is,
// what it does, its ctrl-b key and a box to tick. A click on a row ticks it;
// ↑↓ (j k) move, ← → (h l) change section, Enter or Space tick the row
// outlined, and b, P, f and e tick what that ctrl-b key changes in the view
// you're in. Esc closes it (Herdr's overlay.close), and so does its ✕. The
// settings button (top right) or ctrl-b o opens it, and a newer window closes
// an older one. Every ctrl-b key works without it. Each view keeps its own
// side column (b) and what's under its terminal (P), and the window sets
// either view's, not only the one shown. A setting for both views (agent
// notifications) sits in a group of its own. It's as big as the search
// window, with room for the settings to come; its rows keep to a width that
// reads well. Its bottom line is its hint line (ui.js hintLine()). In the
// code the SP view is the level "meta", the BP view "space"; main.js hands
// over its level helpers (no import loop).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, openOverlay, props, run, setShared, shared, theme } from "herdr";
import { AMBER, CYAN, U, stop, shortcut, terse, hint, hintLine } from "./ui.js";

export const SETTINGS_TOP = "ram.settings.top";
// Agent notifications (Herdr's cards at the bottom right): off when false.
// mods/ram-toast reads it too (the layout's own notification card).
export const ALERTS = "ram.alerts";
const VIEW_NAME = { meta: "SP view", space: "BP view", both: "Both views" };
const ICON = { view: "mods/ram/view.svg", behavior: "mods/ram/behavior.svg", notifications: "frame/settings/bell.svg" };
const CHECK = "frame/settings/check.svg", CLOSE = "mods/pane/close.svg";

export function openSettings() {
  const at = Date.now();
  setShared(SETTINGS_TOP, at);
  openOverlay({ mod: "ram", kind: "dialog", width: 0.9, height: 0.86, props: { role: "settings", at } });
}

export class Settings {
  // H: main.js's level(), sidebarHidden(), sideHidden(level) and keepHidden(level, hidden).
  constructor(cx, h) {
    this.h = h;
    this.section = 0;
    this.at = 0;
    this.leaving = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  // The sections, each in groups by view (LEVEL: the view a group is about).
  // A row: id, title, about (what it does), whether it's on, how to change it,
  // the ctrl-b key that changes it (NOW: in the view you're in, it does), and
  // for its hint what it is (SHOWS: it shows or hides a part, else it's on or
  // off; THEM: more than one).
  sections() {
    const h = this.h, here = h.level();
    const sideOn = lvl => lvl === here ? h.sidebarHidden() !== true : !h.sideHidden(lvl);
    const side = (lvl, about) => ({
      id: `side-${lvl}`, title: "Side column", about, on: sideOn(lvl), key: shortcut("layout.toggle:sidebar"), now: lvl === here,
      shows: true, what: `Side column in the ${VIEW_NAME[lvl]}`,
      toggle: () => lvl === here ? run("layout.toggle", { id: "sidebar" }) : h.keepHidden(lvl, sideOn(lvl)),
    });
    // A shared flag: on unless it's false (ONSET), or only while it's true.
    const flag = (id, name, onset, key, more) => {
      const on = onset ? shared(name) !== false : shared(name) === true;
      return { id, on, key, now: true, ...more, toggle: () => setShared(name, !on) };
    };
    const kb = terse(shortcut("layout.toggle:sidebar")), kp = terse(shortcut("ram.peek")), bp = terse(shortcut("ram.bp"));
    return [
      { id: "view", name: "View", icon: ICON.view,
        about: `What each view shows. Each view keeps its own${kb && kp ? `; ${kb} and ${kp} change the view you're in` : ""}.`,
        groups: [
          { level: "meta", rows: [
            side("meta", "The main stick: every space's changed files, agents and commands."),
            flag("sticks", "ram.sticks", true, shortcut("ram.peek"), { title: "Sticks", about: "Every space as a stick of memory, under the terminal.",
              now: here === "meta", shows: true, them: true, what: "Sticks in the SP view" }),
          ] },
          { level: "space", rows: [
            side("space", "The space you work in: its stack, heap, machines, git, reviews and languages."),
            flag("peek", "ram.peek", true, shortcut("ram.peek"), { title: "Peek strip",
              about: "SP's tab under the terminal; under a review, the tab you came from.",
              now: here === "space", shows: true, what: "Peek strip in the BP view" }),
          ] },
        ] },
      { id: "behavior", name: "Behavior", icon: ICON.behavior, about: "Where RAM takes you, and when.",
        groups: [
          { level: "meta", rows: [
            flag("follow", "ram.follow", false, shortcut("ram.follow"), { title: "Follow mode",
              about: "When an agent needs you, SP jumps to it (the one waiting longest first), then back once you've answered.",
              what: "Follow mode" }),
            flag("enter", "ram.enter", false, shortcut("ram.enter"), { title: "Open tools in the BP view",
              about: `lazygit, hunk and BP here${bp ? ` (${bp})` : ""} take you to the BP view. Off: they open here, in the SP view.`,
              what: "Open tools in the BP view" }),
          ] },
        ] },
      { id: "notifications", name: "Notifications", icon: ICON.notifications, about: "What pops up to tell you something.",
        groups: [
          { level: "both", rows: [
            flag("alerts", ALERTS, true, "", { title: "Agent notifications",
              about: "A card at the bottom right when an agent needs you or finishes; a click on it goes there. Off: no card"
                + " (the stack and the sticks still show who needs you). Other notices, such as errors, always show.",
              what: "Agent notifications" }),
          ] },
        ] },
    ];
  }

  // The rows of section S in the order the keyboard goes through them.
  items(s) { return s.groups.flatMap(g => g.rows); }

  close() {
    this.leaving = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }

  tick(item, cx) {
    if (!item) return;
    item.toggle();
    cx?.notify?.();
  }

  key(e, cx) {
    const list = this.sections(), s = list[this.section], items = this.items(s), k = e.key;
    let done = true;
    if (k === "down" || k === "j") this.at = Math.min(items.length - 1, this.at + 1);
    else if (k === "up" || k === "k") this.at = Math.max(0, this.at - 1);
    else if (k === "right" || k === "l") { this.section = Math.min(list.length - 1, this.section + 1); this.at = 0; }
    else if (k === "left" || k === "h") { this.section = Math.max(0, this.section - 1); this.at = 0; }
    else if (k === "enter" || k === "space") this.tick(items[Math.min(this.at, items.length - 1)], cx);
    else {
      // The ctrl-b keys' letters: what they change in the view you're in.
      const here = this.h.level(), all = list.flatMap(x => this.items(x));
      const pick = e.keystroke === "b" ? all.find(x => x.id === `side-${here}`)
        : e.keystroke === "shift-p" ? all.find(x => x.id === (here === "meta" ? "sticks" : "peek"))
        : e.keystroke === "f" ? all.find(x => x.id === "follow")
        : e.keystroke === "e" ? all.find(x => x.id === "enter") : null;
      if (pick) this.tick(pick, cx); else done = false;
    }
    if (!done) return;
    cx.stop_propagation();
    cx.notify();
  }

  // One setting: what it is and does on the left, its key and its box on the
  // right. The keyboard's row is outlined in cyan.
  row(r, last, cursor, items, t) {
    const state = r.shows ? (r.on ? "shown" : "hidden") : r.on ? "on" : "off";
    const it = r.them ? "them" : "it";
    const verb = r.shows ? `${r.on ? "hide" : "show"} ${it}` : r.on ? "turn it off" : "turn it on";
    const key = terse(r.key ?? "");
    const el = hint(h_flex().id(`settings-row-${r.id}`).relative().w_full().gap(14 * U).px(10 * U).py(9 * U).items_center().rounded(3)
      .border_b(1).border_color(last ? "#00000000" : t.border).cursor_pointer().hover(st => st.bg(t.hover)),
      `settings-row-${r.id}`, `${r.what}: ${state} \u00b7 Click: ${verb}`, r.now ? key : "")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.at = items.findIndex(x => x.id === r.id); this.tick(r, cx); })
      .child(v_flex().flex_1().min_w(0).gap(3 * U)
        .child(div().text_size(12 * U).text_color(t.foreground).child(r.title))
        .child(div().text_size(10.5 * U).text_color(t.dim).child(r.about)))
      .when(Boolean(key), e => e.child(div().flex_none().h(17 * U).px(5 * U).flex().items_center().rounded(3)
        .border(1).border_color(t.border).bg(t.raised).text_size(10 * U).text_color(t.muted).child(key)))
      .child(div().id(`settings-${r.id}`).size(18 * U).flex_none().flex().items_center().justify_center().rounded(4)
        .border(1).border_color(r.on ? AMBER : t.input).when(r.on, e => e.bg(AMBER))
        .children(r.on ? [svg(CHECK).size(12 * U).text_color(t.accent_foreground ?? "#0a100d")] : []));
    return r.id === cursor ? el.child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(3).border(1).border_color(CYAN)) : el;
  }

  render(cx) {
    const p = props() ?? {};
    if (p.at && shared(SETTINGS_TOP) !== p.at && !this.leaving) { this.leaving = true; cx.spawn(async () => this.close()); }
    const t = theme(), list = this.sections(), here = this.h.level();
    this.section = Math.max(0, Math.min(this.section, list.length - 1));
    const s = list[this.section], items = this.items(s);
    this.at = Math.max(0, Math.min(this.at, items.length - 1));
    const cursor = items[this.at]?.id;
    // The left: what this is, then the sections, the shown one raised.
    const tab = (x, k) => {
      const on = k === this.section;
      return hint(h_flex().id(`settings-section-${k}`).h(30 * U).flex_none().px(8 * U).gap(8 * U).items_center().rounded(3)
        .bg(on ? t.raised : "#00000000").cursor_pointer().hover(st => st.bg(t.raised)),
        `settings-section-${k}`, `${x.name}${on ? " (shown)" : " \u00b7 Click: show its settings"}`, "\u2190\u2192")
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.section = k; this.at = 0; cx.notify(); })
        .child(svg(x.icon).size(15 * U).flex_none().text_color(on ? AMBER : t.dim))
        .child(div().flex_1().min_w(0).truncate().text_size(12 * U).text_color(on ? t.foreground : t.muted).child(x.name));
    };
    const nav = v_flex().id("settings-sections").w(176 * U).h_full().flex_none().p(8 * U).gap(2 * U).border_r(1).border_color(t.border)
      .child(v_flex().flex_none().px(8 * U).pt(4 * U).pb(12 * U).gap(1 * U)
        .child(div().text_size(13 * U).font_semibold().text_color(t.foreground).child("Settings"))
        .child(div().text_size(10.5 * U).text_color(t.dim).child("RAM")))
      .children(list.map(tab));
    // A group's heading: its view, marked while you're in it.
    const heading = (g, gi) => h_flex().id(`settings-group-${gi}`).flex_none().pt(14 * U).pb(4 * U).px(10 * U).gap(8 * U).items_center()
      .child(div().text_size(10 * U).font_semibold().text_color(t.dim).child(VIEW_NAME[g.level].toUpperCase()))
      .when(g.level === here, el => el.child(div().text_size(10 * U).text_color(AMBER).child("current")));
    const content = v_flex().id("settings-page").w_full().max_w(700 * U).px(24 * U).pt(18 * U).pb(12 * U)
      .child(div().text_size(15 * U).font_semibold().text_color(t.foreground).child(s.name))
      .child(div().pt(4 * U).text_size(11 * U).text_color(t.dim).child(s.about))
      .children(s.groups.flatMap((g, gi) => [heading(g, gi),
        ...g.rows.map((r, ri) => this.row(r, ri === g.rows.length - 1, cursor, items, t))]));
    const close = hint(div().id("settings-close").absolute().top(10 * U).right(12 * U).size(24 * U).flex().items_center().justify_center()
      .rounded(3).text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "settings-close", "Close the settings", "Esc")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
      .child(svg(CLOSE).size(14 * U));
    return v_flex().id("ram-settings").size_full().bg(t.popover)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(nav)
        .child(div().id("settings-body").relative().flex_1().min_w(0).h_full()
          .child(div().id("settings-scroll").size_full().overflow_y_scrollbar().child(content))
          .child(close)))
      .child(div().flex_none().px(12 * U).pb(6 * U)
        .child(hintLine([["\u2191\u2193", "move"], ["\u2190\u2192", "section"], ["Enter", "tick"], ["Esc", "close"]])));
  }
}
