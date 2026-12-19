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
} from "@tutor/design-system"
import {
  beatByState,
  beatIndexOf,
  CONCLUSION,
  derivePremiseSignal,
  PREMISES,
  type ReadingId,
  readingOption,
  READINGS,
  SESSION_BEATS
} from "../components/sessionBeats.ts"
import { renderPhrases } from "../components/captionPhrases.ts"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const toReading = (v: string): ReadingId => (v === "knowing" || v === "not" ? v : "half")

export const sessionStageExhibit = defineExhibit({
  id: "session-stage",
  title: "Session stage",
  group: "Session",
  kind: "screen",
  summary: "The approved Meno 80d session without a chat panel: argument map, live captions, stated guess, step dots, and waiting answer bar.",
  code: [
    'Scene(h, { label: "Meno\'s argument", focusing })',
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

    const premiseNode = (id: string, label: string) =>
      Node(h, {
        signal: derivePremiseSignal(beat, id, reading, pressed),
        selected: pressed === id,
        ...(answering
          ? { onPress: ctx.onSync({ variants: { ...ctx.variants, picked: pressed === id ? "none" : id } }) }
          : {})
      }).children(label)

    return stack(h.div.class(`g-session ${compact ? "g-session-compact" : ""}`), { gap: 4 }).children(
      row(h.header, { gap: 3, justify: "between" }).children(
        Row(h, { gap: 2, wrap: true }).children(
          Span(h, { role: "label" }).children("Meno's paradox"),
          Span(h, { role: "small", tone: "muted" }).children("from Plato's Meno")
        ),
        Pressable(h, { emphasis: "bare", size: "small" }).children(ctx.surface === "mcp-inline" ? "Open fullscreen" : "End session")
      ),
      Scene(h, { label: "Meno's argument", focusing }).children(
        SceneBar(h).children(
          Span(h, { role: "small", tone: "muted" }).class("p-grow").children("Meno 80d"),
          Span(h, { role: "small", tone: "muted", numeric: true }).children(`Step ${step + 1} of ${SESSION_BEATS.length}`)
        ),
        SceneBody(h).children(
          stack(h.div, { gap: 3 }).children(
            grid(h.div.class("g-session-cols"), { gap: 3, cols: 3 }).children(
              Stack(h, { gap: 3 }).children(
                p1 !== undefined && premiseNode(p1.id, p1.label),
                beat.half &&
                  Stack(h, { gap: 1 }).children(
                    Item(h).children(Node(h, { signal: { state: "own" } }).children(activeReading.nodeText)),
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
              Node(h, { signal: reading === "half" ? beat.conclusion : undefined })
                .class("g-session-conclusion")
                .children(CONCLUSION)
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
  renderTerminal: (h, ctx) => {
    const step = beatIndexOf(ctx.state)
    const beat = beatByState(ctx.state)
    const reading = toReading(variantValue(ctx.variants, "reading", "half"))
    const picked = variantValue(ctx.variants, "picked", "none")
    const activeReading = readingOption(reading)
    const dots = SESSION_BEATS.map((_, i) => (i <= step ? "●" : "○")).join("")
    return h.div.class("g-tui-body").children(
      h.div.class("g-tui-bar").children(
        h.span.class("g-tui-bold").children("Meno's paradox"),
        h.span.class("g-tui-muted").children(`Meno 80d   Step ${step + 1} of ${SESSION_BEATS.length}`)
      ),
      h.div.class("g-tui-tree").children(
        PREMISES.map((p, idx) => {
          const sig = derivePremiseSignal(beat, p.id, reading, picked === "none" ? null : picked)
          const cls =
            sig?.state === "conflict"
              ? "g-tui-conflict"
              : sig?.link === "link1"
              ? "g-tui-link1"
              : sig?.state === "own"
              ? "g-tui-own"
              : ""
          const branch = idx < 2 ? "├─" : "└─"
          return h.button
            .attr("type", "button")
            .key(p.id)
            .class(`g-tui-row ${cls}`)
            .on("click", ctx.onSync({ variants: { ...ctx.variants, picked: picked === p.id ? "none" : p.id } }))
            .children(`${branch} [${idx + 1}] ${p.label}`)
        }),
        beat.half && h.div.class("g-tui-line g-tui-own").children(`│   └─ own  ${activeReading.nodeText}`),
        h.div.class(`g-tui-line ${beat.conclusion !== undefined && reading === "half" ? "g-tui-attention" : ""}`).children(
          `╰──⇒ ${CONCLUSION}`
        )
      ),
      h.div.class("g-tui-caption").children(
        beat.says.map((phrase) => (typeof phrase === "string" ? phrase : phrase.text)).join("")
      ),
      beat.ask !== undefined && h.div.class("g-tui-line g-tui-bold").children(beat.ask),
      h.div.class("g-tui-footer").children(
        h.span.children(dots),
        h.span.children(
          h.button
            .attr("type", "button")
            .class("g-tui-key")
            .on("click", ctx.onSync({ state: SESSION_BEATS[Math.max(0, step - 1)]?.id ?? "beat-1" }))
            .children("← prev"),
          h.button
            .attr("type", "button")
            .class("g-tui-key")
            .on("click", ctx.onSync({ state: SESSION_BEATS[Math.min(SESSION_BEATS.length - 1, step + 1)]?.id ?? "beat-5" }))
            .children("→ next")
        )
      )
    )
  },
  renderIos: (h, ctx) => {
    const step = beatIndexOf(ctx.state)
    const beat = beatByState(ctx.state)
    const reading = toReading(variantValue(ctx.variants, "reading", "half"))
    const picked = variantValue(ctx.variants, "picked", "none")
    const pressed = picked === "none" ? null : picked
    const activeReading = readingOption(reading)
    return Stack(h, { gap: 3 }).class("g-ios-content").children(
      Row(h, { justify: "between" }).children(
        Span(h, { role: "label" }).children("Meno's paradox"),
        Span(h, { role: "small", tone: "muted", numeric: true }).children(`Step ${step + 1} of ${SESSION_BEATS.length}`)
      ),
      Stack(h, { gap: 2 }).children(
        PREMISES.map((p) =>
          Node(h, {
            signal: derivePremiseSignal(beat, p.id, reading, pressed),
            selected: pressed === p.id,
            onPress: ctx.onSync({ variants: { ...ctx.variants, picked: pressed === p.id ? "none" : p.id } })
          })
            .key(p.id)
            .children(p.label)
        ),
        beat.half && Node(h, { signal: { state: "own" } }).children(activeReading.nodeText),
        Node(h, { signal: reading === "half" ? beat.conclusion : undefined }).children(CONCLUSION)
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
