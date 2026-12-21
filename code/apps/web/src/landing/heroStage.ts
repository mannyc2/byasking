/**
 * The stage on the landing page's first screen: a card in the session's own look, with three things to press before
 * scrolling. It keeps its own state, so the page around it draws as before whatever is pressed here.
 */
import { Tabs } from "@tutor/design-system/web"
import { LiveDot } from "@tutor/ui/web"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ArgumentMode, GeometryMode, MorphMode } from "./heroModes.ts"
import { GeometryPart, HERO_MODES, HeroMode, MorphStep, Premise } from "./heroStage.logic.ts"

const Message = UiSchema.TaggedEnum({
  PickedMode: { mode: HeroMode },
  PressedPart: { part: GeometryPart },
  HoveredPart: { part: Schema.NullOr(GeometryPart) },
  PickedStep: { step: MorphStep },
  PressedPremise: { premise: Premise }
})

const Model = Schema.Struct({
  mode: HeroMode,
  /** The part pressed, which stays lit. */
  lit: Schema.NullOr(GeometryPart),
  /** The part a mouse is over, lit while it's there. */
  hover: Schema.NullOr(GeometryPart),
  step: MorphStep,
  premise: Schema.NullOr(Premise)
})

export const HeroStage = Html.component({ name: "HeroStage", model: Model, message: Message }).make({
  init: () => ({ mode: "geometry" as const, lit: "diagonal" as const, hover: null, step: 1 as const, premise: null }),
  update: {
    PickedMode: ($, { mode }) => $.evolve({ mode, hover: null }),
    // A second press on the part that's lit puts it out.
    PressedPart: ($, { part }) => $.evolve({ lit: $.model.lit === part ? null : part }),
    HoveredPart: ($, { part }) => $.evolve({ hover: part }),
    PickedStep: ($, { step }) => $.evolve({ step }),
    PressedPremise: ($, { premise }) => $.evolve({ premise: $.model.premise === premise ? null : premise })
  },
  view: (h, model) => {
    const panel = (() => {
      switch (model.mode) {
        case "geometry":
          return GeometryMode(h, {
            lit: model.hover ?? model.lit,
            onPress: (part) => Message.PressedPart({ part }),
            onHover: (part) => Message.HoveredPart({ part })
          })
        case "morph":
          return MorphMode(h, { step: model.step, onStep: (step) => Message.PickedStep({ step }) })
        case "argument":
          return ArgumentMode(h, {
            premise: model.premise,
            onPress: (premise) => Message.PressedPremise({ premise })
          })
      }
    })()
    return h.div
      .class("l-stage-card")
      .attrs({ role: "region", "aria-label": "A preview of the stage", "data-mode": model.mode })
      .children(
        h.div
          .class("l-stage-chrome")
          .children(
            h.span.class("l-dots").attr("aria-hidden", "true").children(h.span, h.span, h.span),
            h.span.class("l-stage-title").children("Meno, 82b"),
            LiveDot(h, { words: "Live" })
          ),
        h.div.class("l-stage-body").children(
          Tabs(
            h,
            {
              key: "hero-modes",
              label: "What the stage shows",
              value: model.mode,
              tabs: HERO_MODES,
              onPick: (mode) => Message.PickedMode({ mode })
            },
            panel
          )
        )
      )
  }
})
