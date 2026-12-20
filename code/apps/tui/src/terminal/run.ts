/** Opens the terminal and mounts a component on it, until the learner quits. */
import * as OT from "@opentui/core"
import { OpenTuiHost, OpenTuiSubscription } from "@effect/ui-opentui"
import { newestFirst, type Palette } from "@tutor/design-system/tui"
import { Context, Effect, Layer, type Scope } from "effect"
import { Renderer } from "effect/ui"
import { terminalHost } from "./host.ts"

/** The services a component needs to draw on `renderer`, with the app's colours, overlays and keys. */
export const terminalContext = Effect.fnUntraced(function* (renderer: OT.CliRenderer, palette: Palette) {
  const context = yield* Layer.build(OpenTuiHost.layerFromRenderer(renderer))
  const terminal = yield* Effect.acquireRelease(
    Effect.sync(() => terminalHost(renderer, Context.get(context, Renderer.Renderer).host, palette)),
    ({ stop }) => Effect.sync(stop)
  )
  const events = newestFirst(Context.get(context, OpenTuiSubscription.GlobalEvents))
  return {
    repaint: terminal.repaint,
    context: context.pipe(
      Context.add(Renderer.Renderer, { host: terminal.host }),
      Context.add(OpenTuiSubscription.GlobalEvents, events)
    )
  }
})

/** The whole screen, given back as it was when the scope closes. */
export const openTerminal: Effect.Effect<OT.CliRenderer, never, Scope.Scope> = Effect.acquireRelease(
  Effect.promise(() => OT.createCliRenderer({ exitOnCtrlC: true, useMouse: true, targetFps: 60 })),
  (renderer) =>
    Effect.sync(() => {
      if (!renderer.isDestroyed) renderer.destroy()
    }).pipe(Effect.andThen(Effect.promise(() => renderer.closed)))
)
