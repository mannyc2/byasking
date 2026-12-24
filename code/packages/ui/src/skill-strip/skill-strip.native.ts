import type { Native } from "@effect/ui-native"
import { Span } from "@tutor/design-system/native"
import { color, hue, ink } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { type SkillStripOptions, type StripFill, stripFill, stripKey, stripWords } from "./skill-strip.logic.ts"

const fills: Record<StripFill, Native.ViewStyle> = {
  reached: { backgroundColor: color.action },
  due: { backgroundColor: hue.attention.fill, borderWidth: 2, borderColor: hue.attention.line },
  started: { backgroundColor: color.action, opacity: 0.38 },
  locked: { backgroundColor: ink.empty }
}

const tile = (fill: StripFill): Native.ViewStyle => ({ ...fills[fill], borderRadius: 4 })

/** VoiceOver hears the counts once, as a sentence. */
export const SkillStrip = <M>(h: Native.Tags<M>, { hideKey = false, label, skills }: SkillStripOptions) =>
  h.view
    .props({ accessible: true, role: "img", accessibilityLabel: `${label}: ${stripWords(skills)}` })
    .style({ gap: space[3] })
    .children(
      h.view
        .style({ flexDirection: "row", gap: 3 })
        .children(
          skills.map(({ key, state }) =>
            h.view.key(key).style({ ...tile(stripFill(state)), flexGrow: 1, flexShrink: 1, flexBasis: 0, height: 14 })
          )
        ),
      !hideKey &&
        h.view.style({ flexDirection: "row", flexWrap: "wrap", columnGap: space[4], rowGap: space[1] }).children(
          stripKey(skills).map(({ count, fill, words }) =>
            h.view
              .key(fill)
              .style({ flexDirection: "row", alignItems: "center", gap: space[2] })
              .children(
                h.view.style({ ...tile(fill), width: 12, height: 12 }),
                Span(h, { role: "small", tone: "quiet" }).children(`${count} ${words}`)
              )
          )
        )
    )
