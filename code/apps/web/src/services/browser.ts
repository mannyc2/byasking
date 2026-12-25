import { Effect, Result, Schema, Stream } from "effect"
import { Command, Component } from "effect/ui"

/** Where the components' own styles switch to a phone's layout. */
export const PHONE_WIDTH = "(max-width: 640px)"

/** A window with room for the nav down the side, and not for a second column of links beside it. */
const TIGHT_WIDTH = "(max-width: 1023px)"

/**
 * Whether the window fits `width`: `now`, so a page's first paint is already in its layout, and `changes`, which
 * starts with the same answer. False and nothing where there's no window.
 */
const windowFits = (width: string) => {
  const query = () => (typeof globalThis.matchMedia === "function" ? globalThis.matchMedia(width) : undefined)
  return {
    now: () => query()?.matches ?? false,
    changes: Stream.suspend(() => {
      const list = query()
      if (list === undefined) return Stream.empty
      return Stream.concat(
        Stream.succeed(list.matches),
        Stream.map(Stream.fromEventListener<MediaQueryListEvent>(list, "change"), (event) => event.matches)
      )
    })
  }
}

/** Whether the window is a phone's width. */
export const narrowWindow = windowFits(PHONE_WIDTH)

/** Whether a page has to put its own nav above it: a phone, or a tablet held upright. */
export const tightWindow = windowFits(TIGHT_WIDTH)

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
  Effect.as(
    Effect.sync(() => Result.try(() => globalThis.location.assign(to))),
    Component.noop
  )
)
