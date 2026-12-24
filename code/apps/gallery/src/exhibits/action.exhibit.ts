import * as Ios from "@tutor/design-system/native"
import type { Emphasis, PressableOptions } from "@tutor/design-system/options"
import { Box, Pressable, Row, Span, Stack, Text } from "@tutor/design-system/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const emphases = ["primary", "soft", "plain", "bare", "danger"] as const

const labelForEmphasis: Record<Emphasis, string> = {
  primary: "Start review",
  soft: "Resume",
  plain: "Open course",
  bare: "Skip for now",
  danger: "Delete account"
}

/** The button every surface shows for a state and its variants. */
const button = (ctx: Ctx): PressableOptions<Sync> & { readonly emphasis: Emphasis } => {
  const emphasis = ctx.option("emphasis", emphases)
  const content = ctx.option("content", ["label", "both", "icon"])
  const pressed = ctx.state === "pressed"
  return {
    label: labelForEmphasis[emphasis],
    emphasis,
    size: ctx.option("size", ["regular", "small", "large"]),
    pressed,
    disabled: ctx.state === "disabled",
    onPress: ctx.to(pressed ? "idle" : "pressed"),
    ...(content === "label" ? {} : { icon: "play", iconOnly: content === "icon" })
  }
}

/** Beside a main button, and not beside another plain one. It puts the exhibit back the way it opened. */
const cancel = (ctx: Ctx): PressableOptions<Sync> | undefined => {
  const { emphasis, size } = button(ctx)
  if (emphasis === "plain") return undefined
  return { label: "Cancel", emphasis: "plain", size: size ?? "regular", onPress: ctx.to("idle") }
}

export const pressableExhibit = defineExhibit({
  id: "pressable",
  title: "Pressable",
  group: "Primitives",
  summary:
    "One filled primary per view, soft for the way into each row, outlined plain beside a primary, bare in toolbars, and danger only on irreversible confirms.",
  code: [
    'Pressable(h, { label: "Start review", emphasis: "primary", onPress: Msg.Started() })',
    'Pressable(h, { label: "Delete account", emphasis: "danger", onPress: Msg.Confirmed() })',
    'Pressable(h, { label: "Close", icon: "close", iconOnly: true, emphasis: "bare", onPress: Msg.Closed() })'
  ],
  variants: [
    axis("emphasis", "Emphasis", { primary: "Primary", soft: "Soft", plain: "Plain", bare: "Bare", danger: "Danger" }),
    axis("size", "Size", { regular: "Regular (44px)", small: "Small (36px)", large: "Large (52px)" }),
    axis("content", "Shows", { label: "Its label", both: "Icon and label", icon: "Icon alone" })
  ],
  states: {
    idle: ["Idle", "Default resting button state."],
    pressed: ["Pressed", "Selected toggle state with 2 px ink ring."],
    disabled: ["Disabled", "Focusable when disabled at 45 percent opacity."]
  },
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
    const { disabled, emphasis, label, pressed } = button(ctx)
    return h.div.class("g-tui-body").children(
      h.div.class("g-tui-line g-tui-muted").children("Focus uses brackets. Enter activates."),
      h.button
        .attr("type", "button")
        .class(
          `g-tui-btn ${emphasis === "danger" ? "g-tui-conflict" : emphasis === "primary" ? "g-tui-invert" : ""} ${disabled === true ? "g-tui-muted" : ""}`
        )
        .on("click", ctx.to(pressed === true ? "idle" : "pressed"))
        .children(pressed === true ? `[✓ ${label}]` : `[ ${label} ]`),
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
