import { Level, levelMeanings } from "@tutor/domain"
import { asLabel } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { LevelMeter, MissingEvidence } from "@tutor/ui/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const levels = levelMeanings.map((_, level) => Level.make(level))

export const levelExhibit = defineExhibit({
  id: "level",
  title: "LevelMeter and MissingEvidence",
  group: "Components",
  summary:
    "How far the learner has got with a skill, in the words the tutor grades by, and what the next level asks for.",
  code: [
    'LevelMeter(h, { skill: "Recollection", level, target, size: "full" })',
    "MissingEvidence(h, { to: 4, requirements: [{ words, met }] })"
  ],
  variants: [axis("size", "Size", { full: "Full", inline: "In a row" })],
  states: levels.map((level) => ({
    id: `level-${level}`,
    label: `Level ${level}`,
    description: `${asLabel(levelMeanings[level] ?? "")}.`
  })),
  defaultViewport: "phone",
  ...composed(({ draw, Stack }, ctx) => {
    const level = levels.find((each) => `level-${each}` === ctx.state) ?? Level.make(3)
    return Stack({ gap: 6 }).children(
      draw(LevelMeter<Sync>, IosUi.LevelMeter, {
        skill: "Recollection",
        level,
        size: ctx.option("size", ["full", "inline"]),
        ...(level < 5 ? { target: Level.make(5) } : {})
      }),
      level < 5 &&
        draw(MissingEvidence<Sync>, IosUi.MissingEvidence, {
          to: Level.make(level + 1),
          requirements: [
            { words: "Two correct answers", met: true },
            { words: "One of them without a hint", met: level < 3 },
            { words: "A correct answer on a later day", met: false }
          ]
        })
    )
  })
})
