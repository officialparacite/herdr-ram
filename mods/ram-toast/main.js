// RAM's notification card: the layout names it as the one that shows Herdr's
// notices (layouts/ram.json's root "toast"). It is Herdr's own toast mod
// (defaults/mods/toast) with one switch: RAM's settings can turn agent
// notifications off (shared ram.alerts false), the cards Herdr shows when an
// agent needs you or finishes (their action is agent.focus). Such a card
// closes before it is drawn; every other notice (errors, a login) shows as
// Herdr's does. Herdr gives a layout's own card a fixed size, with room for
// one line of the body, so a notice cut short opens whole in a dialog when
// clicked (this mod again, props { notice }), where its text can be copied.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, openOverlay, run, shared, theme } from "herdr";

// RAM's settings.js ALERTS.
const ALERTS = "ram.alerts";
const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };
// The card's room: about this many characters of the title, and of the body
// (the layout's monospace UI font, kept a little under what fits, so a notice
// that's cut always says so).
const TITLE_FITS = 34, BODY_FITS = 36;

// An agent's card (Herdr's alert(): "<agent> needs you" or "<agent> finished").
export const agentCard = p => p?.action?.name === "agent.focus";
// Whether this card isn't to be shown: an agent's, with them turned off.
export const hiddenCard = p => agentCard(p) && shared(ALERTS) === false;
// Whether the card shows only part of the notice: a second line, or more
// than one line holds.
export function cutShort(p) {
  const title = String(p?.title ?? ""), body = String(p?.body ?? "");
  return title.includes("\n") || body.includes("\n") || title.length > TITLE_FITS || body.length > BODY_FITS;
}
const LOGIN = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/;

export default class Toast extends View {
  init(_props, _cx) {
    const p = props() ?? {};
    this.copied = false;
    this.closing = false;
    // Gone before it shows: an agent's card with agent notifications off.
    if (!p.notice && p.overlay && hiddenCard(p)) { this.closing = true; closeOverlay(p.overlay); }
  }

  render(cx) {
    const p = props() ?? {};
    if (p.notice) return this.whole(p.notice, p.overlay, cx);
    if (hiddenCard(p)) {
      // Turned off while it showed: it goes now too.
      if (p.overlay && !this.closing) { this.closing = true; cx.timer.after(0, () => closeOverlay(p.overlay)); }
      return div().id("ram-toast-none");
    }
    return this.card(p);
  }

  // The card, as Herdr's toast draws it in a card of fixed size: its dot (or
  // icon), its title and the body's first line. A click runs its action (an
  // agent's: go to it) and closes it; one cut short opens whole first.
  card(p) {
    const t = theme();
    const login = LOGIN.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const line = value => div().truncate().child(typeof value === "string" ? value.split("\n", 1)[0] : value);
    return h_flex().id("toast").size_full().px(18).gap(12).items_center().bg(t.popover).cursor_pointer()
      .hover(s => s.bg(t.hover))
      .on_click(() => {
        if (p.action?.name) run(p.action.name, p.action.args ?? {});
        else if (!login && cutShort(p)) openOverlay({ mod: "ram-toast", kind: "dialog", width: 560,
          props: { notice: { title: p.title ?? "", body: p.body ?? "", level: p.level ?? "info" } } });
        closeOverlay(p.overlay);
      })
      .child(p.icon ? image(p.icon).w(18).h(18).flex_none() : div().size(8).rounded(4).flex_none().bg(t[DOT[p.level] ?? "accent"]))
      .child(v_flex().flex_1().overflow_hidden()
        .child(line(login ? `${login[1]} needs a login: run` : p.title ?? "").font_semibold().text_size(13).text_color(t.foreground))
        .when(!login && Boolean(p.body), el => el.child(line(p.body).text_size(12).text_color(t.muted)))
        .when(!login && !p.action?.name && cutShort(p), el => el.child(div().text_size(11).text_color(t.dim).child("Click to read it all")))
        .when(Boolean(login), el => el.child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(command))
          .child(div().id("toast-login-copy").flex_none().px(6).py(3).rounded(4).bg(t.raised)
            .text_size(12).text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
            .child(this.copied ? "Copied" : "Copy")))));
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
