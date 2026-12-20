import { Kbd, Row, row, Sheet, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { keyCaps, type KeyHint, type KeyHintsOptions, keySheet } from "./key-hints.logic.ts"

const Caps = <M>(h: Html.H<M>, key: KeyHint, mac: boolean | undefined) =>
  Row(h, { gap: 1 }).children(keyCaps(key, mac).map((cap) => Kbd(h, cap).key(cap)))

export const KeyHints = <M>(h: Html.H<M>, o: KeyHintsOptions<M>) =>
  o.form === "inline"
    ? row(h.ul.class("c-keys"), { gap: 5, wrap: true, justify: "center" })
        .attr("aria-label", "Keys")
        .children(
          o.keys.map((key) =>
            row(h.li, { gap: 2 })
              .key(key.label)
              .children(Caps(h, key, o.mac), Span(h, { role: "small", tone: "muted" }).children(key.label))
          )
        )
    : Sheet(
        h,
        keySheet(o),
        h.dl
          .class("c-keys-table")
          .children(
            o.keys.map((key) =>
              h.div
                .key(key.label)
                .children(h.dt.children(Caps(h, key, o.mac)), h.dd.children(Span(h).children(key.label)))
            )
          )
      )
