import { DEFAULT_LOOK, Look } from "@tutor/client/look"
import { Effect, Option, Result, Schema } from "effect"
import { Command, Component } from "effect/ui"

/** Where the look is kept, so the next visit opens in it. */
export const LOOK_KEY = "tutor:appearance"

export type LookStorage = Pick<Storage, "getItem" | "setItem">

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Look))

/** The look this browser keeps. The default when it keeps none, or when the browser blocks storage. */
export const savedLook = (storage: () => LookStorage): Look =>
  Result.try(() => storage().getItem(LOOK_KEY)).pipe(
    Result.getOrElse(() => null),
    (raw) => (raw === null ? DEFAULT_LOOK : Option.getOrElse(decode(raw), () => DEFAULT_LOOK))
  )

/** Puts the look on `<html>`: tutor.css reads `data-theme`, and app.css `data-motion`. */
export const showLook = (root: Pick<Element, "setAttribute" | "removeAttribute">, look: Look) => {
  root.setAttribute("data-theme", look.theme)
  if (look.motion === "device") root.removeAttribute("data-motion")
  else root.setAttribute("data-motion", look.motion)
}

/** Shows the look at once and keeps it for the next visit. Where there's no page, or no storage, it does what it can. */
export const KeepLook = Command.make("KeepLook", { args: Look.fields }, (look) =>
  Effect.sync(() => {
    if (typeof globalThis.document === "object") showLook(globalThis.document.documentElement, look)
    Result.try(() => globalThis.localStorage.setItem(LOOK_KEY, JSON.stringify(look)))
    return Component.noop
  })
)
