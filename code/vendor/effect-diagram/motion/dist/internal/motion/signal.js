/**
 * A signal's core: a value for every time, its length in ms, and how it reads before its start and after its end
 * (`Extrapolate`). Times come in as `Duration.Input` once, at the edge (`msOf`), and are plain ms inside; frame
 * times come from a rate's integers each time (`frameTime`), never by adding up frame lengths.
 */
import * as Units from "@effect-diagram/scene/Units";
import * as Duration from "effect/Duration";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { protoOf } from "./step.js";
export const TypeId = "~effect-diagram/motion/Signal";
/** A signal that can't be read: a `computed` read again at a time it is being read at, or a time or rate that isn't. */
export class SignalError extends /*#__PURE__*/ Schema.TaggedError()("SignalError", {
    reason: /*#__PURE__*/ Schema.Literals(["Cycle", "InvalidDuration", "InvalidFps"]),
    detail: /*#__PURE__*/ Schema.optionalKey(Schema.String)
}) {
}
/** A time in ms from a `Duration.Input`, checked for its kind, or a `SignalError("InvalidDuration")` thrown. */
export const msOf = (input, kind = "clip") => Result.getOrThrowWith(Units.millis(input, kind), (e) => new SignalError({ reason: "InvalidDuration", detail: e.message }));
/** A rate as its integers, checked: a `SignalError("InvalidFps")` thrown for one that isn't a positive rate. */
export const rateOf = (fps) => {
    if (Option.isSome(Units.fpsRatio(fps)))
        return fps;
    const [num, den] = Predicate.isNumber(fps) ? [fps, 1] : fps;
    throw new SignalError({ reason: "InvalidFps", detail: `${num}/${den}` });
};
/** `Units.frameTime` at a rate checked first (`rateOf`). */
export const frameTime = (i, fps) => Units.frameTime(i, rateOf(fps));
/** `Units.frameCount` at a rate checked first (`rateOf`). */
export const frameCount = (durationMs, fps) => Units.frameCount(durationMs, rateOf(fps));
const wrapped = (ms, d) => (d > 0 ? ms - Math.floor(ms / d) * d : 0);
const outside = (self, mode, ms, edge) => {
    switch (mode) {
        case "through":
            return self.raw(ms);
        case "clamp":
            return self.raw(edge);
        case "extend":
            return self.extended(ms);
        case "wrap":
            return self.raw(wrapped(ms, self.durationMs));
        case "identity": {
            const held = self.raw(edge);
            // oxlint-disable-next-line typescript/consistent-type-assertions -- the edge is a number, so A is number
            return (Predicate.isNumber(held) ? ms : held);
        }
    }
};
const json = (self) => ({
    _id: "Signal",
    durationMs: self.durationMs,
    left: self.left,
    right: self.right
});
const Proto = /*#__PURE__*/ protoOf(json, { [TypeId]: TypeId });
/**
 * A signal of `durationMs` reading `raw` inside its range, `left` before it and `right` after it; `extended` past it
 * when carried on (`raw` itself unless given).
 */
export const make = (durationMs, raw, left = "clamp", right = "clamp", extended = raw) => {
    const d = Number.isNaN(durationMs) ? 0 : Math.max(0, durationMs);
    const self = Object.assign(Object.create(Proto), {
        durationMs: d,
        duration: Number.isFinite(d) ? Duration.millis(d) : Duration.infinity,
        raw,
        extended,
        left,
        right,
        sample: (ms) => Number.isNaN(ms) ? raw(0) : ms < 0 ? outside(self, left, ms, 0) : ms > d ? outside(self, right, ms, d) : raw(ms),
        at: (time) => self.sample(msOf(time, "offset"))
    });
    return self;
};
/** Whether a value is a signal. Total: any value may be asked. */
export const isSignal = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
const isImpl = (self) => Predicate.hasProperty(self, "raw") && Predicate.isFunction(self.raw);
/** A signal's own reading and extrapolation: a signal not made here reads through its `sample`. */
export const implOf = (self) => isImpl(self) ? self : make(self.durationMs, self.sample, "through", "through");
/** A signal read past its range as carried on (`extend`): its formula, a combinator's through its sources'. */
export const extendedOf = (self) => implOf(self).extended;
