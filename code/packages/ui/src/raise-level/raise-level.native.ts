import type { Native } from "@effect/ui-native"
import { Announce, Mark, Pressable, Stack, Text } from "@tutor/design-system/native"
import { MissingEvidence } from "../level/level.native.ts"
import { raiseAnnouncement, raiseButton, type RaiseLevelOptions, raiseWords } from "./raise-level.logic.ts"

/** Asking for a higher level. A refusal shows what's missing, and a raise carries agree's double underline. */
export const RaiseLevel = <M>(h: Native.Tags<M>, o: RaiseLevelOptions<M>) => {
  const button = raiseButton(o)
  const words = raiseWords(o)
  return Stack(h, { gap: 4, align: "start" }).children(
    button !== undefined && Pressable(h, button),
    words !== undefined &&
      Text(h, { tone: o.state._tag === "Raised" ? "default" : "quiet" }).children(
        o.state._tag === "Raised" ? Mark(h, { state: "agree" }).children(words) : words
      ),
    o.state._tag === "Refused" && MissingEvidence(h, o.state.missing),
    Announce(h, { text: raiseAnnouncement(o) })
  )
}
