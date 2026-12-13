// RAM's notice: a notification card cut short (mods/ram-toast, the layout's
// own card) opens its whole text here when clicked, a dialog of this mod
// (props { notice: { title, body, level } }), where its text can be copied.
// Its own mod, not the card's (part L-RAM8): Herdr's status names each
// overlay by its mod, and the ^b bar leaves the layout's cards out of what's
// open (prefix's TOASTS), so the notice under the card's name passed for a
// card, and the ^b bar's close handed the keyboard to the dialog under it.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme, exec, setShared } from "herdr";

// The card's dots (ram-toast's DOT: a mod can't import another mod's files).
const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };
// As it closes, Herdr hands the keyboard to the top dialog left, to its
// frame (v0.1.21 window.rs remove_overlay(), restore_focus()), not to what
// the dialog's mod holds: CATALYST's settings under the notice went deaf
// until ^b, Esc (part L-RAM9). So close() tells RAM's dialogs to take it
// back, as the ^b bar does (prefix's RAM_KB; RAM's keepKeys()), only when the
// top one left is RAM's ("ram"), by Herdr's status (each overlay's mod,
// bottom to top; cards and Herdr's windows left out: prefix's TOASTS, the
// same line). With Herdr's own on top (the notice opened over Herdr's
// settings), a stamp would take the keyboard from it; with nothing left, no
// dialog needs one (a write redraws every copy); not known in time, nothing.
const TOASTS = new Set(["toast", "ram-toast", "frame-whatsnew", "frame-welcome", "frame-feedback"]);
const STATUS_WAIT_MS = 150;
// Every notice's closes (the stamp's n), module scope: every copy's.
let closes = 0;

export default class Notice extends View {
  init(_props, _cx) {
    this.copied = false;
  }

  async close() {
    let list = null;
    try { list = JSON.parse((await exec("herdr-app", ["status"], { timeout: STATUS_WAIT_MS })).stdout)?.overlays; } catch (_e) { return; }
    if (!Array.isArray(list)) return;
    const left = list.filter((m) => !TOASTS.has(m));
    if (left[left.length - 1] === "ram") setShared("ram.kb.took", { at: Date.now(), n: `notice${++closes}` });
  }

  render(cx) {
    const p = props() ?? {};
    return this.whole(p.notice ?? {}, p.overlay, cx);
  }

  // A notice in whole (a dialog, as tall as it needs up to most of the
  // window): its title, all of its text, Copy and Close; Esc closes it too.
  whole(n, overlay, _cx) {
    const t = theme(), text = [n.title, n.body].filter(Boolean).join("\n");
    const button = (id, label, act) => div().id(id).flex_none().px(10).py(4).rounded(4).bg(t.raised).text_size(12)
      .text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
      .on_click((_e, cx) => { cx.stop_propagation(); act(cx); }).child(label);
    const lines = String(n.body ?? "").split("\n"), long = lines.length > 20;
    return v_flex().id("ram-notice").size_full().p(16).gap(10).bg(t.popover)
      .child(h_flex().gap(10).items_center()
        .child(div().size(8).rounded(4).flex_none().bg(t[DOT[n.level] ?? "accent"]))
        .child(div().flex_1().min_w(0).font_semibold().text_size(14).text_color(t.foreground).child(n.title || "Notice")))
      // As tall as the text, or, past 20 lines, a box of its own that scrolls.
      .child(div().id("ram-notice-text").flex_none().when(long, el => el.h(400).overflow_y_scrollbar())
        .text_size(12.5).text_color(t.muted)
        .children(lines.map((l, i) => div().id(`ram-notice-line-${i}`).child(l || " "))))
      .child(h_flex().gap(8).justify_end()
        .child(button("ram-notice-copy", this.copied ? "Copied" : "Copy", cx => { cx.write_to_clipboard(text); this.copied = true; cx.notify(); }))
        .child(button("ram-notice-close", "Close", () => closeOverlay(overlay))));
  }
}
