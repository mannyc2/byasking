/** The whole app on a host in memory: its own services and screens, over the server in `tutor.ts`. */
import { OpenTui, OpenTuiSubscription } from "@effect/ui-opentui"
import { OpenTuiPlay, TestOpenTuiEvents } from "@effect/ui-opentui/testing"
import { newestFirst } from "@tutor/design-system/tui"
import { Context, DateTime, type Duration, Effect, Layer, Ref } from "effect"
import { SecureRandom } from "effect/crypto"
import { TestClock } from "effect/testing"
import { RouterStack } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import { App } from "../../src/App.ts"
import { KeptFiles, Server } from "../../src/config.ts"
import { Exports } from "../../src/exportData.ts"
import { appLayer } from "../../src/layers.ts"
import { TuiRoute } from "../../src/routes.ts"
import type { FakeTutor } from "./tutor.ts"

export const ORIGIN = "https://tutor.test"
export const TOKEN = "stp_abcdefghijklmnopqrst"
export const signedIn = { "auth.json": JSON.stringify({ servers: { [ORIGIN]: { token: TOKEN } } }) }

/** What a computer gives the app, with nothing on it but what's passed. */
export const platform = (tutor: FakeTutor, files: Readonly<Record<string, string>> = signedIn) =>
  Layer.mergeAll(
    tutor.layer,
    SecureRandom.layerWebCrypto,
    DateTime.layerCurrentZoneNamed("Europe/Athens"),
    Server.layerAt(ORIGIN),
    KeptFiles.layerMemory(files),
    Layer.unwrap(Effect.map(Ref.make<ReadonlyMap<string, string>>(new Map()), Exports.layerMemory))
  )

/** Keys as the real terminal gives them out, the thing opened last first, and a record of what the host was asked. */
const terminal = Layer.effectContext(
  Effect.sync(() => {
    const events = TestOpenTuiEvents.make()
    const host = TestOpenTuiEvents.makeHostRecorder()
    return Context.make(TestOpenTuiEvents.TestOpenTuiEvents, events).pipe(
      Context.add(OpenTuiSubscription.GlobalEvents, newestFirst(events)),
      Context.add(TestOpenTuiEvents.TestOpenTuiHost, host),
      Context.add(OpenTui.Host, host)
    )
  })
)

/** The app's services, starting at `url`. Provide this, then run `open`. */
export const at = (url: string, tutor: FakeTutor, files?: Readonly<Record<string, string>>) =>
  appLayer(url).pipe(
    Layer.provide(platform(tutor, files)),
    Layer.provideMerge(Layer.mergeAll(TestHost.layer(), terminal, DateTime.layerCurrentZoneNamed("Europe/Athens")))
  )

export const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

/** Lets what the server sent be read. A body comes through real promises, which the test's clock doesn't move. */
const arrived = Effect.promise(() => new Promise<void>((done) => setImmediate(done))).pipe(Effect.repeat({ times: 4 }))

/** Moves the clock on, with everything asked for before and after it answered. */
export const pass = (time: Duration.Input) =>
  arrived.pipe(Effect.andThen(TestClock.adjust(time)), Effect.andThen(arrived), Effect.andThen(TestHost.settle))

/** The app on a morning in December, once its first screen has loaded. */
export const open = Effect.gen(function* () {
  yield* TestClock.setTime(DateTime.toEpochMillis(now))
  const { stack } = yield* RouterStack.props(TuiRoute)
  const play = yield* OpenTuiPlay.make(App, { stack, now, columns: 100 })
  yield* pass("1 second")
  return play
})

/** The screens from the first to the one on top, by name. */
export const path = (play: Effect.Success<typeof open>) =>
  (play.root.model()?.stack ?? []).map(({ route }) => route._tag)

export const named = (name: string) => Locator.attr("aria-label", name)
export const field = (name: string) => Locator.and(Locator.tag("input"), named(name))
