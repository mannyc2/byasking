/** Opens the app on the whole terminal, until the learner quits. */
import type * as OT from "@opentui/core"
import { colorDepth, type Palette, paletteOf } from "@tutor/design-system/tui"
import { DateTime, Effect, Queue, Stream } from "effect"
import { Renderer, RouterStack } from "effect/ui"
import { App } from "./App.ts"
import { appLayer } from "./layers.ts"
import type { Look } from "@tutor/client/look"
import { CurrentLook, type Theme, themeOf } from "./look.ts"
import { env } from "./node.ts"
import { TuiRoute } from "./routes.ts"
import { openTerminal, terminalContext } from "./terminal/run.ts"

type Background = OT.ThemeMode

/** How long a terminal gets to say whether its background is light or dark. Many never do. */
const ANSWER_MS = 200

/** The terminal's own background as it changes, such as when the computer goes dark at night. */
const backgrounds = (renderer: OT.CliRenderer, first: Background) =>
  Stream.callback<Background>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const heard = (mode: Background) => Queue.offerUnsafe(queue, mode)
        heard(first)
        renderer.on("theme_mode", heard)
        return heard
      }),
      (heard) => Effect.sync(() => renderer.off("theme_mode", heard))
    )
  )

const paletteFor = (look: Look, background: Background): Palette =>
  paletteOf(themeOf(look.theme, background), colorDepth(env))

const running = Effect.gen(function* () {
  const renderer = yield* openTerminal
  const { changes, get } = yield* CurrentLook
  // Light unless the terminal says otherwise (decision 4).
  const background = (yield* Effect.promise(() => renderer.waitForThemeMode(ANSWER_MS))) ?? "light"
  const { context, repaint } = yield* terminalContext(renderer, paletteFor(yield* get, background))
  yield* Stream.zipLatest(changes, backgrounds(renderer, background)).pipe(
    Stream.runForEach(([look, mode]) => Effect.sync(() => repaint(paletteFor(look, mode)))),
    Effect.forkScoped
  )
  const { stack } = yield* RouterStack.props(TuiRoute)
  const now = yield* DateTime.nowInCurrentZone
  yield* Renderer.mount(App, { stack, now, columns: renderer.terminalWidth }, renderer.root).pipe(
    Effect.provideContext(context)
  )
  yield* Effect.promise(() => renderer.closed)
})

/** Runs the app from `url`, in `theme` if one was asked for. The terminal is as it was once this ends, however it ends. */
export const launch = (url: string, theme?: Theme) =>
  // @effect-diagnostics-next-line strictEffectProvide:off -- where the app starts
  Effect.scoped(running).pipe(Effect.provide(appLayer(url, theme)))
