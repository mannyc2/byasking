import * as Ios from "@tutor/design-system/native"
import type { Emphasis } from "@tutor/design-system/options"
import { AskBar, Box, Pressable, Row, Span, Stack, Text, TextField } from "@tutor/design-system/web"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

const emphases: ReadonlyArray<Emphasis> = ["primary", "plain", "bare", "danger"]

const toEmphasis = (v: string): Emphasis =>
  v === "primary" || v === "plain" || v === "bare" || v === "danger" ? v : "primary"

const labelForEmphasis: Record<Emphasis, string> = {
  primary: "Start review",
  plain: "Open course",
  bare: "Skip for now",
  danger: "Delete account"
}

export const pressableExhibit = defineExhibit({
  id: "pressable",
  title: "Pressable",
  group: "Primitives",
  kind: "primitive",
  summary:
    "One ink primary per view, outlined plain beside it, bare in toolbars, and danger only on irreversible confirms.",
  code: [
    'Pressable(h, { label: "Start review", emphasis: "primary", onPress: Msg.Started() })',
    'Pressable(h, { label: "Delete account", emphasis: "danger", onPress: Msg.Confirmed() })'
  ],
  variants: [
    {
      key: "emphasis",
      label: "Emphasis",
      defaultValue: "primary",
      options: [
        { value: "primary", label: "Primary" },
        { value: "plain", label: "Plain" },
        { value: "bare", label: "Bare" },
        { value: "danger", label: "Danger" }
      ]
    },
    {
      key: "size",
      label: "Size",
      defaultValue: "regular",
      options: [
        { value: "regular", label: "Regular (44px)" },
        { value: "small", label: "Small (36px)" }
      ]
    }
  ],
  states: [
    { id: "idle", label: "Idle", description: "Default resting button state." },
    { id: "pressed", label: "Pressed", description: "Selected toggle state with 2 px ink ring." },
    { id: "disabled", label: "Disabled", description: "Focusable when disabled at 45 percent opacity." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const emphasis = toEmphasis(variantValue(ctx.variants, "emphasis", "primary"))
    const size = variantValue(ctx.variants, "size", "regular") === "small" ? "small" : "regular"
    const pressed = ctx.state === "pressed"
    const disabled = ctx.state === "disabled"
    return Stack(h, { gap: 4, align: "start" }).children(
      Row(h, { gap: 3, wrap: true }).children(
        Pressable(h, {
          label: labelForEmphasis[emphasis],
          emphasis,
          size,
          pressed,
          disabled,
          onPress: ctx.onSync({ state: pressed ? "idle" : "pressed" })
        }),
        emphasis !== "plain" &&
          Pressable(h, {
            label: "Cancel",
            emphasis: "plain",
            size,
            onPress: ctx.onSync({ variants: { ...ctx.variants, emphasis: "plain" } })
          })
      ),
      Text(h, { role: "small", tone: "muted" }).children(
        emphasis === "danger"
          ? "Danger replaces primary only on the confirm button of an irreversible action."
          : "Press the button to toggle its pressed ring across surfaces."
      )
    )
  },
  renderMatrix: (h, ctx) =>
    Stack(h, { gap: 4 }).children(
      (["regular", "small"] as const).map((size) =>
        Box(h, { pad: 4, surface: "surface", line: true, radius: 2 })
          .key(size)
          .children(
            Stack(h, { gap: 3 }).children(
              Span(h, { role: "label" }).children(
                size === "regular" ? "Regular (44 px target)" : "Small (36 px target)"
              ),
              Row(h, { gap: 3, wrap: true }).children(
                emphases.map((emphasis) =>
                  Pressable(h, {
                    label: labelForEmphasis[emphasis],
                    emphasis,
                    size,
                    onPress: ctx.onSync({ variants: { ...ctx.variants, emphasis, size } })
                  }).key(`${size}-${emphasis}`)
                )
              ),
              Row(h, { gap: 3, wrap: true }).children(
                Pressable(h, { label: "Pressed", emphasis: "plain", size, pressed: true }),
                Pressable(h, { label: "Disabled", emphasis: "plain", size, disabled: true })
              )
            )
          )
      )
    ),
  renderTerminal: (h, ctx) => {
    const emphasis = toEmphasis(variantValue(ctx.variants, "emphasis", "primary"))
    const pressed = ctx.state === "pressed"
    const disabled = ctx.state === "disabled"
    const label = labelForEmphasis[emphasis]
    return h.div.class("g-tui-body").children(
      h.div.class("g-tui-line g-tui-muted").children("Focus uses brackets. Enter activates."),
      h.button
        .attr("type", "button")
        .class(
          `g-tui-btn ${emphasis === "danger" ? "g-tui-conflict" : emphasis === "primary" ? "g-tui-invert" : ""} ${disabled ? "g-tui-muted" : ""}`
        )
        .on("click", ctx.onSync({ state: pressed ? "idle" : "pressed" }))
        .children(pressed ? `[✓ ${label}]` : `[ ${label} ]`),
      h.div.class("g-tui-footer").children("enter press   tab next   esc cancel")
    )
  },
  renderNative: (h, ctx) => {
    const emphasis = toEmphasis(variantValue(ctx.variants, "emphasis", "primary"))
    const size = variantValue(ctx.variants, "size", "regular") === "small" ? "small" : "regular"
    const pressed = ctx.state === "pressed"
    return Ios.Stack(h, { gap: 4 }).children(
      Ios.Pressable(h, {
        label: labelForEmphasis[emphasis],
        emphasis,
        size,
        pressed,
        disabled: ctx.state === "disabled",
        onPress: ctx.onSync({ state: pressed ? "idle" : "pressed" })
      }),
      Ios.Pressable(h, { label: "Cancel", size, onPress: ctx.onSync({ state: "idle" }) })
    )
  }
})

const draftByState: Record<string, string> = {
  empty: "",
  typing: "He would defend the third premise because recognition needs a mark.",
  submitted: ""
}

export const textFieldExhibit = defineExhibit({
  id: "text-field",
  title: "TextField and AskBar",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Labelled inputs on the kit Field, and an AskBar whose Send button turns primary only once the learner types.",
  code: [
    'TextField(h, { key: "reason", label: "Your reason", value, onUpdate })',
    'AskBar(h, { label: "Your answer", value, placeholder, onUpdate, onSubmit })'
  ],
  variants: [
    {
      key: "hideLabel",
      label: "Field label",
      defaultValue: "visible",
      options: [
        { value: "visible", label: "Visible label" },
        { value: "hidden", label: "Screen reader only" }
      ]
    }
  ],
  states: [
    { id: "empty", label: "Empty", description: "Waiting for input; Send remains plain." },
    { id: "typing", label: "Typing", description: "Draft entered; Send turns ink primary." },
    { id: "submitted", label: "Sent", description: "Answer joined the stage as an own node." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const draft = draftByState[ctx.state] ?? ""
    const hideLabel = variantValue(ctx.variants, "hideLabel", "visible") === "hidden"
    return Stack(h, { gap: 5 }).children(
      TextField(h, {
        key: `field:${ctx.instance}`,
        label: "Your reason",
        value: draft,
        placeholder: "Explain which premise fails",
        hideLabel,
        onUpdate: (value) => ctx.onSync({ state: value.trim() === "" ? "empty" : "typing" })
      }),
      AskBar(h, {
        label: "Your answer",
        value: draft,
        placeholder: "Press a premise, or type your answer",
        onUpdate: (value) => ctx.onSync({ state: value.trim() === "" ? "empty" : "typing" }),
        onSubmit: ctx.onSync({ state: "submitted" })
      }),
      ctx.state === "submitted" &&
        Box(h, { pad: 3, surface: "surface", radius: 2 })
          .attr("data-state", "own")
          .class("p-node")
          .children("He would defend the third premise because recognition needs a mark.")
    )
  },
  renderTerminal: (h, ctx) => {
    const draft = draftByState[ctx.state] ?? ""
    return h.div
      .class("g-tui-body")
      .children(
        ctx.state === "submitted" &&
          h.div
            .class("g-tui-line g-tui-own")
            .children("own  He would defend the third premise because recognition needs a mark."),
        h.div.class("g-tui-line g-tui-muted").children("Your answer"),
        h.div
          .class("g-tui-prompt")
          .children(
            h.span.class("g-tui-bold").children("> "),
            h.span.children(draft === "" ? "Press a premise, or type your answer" : draft),
            h.span.class("g-tui-cursor").children(" ")
          ),
        h.div
          .class("g-tui-footer")
          .children(draft === "" ? "type to answer   :harder   esc back" : "enter send   esc clear")
      )
  },
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 4 }).children(
      Ios.TextField(h, {
        key: `field:${ctx.instance}`,
        label: "Your reason",
        value: draftByState[ctx.state] ?? "",
        placeholder: "Explain which premise fails",
        hideLabel: variantValue(ctx.variants, "hideLabel", "visible") === "hidden",
        onUpdate: (value) => ctx.onSync({ state: value.trim() === "" ? "empty" : "typing" })
      }),
      ctx.state === "submitted" &&
        Ios.Node(h, {
          label: "He would defend the third premise because recognition needs a mark.",
          signal: { state: "own" }
        })
    )
})
