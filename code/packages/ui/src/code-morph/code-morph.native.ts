import * as Native from "@effect/ui-native/Native"
import { onChange } from "@effect/ui-native/kit/AccessibilityInfo"
import * as LayoutAnimation from "@effect/ui-native/kit/LayoutAnimation"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import {
  Announce,
  Code,
  CodeLine,
  Heading,
  Icon,
  Pressable,
  Row,
  Span,
  Stack,
  Text,
  TextField,
  Token
} from "@tutor/design-system/native"
import { color, kitHelper, pressedStyle } from "@tutor/design-system/native/theme"
import { motion, radius, space } from "@tutor/design-system/tokens"
import { keyed } from "../stage/keyed.native.ts"
import { CodeMorphLogic, CodeMorphMessage as Message, type CodeMorphOptions } from "./code-morph.logic.ts"
import { blanksOf, type MorphRow, morphRows, resultWords, type SlotView, stepLabel } from "./rows.logic.ts"

type H = Native.Tags<Message>

/** Lines slide to their new places, and the new ones fade in. iOS cuts to the end when motion is reduced. */
const morph = LayoutAnimation.define("CodeMorph.morph", {
  duration: motion.duration.scene,
  create: { type: "easeInEaseOut", property: "opacity" },
  update: { type: "easeInEaseOut" },
  delete: { type: "easeInEaseOut", property: "opacity" }
})

/** A blank inside a line of text can't be a field on iOS. It shows what's written in the field below. */
const blankText = ({ columns, value }: SlotView): string => (value === "" ? "_".repeat(columns) : value)

const Line = (h: H, row: MorphRow) => {
  const { annotation, change, id, label, mark, selected, slots, tokens } = row
  const code = CodeLine(h, row).children(
    Token(h, "plain", `${mark?.glyph ?? " "} `).key("mark"),
    tokens.map(({ changed, kind, slotId, text }, i) => {
      const slot = slotId === undefined ? undefined : slots.get(slotId)
      const run = Token(h, kind, slot === undefined ? text : blankText(slot)).key(String(i))
      const isNew = change === "edit" && changed && mark !== undefined
      return slot !== undefined || isNew ? run.style({ textDecorationLine: "underline" }) : run
    })
  )
  return KitPressable(h, {
    onPress: Message.PickedLine({ lineId: id }),
    props: { pressedStyle, hitSlop: undefined }
  })
    .key(id)
    .props({
      role: "button",
      accessible: true,
      accessibilityLabel: label,
      accessibilityHint: annotation,
      accessibilityState: { selected }
    })
    .style({ borderWidth: 2, borderColor: selected ? color.text : "transparent", borderRadius: radius[1] })
    .children(
      code.key("code"),
      annotation !== undefined &&
        Text(h, { role: "small", tone: "quiet" })
          .key("note")
          .style({ paddingLeft: space[10], paddingRight: space[4] })
          .children(annotation)
    )
}

/** A field for each blank, with what came of the answer under it. Return checks it, as the button does. */
const Blank = (h: H, view: SlotView) => {
  const { result, slot, value } = view
  const check = Message.SubmittedSlot({ slotId: slot.id })
  const ready = value.trim() !== ""
  return Stack(h, { gap: 2 })
    .key(slot.id)
    .children(
      TextField(h, {
        key: `slot:${slot.id}`,
        label: `Fill in ${slot.label}`,
        value,
        ...(slot.placeholder === undefined ? {} : { placeholder: slot.placeholder }),
        onUpdate: (typed) => Message.EditedSlot({ slotId: slot.id, value: typed }),
        onSubmit: () => (ready ? check : undefined)
      }),
      Row(h, { gap: 3 }).children(
        Pressable(h, { label: "Check", size: "small", disabled: !ready, onPress: check }),
        result !== undefined &&
          Row(h, { gap: 2 })
            .style({ flexShrink: 1 })
            .children(
              result.verdict === "correct" && Icon(h, { name: "check", role: "small" }),
              Text(h, { role: "small" }).style({ flexShrink: 1 }).children(resultWords(result))
            )
      )
    )
}

export const CodeMorphComponent = Native.component(CodeMorphLogic).make({
  update: {
    SteppedTo: ($) => $.viewTransition([morph]),
    NextStep: ($) => $.viewTransition([morph]),
    PrevStep: ($) => $.viewTransition([morph]),
    FollowedClock: ($) => $.viewTransition([morph])
  },
  subscriptions: () => [onChange("reduceMotion", (reduced) => Message.ChangedMotion({ reduced }))],
  view: (h, model) => {
    const { hideCaption, spec } = h.props
    const { stepIndex } = model
    const step = spec.steps[stepIndex]
    const rows = morphRows(spec, model)
    const last = spec.steps.length - 1
    const to = (label: string, icon: "back" | "forward", disabled: boolean, onPress: Message) =>
      Pressable(h, { label, icon, iconOnly: true, disabled, onPress })
    return Stack(h, { gap: 4 })
      .prop("accessibilityLabel", spec.label)
      .children(
        Row(h, { gap: 3, justify: "between" }).children(
          Heading(h, 3)
            .style({ flexShrink: 1 })
            .children(step?.title ?? ""),
          last > 0 &&
            Pressable(h, {
              label: "Show changes",
              size: "small",
              emphasis: "bare",
              pressed: model.showDiffGutter,
              onPress: Message.ToggledDiff()
            })
        ),
        Code(h, spec.label).children(rows.map((row) => Line(h, row))),
        blanksOf(rows).map((blank) => Blank(h, blank)),
        hideCaption !== true &&
          Text(h, { role: "reading" })
            .key("caption")
            .children(step?.caption ?? ""),
        last > 0 &&
          Row(h, { gap: 3, justify: "between" })
            .key("steps")
            .children(
              to("Previous step", "back", stepIndex === 0, Message.PrevStep()),
              Span(h, { role: "small", tone: "quiet", numeric: true })
                .prop("accessibilityLabel", stepLabel(spec, stepIndex))
                .children(`Step ${stepIndex + 1} of ${spec.steps.length}`),
              to("Next step", "forward", stepIndex === last, Message.NextStep())
            ),
        keyed("said", Announce(h, { text: model.said }))
      )
  }
})

/** Draws a code morph on iOS, with the same options as on the web. */
export const CodeMorph = <M>(h: Native.Tags<M>, { key, onAnswer, onPick, onStep, ...props }: CodeMorphOptions<M>) =>
  CodeMorphComponent(kitHelper(h), {
    key,
    props,
    onEmit: {
      Stepped: ({ index }) => onStep?.(index),
      Picked: ({ lineId }) => onPick?.(lineId),
      Answered: ({ slotId, value, verdict }) => onAnswer?.({ slotId, value, verdict })
    }
  })
