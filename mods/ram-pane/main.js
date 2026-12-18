// CATALYST's pane header: a thin bar on top of every terminal (the layout's
//   "pane": { "header": { "content": { "mod": "ram-pane" }, "height": 28, ... } }),
// after Herdr's own shipped pane header (mods/pane), in CATALYST's look. The
// owner's ask (Dec 15 2026): "there are close buttons split and other buttons
// on top of terminals. The UI looks more polished."
//
// Left: a light for the agent's state (or a plain dot), the program or the
// agent's name, then the folder and its branch in dim. Right: split right,
// split down, zoom and close, always there but dim until the pointer is on
// the header (a button under the pointer is bright). A click on the bar
// focuses its pane. Props from the app: { pane, terminal }.
//
// No tooltips: what a part is, what a click does and its key go to
// CATALYST's hint bar (shared "ram.hint", read by mods/ram: ui.js hintNow()),
// the key first. A mod can't import another mod's files, so the hint's shape
// and keytext.js are this folder's own copies.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, keys, window, shared, setShared } from "herdr";
import { writeKey } from "./keytext.js";

export const HINT = "ram.hint";
export const HEAD_H = 28, U = 1.25;
const AMBER = "#ffb547", GREEN = "#7dff9b", RED = "#ff5f6d", CYAN = "#6fe3d3";
const ICONS = "mods/pane";

// How CATALYST writes a key (as mods/ram-menu): ⌘C, ^⇧C, ^b v; Linux's way there.
const pretty = k => writeKey(k, window()?.platform === "macos");
// The key that runs COMMAND, from keys.json: a direct one, else the key
// bar's (its key, then the second key: ^b v). As mods/ram-menu's hint().
export function keyOf(command) {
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

// The folder as a person writes it: ~ for home.
export function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : h && cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

// A part's words on CATALYST's hint bar while the pointer is on it: one
// entry in shared HINT ({ id, text, key, depth, overlay, from }), taken out
// again as the pointer leaves. A deeper part (a button, depth 1) wins over
// the bar it's on (depth 0), as in mods/ram.
function say(id, text, key, depth, on) {
  const now = shared(HINT) ?? [], rest = now.filter(x => x.id !== id);
  const next = on ? [...rest.filter(x => x.depth < depth && (x.overlay ?? null) === null), { id, text, key, depth, overlay: null, from: `pane@${id}` }] : rest;
  if (JSON.stringify(next) !== JSON.stringify(now)) setShared(HINT, next);
}

export default class RamPane extends View {
  init() { this.hovered = false; }

  me() { return panes().find(p => p.pane === props()?.pane); }

  // One of the four buttons: dim, brighter while the pointer is on the
  // header, bright (on the theme's hover color) under the pointer.
  button(t, pane, name, icon, command, args, words, key) {
    const id = `ram-ph-${name}-${pane}`;
    return div().id(id).size(18 * U).flex_none().flex().items_center().justify_center().rounded(2)
      .text_color(this.hovered ? t.muted : t.dim).when(!this.hovered, el => el.opacity(0.55))
      .cursor_pointer().hover(st => st.bg(t.hover).text_color(t.foreground))
      .on_hover((on, _cx) => say(id, words, key, 1, on))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); say(id, words, key, 1, false); run(command, args); })
      .child(svg(`${ICONS}/${icon}.svg`).size(13 * U));
  }

  render(_cx) {
    const t = theme(), p = this.me();
    if (!p) return div();
    const pane = p.pane, id = `ram-ph-${pane}`;
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const where = folder(p.cwd), st = p.status;
    const light = st === "blocked" ? RED : st === "working" ? GREEN : st === "done" ? CYAN : p.focused ? AMBER : t.dim;
    const said = `${name}${where ? ` in ${where}` : ""}${p.branch ? ` on ${p.branch}` : ""}`
      + `${st === "blocked" ? " (needs you)" : st === "working" ? " (working)" : st === "done" ? " (finished)" : ""} \u00b7 Click: focus this terminal`;
    return h_flex().id(id).size_full().px(10 * U).gap(8 * U).items_center().bg(t.chrome ?? t.background)
      .border_b(1).border_color(p.focused ? AMBER : t.border).text_size(11 * U)
      .on_hover((on, cx) => { this.hovered = on; say(id, said, "", 0, on); cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .child(div().id(`${id}-light`).size(6 * U).flex_none().rounded_full().bg(light))
      .child(div().id(`${id}-name`).flex_none().max_w(220 * U).truncate().font_semibold().text_color(t.foreground).child(name))
      .child(h_flex().id(`${id}-where`).flex_1().min_w(0).gap(6 * U).items_center().overflow_hidden()
        .when(Boolean(where), el => el.child(div().min_w(0).truncate().text_color(t.dim).child(where)))
        .when(Boolean(where && p.branch), el => el.child(div().flex_none().text_color(t.dim).child("\u00b7")))
        .when(Boolean(p.branch), el => el.child(div().flex_none().max_w(200 * U).truncate().text_color(t.muted).child(p.branch))))
      .child(h_flex().id(`${id}-buttons`).flex_none().gap(2 * U).items_center()
        .child(this.button(t, pane, "right", "split-right", "pane.split", { direction: "right", pane },
          "Split right: a new terminal beside this one \u00b7 Click", keyOf("pane.split:right")))
        .child(this.button(t, pane, "down", "split-down", "pane.split", { direction: "down", pane },
          "Split down: a new terminal under this one \u00b7 Click", keyOf("pane.split:down")))
        .child(this.button(t, pane, "zoom", p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane },
          p.zoomed ? "Zoom: back to every terminal of the tab \u00b7 Click" : "Zoom: this terminal fills the tab \u00b7 Click", keyOf("pane.zoom")))
        .child(this.button(t, pane, "close", "close", "pane.close", { pane },
          "Close this terminal \u00b7 Click (Herdr asks first only for a space's last one)", keyOf("pane.close"))));
  }
}
