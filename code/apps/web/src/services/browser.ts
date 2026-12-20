import { Effect, Schema, Stream } from "effect"
import { Command, Component } from "effect/ui"

/** Where the components' own styles switch to a phone's layout. */
export const PHONE_WIDTH = "(max-width: 640px)"

/** Whether the window is a phone's width now, and each time that changes. Nothing where there's no window. */
export const narrowWindow: Stream.Stream<boolean> = Stream.suspend(() => {
  if (typeof globalThis.matchMedia !== "function") return Stream.empty
  const query = globalThis.matchMedia(PHONE_WIDTH)
  return Stream.concat(
    Stream.succeed(query.matches),
    Stream.map(Stream.fromEventListener<MediaQueryListEvent>(query, "change"), (event) => event.matches)
  )
})

/** Whether the browser says it's online, now and on each change. Nothing where there's no window. */
export const online: Stream.Stream<boolean> = Stream.suspend(() => {
  if (typeof globalThis.addEventListener !== "function") return Stream.empty
  // A test's stand-in navigator may not say, and then the app takes it as online.
  const navigator: unknown = Reflect.get(globalThis, "navigator")
  const now: unknown = typeof navigator === "object" && navigator !== null ? Reflect.get(navigator, "onLine") : true
  return Stream.concat(
    Stream.succeed(now !== false),
    Stream.merge(
      Stream.as(Stream.fromEventListener(globalThis, "online"), true),
      Stream.as(Stream.fromEventListener(globalThis, "offline"), false)
    )
  )
})

/** Loads `to` in place of the app, as a link with `rel="external"` would: a page the API Worker serves. */
export const LeaveFor = Command.make("LeaveFor", { args: { to: Schema.String } }, ({ to }) =>
  Effect.as(Effect.ignore(Effect.try(() => globalThis.location.assign(to))), Component.noop)
)
