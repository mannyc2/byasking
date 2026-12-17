/**
 * Transitions: two scenes and the way between them, seekable at any time. Marks pair by id, then by part, data key
 * (a text by its words) and data row, in the order `match` gives (and by nearness when it asks), with given splits
 * and merges first; each pair tweens along the curve (a spring's curve when `spring` is given), entering marks fade in
 * (staggered when asked) and leaving ones fade out, and the canvas moves from the one size to the other. Shapes morph
 * with every corner kept, windings matched and missing contours grown from a point; transforms and the camera move
 * in polar form; colours written out blend in premultiplied OKLab (OKLCH when asked), a palette token or a dash
 * change cross-fades two copies. At and after its end a transition is `to` itself.
 *
 * `reduced` is the form for `prefers-reduced-motion`: what stays put stays, and everything else cross-fades over a
 * short fade. Motion, drag and board all take these options.
 *
 * @since 1.0.0
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Duration from "effect/Duration";
import { dual } from "effect/Function";
import * as Inspectable from "effect/Inspectable";
import { pipeArguments } from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import * as Curve from "./Curve.js";
import { nonNeg } from "./internal/morph/curve.js";
import { between as betweenScenes, DURATION, FADE, softly } from "./internal/morph/tween.js";
/** A transition's brand: an own string key every transition carries. `isTransition` checks it. */
export const TypeId = "~effect-diagram/morph/Transition";
/** Whether a value is a transition. Total: any value may be asked. */
export const isTransition = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
const sceneOf = (s) => (Visual.isPreparedVisual(s) ? s.scene : s);
/** Whether a transition was built here, with its options. */
const isBuilt = (t) => Predicate.hasProperty(t, "options") && Predicate.isObject(t.options);
const json = (t) => ({ _id: "Transition", durationMs: t.durationMs });
const Proto = {
    pipe() {
        // oxlint-disable-next-line prefer-rest-params -- Effect's pipeArguments reads the arguments object
        return pipeArguments(this, arguments);
    },
    toJSON() {
        return json(this);
    },
    toString() {
        return Inspectable.toStringUnknown(json(this));
    },
    [Inspectable.NodeInspectSymbol]() {
        return json(this);
    }
};
const make = (from, to, durationMs, sample, options) => Object.assign(Object.create(Proto), {
    [TypeId]: TypeId,
    from,
    to,
    durationMs,
    duration: Duration.millis(durationMs),
    at: (time) => sample(Units.millisUnsafe(time, "offset")),
    sample,
    options
});
/** A time an option gave, as ms at least 0, or `fallback`. */
const msOf = (input, fallback) => input === undefined ? fallback : nonNeg(Units.millisUnsafe(input), fallback);
/** Options read once: length, curve and stagger in ms. */
const planOf = (o) => {
    const durationMs = msOf(o.duration, DURATION);
    const curve = o.spring !== undefined
        ? Curve.spring(o.spring)
        : o.curve === undefined
            ? Curve.easeInOut
            : Curve.isCurve(o.curve)
                ? o.curve
                : Curve.fromSpec(o.curve);
    return {
        ...o,
        durationMs,
        ease: (x) => curve.sample(x, durationMs),
        staggerMs: msOf(o.stagger, 0)
    };
};
/** A transition between two scenes or prepared visuals. */
export const between = (from, to, options) => {
    const o = options ?? {};
    const a = sceneOf(from);
    const b = sceneOf(to);
    const built = betweenScenes(a, b, planOf(o));
    return make(a, b, built.durationMs, built.sample, o);
};
/**
 * A transition's form for `prefers-reduced-motion`: marks that stay where they stood and draw alike stay, everything
 * else cross-fades evenly over `fade` (150 ms unless given, the whole transition when it is shorter), keeping how its
 * marks pair. Its length is the transition's. Subject first, or piped.
 */
export const reduced = /*#__PURE__*/ dual((args) => isTransition(args[0]), (self, options) => {
    const prev = isBuilt(self) ? self.options : {};
    const kept = {
        ...(prev.match !== undefined && { match: prev.match }),
        ...(prev.splits !== undefined && { splits: prev.splits }),
        duration: self.durationMs
    };
    const soft = softly(self.from, self.to, planOf(kept), msOf(options?.fade, FADE));
    return make(self.from, self.to, soft.durationMs, soft.sample, kept);
});
