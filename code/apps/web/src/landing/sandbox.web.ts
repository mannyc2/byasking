/**
 * The lesson anyone can try from the landing page. It runs in the browser alone: the drawing is effect-diagram's, in
 * the tutor's look, and the words, the stated guess, its menu and the level are the components a session uses.
 */
import { Node, Scene, SceneBody, Stack } from "@tutor/design-system/web"
import { TutorDiagramView } from "@tutor/diagram/web"
import { AnswerBar, Caption, ItemMenu, StatedGuess, WhyPanel } from "@tutor/ui/web"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { figureOf, figureStates, figureWords } from "./figure.logic.ts"
import { captionOf, GUESS_LEAD, QUESTION, whyOf } from "./lesson.logic.ts"
import { LessonRecord } from "./record.web.ts"
import {
  answered,
  beatOf,
  CHOICES,
  isTry,
  misses,
  outcomeOf,
  READINGS,
  readAnswer,
  SandboxModel,
  sameTry,
  startingModel
} from "./sandbox.logic.ts"

const Message = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
  Typed: { value: Schema.String },
  Sent: {},
  ChangedReading: { value: Schema.String },
  ToggledMenu: { open: Schema.Boolean },
  PickedAction: { action: Schema.Literals(["why", "not-meant", "edit", "passage", "remove"]) },
  ClosedWhy: {},
  StartedOver: {}
})

/** Each choice's square, small, so the tile shows what it would make: a side of 4, of 3, or the tilted one. */
const hint = <M>(h: Html.H<M>, value: string) => {
  const side = value === "4" ? 24 : value === "3" ? 18 : 0
  return h.svg
    .class("l-tile-hint")
    .attrs({ viewBox: "0 0 28 28", "aria-hidden": "true" })
    .children(
      side === 0
        ? h.polygon.class("l-tile-shape").attr("points", "14,2 26,14 14,26 2,14")
        : h.rect.class("l-tile-shape").attrs({ x: "2", y: "2", width: String(side), height: String(side) }),
      h.rect.class("l-tile-first").attrs({ x: "2", y: "2", width: "12", height: "12" })
    )
}

/** Whether a choice on the stage is one the learner already gave, so it's drawn as theirs. */
const gave = (model: SandboxModel, value: string): boolean => {
  const read = readAnswer(value)
  return isTry(read) && model.tries.some((one) => sameTry(one, read))
}

export const Sandbox = Html.component({
  name: "Sandbox",
  props: Schema.Struct({
    now: Schema.NullOr(Schema.DateTimeZoned),
    /** Where the whole course starts: by way of sign-in for a visitor, which leaves the app. */
    course: Schema.Struct({ label: Schema.String, href: Schema.String, external: Schema.Boolean })
  }),
  model: SandboxModel,
  message: Message
}).make({
  init: () => startingModel,
  update: {
    Picked: ($, { value }) => answered($.model, readAnswer(value)),
    Typed: ($, { value }) => $.evolve({ typed: value }),
    Sent: ($) => ($.model.typed.trim() === "" ? $.model : answered($.model, readAnswer($.model.typed))),
    ChangedReading: ($, { value }) => $.evolve({ reading: value }),
    ToggledMenu: ($, { open }) => $.evolve({ menuOpen: open }),
    // "Why" opens the reasons. Saying it's not what they meant, or taking it away, drops the reading.
    PickedAction: ($, { action }) =>
      action === "why" ? $.evolve({ menuOpen: false, whyOpen: true }) : $.evolve({ menuOpen: false, reading: "" }),
    ClosedWhy: ($) => $.evolve({ whyOpen: false }),
    StartedOver: () => startingModel
  },
  view: (h, model) => {
    const { course, now } = h.props
    const beat = beatOf(model)
    const side = misses(model).at(-1)
    const why = side === undefined ? undefined : whyOf(side, model.reading)
    const drawing = TutorDiagramView(h, {
      scene: figureOf(model),
      label: figureWords(model).title,
      state: figureStates(model)
    })
    return h.div.class("l-sandbox").children(
      Scene(h, { label: "The lesson" }).children(
        SceneBody(h).children(
          h.figure.class("l-figure").attr("data-beat", beat).children(drawing),
          Caption(h, captionOf(model)),
          beat === "missed" &&
            model.reading !== "" &&
            ItemMenu(
              h,
              {
                key: "reading",
                name: "the tutor's reading",
                made: "tutor",
                open: model.menuOpen,
                onToggle: (open) => Message.ToggledMenu({ open }),
                onPick: (action) => Message.PickedAction({ action })
              },
              StatedGuess(h, {
                key: "guess",
                lead: GUESS_LEAD,
                value: model.reading,
                readings: READINGS,
                onChange: (value) => Message.ChangedReading({ value })
              })
            ),
          beat !== "found" &&
            Stack(h, { gap: 4 }).children(
              h.div
                .class("c-choice-nodes l-tiles")
                .attrs({ role: "group", "aria-label": QUESTION, "data-form": "onStage" })
                .children(
                  CHOICES.map(({ label, value }) =>
                    Node(h, {
                      label,
                      onPress: Message.Picked({ value }),
                      signal: gave(model, value) ? { state: "own" } : undefined
                    })
                      .key(value)
                      .class("l-tile")
                      .children(hint(h, value))
                  )
                ),
              AnswerBar(h, {
                key: "answer",
                label: "Your answer",
                placeholder: "Or type a side, such as 2.5",
                value: model.typed,
                onUpdate: (value) => Message.Typed({ value }),
                onSubmit: Message.Sent()
              })
            )
        )
      ),
      LessonRecord(h, { outcome: outcomeOf(model), course, onStartOver: Message.StartedOver() }),
      why !== undefined &&
        WhyPanel(h, {
          key: "why",
          open: model.whyOpen,
          onClose: Message.ClosedWhy(),
          content:
            now === null
              ? { _tag: "Loading" }
              : { _tag: "Ready", ...why, made: { by: "web", at: now, now, from: "Your answer" } }
        })
    )
  }
})
