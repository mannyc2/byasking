import { Box, Node, Pressable, Row, row, Span, Stack, Text } from "@tutor/design-system/web"
import {
  canUndo,
  choices,
  sampleGuess,
  sentence,
  type StatedGuessDensity,
  type StatedGuessProps
} from "../components/StatedGuess.logic.ts"
import { StatedGuessWeb } from "../components/StatedGuess.web.ts"
import { defineExhibit, variantValue } from "../core/exhibit.ts"
import { modelForState } from "./stated-guess.states.ts"

const toDensity = (v: string): StatedGuessDensity => (v === "block" ? "block" : "inline")

export const statedGuessExhibit = defineExhibit({
  id: "stated-guess",
  title: "StatedGuess",
  group: "Session",
  kind: "component",
  summary:
    "Host-free logic shared across web, MCP inline, iOS, and terminal. States the tutor's reading and lets the learner correct it in place.",
  code: [
    'const StatedGuessLogic = Component.define({ name: "StatedGuess", ... }).logic({ init, update })',
    "export const StatedGuess = Html.component(StatedGuessLogic).make({ view })"
  ],
  variants: [
    {
      key: "density",
      label: "Density",
      defaultValue: "block",
      options: [
        { value: "block", label: "Block (under a node)" },
        { value: "inline", label: "Inline (in a sentence)" }
      ]
    },
    {
      key: "reading",
      label: "Reading",
      defaultValue: "half",
      options: [
        { value: "half", label: "Half knowing" },
        { value: "knowing", label: "Knowing" },
        { value: "not", label: "Not knowing" }
      ]
    }
  ],
  states: [
    { id: "stated", label: "Stated", description: "Tutor states its reading with Change and Why." },
    { id: "choosing", label: "Choosing", description: "Readings open in place so the learner can pick." },
    { id: "why", label: "Why", description: "Shows the learner's own words behind the reading." },
    { id: "changed", label: "Changed", description: "Corrected reading shown with Undo." },
    { id: "error", label: "Failed save", description: "Reverts optimistically and shows the error inline." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const density = toDensity(variantValue(ctx.variants, "density", "block"))
    const reading = variantValue(ctx.variants, "reading", "half")
    const props: StatedGuessProps = { guess: sampleGuess, density }
    const model = modelForState(ctx.state, reading)
    const activeReading = sampleGuess.readings.find((r) => r.id === model.shown) ?? sampleGuess.readings[0]
    return Stack(h, { gap: 3 }).children(
      density === "block" && Node(h, { label: activeReading?.description ?? "", signal: { state: "own" } }),
      h.div
        .class("p-guess")
        .attr("data-density", density)
        .children(
          model.mode === "choosing"
            ? row(h.div, { gap: 2, wrap: true })
                .attr("role", "group")
                .attr("aria-label", props.guess.lead)
                .children(
                  choices(props, model).map((c) =>
                    Pressable(h, {
                      label: c.label,
                      size: "small",
                      emphasis: "plain",
                      pressed: c.current,
                      onPress: ctx.onSync({ state: "changed", variants: { ...ctx.variants, reading: c.id } })
                    }).key(c.id)
                  ),
                  Pressable(h, {
                    label: "Cancel",
                    size: "small",
                    emphasis: "bare",
                    onPress: ctx.onSync({ state: "stated" })
                  })
                )
            : Span(h, { role: "small", tone: "quiet" }).children(sentence(props, model)),
          model.mode === "stated" &&
            Pressable(h, {
              label: "Change",
              size: "small",
              emphasis: "bare",
              onPress: ctx.onSync({ state: "choosing" })
            }),
          model.mode === "stated" &&
            canUndo(model) &&
            Pressable(h, {
              label: "Undo",
              size: "small",
              emphasis: "bare",
              onPress: ctx.onSync({ state: "stated", variants: { ...ctx.variants, reading: "half" } })
            }),
          model.mode === "why"
            ? Row(h, { gap: 2, wrap: true }).children(
                Span(h, { role: "small", tone: "quiet" }).children(props.guess.why),
                Pressable(h, {
                  label: "Close",
                  size: "small",
                  emphasis: "bare",
                  onPress: ctx.onSync({ state: "stated" })
                })
              )
            : model.mode === "stated" &&
                Pressable(h, { label: "Why", size: "small", emphasis: "bare", onPress: ctx.onSync({ state: "why" }) }),
          model.error !== null && Span(h, { role: "small" }).attr("role", "alert").children(model.error)
        )
    )
  },
  renderMatrix: (h) =>
    Stack(h, { gap: 5 }).children(
      Box(h, { pad: 4, surface: "surface", line: true, radius: 2 }).children(
        Stack(h, { gap: 3 }).children(
          Span(h, { role: "label" }).children("Live Effect UI component (Html.component over StatedGuessLogic)"),
          StatedGuessWeb(h, { key: "live-stated-guess", props: { guess: sampleGuess, density: "block" } })
        )
      ),
      (["stated", "choosing", "why", "changed", "error"] as const).map((stateId) => {
        const props: StatedGuessProps = { guess: sampleGuess, density: "inline" }
        const model = modelForState(stateId, "half")
        return Box(h, { pad: 4, surface: "surface", line: true, radius: 2 })
          .key(stateId)
          .children(
            Stack(h, { gap: 2 }).children(
              Span(h, { role: "label" }).children(stateId),
              Text(h, { role: "small", tone: "quiet" }).children(
                model.mode === "choosing"
                  ? choices(props, model)
                      .map((c) => (c.current ? `[${c.label}]` : c.label))
                      .join("   ")
                  : model.mode === "why"
                    ? props.guess.why
                    : (model.error ?? sentence(props, model))
              )
            )
          )
      })
    ),
  renderTerminal: (h, ctx) => {
    const density = toDensity(variantValue(ctx.variants, "density", "block"))
    const reading = variantValue(ctx.variants, "reading", "half")
    const props: StatedGuessProps = { guess: sampleGuess, density }
    const model = modelForState(ctx.state, reading)
    const opts = choices(props, model)
    return h.div.class("g-tui-body").children(
      density === "block" &&
        h.div.class("g-tui-line g-tui-own").children("own  Half knowing: the word on the tip of your tongue."),
      model.mode === "choosing"
        ? h.div.class("g-tui-select").children(
            opts.map((c, index) =>
              h.button
                .attr("type", "button")
                .key(c.id)
                .class(`g-tui-option ${c.current ? "g-tui-invert" : ""}`)
                .on("click", ctx.onSync({ state: "changed", variants: { ...ctx.variants, reading: c.id } }))
                .children(`${index + 1}  ${c.current ? `${c.label} (now)` : c.label}`)
            )
          )
        : h.div.class("g-tui-line").children(sentence(props, model)),
      model.mode === "why" && h.div.class("g-tui-line g-tui-muted").children(props.guess.why),
      model.error !== null && h.div.class("g-tui-line g-tui-conflict").children(model.error),
      h.div.class("g-tui-footer").children(
        model.mode === "stated"
          ? h.span.children(
              h.button
                .attr("type", "button")
                .class("g-tui-key")
                .on("click", ctx.onSync({ state: "choosing" }))
                .children("c change"),
              h.button
                .attr("type", "button")
                .class("g-tui-key")
                .on("click", ctx.onSync({ state: "why" }))
                .children("w why"),
              canUndo(model) &&
                h.button
                  .attr("type", "button")
                  .class("g-tui-key")
                  .on("click", ctx.onSync({ state: "stated", variants: { ...ctx.variants, reading: "half" } }))
                  .children("u undo")
            )
          : h.button
              .attr("type", "button")
              .class("g-tui-key")
              .on("click", ctx.onSync({ state: "stated" }))
              .children("esc back")
      )
    )
  },
  renderIos: (h, ctx) => {
    const density = toDensity(variantValue(ctx.variants, "density", "block"))
    const reading = variantValue(ctx.variants, "reading", "half")
    const props: StatedGuessProps = { guess: sampleGuess, density }
    const model = modelForState(ctx.state, reading)
    const pill = (label: string, onClick: ReturnType<typeof ctx.onSync>, pressed = false) =>
      h.button
        .attr("type", "button")
        .class(`g-ios-pill ${pressed ? "g-ios-pill-pressed" : ""}`)
        .on("click", onClick)
        .children(label)
    return Stack(h, { gap: 3 })
      .class("g-ios-content")
      .children(
        density === "block" &&
          Node(h, { label: "Half knowing: the word on the tip of your tongue.", signal: { state: "own" } }),
        model.mode === "choosing"
          ? Row(h, { gap: 2, wrap: true }).children(
              choices(props, model).map((c) =>
                pill(
                  c.label,
                  ctx.onSync({ state: "changed", variants: { ...ctx.variants, reading: c.id } }),
                  c.current
                ).key(c.id)
              ),
              pill("Cancel", ctx.onSync({ state: "stated" }))
            )
          : Text(h, { role: "body" }).children(sentence(props, model)),
        model.mode === "stated" &&
          Row(h, { gap: 2, wrap: true }).children(
            pill("Change", ctx.onSync({ state: "choosing" })),
            pill("Why", ctx.onSync({ state: "why" })),
            canUndo(model) &&
              pill("Undo", ctx.onSync({ state: "stated", variants: { ...ctx.variants, reading: "half" } }))
          ),
        model.mode === "why" &&
          Stack(h, { gap: 2 }).children(
            Text(h, { role: "small", tone: "quiet" }).children(props.guess.why),
            Row(h, { gap: 2 }).children(pill("Close", ctx.onSync({ state: "stated" })))
          ),
        model.error !== null && Text(h, { role: "small" }).attr("role", "alert").children(model.error)
      )
  }
})
