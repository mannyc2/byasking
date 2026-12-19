/**
 * Signals: the only colour in the system. A signal is a link (which thing
 * in the scene this is, coded by hue so the tutor's words and the picture
 * match) and/or a state. Every primitive that can carry one takes the same
 * Schema, so a phrase, a node, a timeline point and a code line all mark
 * "the first premise" the same way.
 *
 * Each signal has a form as well as a hue, so it survives colour blindness
 * and greyscale: links underline or outline, agreement rings, conflict
 * strikes, attention fills, the learner's own is dashed and never filled.
 */
import { Schema } from "effect"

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

/** The hue a signal is drawn in: its state's, or its link's when it has no state. */
export const signalHue = (s: Signal | undefined): Link | State | undefined => s?.state ?? s?.link

/** True when anything in a scene carries a signal. The scene then dims what doesn't. */
export const hasSignal = (items: ReadonlyArray<{ readonly signal?: Signal | undefined }>): boolean =>
  items.some((i) => signalHue(i.signal) !== undefined)

/** Words for a screen reader: "accepted, first linked idea". */
export const describeSignal = (s: Signal | undefined): string | undefined => {
  const parts = [s?.state, s?.link].filter((p): p is Link | State => p !== undefined).map((p) => signalMeaning[p])
  return parts.length > 0 ? parts.join(", ") : undefined
}
