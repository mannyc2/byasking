import * as Ios from "@tutor/design-system/native"
import type { Emphasis, PressableOptions } from "@tutor/design-system/options"
import { Box, Pressable, Row, Span, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const emphases: ReadonlyArray<Emphasis> = ["primary", "plain", "bare", "danger"]

const toEmphasis = (v: string): Emphasis =>
  v === "primary" || v === "plain" || v === "bare" || v === "danger" ? v : "primary"

const labelForEmphasis: Record<Emphasis, string> = {
  primary: "Start review",
  plain: "Open course",
  bare: "Skip for now",
  danger: "Delete account"
}

/** The button every surface shows for a state and its variants. */
const button = <M>(ctx: RenderContext<M>): PressableOptions<M> & { readonly emphasis: Emphasis } => {
  const emphasis = toEmphasis(variantValue(ctx.variants, "emphasis", "primary"))
  const content = variantValue(ctx.variants, "content", "label")
  const pressed = ctx.state === "pressed"
  return {
    label: labelForEmphasis[emphasis],
    emphasis,
    size: variantValue(ctx.variants, "size", "regular") === "small" ? "small" : "regular",
    pressed,
    disabled: ctx.state === "disabled",
    onPress: ctx.onSync({ state: pressed ? "idle" : "pressed" }),
    ...(content === "label" ? {} : { icon: "play", iconOnly: content === "icon" })
  }
}

/** Beside a main button, and not beside another plain one. It puts the exhibit back the way it opened. */
const cancel = <M>(ctx: RenderContext<M>): PressableOptions<M> | undefined => {
  const { emphasis, size } = button(ctx)
  if (emphasis === "plain") return undefined
  return { label: "Cancel", emphasis: "plain", size: size ?? "regular", onPress: ctx.onSync({ state: "idle" }) }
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
    'Pressable(h, { label: "Delete account", emphasis: "danger", onPress: Msg.Confirmed() })',
    'Pressable(h, { label: "Close", icon: "close", iconOnly: true, emphasis: "bare", onPress: Msg.Closed() })'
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
    },
    {
      key: "content",
      label: "Shows",
      defaultValue: "label",
      options: [
        { value: "label", label: "Its label" },
        { value: "both", label: "Icon and label" },
        { value: "icon", label: "Icon alone" }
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
    const shown = button(ctx)
    const beside = cancel(ctx)
    return Stack(h, { gap: 4, align: "start" }).children(
      Row(h, { gap: 3, wrap: true }).children(Pressable(h, shown), beside !== undefined && Pressable(h, beside)),
      Text(h, { role: "small", tone: "muted" }).children(
        shown.emphasis === "danger"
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
                emphases.map((emphasis) =>
                  Pressable(h, { label: labelForEmphasis[emphasis], icon: "play", emphasis, size }).key(emphasis)
                )
              ),
              Row(h, { gap: 3, wrap: true }).children(
                emphases.map((emphasis) =>
                  Pressable(h, {
                    label: labelForEmphasis[emphasis],
                    icon: "play",
                    iconOnly: true,
                    emphasis,
                    size
                  }).key(emphasis)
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
    const shown = button(ctx)
    const beside = cancel(ctx)
    return Ios.Stack(h, { gap: 4, align: shown.iconOnly === true ? "start" : "stretch" }).children(
      Ios.Pressable(h, shown),
      beside !== undefined && Ios.Pressable(h, beside)
    )
  }
})
