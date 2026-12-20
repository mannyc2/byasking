import type { OpenTui } from "@effect/ui-opentui"
import { Meter, Row, Stack, Text } from "@tutor/design-system/tui"
import {
  levelMeter,
  type LevelMeterOptions,
  metWords,
  type MissingEvidenceOptions,
  missingWords
} from "./level.logic.ts"

export const LevelMeter = <M>(h: OpenTui.Tags<M>, o: LevelMeterOptions) => Meter(h, levelMeter(o))

/** What the next level needs: a check on what's there, and an open circle on what isn't. */
export const MissingEvidence = <M>(h: OpenTui.Tags<M>, o: MissingEvidenceOptions) =>
  Stack(h).children(
    Text(h, { role: "label" }).children(missingWords(o)),
    o.requirements.map(({ met, words }, i) =>
      Row(h, { gap: 2, align: "start" })
        .key(`${i}:${words}`)
        .attr("aria-label", `${words}, ${metWords(met)}`)
        .children(
          Text(h, { nowrap: true }).children(met ? "✓" : "○"),
          Text(h, { tone: met ? "quiet" : "default" }).children(words)
        )
    )
  )
