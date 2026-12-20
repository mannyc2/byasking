import { DateField, FileDrop, SelectField, Slider, Stack, TimeField } from "@tutor/design-system/web"
import { DateTime, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { defineExhibit, variantValue } from "../core/exhibit.ts"
import { now } from "./samples.ts"

const paces: Record<string, { readonly value: number; readonly words: string }> = {
  slower: { value: 180, words: "180 words a minute" },
  usual: { value: 250, words: "250 words a minute" },
  faster: { value: 360, words: "360 words a minute" }
}

const courses = [
  { value: "meno", label: "Plato's Meno" },
  { value: "euclid", label: "Euclid, Book I" },
  { value: "darwin", label: "On the Origin of Species" }
]

const PicksMessage = UiSchema.TaggedEnum({
  PickedCourse: { course: Schema.String },
  PickedTime: { time: Schema.NullOr(Schema.String) },
  PickedDate: { date: Schema.NullOr(Schema.DateTimeUtc) }
})

const PicksEvents = UiSchema.TaggedEnum({
  Course: { course: Schema.String },
  /** A date of birth, and whether it's one of a learner old enough to have an account. */
  Born: { tooYoung: Schema.Boolean }
})

const oldEnough = DateTime.subtract(now, { years: 13 })

/**
 * A page that keeps the time and the date, so the fields can be tried. The course is the gallery's to keep, since every
 * surface can show the same one.
 */
const Picks = Html.component({
  name: "Picks",
  props: Schema.Struct({ disabled: Schema.Boolean, wrong: Schema.Boolean, course: Schema.String }),
  model: Schema.Struct({
    time: Schema.NullOr(Schema.String),
    date: Schema.NullOr(Schema.DateTimeUtc)
  }),
  message: PicksMessage,
  events: PicksEvents
}).make({
  init: ($) => ({
    time: "08:00",
    date: DateTime.makeUnsafe($.props.wrong ? "2016-04-12T00:00:00Z" : "1994-04-12T00:00:00Z")
  }),
  update: {
    PickedCourse: ($, { course }) => $.emit(PicksEvents.Course({ course })),
    PickedTime: ($, { time }) => $.evolve({ time }),
    PickedDate: ($, { date }) =>
      $.evolve({ date }).emit(PicksEvents.Born({ tooYoung: date !== null && DateTime.isGreaterThan(date, oldEnough) }))
  },
  view: (h, { date, time }) => {
    const { course, disabled, wrong } = h.props
    return Stack(h, { gap: 6 }).children(
      SelectField(h, {
        disabled,
        key: "course",
        label: "Course",
        value: course,
        choices: courses,
        onPick: (picked) => PicksMessage.PickedCourse({ course: picked })
      }),
      TimeField(h, {
        disabled,
        key: "time",
        label: "Remind me at",
        value: time,
        onCommit: (picked) => PicksMessage.PickedTime({ time: picked })
      }),
      DateField(h, {
        disabled,
        key: "date",
        label: "Date of birth",
        value: date,
        ...(wrong ? { error: "You need to be 13 or older to have an account." } : {}),
        onCommit: (picked) => PicksMessage.PickedDate({ date: picked })
      })
    )
  }
})

export const pickerExhibit = defineExhibit({
  id: "pickers",
  title: "Pickers",
  group: "Fields",
  kind: "primitive",
  summary: "SelectField, DateField, TimeField, Slider and FileDrop. On iOS these will be the system's own controls.",
  code: [
    'SelectField(h, { key, label: "Course", value, choices, onPick })',
    'Slider(h, { key, label: "Reading pace", value, min: 150, max: 400, step: 10, words, onMove })'
  ],
  variants: [{ key: "course", label: "Course", defaultValue: "meno", options: courses }],
  states: [
    { id: "usual", label: "Usual", description: "The pace in words, not a bare number." },
    { id: "slower", label: "Slower", description: "The caption preview follows it." },
    { id: "faster", label: "Faster", description: "The words change as the slider moves." },
    {
      id: "error",
      label: "Wrong",
      description: "A file that can't be read, and an age that's too young, each say so."
    },
    { id: "disabled", label: "Disabled", description: "Drawn at 45 percent." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => {
    const pace = paces[ctx.state] ?? { value: 250, words: "250 words a minute" }
    const wrong = ctx.state === "error"
    const shared = { disabled: ctx.state === "disabled" }
    const same = ctx.onSync({ state: ctx.state })
    return Stack(h, { gap: 6 }).children(
      Picks(h, {
        key: `picks:${ctx.instance}:${ctx.state}`,
        props: { ...shared, wrong, course: variantValue(ctx.variants, "course", "meno") },
        onEmit: {
          Course: ({ course }) => ctx.onSync({ variants: { course } }),
          Born: ({ tooYoung }) => (tooYoung === wrong ? undefined : ctx.onSync({ state: tooYoung ? "error" : "usual" }))
        }
      }),
      Slider(h, {
        ...shared,
        key: `pace:${ctx.instance}`,
        label: "Reading pace",
        value: pace.value,
        min: 150,
        max: 400,
        step: 10,
        words: pace.words,
        marks: [
          { at: 150, label: "Slower" },
          { at: 250, label: "Usual" },
          { at: 400, label: "Faster" }
        ],
        onMove: (value) => ctx.onSync({ state: value < 220 ? "slower" : value > 300 ? "faster" : "usual" })
      }),
      FileDrop(h, {
        ...shared,
        key: `file:${ctx.instance}`,
        label: "A text to learn from",
        prompt: "Drop a PDF or a text file here",
        accept: [".pdf", ".txt"],
        maxMegabytes: 20,
        ...(wrong ? { error: "This file is over 20 MB. Try one chapter at a time." } : {}),
        onPick: () => same,
        onReject: () => ctx.onSync({ state: "error" })
      })
    )
  }
})
