import type { OpenTui } from "@effect/ui-opentui"
import { Kbd, keyCap, Row, Sheet, Stack, Text } from "@tutor/design-system/tui"
import { type KeyHint, type KeyHintsOptions, keySheet } from "./key-hints.logic.ts"

/** Wide enough for "Ctrl" and a cap, so the words line up. */
const CAPS = 12

/** Letters keep the case they're typed in: in a terminal, C is Shift and c. */
const Caps = <M>(h: OpenTui.Tags<M>, { key, mod }: KeyHint) =>
  Row(h, { gap: 2 })
    .style({ flexShrink: 0 })
    .children(mod === true && Kbd(h, "Ctrl").key("mod"), Kbd(h, keyCap(key)).key("key"))

/** The keys that work here: along the foot of the screen, or all of them in a card over it. */
export const KeyHints = <M>(h: OpenTui.Tags<M>, o: KeyHintsOptions<M>) =>
  o.form === "inline"
    ? Row(h, { gap: 4, wrap: true })
        .attr("aria-label", "Keys")
        .style({ flexShrink: 0 })
        .children(
          o.keys.map((key) =>
            Row(h, { gap: 2 })
              .key(`${key.key}:${key.label}`)
              .style({ flexShrink: 0 })
              .children(Caps(h, key), Text(h, { tone: "muted", nowrap: true }).children(key.label))
          )
        )
    : Sheet(
        h,
        keySheet(o),
        Stack(h).children(
          o.keys.map((key) =>
            Row(h)
              .key(`${key.key}:${key.label}`)
              .children(h.box.style({ width: CAPS, flexShrink: 0 }).children(Caps(h, key)), Text(h).children(key.label))
          )
        )
      )
