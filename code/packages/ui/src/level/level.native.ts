import type { Native } from "@effect/ui-native"
import { Icon, Meter, Stack, Text } from "@tutor/design-system/native"
import { color, hue } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import {
  levelMeter,
  type LevelMeterOptions,
  metWords,
  type MissingEvidenceOptions,
  missingWords
} from "./level.logic.ts"

const MARK = 22

export const LevelMeter = <M>(h: Native.Tags<M>, o: LevelMeterOptions) => Meter(h, levelMeter(o))

export const MissingEvidence = <M>(h: Native.Tags<M>, o: MissingEvidenceOptions) =>
  Stack(h, { gap: 3 }).children(
    Text(h, { role: "label" }).children(missingWords(o)),
    h.view
      .prop("role", "list")
      .style({ gap: space[2] })
      .children(
        o.requirements.map(({ met, words }, i) =>
          h.view
            .key(`${i}:${words}`)
            .props({ role: "listitem", accessible: true, accessibilityLabel: `${words}, ${metWords(met)}` })
            .style({ flexDirection: "row", gap: space[3] })
            .children(
              h.view
                .style({
                  width: MARK,
                  height: MARK,
                  marginTop: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: MARK / 2,
                  borderWidth: met ? 2 : 1.5,
                  borderColor: met ? hue.agree.line : color.text
                })
                .children(met && Icon(h, { name: "check", role: "small" })),
              Text(h, { tone: met ? "quiet" : "default" })
                .style({ flexShrink: 1 })
                .children(words)
            )
        )
      )
  )
