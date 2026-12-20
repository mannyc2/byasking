import type { OpenTui } from "@effect/ui-opentui"
import { Point, Row, Text, Track } from "@tutor/design-system/tui"
import { MissingEvidence } from "../level/level.tui.ts"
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
export const LevelLadder = <M>(h: OpenTui.Tags<M>, o: LevelLadderOptions) =>
  Track(h, { axis: "vertical", label: ladderLabel(o) }).children(
    ladderRungs(o).map((rung, at, all) => {
      const note = rungNote(rung)
      const missing = ladderMissing(o, rung)
      return Point(h, { axis: "vertical", signal: rungSignal(rung), last: at === all.length - 1 })
        .key(rung.name)
        .children(
          Row(h, { gap: 3, wrap: true }).children(
            Text(h, rung.reached ? { role: "label" } : { tone: "quiet" }).children(rung.name),
            note !== undefined && Text(h, { tone: "quiet" }).children(note)
          ),
          showsMeaning(o, rung) && Text(h, { tone: rung.reached ? "quiet" : "muted" }).children(rung.meaning),
          missing !== undefined && h.box.style({ paddingTop: 1 }).children(MissingEvidence(h, missing))
        )
    })
  )
