/**
 * Where a clip goes on a timeline (GSAP's position grammar, as data): after the clip added before it ends, with it,
 * at the timeline's end, at a label, at a time, or a percent of a clip's length from the one before. Each offset is
 * a `Duration.Input` (a number is ms, negative overlaps), parsed once here; the position keeps ms.
 *
 * `after` sequencing is associative, negative offsets included: a group's end, for what follows it, is where its own
 * last clip ends, so `seq([a, seq([b, c])])` and `seq([seq([a, b]), c])` place `c` at the same time.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Units from "@effect-diagram/scene/Units";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
const offset = (input) => input === undefined ? 0 : Units.millisUnsafe(input, "offset");
/** `offset` after the clip added before it ends (GSAP `">"`): the default. */
export const after = (offset_) => ({ _tag: "AfterPrevious", offsetMs: offset(offset_) });
/** `offset` after the clip added before it starts (GSAP `"<"`). */
export const withPrev = (offset_) => ({ _tag: "WithPrevious", offsetMs: offset(offset_) });
/** `offset` after everything on the timeline so far ends (GSAP `"+=0"`). */
export const atEnd = (offset_) => ({ _tag: "AtEnd", offsetMs: offset(offset_) });
/** `offset` after a label; at the end, with a problem, when no label has the name. */
export const atLabel = (label, offset_) => ({
    _tag: "AtLabel",
    label,
    offsetMs: offset(offset_)
});
/** At a time from the timeline's start. */
export const at = (time) => ({ _tag: "Absolute", atMs: Units.millisUnsafe(time, "clip") });
/**
 * A percent of a clip's length: of the clip before, from its start (GSAP `"<25%"`); of the clip itself, from where
 * the clip before ends (GSAP `"-=25%"` is `percent("self", -25)`).
 */
export const percent = (of, percent_) => ({
    _tag: "Percent",
    of,
    percent: percent_
});
/** Whether a value is a position. Total: any value may be asked. */
export const isPosition = (u) => Predicate.hasProperty(u, "_tag") &&
    (u._tag === "AfterPrevious" || u._tag === "WithPrevious" || u._tag === "AtEnd" || u._tag === "AtLabel" ||
        u._tag === "Absolute" || u._tag === "Percent");
/** A position as data, for specs written to files or by a model. */
export const PositionSchema = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.TaggedStruct("AfterPrevious", { offsetMs: Schema.Finite }),
    /*#__PURE__*/ Schema.TaggedStruct("WithPrevious", { offsetMs: Schema.Finite }),
    /*#__PURE__*/ Schema.TaggedStruct("AtEnd", { offsetMs: Schema.Finite }),
    /*#__PURE__*/ Schema.TaggedStruct("AtLabel", { label: Schema.String, offsetMs: Schema.Finite }),
    /*#__PURE__*/ Schema.TaggedStruct("Absolute", {
        atMs: /*#__PURE__*/ Schema.Finite.check(/*#__PURE__*/ Schema.isGreaterThanOrEqualTo(0))
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Percent", {
        of: /*#__PURE__*/ Schema.Literals(["previous", "self"]),
        percent: Schema.Finite
    })
]);
