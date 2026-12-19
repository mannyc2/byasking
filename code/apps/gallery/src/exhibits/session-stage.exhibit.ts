import {
  AskBar,
  Caption,
  grid,
  Guess,
  Item,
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
  stack,
  StepDots,
  Text
} from "@tutor/design-system/web"
import {
  beatByState,
  beatIndexOf,
  CONCLUSION,
  derivePremiseSignal,
  PREMISES,
  type ReadingId,
  readingOption,
  READINGS,
  SESSION_BEATS,
  toReading
} from "../components/sessionBeats.ts"
import { renderPhrases } from "../components/captionPhrases.ts"
import { defineExhibit, variantValue } from "../core/exhibit.ts"
import { SessionTerminal } from "./session-stage.terminal.ts"

export const sessionStageExhibit = defineExhibit({
  id: "session-stage",
  title: "Session stage",
  group: "Session",
  kind: "screen",
  summary:
    "The approved Meno 80d session without a chat panel: argument map, live captions, stated guess, step dots, and waiting answer bar.",
  code: [
    'Scene(h, { label: "Meno\'s argument" })',
    'Caption(h, { ask: true }).children("Which premise would Meno try to defend now?")',
    'StepDots(h, { count: 5, current, label: "Steps", onStep })'
  ],
  variants: [
    {
      key: "reading",
      label: "Tutor guess",
      defaultValue: "half",
      options: READINGS.map((r) => ({ value: r.id, label: r.label }))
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
    const step = beatIndexOf(ctx.state)
    const beat = beatByState(ctx.state)
    const reading = toReading(variantValue(ctx.variants, "reading", "half"))
    const picked = variantValue(ctx.variants, "picked", "none")
    const pressed = picked === "none" ? null : picked
    const answering = step === SESSION_BEATS.length - 1
    const compact = ctx.surface === "mcp-inline" || ctx.surface === "web-phone"
    const focusing = step > 0 && step < SESSION_BEATS.length - 1
    const activeReading = readingOption(reading)
    const nextReading: ReadingId = reading === "half" ? "knowing" : reading === "knowing" ? "not" : "half"
    const p1 = PREMISES[0]
    const p2 = PREMISES[1]
    const p3 = PREMISES[2]

    const premiseNode = (id: string, label: string) => {
      const signal = derivePremiseSignal(beat, id, reading, pressed)
      return Node(h, {
        label,
        signal,
        dimmed: focusing && signal === undefined,
        selected: pressed === id,
        ...(answering
          ? { onPress: ctx.onSync({ variants: { ...ctx.variants, picked: pressed === id ? "none" : id } }) }
          : {})
      })
    }
    const conclusion = reading === "half" ? beat.conclusion : undefined

    return stack(h.div.class(`g-session ${compact ? "g-session-compact" : ""}`), { gap: 4 }).children(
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
          Span(h, { role: "small", tone: "muted", numeric: true }).children(
            `Step ${step + 1} of ${SESSION_BEATS.length}`
          )
        ),
        SceneBody(h).children(
          stack(h.div, { gap: 3 }).children(
            grid(h.div.class("g-session-cols"), { gap: 3, cols: 3 }).children(
              Stack(h, { gap: 3 }).children(
                p1 !== undefined && premiseNode(p1.id, p1.label),
                beat.half &&
                  Stack(h, { gap: 1 }).children(
                    Item(h).children(Node(h, { label: activeReading.nodeText, signal: { state: "own" } })),
                    Guess(h, {
                      text: `I read your example as ${activeReading.label.toLowerCase()}.`,
                      onChange: ctx.onSync({ variants: { ...ctx.variants, reading: nextReading } })
                    })
                  )
              ),
              p2 !== undefined && premiseNode(p2.id, p2.label),
              p3 !== undefined && premiseNode(p3.id, p3.label)
            ),
            Join(h, 3).class("g-session-join"),
            Row(h, { justify: "center" }).children(
              Node(h, { label: CONCLUSION, signal: conclusion, dimmed: focusing && conclusion === undefined }).class(
                "g-session-conclusion"
              )
            )
          )
        ),
        stack(h.div.class("g-session-captions"), { gap: 2 }).children(
          Caption(h).children(renderPhrases(h, beat.says)),
          beat.ask !== undefined && Caption(h, { ask: true }).children(beat.ask)
        ),
        Row(h, { gap: 3, justify: "center" }).children(
          StepDots(h, {
            count: SESSION_BEATS.length,
            current: step,
            label: "Steps of this scene",
            onStep: (index) => ctx.onSync({ state: SESSION_BEATS[index]?.id ?? "beat-1" })
          })
        )
      ),
      Row(h, { justify: "center" }).children(
        AskBar(h, {
          label: "Your answer",
          value: "",
          placeholder: answering ? "Press a premise, or type your answer" : "Ask the tutor",
          onUpdate: () => ctx.onSync({}),
          onSubmit: ctx.onSync({})
        })
      )
    )
  },
  renderTerminal: SessionTerminal,
  renderIos: (h, ctx) => {
    const step = beatIndexOf(ctx.state)
    const beat = beatByState(ctx.state)
    const reading = toReading(variantValue(ctx.variants, "reading", "half"))
    const picked = variantValue(ctx.variants, "picked", "none")
    const pressed = picked === "none" ? null : picked
    const activeReading = readingOption(reading)
    return Stack(h, { gap: 3 })
      .class("g-ios-content")
      .children(
        Row(h, { justify: "between" }).children(
          Span(h, { role: "label" }).children("Meno's paradox"),
          Span(h, { role: "small", tone: "muted", numeric: true }).children(
            `Step ${step + 1} of ${SESSION_BEATS.length}`
          )
        ),
        Stack(h, { gap: 2 }).children(
          PREMISES.map((p) =>
            Node(h, {
              label: p.label,
              signal: derivePremiseSignal(beat, p.id, reading, pressed),
              selected: pressed === p.id,
              onPress: ctx.onSync({ variants: { ...ctx.variants, picked: pressed === p.id ? "none" : p.id } })
            }).key(p.id)
          ),
          beat.half && Node(h, { label: activeReading.nodeText, signal: { state: "own" } }),
          Node(h, { label: CONCLUSION, signal: reading === "half" ? beat.conclusion : undefined })
        ),
        Stack(h, { gap: 1 }).children(
          Text(h, { role: "reading" }).class("g-ios-caption").children(renderPhrases(h, beat.says)),
          beat.ask !== undefined && Text(h, { role: "label" }).children(beat.ask)
        ),
        StepDots(h, {
          count: SESSION_BEATS.length,
          current: step,
          label: "Session beats",
          onStep: (index) => ctx.onSync({ state: SESSION_BEATS[index]?.id ?? "beat-1" })
        })
      )
  }
})
