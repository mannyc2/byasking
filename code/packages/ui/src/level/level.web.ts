import { Icon, Meter, ScreenReaderOnly, Span, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  levelMeter,
  type LevelMeterOptions,
  metWords,
  type MissingEvidenceOptions,
  missingWords
} from "./level.logic.ts"

export const LevelMeter = <M>(h: Html.H<M>, o: LevelMeterOptions) => Meter(h, levelMeter(o))

export const MissingEvidence = <M>(h: Html.H<M>, o: MissingEvidenceOptions) =>
  Stack(h, { gap: 3 }).children(
    Text(h, { role: "label" }).children(missingWords(o)),
    h.ul.class("c-evidence").children(
      o.requirements.map(({ met, words }, i) =>
        h.li
          .key(`${i}:${words}`)
          .attr("data-met", met ? "" : undefined)
          .children(
            h.span
              .class("c-evidence-mark")
              .attr("aria-hidden", "true")
              .children(met && Icon(h, { name: "check", role: "small" })),
            Span(h, { tone: met ? "quiet" : "default" }).children(words),
            ScreenReaderOnly(h).children(`, ${metWords(met)}`)
          )
      )
    )
  )
