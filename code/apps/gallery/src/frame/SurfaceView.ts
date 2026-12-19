import { Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { Exhibit, RenderContext } from "../core/exhibit.ts"
import { NativeView } from "./NativeView.ts"

/** An exhibit as one surface shows it, inside what that surface draws around it. */
export const SurfaceView = <M>(h: Html.H<M>, exhibit: Exhibit, ctx: RenderContext<M>) => {
  switch (ctx.surface) {
    case "terminal":
      return h.div
        .class("g-tui")
        .children(
          h.div.class("g-tui-title").attr("aria-hidden", "true").children("tutor"),
          exhibit.renderTerminal?.(h, ctx) ?? NotDrawn(h, "terminal")
        )
    case "ios":
      return h.div
        .class("g-ios")
        .children(
          h.div.class("g-ios-status").attr("aria-hidden", "true").children("9:41"),
          h.div.class("g-ios-screen").children(IosScreen(h, exhibit, ctx)),
          h.div.class("g-ios-home").attr("aria-hidden", "true")
        )
    case "mcp-inline":
      return h.div.class("g-mcp").children(exhibit.renderWeb(h, ctx))
    case "web-desktop":
    case "web-phone":
      return h.div.class("g-web").children(exhibit.renderWeb(h, ctx))
  }
}

const IosScreen = <M>(h: Html.H<M>, exhibit: Exhibit, ctx: RenderContext<M>) => {
  const native = exhibit.renderNative
  if (native !== undefined) return NativeView(h, (nativeH) => native(nativeH, ctx))
  return exhibit.renderIos?.(h, ctx) ?? NotDrawn(h, "iOS")
}

const NotDrawn = <M>(h: Html.H<M>, surface: string) =>
  Text(h, { role: "small", tone: "muted" }).children(`This exhibit has no ${surface} version yet.`)

/** Every state, then every option of every variant, for an exhibit that doesn't lay out its own sheet. */
export const VariantSheet = <M>(h: Html.H<M>, exhibit: Exhibit, ctx: RenderContext<M>) => {
  const example = (key: string, label: string, shown: Partial<RenderContext<M>>) =>
    Stack(h, { gap: 3 })
      .class("g-case")
      .key(key)
      .children(
        Text(h, { role: "label", tone: "muted" }).children(label),
        h.div.children(exhibit.renderWeb(h, { ...ctx, ...shown, instance: key }))
      )
  return Stack(h, { gap: 8 }).children(
    exhibit.states.map((state) => example(`state:${state.id}`, state.label, { state: state.id })),
    exhibit.variants.flatMap((axis) =>
      axis.options
        .filter((option) => option.value !== axis.defaultValue)
        .map((option) =>
          example(`${axis.key}:${option.value}`, `${axis.label}: ${option.label}`, {
            variants: { ...ctx.variants, [axis.key]: option.value }
          })
        )
    )
  )
}
