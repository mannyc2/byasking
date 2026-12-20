import type { OpenTui } from "@effect/ui-opentui"
import { Mark, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { MissingEvidence } from "../level/level.tui.ts"
import { raiseButton, type RaiseLevelOptions, raiseWords } from "./raise-level.logic.ts"

/** The key that asks for a higher level on a skill's screen. The screen binds it. */
export const RAISE_KEY = "r"

/** Asking for a higher level. A refusal shows what's missing, and a raise carries agree's check. */
export const RaiseLevel = <M>(h: OpenTui.Tags<M>, o: RaiseLevelOptions<M>) => {
  const button = raiseButton(o)
  const words = raiseWords(o)
  return Stack(h, { gap: 4 }).children(
    button !== undefined && Pressable(h, { ...button, shortcut: RAISE_KEY }),
    words !== undefined &&
      Text(h, { tone: o.state._tag === "Raised" ? "default" : "quiet" }).children(
        o.state._tag === "Raised" ? Mark(h, { state: "agree" }).children(words) : words
      ),
    o.state._tag === "Refused" && MissingEvidence(h, o.state.missing)
  )
}
