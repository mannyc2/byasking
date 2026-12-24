import * as Native from "@effect/ui-native/Native"
import { kitHelper } from "@tutor/design-system/native/theme"
import {
  findRef,
  PassageNoteState,
  type PassageOptions,
  PassageState,
  pressUnit,
  type RefUnit,
  spanIn,
  unitsIn
} from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { Passage } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { axis, type Ctx, defineExhibit } from "../core/define.ts"

/** Jowett's Meno, a unit for each Stephanus mark. A line break starts a new paragraph. */
export const menoUnits: ReadonlyArray<RefUnit> = [
  {
    ref: "80d",
    text: "Meno: And how will you enquire, Socrates, into that which you do not know? What will you put forth as the subject of enquiry? And if you find what you want, how will you ever know that this is the thing which you did not know?"
  },
  {
    ref: "80e",
    text: "Socrates: I know, Meno, what you mean; but just see what a tiresome dispute you are introducing. You argue that a man cannot enquire either about that which he knows, or about that which he does not know; for if he knows, he has no need to enquire; and if not, he cannot; for he does not know the very subject about which he is to enquire."
  },
  {
    ref: "81a",
    text: `Meno: Well, Socrates, and is not the argument sound?
Socrates: I think not.`
  },
  {
    ref: "82b",
    text: `Socrates: Tell me, boy, do you know that a figure like this is a square?
Boy: I do.
Socrates: And you know that a square figure has these four lines equal?
Boy: Certainly.`
  },
  {
    ref: "82c",
    text: `Socrates: A square may be of any size?
Boy: Certainly.
Socrates: And if one side of the figure be of two feet, and the other side be of two feet, how much will the whole be?`
  },
  {
    ref: "82d",
    text: `Socrates: And how many are twice two feet? Count and tell me.
Boy: Four, Socrates.`
  },
  {
    ref: "82e",
    text: `Socrates: Do you observe, Meno, that I am not teaching the boy anything, but only asking him questions; and now he fancies that he knows how long a line is necessary in order to produce a figure of eight square feet; does he not?
Meno: Yes.`
  },
  {
    ref: "85d",
    text: `Socrates: Without any one teaching him he will recover his knowledge for himself, if he is only asked questions?
Meno: Yes.
Socrates: And this spontaneous recovery of knowledge in him is recollection?
Meno: True.`
  }
]
export const menoDetails = {
  edition: "Perseus Digital Library",
  translator: "Benjamin Jowett",
  licence: "Public domain"
} as const

/** A line of the text the learner highlighted. */
const highlighted = (units: ReadonlyArray<RefUnit>, ref: string, words: string) =>
  units.flatMap((unit) => (unit.ref === ref ? (spanIn(unit, words) ?? []) : []))

export const menoHighlights = highlighted(menoUnits, "80e", "for if he knows, he has no need to enquire")
export const menoPhrases = [
  { ref: "82e", words: "I am not teaching the boy anything", signal: { state: "attention" } }
] as const

const Message = UiSchema.TaggedEnum({ PressedUnit: { ref: Schema.String }, PressedClear: {}, PressedOther: {} })

const PassageDemoLogic = Component.define({
  name: "PassageDemo",
  props: Schema.Struct({ from: PassageState, full: Schema.Boolean, marked: Schema.Boolean }),
  model: PassageState,
  message: Message
}).logic({
  init: ($) => $.props.from,
  update: {
    PressedUnit: ($, { ref }) => pressUnit($.model, ref, menoUnits),
    PressedClear: () => PassageState.Reading(),
    PressedOther: ($) => $.model
  }
})

type DemoProps = typeof PassageDemoLogic.props.Type
type DemoMessage = typeof Message.Type

const demo = ({ full, marked }: DemoProps, state: PassageState): PassageOptions<DemoMessage> => {
  const other = Message.PressedOther()
  return {
    key: "passage",
    source: "Meno",
    units: full ? menoUnits : unitsIn(menoUnits, { from: "82b", to: "82e" }),
    extent: full ? "full" : "excerpt",
    state,
    phrases: menoPhrases,
    highlights: marked ? [...menoHighlights, ...highlighted(menoUnits, "82c", "how much will the whole be?")] : [],
    notes: marked
      ? [
          {
            key: "note",
            ref: findRef(menoUnits, "82d") ?? "",
            state: PassageNoteState.Saved({ text: "He counts. Nobody told him the number." }),
            onUpdate: () => other,
            onSave: other,
            onCancel: other,
            menu: { open: false, onToggle: () => other, onPick: () => other }
          }
        ]
      : [],
    onPress: (ref) => Message.PressedUnit({ ref }),
    actions: [
      { label: "Highlight", onPress: other },
      { label: "Add a note", onPress: other },
      { label: "Clear", emphasis: "bare", onPress: Message.PressedClear() }
    ]
  }
}

const WebDemo = Html.component(PassageDemoLogic).make({ view: (h, state) => Passage(h, demo(h.props, state)) })
const IosDemo = Native.component(PassageDemoLogic).make({
  view: (h, state) => IosCorpus.Passage(h, demo(h.props, state))
})

const startedAt: Readonly<Record<string, PassageState>> = {
  selecting: PassageState.Selecting(),
  selected: PassageState.Selected({ startRef: "82c", endRef: "82c" }),
  range: PassageState.Selected({ startRef: "82b", endRef: "82d" })
}
const shown = (ctx: Ctx) => ({
  key: `passage:${ctx.instance}:${ctx.state}`,
  props: {
    from: startedAt[ctx.state] ?? PassageState.Reading(),
    full: ctx.variants["extent"] === "full",
    marked: ctx.variants["marks"] === "both"
  }
})

export const passageExhibit = defineExhibit({
  id: "passage",
  title: "Passage",
  group: "Components",
  summary: "Words from a source, set to be read. Press a reference to pick a unit, and another to pick up to there.",
  code: [
    "Passage(h, { key, source, units, extent, state, phrases, highlights, notes, onPress, actions })",
    "onPress: (ref) => PressedUnit({ ref }) // and in update: pressUnit(state, ref, units)"
  ],
  variants: [
    axis("extent", "Extent", { excerpt: "Excerpt", full: "Full" }),
    axis("marks", "Marks", { both: "Tutor and learner", tutor: "Tutor only" })
  ],
  states: {
    reading: ["Reading", "The tutor's mark is filled. The learner's is dashed."],
    selecting: ["Selecting", "A press anywhere in a unit picks it."],
    selected: ["Selected", "An ink ring, and what can be done with it."],
    range: ["Several selected", "One ring around all of them."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => WebDemo(h, shown(ctx)),
  renderNative: (h, ctx) => IosDemo(kitHelper(h), shown(ctx))
})
