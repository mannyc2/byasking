/**
 * The transitions a timeline shows between its scenes, from `@effect-diagram/morph/Transition`: the default length
 * and fade, a transition and its reduced form, and a mark faded. The morph itself lives in `@effect-diagram/morph`.
 */
import * as Transitions from "@effect-diagram/morph/Transition";
import { clamp01, nonNeg } from "./curve.js";
import { ms } from "./step.js";
/** A transition's length (ms) when its options give none. */
export const DURATION = 200;
/** The cross-fade (ms) a reduced motion cuts with when its options give none. */
export const FADE = 150;
/** A transition's length in ms, as its options give it (`DURATION` unless they do). */
export const durationOf = (options) => options?.duration === undefined ? DURATION : nonNeg(ms(options.duration), DURATION);
/** A transition between two scenes. */
export const between = (from, to, options) => Transitions.between(from, to, options);
/** A transition's reduced form, at once: what stays put stays, everything else cross-fades over `fade` ms. */
export const softly = (from, to, options, fade) => Transitions.reduced(Transitions.between(from, to, options), { fade });
/** A transition's reduced form, keeping how its marks pair. */
export const reducedTransition = (m, o) => Transitions.reduced(m, o);
/** A mark at `f` of its opacity; `f` is held to 0 to 1, so a curve past its end never shows a mark more than drawn. */
export const faded = (m, f) => ({
    ...m,
    paint: { ...m.paint, opacity: (m.paint?.opacity ?? 1) * clamp01(f) }
});
