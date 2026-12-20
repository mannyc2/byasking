import * as Ios from "@tutor/design-system/native"
import {
  grid,
  Join,
  Node,
  Pressable,
  Row,
  row,
  Scene,
  SceneBar,
  SceneBody,
  Span,
  Stack,
  stack
} from "@tutor/design-system/web"
import { type AnswerBarOptions, asLabel, type StatedGuessOptions, type StepDotsOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { AnswerBar, Caption, StatedGuess, StepDots } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import {
  beatByState,
  beatIndexOf,
  CONCLUSION,
  derivePremiseSignal,
  EXAMPLES,
  PREMISES,
  READINGS,
  SESSION_BEATS,
  toReading
} from "./session-stage.beats.ts"
import { SessionTerminal } from "./session-stage.terminal.ts"

/** The scene at one beat: everything a surface needs to draw it. */
const sceneAt = <M>(ctx: RenderContext<M>) => {
  const step = beatIndexOf(ctx.state)
  const beat = beatByState(ctx.state)
  const reading = toReading(variantValue(ctx.variants, "reading", "half"))
  const picked = PREMISES.find(({ id }) => id === variantValue(ctx.variants, "picked", "none"))
  const answering = step === SESSION_BEATS.length - 1
  const focusing = step > 0 && !answering
  const conclusion = reading === "half" ? beat.conclusion : undefined
  const pick = (id: string) => ctx.onSync({ variants: { ...ctx.variants, picked: id } })
  const guess: StatedGuessOptions<M> = {
    // With the state in it, so another step starts with a fresh guess and not the last one's Undo.
    key: `guess:${ctx.instance}:${ctx.state}`,
    lead: "I read your example as",
    value: reading,
    readings: READINGS,
    onChange: (value) => ctx.onSync({ variants: { ...ctx.variants, reading: value } })
  }
  const dots: StepDotsOptions<M> = {
    label: "Steps of this scene",
    count: SESSION_BEATS.length,
    current: step,
    onStep: (index) => ctx.onSync({ state: SESSION_BEATS[index]?.id ?? "beat-1" })
  }
  const answer: AnswerBarOptions<M> = {
    key: `answer:${ctx.instance}`,
    label: "Your answer",
    placeholder: answering ? "Press a premise, or type your answer" : "Ask the tutor",
    value: "",
    selection: picked === undefined ? undefined : { text: picked.label, onClear: pick("none") },
    onUpdate: () => ctx.onSync({}),
    onSubmit: ctx.onSync({})
  }
  return {
    beat,
    example: { label: EXAMPLES[reading], signal: { state: "own" as const } },
    guess,
    dots,
    answer,
    place: `Step ${step + 1} of ${SESSION_BEATS.length}`,
    premises: PREMISES.map(({ id, label }) => {
      const signal = derivePremiseSignal(beat, id, reading, picked?.id ?? null)
      const selected = picked?.id === id
      return {
        label,
        signal,
        selected,
        dimmed: focusing && signal === undefined,
        ...(answering ? { onPress: pick(selected ? "none" : id) } : {})
      }
    }),
    conclusion: { label: CONCLUSION, signal: conclusion, dimmed: focusing && conclusion === undefined }
  }
}

export const sessionStageExhibit = defineExhibit({
  id: "session-stage",
  title: "Session stage",
  group: "Session",
  kind: "screen",
  summary:
    "The approved Meno 80d session without a chat panel: argument map, live captions, stated guess, step dots, and waiting answer bar.",
  code: [
    'Scene(h, { label: "Meno\'s argument" })',
    'Caption(h, { says: ["Which premise would Meno try to defend now?"], voice: "ask" })',
    'StepDots(h, { label: "Steps of this scene", count: 5, current, onStep })'
  ],
  variants: [
    {
      key: "reading",
      label: "Tutor guess",
      defaultValue: "half",
      options: READINGS.map(({ value, words }) => ({ value, label: asLabel(words) }))
    },
    {
      key: "picked",
      label: "Picked premise",
      defaultValue: "none",
      options: [
        { value: "none", label: "None" },
        { value: "p1", label: "Premise 1" },
        { value: "p2", label: "Premise 2" },
        { value: "p3", label: "Premise 3" }
      ]
    }
  ],
  states: SESSION_BEATS.map((beat) => ({ id: beat.id, label: beat.label, description: beat.summary })),
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const { answer, beat, conclusion, dots, example, guess, place, premises } = sceneAt(ctx)
    const compact = ctx.surface === "mcp-inline" || ctx.surface === "web-phone"
    return stack(h.div.class("g-session", compact && "g-session-compact"), { gap: 4 }).children(
      row(h.header, { gap: 3, justify: "between" }).children(
        Row(h, { gap: 2, wrap: true }).children(
          Span(h, { role: "label" }).children("Meno's paradox"),
          Span(h, { role: "small", tone: "muted" }).children("from Plato's Meno")
        ),
        Pressable(h, {
          label: ctx.surface === "mcp-inline" ? "Open fullscreen" : "End session",
          emphasis: "bare",
          size: "small"
        })
      ),
      Scene(h, { label: "Meno's argument" }).children(
        SceneBar(h).children(
          Span(h, { role: "small", tone: "muted" }).class("p-grow").children("Meno 80d"),
          Span(h, { role: "small", tone: "muted", numeric: true }).children(place)
        ),
        SceneBody(h).children(
          stack(h.div, { gap: 3 }).children(
            grid(h.div.class("g-session-cols"), { gap: 3, cols: 3 }).children(
              premises.map((premise, i) =>
                Stack(h, { gap: 3 })
                  .key(premise.label)
                  .children(
                    Node(h, premise),
                    i === 0 && beat.half && Stack(h, { gap: 1 }).children(Node(h, example), StatedGuess(h, guess))
                  )
              )
            ),
            Join(h, 3).class("g-session-join"),
            Row(h, { justify: "center" }).children(Node(h, conclusion).class("g-session-conclusion"))
          )
        ),
        stack(h.div.class("g-session-captions"), { gap: 2 }).children(
          Caption(h, { says: beat.says }),
          beat.ask !== undefined && Caption(h, { says: [beat.ask], voice: "ask" })
        ),
        Row(h, { justify: "center" }).children(StepDots(h, dots))
      ),
      Row(h, { justify: "center" }).children(AnswerBar(h, answer))
    )
  },
  renderTerminal: SessionTerminal,
  renderNative: (h, ctx) => {
    const { answer, beat, conclusion, dots, example, guess, place, premises } = sceneAt(ctx)
    return Ios.Stack(h, { gap: 4 }).children(
      Ios.Row(h, { justify: "between" }).children(
        Ios.Text(h, { role: "label" }).children("Meno's paradox"),
        Ios.Text(h, { role: "small", tone: "muted", numeric: true }).children(place)
      ),
      Ios.Stack(h, { gap: 2 }).children(
        premises.map((premise, i) =>
          Ios.Stack(h, { gap: 2 })
            .key(premise.label)
            .children(
              Ios.Node(h, premise),
              i === 0 && beat.half && [Ios.Node(h, example).key("example"), IosUi.StatedGuess(h, guess)]
            )
        ),
        Ios.Node(h, conclusion)
      ),
      IosUi.Caption(h, { says: beat.says }),
      beat.ask !== undefined && IosUi.Caption(h, { says: [beat.ask], voice: "ask" }),
      IosUi.StepDots(h, dots),
      IosUi.AnswerBar(h, answer)
    )
  }
})
