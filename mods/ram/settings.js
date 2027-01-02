// RAM's settings (role "settings"), drawn the way Herdr's own Settings is: its
// sections on the left (View, Behavior, Notifications, Monitor; more later), the
// picked one's settings on the right, grouped by view, each a row with what it is,
// what it does, its ctrl-b key and a box to tick. A click on a row ticks it;
// ↑↓ (j k) move, ← → (h l) change section, Enter or Space tick the row
// outlined, and b, P and f tick what that ctrl-b key changes in the view
// you're in (P: the SP view's sticks). Esc closes it (Herdr's overlay.close),
// and so does its ✕. A ⇧-click on the side column's Settings button (bottom
// left; a plain click is Herdr's settings) or ctrl-b o opens it, and a newer
// window closes an older one. Every ctrl-b key works without it. Each view
// keeps its own side column (b), the SP view its sticks (P), and the window
// sets either view's, not only the one shown. A setting for both views (agent
// notifications, new tabs) sits in a group of its own. New tabs is one
// choice of two instead of a box: "at the end" (first, and as it starts) or
// "after this tab" (Herdr's own place); a click on either picks it, on the
// rest of its row (or Enter, Space) the other one. It's as big as the search
// window, with room for the settings to come; its rows keep to a width that
// reads well. Its bottom line is its hint line (ui.js hintLine()). In the
// code the SP view is the level "meta", the BP view "space"; main.js hands
// over its level helpers (no import loop).
// The Monitor section is comet's (the space monitor, a layout of its own:
// the strip's comet icon opens it): which spaces it watches all the time,
// as its engine comet-core keeps them, grouped by machine; a row per space,
// ticked as the others are (monitor() below).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { closeOverlay, openOverlay, run, exec, home } from "herdr";
import { AMBER, CYAN, RED, U, stop, shortcut, keyText, hint, hintLine, props, setShared, shared, theme, spaces, isMac, errorWords,
  NEW_TABS } from "./ui.js";

export const SETTINGS_TOP = "ram.settings.top";
// Agent notifications (Herdr's cards at the bottom right): off when false.
// mods/ram-toast reads it too (the layout's own notification card).
export const ALERTS = "ram.alerts";
// The strip's CPU and memory meter: shown unless this is false (the owner,
// Dec 15 2026: "I can have a toggle in settings to either have or not in the
// UI"). Hidden, nothing is read for it (the busiest programs' window, ^b u,
// still reads while it's open).
export const METER = "ram.meter";
const VIEW_NAME = { meta: "SP view", space: "BP view", both: "Both views" };
const ICON = { view: "mods/ram/view.svg", behavior: "mods/ram/behavior.svg", notifications: "frame/settings/bell.svg",
  monitor: "mods/ram/comet.svg" };
const CHECK = "mods/ram/icons/check.svg", CLOSE = "mods/pane/close.svg", ALERT = "mods/ram/icons/alert.svg";
// The page's width that reads well (each of its parts keeps to it).
const PAGE_W = 700 * U;
// comet-core, comet's engine: run by its full path under the home (Herdr's
// PATH may not have ~/.local/bin), as comet's monitor runs it. `always`
// lists the spaces it watches all the time; `always ID on|off` changes one
// (it edits comet's always.json, so neither needs the engine running). Each
// answers one JSON line: {"comet":1,"kind":"always","spaces":[ID, ...],
// "why":null}, or {"comet":1,"kind":"error","code":...,"message":...,
// "help":...} (exit 1). `why` (comet's engine-always dea8acb on): null when
// comet-core serve takes always.json, else why it won't, a sentence with no
// path in it (an older engine's answer has none).
export const COMET_CORE = "/.local/bin/comet-core";
// Shared: ms of the last change to which spaces comet watches all the time,
// written by whoever changes them (here: a tick that worked), so RAM's strip
// and comet's monitor ask again (comet's contract, Dec 10 2026, ~05:30).
export const COMET_ALWAYS_AT = "comet.always.at";
export const COMET_MS = 10000;
// A folder as the window writes it: under the home with ~ (empty: the home).
function tilde(folder) {
  const h = home();
  if (!folder || folder === h) return "~";
  return folder.startsWith(`${h}/`) ? `~${folder.slice(h.length)}` : folder;
}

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
    // Where the page is scrolled to (made here: never while drawing).
    this.scroll = ScrollHandle.new();
    // The Monitor section: what comet-core said last (LIST: the spaces it
    // watches all the time, a Set; null before its first answer), whether
    // it's there at all (MISSING), what went wrong ({ from: "read" or
    // "change", text }: ERROR), the ticks it hasn't answered yet (WANT:
    // id -> { on, seq }), the changes still to ask for (QUEUE), the last
    // tick's number (SEQ), a read still to come (AGAIN), and whether a task
    // is asking it now (BUSY).
    this.mon = { list: null, why: null, missing: false, error: null, want: new Map(), queue: [], seq: 0, again: false, busy: false };
  }

  close() {
    try { this.handle?.release?.(); } catch (_) { /* gone */ }
    try { this.scroll?.release?.(); } catch (_) { /* gone */ }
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
    const kb = keyText(shortcut("layout.toggle:sidebar")), kp = keyText(shortcut("ram.peek"));
    // New tabs (NEW_TABS: "after", else at the end): a choice (CHOICE, PICKED,
    // PICK), each with its words for the hint line; ticking it picks the other.
    const end = shared(NEW_TABS) !== "after";
    const newTabs = { id: "newtabs", title: "New tabs", now: true,
      about: "Where a tab you make goes in its space: at the end, or right after the tab you're on (as Herdr puts it).",
      choice: [
        { id: "end", label: "at the end", tip: `New tabs at the end of their space${end ? " (chosen)" : " \u00b7 Click: choose it"}` },
        { id: "after", label: "after this tab", tip: `New tabs right after the tab you're on, as Herdr puts them${end ? " \u00b7 Click: choose it" : " (chosen)"}` },
      ],
      picked: end ? "end" : "after",
      tip: `New tabs: ${end ? "at the end" : "after this tab"} \u00b7 Click: ${end ? "after this tab" : "at the end"}`,
      pick: v => setShared(NEW_TABS, v === "after" ? "after" : "end"),
      toggle: () => setShared(NEW_TABS, end ? "after" : "end") };
    return [
      { id: "view", name: "View", icon: ICON.view,
        about: `What each view shows. Each view keeps its own side column${kb ? ` (${kb}: the view you're in)` : ""};`
          + ` the SP view has the sticks too${kp ? ` (${kp})` : ""}.`,
        groups: [
          { level: "meta", rows: [
            side("meta", "The main stick: every space's changed files, agents and commands."),
            flag("sticks", "ram.sticks", true, shortcut("ram.peek"), { title: "Sticks", about: "Every space as a stick of memory, under the terminal.",
              now: here === "meta", shows: true, them: true, what: "Sticks in the SP view" }),
          ] },
          { level: "space", rows: [
            side("space", "The space you work in: its stack, heap, machines, git and languages."),
          ] },
          { level: "both", rows: [
            flag("meter", METER, true, "", { title: "CPU and memory meter",
              about: "A small meter in the strip: how busy CPU and memory are. Hover it for the numbers.",
              shows: true, what: "CPU and memory meter" }),
          ] },
        ] },
      { id: "behavior", name: "Behavior", icon: ICON.behavior, about: "Where CATALYST takes you, and when.",
        groups: [
          { level: "meta", rows: [
            flag("follow", "ram.follow", false, shortcut("ram.follow"), { title: "Follow mode",
              about: "When an agent needs you, SP jumps to it (the one waiting longest first), then back once you've answered.",
              what: "Follow mode" }),
          ] },
          { level: "both", rows: [newTabs] },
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
      this.monitor(),
    ];
  }

  // ---------------------------------------------------------------- Monitor

  // Comet (the space monitor, a layout of its own: the strip's comet icon
  // opens it; no key does since Dec 10 2026) watches a space
  // while its monitor is open, and all the time when its row is ticked here.
  // A row per space of this machine: its name, its folder, a box; from what
  // comet-core said last, and the ticks it hasn't answered yet. Another
  // machine's spaces can't be watched from here (comet's watcher sees this
  // machine's files only): their rows say so, with no box, and a click or
  // Enter there changes nothing. Before comet-core's first answer, without
  // it, or when it went wrong, the section's line says so (said()): no list,
  // no rows. Long names and folders wrap (GPUI breaks a word too long for
  // its line), so the keyboard reads them whole too.
  monitor() {
    const m = this.mon, mac = isMac(), me = mac ? "this Mac" : "this computer";
    const mine = [], away = [];
    for (const s of m.list ? spaces() ?? [] : []) {
      const id = `monitor-${s.id}`;
      if (s.machine) {
        away.push({ id, title: s.name, about: `On ${s.machine}: the monitor watches ${me} only.`, box: false,
          tip: `${s.name} is on ${s.machine}: the monitor watches ${me} only` });
        continue;
      }
      const on = this.watched(s.id), folder = tilde(s.folder);
      mine.push({ id, title: s.name, about: folder, on,
        tip: `${s.name} (${folder}): ${on ? "watched all the time" : "watched only while its monitor is open"}`
          + ` \u00b7 Click: ${on ? "watch it only while its monitor is open" : "watch it all the time"}`,
        toggle: cx => this.watch(s, !on, cx) });
    }
    return { id: "monitor", name: "Monitor", icon: ICON.monitor,
      about: "Which spaces the space monitor keeps watching while it's closed (comet's icon in the strip opens it).",
      warn: m.list && m.why ? `${m.why} \u00b7 comet-core doctor says how to fix it` : null,
      said: this.said(),
      groups: [
        ...(mine.length ? [{ title: mac ? "This Mac" : "This computer", right: "Watch all the time", rows: mine }] : []),
        ...(away.length ? [{ title: "Other machines", rows: away }] : []),
      ] };
  }

  // Whether comet watches space ID all the time, as the row shows it: its
  // tick not answered yet, else comet-core's last word.
  watched(id) {
    const w = this.mon.want.get(id);
    return w ? w.on : Boolean(this.mon.list?.has(id));
  }

  // The section's line, when it has something to say: comet-core not there,
  // what went wrong, or the first answer still to come.
  said() {
    const m = this.mon, t = theme();
    if (m.missing) return { text: `Comet isn't installed: there's no program at ~${COMET_CORE}.`, color: t.muted };
    if (m.error) return { text: m.error.text, color: RED };
    if (!m.list) return { text: "Reading which spaces comet watches\u2026", color: t.dim };
    return null;
  }

  // The section shows: what comet watches all the time, asked of comet-core
  // (in a task: never in a draw, and once each time the section shows). A
  // read's error goes; a change's stays (that change didn't happen).
  readMonitor(cx) {
    if (this.mon.error?.from === "read") this.mon.error = null;
    this.mon.again = true;
    this.lane(cx);
  }

  // A tick: space S watched all the time (ON) or not. The row shows it at
  // once; comet-core is asked to change it, after the changes asked before,
  // then read again.
  watch(s, on, cx) {
    const m = this.mon;
    if (!m.list || s.machine) return;
    m.error = null;
    const seq = ++m.seq;
    m.want.set(s.id, { on, seq });
    m.queue.push({ id: s.id, name: s.name, on, seq });
    this.lane(cx);
  }

  // comet-core asked one thing at a time (two changes at once would each
  // write always.json over the other's): the changes in the order asked,
  // then a read, and again while more came meanwhile. A change's answer is
  // the list after it (the row shows comet-core's word from then on, unless
  // a newer tick of that space waits); a read's is the list now. What went
  // wrong first is what the line says, until a tick (or, for a read's, a
  // read that works).
  lane(cx) {
    const m = this.mon;
    if (m.busy) return;
    m.busy = true;
    const fail = (from, text) => { m.error ??= { from, text }; };
    cx.spawn(async cx => {
      try {
        while (m.queue.length || m.again) {
          const job = m.queue.shift();
          if (job) {
            const got = await this.comet(["always", job.id, job.on ? "on" : "off"]);
            m.again = true;
            if (m.want.get(job.id)?.seq === job.seq) m.want.delete(job.id);
            // (Changed: shared comet.always.at says so, so RAM's strip and
            // comet's monitor ask again: comet's contract, Dec 10 2026, ~05:30.)
            if (got.list) { m.list = got.list; m.why = got.why; m.missing = false; setShared(COMET_ALWAYS_AT, Date.now()); }
            else if (got.missing) m.missing = true;
            else fail("change", got.ran ? `comet-core couldn't change ${job.name}: ${got.error}` : got.error);
          } else {
            m.again = false;
            const got = await this.comet(["always"]);
            if (got.list) { m.list = got.list; m.why = got.why; m.missing = false; if (m.error?.from === "read") m.error = null; }
            else if (got.missing) { m.missing = true; m.list = null; m.want.clear(); }
            else fail("read", got.ran ? `comet-core couldn't say which spaces it watches: ${got.error}` : got.error);
          }
          cx.notify();
        }
      } finally { m.busy = false; }
    });
  }

  // comet-core's answer to ARGS: { list } (the spaces it watches all the
  // time, a Set), { missing } (it isn't there: Herdr couldn't start it, no
  // such file, or a link to nothing), or { error, ran } (what went wrong, in
  // words, the home written ~; RAN: comet-core ran and said it, else Herdr's
  // words for why it couldn't run it).
  async comet(args) {
    const bin = `${home()}${COMET_CORE}`, h = `${home()}/`;
    const plain = text => String(text).split(h).join("~/");
    let r = null;
    try { r = await exec(bin, args, { timeout: COMET_MS }); }
    catch (e) {
      const why = errorWords(e);
      if (/\(os error 2\)|No such file/i.test(why)) return { missing: true };
      return { error: plain(why.replace(`cannot run ${bin}: `, "comet-core couldn't run: ").replaceAll(bin, "comet-core")), ran: false };
    }
    let out = null;
    try { out = JSON.parse(String(r.stdout ?? "").trim().split("\n")[0] || "null"); } catch (_) { out = null; }
    // (WHY: comet-core serve won't take always.json, in its words; null when
    // it takes it, and for an older engine's answer, which has no why.)
    if (out?.comet === 1 && out.kind === "always" && Array.isArray(out.spaces))
      return { list: new Set(out.spaces.map(String)), why: typeof out.why === "string" && out.why.trim() ? plain(out.why.trim()) : null };
    if (out?.kind === "error")
      return { error: plain(`${out.message || out.code || "it said no more"}${out.help ? ` (${out.help})` : ""}`), ran: true };
    // (No answer: what it wrote on stderr, as a Rust program's panic says it, without its "note:" lines.)
    const err = String(r.stderr ?? "").split("\n").map(l => l.trim()).filter(l => l && !/^note: /.test(l)).join(" ").slice(0, 300);
    return { error: out ? "it answered in a way CATALYST doesn't read" : plain(err) || `it ended with code ${r.code} and said nothing`, ran: true };
  }

  // The rows of section S in the order the keyboard goes through them.
  items(s) { return s.groups.flatMap(g => g.rows); }

  close() {
    this.leaving = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }

  tick(item, cx) {
    item?.toggle?.(cx);
    cx?.notify?.();
  }

  // Section K shown (a click on it, or ← →), from its first row and the
  // page's top. Monitor's asks comet-core what it watches as it comes up
  // (readMonitor()).
  show(k, cx, list = this.sections()) {
    const was = this.section;
    this.section = Math.max(0, Math.min(list.length - 1, k));
    this.at = 0;
    if (this.section === was) return;
    this.scroll.scroll_to_item(0);
    if (list[this.section].id === "monitor") this.readMonitor(cx);
  }

  // The keyboard's row (AT, in section S) brought into view: the page's own
  // children are the section's title, its line, Monitor's warning when it
  // has one (warn), the section's line when it has something to say (said),
  // then each group's heading and rows (render()).
  reveal(s, at) {
    let i = 2 + (s.warn ? 1 : 0) + (s.said ? 1 : 0);
    for (const g of s.groups) {
      if (at < g.rows.length) { this.scroll.scroll_to_item(i + 1 + at); return; }
      at -= g.rows.length;
      i += 1 + g.rows.length;
    }
  }

  key(e, cx) {
    const list = this.sections(), s = list[this.section], items = this.items(s), k = e.key;
    let done = true;
    if (k === "down" || k === "j") { this.at = Math.max(0, Math.min(items.length - 1, this.at + 1)); this.reveal(s, this.at); }
    else if (k === "up" || k === "k") { this.at = Math.max(0, this.at - 1); this.reveal(s, this.at); }
    else if (k === "right" || k === "l") this.show(this.section + 1, cx, list);
    else if (k === "left" || k === "h") this.show(this.section - 1, cx, list);
    else if (k === "enter" || k === "space") this.tick(items[Math.min(this.at, items.length - 1)], cx);
    else {
      // The ctrl-b keys' letters: what they change in the view you're in.
      const here = this.h.level(), all = list.flatMap(x => this.items(x));
      const pick = e.keystroke === "b" ? all.find(x => x.id === `side-${here}`)
        : e.keystroke === "shift-p" && here === "meta" ? all.find(x => x.id === "sticks")
        : e.keystroke === "f" ? all.find(x => x.id === "follow") : null;
      if (pick) this.tick(pick, cx); else done = false;
    }
    if (!done) return;
    cx.stop_propagation();
    cx.notify();
  }

  // One setting: what it is and does on the left, its key and its box on the
  // right. The keyboard's row is outlined in cyan. Monitor's rows: a space's
  // name and folder (TIP: its words on the hint line); another machine's has
  // no box (BOX false), and isn't drawn as clickable.
  row(r, last, cursor, items, t) {
    const state = r.shows ? (r.on ? "shown" : "hidden") : r.on ? "on" : "off";
    const it = r.them ? "them" : "it";
    const verb = r.shows ? `${r.on ? "hide" : "show"} ${it}` : r.on ? "turn it off" : "turn it on";
    const key = keyText(r.key ?? ""), can = r.box !== false, choice = Array.isArray(r.choice) ? r.choice : null;
    const el = hint(h_flex().id(`settings-row-${r.id}`).relative().w_full().gap(14 * U).px(10 * U).py(9 * U).items_center().rounded(3)
      .border_b(1).border_color(last ? "#00000000" : t.border).when(can, e => e.cursor_pointer().hover(st => st.bg(t.hover))),
      `settings-row-${r.id}`, r.tip ?? `${r.what}: ${state} \u00b7 Click: ${verb}`, r.now ? key : "")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.at = items.findIndex(x => x.id === r.id); this.tick(r, cx); })
      .child(v_flex().flex_1().min_w(0).gap(3 * U)
        .child(div().text_size(12 * U).text_color(can ? t.foreground : t.muted).child(r.title))
        .child(div().text_size(10.5 * U).text_color(t.dim).child(r.about)))
      .when(Boolean(choice), e => e.child(h_flex().id(`settings-${r.id}`).flex_none().h(20 * U).rounded(4).border(1).border_color(t.input)
        .overflow_hidden().children((choice ?? []).map((c, k) => {
          const on = c.id === r.picked;
          return hint(div().id(`settings-${r.id}-${c.id}`).h_full().px(8 * U).flex().items_center().text_size(10.5 * U)
            .when(k > 0, e => e.border_l(1).border_color(t.input))
            .bg(on ? AMBER : "#00000000").text_color(on ? t.accent_foreground ?? "#0a100d" : t.muted)
            .when(!on, e => e.cursor_pointer().hover(st => st.bg(t.raised).text_color(t.foreground))),
            `settings-${r.id}-${c.id}`, c.tip, "", 1)
            .on_mouse_down("left", stop)
            .on_click((_e, cx) => { cx.stop_propagation(); this.at = items.findIndex(x => x.id === r.id); r.pick(c.id); cx.notify(); })
            .child(c.label);
        }))))
      .when(can && !choice, e => e.child(div().id(`settings-${r.id}`).size(18 * U).flex_none().flex().items_center().justify_center().rounded(4)
        .border(1).border_color(r.on ? AMBER : t.input).when(r.on, e => e.bg(AMBER))
        .children(r.on ? [svg(CHECK).size(12 * U).text_color(t.accent_foreground ?? "#0a100d")] : [])));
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
        `settings-section-${k}`, `${x.name}${on ? " (shown)" : " \u00b7 Click: show its settings"}`, "left right")
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.show(k, cx); cx.notify(); })
        .child(svg(x.icon).size(15 * U).flex_none().text_color(on ? AMBER : t.dim))
        .child(div().flex_1().min_w(0).truncate().text_size(12 * U).text_color(on ? t.foreground : t.muted).child(x.name));
    };
    const nav = v_flex().id("settings-sections").w(176 * U).h_full().flex_none().p(8 * U).gap(2 * U).border_r(1).border_color(t.border)
      .child(v_flex().flex_none().px(8 * U).pt(4 * U).pb(12 * U).gap(1 * U)
        .child(div().text_size(13 * U).font_semibold().text_color(t.foreground).child("Settings"))
        .child(div().text_size(10.5 * U).text_color(t.dim).child("CATALYST")))
      .children(list.map(tab));
    // A group's heading: its view, marked while you're in it (Monitor's: its
    // machine, and over the boxes what they say: RIGHT).
    const heading = (g, gi) => h_flex().id(`settings-group-${gi}`).flex_none().pt(14 * U).pb(4 * U).px(10 * U).gap(8 * U).items_center()
      .child(div().min_w(0).truncate().text_size(10 * U).font_semibold().text_color(t.dim).child((g.title ?? VIEW_NAME[g.level]).toUpperCase()))
      .when(g.level === here, el => el.child(div().text_size(10 * U).text_color(AMBER).child("current")))
      .when(Boolean(g.right), el => el.child(div().flex_1())
        .child(div().flex_none().text_size(10 * U).font_semibold().text_color(t.dim).child(String(g.right).toUpperCase())));
    // The section's line, when it has something to say (Monitor's said()):
    // it wraps, so the keyboard reads it whole too.
    const said = s.said ? div().id("settings-said").pt(8 * U).text_size(11 * U).text_color(s.said.color).child(s.said.text) : null;
    // Monitor's warning (R4d), as comet's own settings window warns about
    // settings.json: comet-core serve won't take always.json. One line in
    // amber, a lit warning icon, comet-core's sentence and where to look for
    // the fix (doctor's fix line holds the path, so none here); it wraps, so
    // the keyboard reads it whole too.
    const warn = s.warn ? hint(h_flex().id("settings-warning").mt(10 * U).px(10 * U).py(7 * U).gap(8 * U).items_center().rounded(3)
      .bg(AMBER + "1a").border(1).border_color(AMBER + "73"), "settings-warning", `comet-core won't take always.json: ${s.warn}`, "")
      .child(svg(ALERT).flex_none().size(14 * U).text_color(AMBER))
      .child(div().id("settings-warning-text").flex_1().min_w(0).text_size(11.5 * U).text_color(AMBER).child(s.warn)) : null;
    // The page: what this section is and its line (and Monitor's own line when
    // it has something to say), then each group's heading and rows. They're
    // the scroll area's own children, each kept to a width that reads well, so
    // the keyboard's row can be brought into view (reveal()).
    const parts = [
      div().text_size(15 * U).font_semibold().text_color(t.foreground).child(s.name),
      div().pt(4 * U).text_size(11 * U).text_color(t.dim).child(s.about),
      ...(warn ? [warn] : []),
      ...(said ? [said] : []),
      ...s.groups.flatMap((g, gi) => [heading(g, gi), ...g.rows.map((r, ri) => this.row(r, ri === g.rows.length - 1, cursor, items, t))]),
    ];
    const content = v_flex().id("settings-page").size_full().pt(18 * U).pb(12 * U).overflow_y_scrollbar().track_scroll(this.scroll)
      .children(parts.map(x => div().flex_none().w_full().max_w(PAGE_W).px(24 * U).child(x)));
    const close = hint(div().id("settings-close").absolute().top(10 * U).right(12 * U).size(24 * U).flex().items_center().justify_center()
      .rounded(3).text_color(t.muted).cursor_pointer().hover(st => st.bg(t.hover).text_color(AMBER)), "settings-close", "Close the settings", "escape")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
      .child(svg(CLOSE).size(14 * U));
    return v_flex().id("ram-settings").size_full().bg(t.popover)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(nav)
        .child(div().id("settings-body").relative().flex_1().min_w(0).h_full()
          .child(content)
          .child(close)))
      .child(div().flex_none().px(12 * U).pb(6 * U)
        .child(hintLine([["up down", "move"], ["left right", "section"], ["enter", "tick"], ["escape", "close"]])));
  }
}
