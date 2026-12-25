import { Effect, Result } from "effect"

/** Where this browser notes whether someone was signed in when the server last said. It never says who. */
export const SIGNED_IN_KEY = "tutor:signed-in"

/** Whether someone was signed in here last time. False when the browser keeps no note, or blocks storage. */
export const signedInBefore = (): boolean =>
  Result.getOrElse(
    Result.try(() => globalThis.localStorage.getItem(SIGNED_IN_KEY) === "yes"),
    () => false
  )

/** Notes it for the next visit. Without storage, the next visit waits for the server to say. */
export const keepSignedIn = (signedIn: boolean) =>
  Effect.sync(() => {
    Result.try(() => globalThis.localStorage.setItem(SIGNED_IN_KEY, signedIn ? "yes" : "no"))
  })
