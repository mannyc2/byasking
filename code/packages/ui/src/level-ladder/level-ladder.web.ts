import { Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Badge } from "../badge/badge.web.ts"
import { MissingEvidence } from "../level/level.web.ts"
import {
  ladderLabel,
  ladderMissing,
  ladderRungs,
  type LevelLadderOptions,
  rungNote,
  showsMeaning
} from "./level-ladder.logic.ts"

/** The levels top first, on a rail filled as far as the learner has come, with what the next one needs under it. */
export const LevelLadder = <M>(h: Html.H<M>, o: LevelLadderOptions) =>
  h.ol
    .class("c-ladder")
    .attrs({ "aria-label": ladderLabel(o), "data-size": o.size ?? "full" })
    .children(
      ladderRungs(o).map((rung) => {
        const note = rungNote(rung)
        const missing = ladderMissing(o, rung)
        return h.li
          .key(rung.name)
          .class("c-rung")
          .attrs({
            "aria-current": rung.current ? "step" : undefined,
            "data-reached": rung.reached ? "" : undefined,
            "data-current": rung.current ? "" : undefined
          })
          .children(
            h.span.class("c-rung-mark").attr("aria-hidden", "true").children(String(rung.level)),
            h.div
              .class("c-rung-words")
              .children(
                h.div
                  .class("c-rung-name")
                  .children(
                    Span(h, { role: "label", tone: rung.reached ? "default" : "quiet" }).children(rung.name),
                    note !== undefined && Badge(h, { label: note, tone: rung.current ? "action" : "neutral" })
                  ),
                showsMeaning(o, rung) &&
                  Span(h, { role: "small", tone: rung.reached ? "quiet" : "muted" }).children(rung.meaning),
                missing !== undefined && h.div.class("c-rung-missing").children(MissingEvidence(h, missing))
              )
          )
      })
    )
