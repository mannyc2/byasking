/**
 * Signals: the only colour in the system. A signal is a link (which thing
 * in the scene this is, coded by hue so the tutor's words and the picture
 * match) and/or a state. Every primitive that can carry one reads the same
 * two attributes, so a phrase, a node, a timeline point and a code line
 * all mark "the first premise" the same way.
 *
 * Each signal has a form as well as a hue, so it survives colour blindness
 * and greyscale: links underline or outline, agreement rings, conflict
 * strikes, attention fills, the learner's own is dashed.
 */
import { Schema } from "effect"
import type { Html } from "effect/ui/html"
import { decorator } from "./layout.ts"

export const Link = Schema.Literals(["link1", "link2", "link3"])
export type Link = typeof Link.Type

export const State = Schema.Literals(["agree", "conflict", "attention", "own"])
export type State = typeof State.Type

export const Signal = Schema.Struct({ link: Schema.optional(Link), state: Schema.optional(State) })
export type Signal = typeof Signal.Type

/** What each signal means, for screen readers and the legend. */
export const signalMeaning: Record<Link | State, string> = {
  link1: "first linked idea",
  link2: "second linked idea",
  link3: "third linked idea",
  agree: "accepted",
  conflict: "given up",
  attention: "look here",
  own: "your choice"
}

/** Puts a signal on any element. A scene with any signal set dims the rest (see `Scene`). */
export const signal = decorator<Signal | undefined>((el, s) =>
  el.attr("data-link", s?.link).attr("data-state", s?.state)
)

/** True when anything in a scene carries a signal: the scene then dims what doesn't. */
export const hasSignal = (items: ReadonlyArray<{ readonly signal?: Signal | undefined }>): boolean =>
  items.some((i) => i.signal?.link !== undefined || i.signal?.state !== undefined)

/** Words for a screen reader: "accepted, first linked idea". */
export const describeSignal = (s: Signal | undefined): string | undefined => {
  const parts = [s?.state, s?.link].filter((p): p is Link | State => p !== undefined).map((p) => signalMeaning[p])
  return parts.length > 0 ? parts.join(", ") : undefined
}

/** A marked phrase inside running text. Pressable when given `onPress`, e.g. to open a citation. */
export const Mark = <M>(h: Html.H<M>, s: Signal, onPress?: M) =>
  onPress === undefined
    ? signal(h.mark.class("p-mark"), s).attr("aria-description", describeSignal(s))
    : signal(h.button.class("p-mark").attr("type", "button").on("click", onPress), s).attr(
        "aria-description",
        describeSignal(s)
      )
