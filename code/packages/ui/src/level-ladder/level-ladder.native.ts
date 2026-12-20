import type { Native } from "@effect/ui-native"
import { Point, Row, Text, Track } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { MissingEvidence } from "../level/level.native.ts"
import {
  ladderLabel,
  ladderMissing,
  ladderRungs,
  type LevelLadderOptions,
  rungNote,
  rungSignal,
  showsMeaning
} from "./level-ladder.logic.ts"

/** The levels top first, on a line. The highlighter marks where the learner is, with what the next one needs under it. */
export const LevelLadder = <M>(h: Native.Tags<M>, o: LevelLadderOptions) =>
  Track(h, { axis: "vertical", label: ladderLabel(o) })
    .style({ gap: space[o.size === "compact" ? 3 : 5] })
    .children(
      ladderRungs(o).map((rung) => {
        const note = rungNote(rung)
        const missing = ladderMissing(o, rung)
        return Point(h, { axis: "vertical", signal: rungSignal(rung) })
          .key(rung.name)
          .prop("accessibilityState", { selected: rung.current })
          .children(
            Row(h, { gap: 3, wrap: true }).children(
              Text(h, { role: "label", tone: rung.reached ? "default" : "quiet" }).children(rung.name),
              note !== undefined && Text(h, { role: "small", tone: "quiet" }).children(note)
            ),
            showsMeaning(o, rung) &&
              Text(h, { role: "small", tone: rung.reached ? "quiet" : "muted" }).children(rung.meaning),
            missing !== undefined && h.view.style({ marginTop: space[2] }).children(MissingEvidence(h, missing))
          )
      })
    )
