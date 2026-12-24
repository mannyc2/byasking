import * as Ios from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { Node, Stack } from "@tutor/design-system/web"
import { asLabel, guessSentence, isCorrected, type StatedGuessModel, type StatedGuessProps } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { StatedGuessComponent } from "@tutor/ui/web"
import { type Ctx, defineExhibit } from "../core/define.ts"
import { startedFrom } from "../frame/startedFrom.ts"
import { EXAMPLES, READINGS, toReading } from "./session-stage.beats.ts"

const WebGuess = startedFrom(StatedGuessComponent)
const IosGuess = startedFrom(IosUi.StatedGuessComponent)

const readingOf = (ctx: Ctx) => toReading(ctx.variants["reading"] ?? "half")

const example = (ctx: Ctx) => ({
  label: EXAMPLES[readingOf(ctx)],
  signal: { state: "own" as const }
})

const guess = (ctx: Ctx) => {
  const reading = readingOf(ctx)
  const props: StatedGuessProps = {
    lead: "I read your example as",
    value: reading,
    readings: READINGS,
    ...(ctx.state === "error" ? { error: "Couldn't save that. Try again." } : {})
  }
  const from: StatedGuessModel = {
    choosing: ctx.state === "choosing",
    before: ctx.state === "changed" ? (reading === "not" ? "half" : "not") : null
  }
  return {
    key: `guess:${ctx.instance}:${ctx.state}`,
    props: { from, props },
    onEmit: { Changed: ({ value }: { readonly value: string }) => change(ctx, value) }
  }
}

const change = (ctx: Ctx, reading: string) => ctx.pick("reading", reading)

export const statedGuessExhibit = defineExhibit({
  id: "stated-guess",
  title: "StatedGuess",
  group: "Session",
  summary: "The tutor says how it read something instead of asking, and the learner can change it right there.",
  code: ['StatedGuess(h, { key, lead: "I read your example as", value, readings, onChange })'],
  variants: [
    {
      key: "reading",
      label: "Reading",
      defaultValue: "half",
      options: READINGS.map(({ value, words }) => ({ value, label: asLabel(words) }))
    }
  ],
  states: {
    stated: ["Stated", "A sentence, and one way to change it."],
    choosing: ["Choosing", "The readings take the sentence's place. Escape goes back."],
    changed: ["Changed", "The words are the learner's own now, and Undo stays."],
    error: ["Not saved", "The old reading is back, and the line under it says why."]
  },
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Stack(h, { gap: 2 }).children(Node(h, example(ctx)), WebGuess(h, guess(ctx))),
  renderTerminal: (h, ctx) => {
    const { from, props } = guess(ctx).props
    const key = (words: string, message: ReturnType<typeof ctx.onSync>) =>
      h.button.attr("type", "button").class("g-tui-key").on("click", message).children(words)
    return h.div.class("g-tui-body").children(
      h.div.class("g-tui-line g-tui-own").children(`own  ${example(ctx).label}`),
      from.choosing
        ? h.div.class("g-tui-select").children(
            READINGS.map(({ value, words }, i) =>
              h.button
                .attr("type", "button")
                .key(value)
                .class("g-tui-option", value === props.value && "g-tui-invert")
                .on("click", change(ctx, value))
                .children(`${i + 1}  ${asLabel(words)}`)
            )
          )
        : h.div.class("g-tui-line").children(guessSentence(props)),
      props.error !== undefined && h.div.class("g-tui-line").children(props.error),
      h.div
        .class("g-tui-footer")
        .children(
          from.choosing
            ? key("esc back", ctx.to("stated"))
            : h.span.children(
                key("c change", ctx.to("choosing")),
                isCorrected(from, props) && key("u undo", ctx.to("stated"))
              )
        )
    )
  },
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 2 }).children(Ios.Node(h, example(ctx)), IosGuess(kitHelper(h), guess(ctx)))
})
