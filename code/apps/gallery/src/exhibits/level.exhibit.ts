import * as Ios from "@tutor/design-system/native"
import { Stack } from "@tutor/design-system/web"
import { Level, levelMeanings } from "@tutor/domain"
import { asLabel, type LevelMeterOptions, type MissingEvidenceOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { LevelMeter, MissingEvidence } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const levels = levelMeanings.map((_, level) => Level.make(level))

const levelOf = <M>(ctx: RenderContext<M>) => levels.find((level) => `level-${level}` === ctx.state) ?? Level.make(3)

const meter = <M>(ctx: RenderContext<M>): LevelMeterOptions => ({
  skill: "Recollection",
  level: levelOf(ctx),
  size: variantValue(ctx.variants, "size", "full") === "inline" ? "inline" : "full",
  ...(levelOf(ctx) < 5 ? { target: Level.make(5) } : {})
})

const missing = <M>(ctx: RenderContext<M>): MissingEvidenceOptions | undefined =>
  levelOf(ctx) === 5
    ? undefined
    : {
        to: Level.make(levelOf(ctx) + 1),
        requirements: [
          { words: "Two correct answers", met: true },
          { words: "One of them without a hint", met: levelOf(ctx) < 3 },
          { words: "A correct answer on a later day", met: false }
        ]
      }

export const levelExhibit = defineExhibit({
  id: "level",
  title: "LevelMeter and MissingEvidence",
  group: "Components",
  kind: "component",
  summary:
    "How far the learner has got with a skill, in the words the tutor grades by, and what the next level asks for.",
  code: [
    'LevelMeter(h, { skill: "Recollection", level, target, size: "full" })',
    "MissingEvidence(h, { to: 4, requirements: [{ words, met }] })"
  ],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "inline", label: "In a row" }
      ]
    }
  ],
  states: levels.map((level) => ({
    id: `level-${level}`,
    label: `Level ${level}`,
    description: `${asLabel(levelMeanings[level] ?? "")}.`
  })),
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => {
    const evidence = missing(ctx)
    return Stack(h, { gap: 6 }).children(
      LevelMeter(h, meter(ctx)),
      evidence !== undefined && MissingEvidence(h, evidence)
    )
  },
  renderNative: (h, ctx) => {
    const evidence = missing(ctx)
    return Ios.Stack(h, { gap: 6 }).children(
      IosUi.LevelMeter(h, meter(ctx)),
      evidence !== undefined && IosUi.MissingEvidence(h, evidence)
    )
  }
})
