import type { Native } from "@effect/ui-native"
import { Kbd, Row, Sheet, Span, Stack } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { keyCaps, type KeyHint, type KeyHintsOptions, keySheet } from "./key-hints.logic.ts"

/** Wide enough for two caps, so the words line up. */
const CAPS = space[16]

const Caps = <M>(h: Native.Tags<M>, key: KeyHint, mac: boolean | undefined) =>
  Row(h, { gap: 1 }).children(keyCaps(key, mac).map((cap) => Kbd(h, cap).key(cap)))

/** For a learner with a keyboard attached. */
export const KeyHints = <M>(h: Native.Tags<M>, o: KeyHintsOptions<M>) =>
  o.form === "inline"
    ? Row(h, { gap: 5, wrap: true, justify: "center" })
        .props({ role: "list", accessibilityLabel: "Keys" })
        .children(
          o.keys.map((key) =>
            Row(h, { gap: 2 })
              .key(key.label)
              .children(Caps(h, key, o.mac), Span(h, { role: "small", tone: "muted" }).children(key.label))
          )
        )
    : Sheet(
        h,
        keySheet(o),
        Stack(h, { gap: 3 }).children(
          o.keys.map((key) =>
            Row(h, { gap: 4 })
              .key(key.label)
              .children(h.view.style({ width: CAPS }).children(Caps(h, key, o.mac)), Span(h).children(key.label))
          )
        )
      )
