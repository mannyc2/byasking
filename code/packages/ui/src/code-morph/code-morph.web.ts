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
  Token
} from "@tutor/design-system/web"
import type { GoneToken, MorphToken } from "@tutor/media"
import { Component } from "effect/ui"
import { Html, HtmlCommand, HtmlSubscription } from "effect/ui/html"
import { Input } from "effect/ui/kit"
import {
  CodeMorphLogic,
  CodeMorphMessage as Message,
  type CodeMorphModel,
  type CodeMorphOptions
} from "./code-morph.logic.ts"
import { blanksOf, type MorphRow, morphRows, resultWords, rowCount, type SlotView, stepLabel } from "./rows.logic.ts"

type H = Html.H<Message>

const PickedLine = Html.ref("CodeMorph.picked", "button")

/** The blank in its line. It's as wide as its answer could be, so nothing moves as the learner types. */
const Blank = (h: H, { columns, result, slot, value }: SlotView) =>
  Input(h, {
    element: h.input
      .class("u-morph-slot")
      .attrs({ type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false" })
      .attrs({ "aria-label": slot.label, placeholder: slot.placeholder })
      .attr("data-state", result?.verdict === "correct" ? "agree" : undefined)
      .style({ "--cols": String(columns) })
      .on(
        "keydown",
        // A Return while an input method is composing is for the input method.
        ({ composing, key }) =>
          key === "Enter" && !composing ? Message.SubmittedSlot({ slotId: slot.id }) : undefined,
        { preventDefault: true }
      ),
    props: { value },
    onUpdate: (typed) => Message.EditedSlot({ slotId: slot.id, value: typed.value })
  })

const Run = (h: H, { changed, deltaX, kind, slotId, text }: MorphToken, slots: MorphRow["slots"], edited: boolean) => {
  const slot = slotId === undefined ? undefined : slots.get(slotId)
  if (slot !== undefined) return Blank(h, slot)
  const run = Token(h, kind, text)
  if (!edited || (!changed && deltaX === 0)) return run
  return changed ? run.class("u-morph-new") : run.class("u-morph-slid").style({ "--morph-delta-x": String(deltaX) })
}

/** Code that's gone, fading where it was. Nobody has to read it, so only eyes get it. */
const Gone = (h: H, { column, kind, text }: GoneToken) =>
  h.span
    .class("u-morph-gone")
    .attr("aria-hidden", "true")
    .style({ "--col": String(column) })
    .children(Token(h, kind, text))

const Line = (h: H, row: MorphRow, turn: number) => {
  const { annotation, change, deltaY, gone, id, label, mark, selected, slots, tokens } = row
  const edited = change === "edit"
  const button = h.button
    .class("u-morph-pick")
    .key("pick")
    .attrs({ type: "button", "aria-label": label, "aria-pressed": selected ? "true" : "false" })
    .attr("tabindex", row.isTabStop ? "0" : "-1")
    .on("click", Message.PickedLine({ lineId: id }))
    .on(
      "keydown",
      ({ key }) =>
        key === "ArrowDown"
          ? Message.MovedPick({ by: 1 })
          : key === "ArrowUp"
            ? Message.MovedPick({ by: -1 })
            : undefined,
      { preventDefault: true }
    )
  return CodeLine(h, row)
    .key(id)
    .class("u-morph-line")
    .attr("data-morph", change)
    .style({ "--morph-delta-y": String(deltaY) })
    .children(
      selected ? button.ref(PickedLine) : button,
      mark !== undefined && h.span.key("mark").class("u-morph-mark").attr("aria-hidden", "true").children(mark.glyph),
      tokens.map((token, i) => {
        // A blank keeps its field, and what's in it, however the line around it changes.
        const key = token.slotId === undefined ? `${turn}:${i}` : `slot:${token.slotId}`
        return h.span.key(key).children(Run(h, token, slots, edited))
      }),
      gone.map((token, i) => Gone(h, token).key(`gone:${turn}:${i}`)),
      annotation !== undefined && h.span.key("note").class("u-morph-note").children(h.span.children(annotation))
    )
}

/** The lines that left, fading where they were, over the ones that took their place. */
const Left = (h: H, { transition: { exits }, turn }: CodeMorphModel) =>
  h.span
    .key(`left:${turn}`)
    .class("u-morph-left")
    .attr("aria-hidden", "true")
    .children(
      exits.map(({ id, row, tokens }) =>
        h.span
          .key(id)
          .class("u-morph-exit")
          .attr("data-morph", "exit")
          .style({ "--row": String(row) })
          .children(tokens.map(({ kind, text }, i) => Token(h, kind, text).key(String(i))))
      )
    )

/** What came of an answer, beside the button that checks it. */
const Check = (h: H, { result, slot, value }: SlotView, alone: boolean) =>
  Row(h, { gap: 3, wrap: true })
    .key(slot.id)
    .children(
      Pressable(h, {
        label: alone ? "Check" : `Check ${slot.label}`,
        size: "small",
        disabled: value.trim() === "",
        onPress: Message.SubmittedSlot({ slotId: slot.id })
      }),
      result !== undefined &&
        Row(h, { gap: 2 })
          .class("u-morph-result")
          .children(
            result.verdict === "correct" && Icon(h, { name: "check", role: "small" }),
            Span(h, { role: "small" }).children(resultWords(result))
          )
    )

export const CodeMorphComponent = Html.component(CodeMorphLogic).make({
  // The arrows move the pick, and focus goes with it.
  update: { MovedPick: ($) => $.run(HtmlCommand.focus(PickedLine, () => Component.noop)) },
  subscriptions: () => [
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reduced) => Message.ChangedMotion({ reduced }))
  ],
  view: (h, model) => {
    const { hideCaption, spec } = h.props
    const { stepIndex, transition, turn } = model
    const step = spec.steps[stepIndex]
    const rows = morphRows(spec, model)
    const blanks = blanksOf(rows)
    const last = spec.steps.length - 1
    const to = (label: string, icon: "back" | "forward", disabled: boolean, onPress: Message) =>
      Pressable(h, { label, icon, iconOnly: true, size: "small", disabled, onPress })
    const pills = h.ol
      .class("u-morph-steps")
      .attr("aria-label", "Steps")
      .children(
        spec.steps.map(({ id }, index) =>
          h.li.key(id).children(
            h.button
              .class("u-morph-step")
              .attrs({ type: "button", "aria-label": stepLabel(spec, index) })
              .attr("aria-current", index === stepIndex ? "step" : undefined)
              .on("click", Message.SteppedTo({ index }))
              .children(String(index + 1))
          )
        )
      )
    return (
      Stack(h, { gap: 4 })
        .class("u-code-morph")
        .attrs({ role: "group", "aria-label": spec.label })
        // Each turn has its own name for the same motion, or the browser wouldn't play it again.
        .attr("data-turn", transition.instant ? undefined : turn % 2 === 0 ? "even" : "odd")
        .children(
          Row(h, { gap: 3, justify: "between", wrap: true }).children(
            Heading(h, 3).children(step?.title ?? ""),
            last > 0 &&
              Pressable(h, {
                label: "Show changes",
                size: "small",
                emphasis: "bare",
                pressed: model.showDiffGutter,
                onPress: Message.ToggledDiff()
              })
          ),
          Code(h, spec.label)
            .attr("data-diff", model.showDiffGutter ? "" : undefined)
            .style({ "--morph-rows": String(rowCount(rows)) })
            .children(
              rows.map((row) => Line(h, row, turn)),
              transition.exits.length > 0 && Left(h, model)
            ),
          blanks.length > 0 &&
            Stack(h, { gap: 2 })
              .key("checks")
              .children(blanks.map((blank) => Check(h, blank, blanks.length === 1))),
          hideCaption !== true &&
            Text(h, { role: "reading" })
              .key("caption")
              .children(step?.caption ?? ""),
          last > 0 &&
            Row(h, { gap: 2 })
              .key("steps")
              .children(
                to("Previous step", "back", stepIndex === 0, Message.PrevStep()),
                pills,
                to("Next step", "forward", stepIndex === last, Message.NextStep())
              ),
          Announce(h, { key: "said", text: model.said })
        )
    )
  }
})

/** Draws a code morph. The page hears what the learner does with it, and can drive it with `at`. */
export const CodeMorph = <M>(h: Html.H<M>, { key, onAnswer, onPick, onStep, ...props }: CodeMorphOptions<M>) =>
  CodeMorphComponent(h, {
    key,
    props,
    onEmit: {
      Stepped: ({ index }) => onStep?.(index),
      Picked: ({ lineId }) => onPick?.(lineId),
      Answered: ({ slotId, value, verdict }) => onAnswer?.({ slotId, value, verdict })
    }
  })
