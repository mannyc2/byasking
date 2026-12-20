import { Point, Row, Span, Track } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { MissingEvidence } from "../level/level.web.ts"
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
export const LevelLadder = <M>(h: Html.H<M>, o: LevelLadderOptions) =>
  Track(h, { axis: "vertical", label: ladderLabel(o) })
    .class("c-ladder")
    .attr("data-size", o.size ?? "full")
    .children(
      ladderRungs(o).map((rung) => {
        const note = rungNote(rung)
        const missing = ladderMissing(o, rung)
        return Point(h, { axis: "vertical", signal: rungSignal(rung) })
          .key(rung.name)
          .attr("aria-current", rung.current ? "step" : undefined)
          .children(
            Row(h, { gap: 3, wrap: true, align: "baseline" }).children(
              Span(h, { role: "label", tone: rung.reached ? "default" : "quiet" }).children(rung.name),
              note !== undefined && Span(h, { role: "small", tone: "quiet" }).children(note)
            ),
            showsMeaning(o, rung) &&
              Span(h, { role: "small", tone: rung.reached ? "quiet" : "muted" }).children(rung.meaning),
            missing !== undefined && h.div.class("c-ladder-missing").children(MissingEvidence(h, missing))
          )
      })
    )
