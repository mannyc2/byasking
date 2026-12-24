import type { Html } from "effect/ui/html"
import { closeButton } from "../options/action.ts"
import type { BandOptions, NoticeOptions } from "../options/notice.ts"
import { Pressable } from "./action.ts"
import { glyph } from "./icon.ts"
import { Announce } from "./scroll.ts"

/** Words set apart in a page. */
export const Notice = <M>(h: Html.H<M>, o: NoticeOptions<M>) =>
  h.div
    .class("p-notice")
    .attr("role", "note")
    .children(
      glyph(h, "notice"),
      h.div
        .class("p-notice-words")
        .children(
          h.span.children(o.text),
          o.detail !== undefined && h.span.class("p-notice-detail").children(o.detail),
          o.action !== undefined && Pressable(h, { size: "small", ...o.action })
        )
    )

/** One line across the top of a session. Screen readers hear its words, and not its buttons, when they change. */
export const Band = <M>(h: Html.H<M>, o: BandOptions<M>) =>
  h.div
    .class("p-band")
    .children(
      h.span.class("p-band-text").children(o.text),
      o.action !== undefined && Pressable(h, { size: "small", ...o.action }),
      o.onClose !== undefined && Pressable(h, closeButton(o.onClose, "small")),
      Announce(h, { key: "band", text: o.text })
    )
