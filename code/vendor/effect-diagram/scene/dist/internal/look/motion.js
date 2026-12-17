/**
 * The words a look's motion is written in: the curves a value moves along and the presets a part enters and leaves
 * by, with their Schemas. They sit with the look because a look names its own (`Look.motion`); `Motion` reads them.
 * Each Schema is one marked call, so a page that reads only some of them ships only those.
 */
import * as Number from "effect/Number";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";
/** A finite number from `min` to `max`. */
const within = (min, max) => Schema.Finite.check(Schema.makeFilter((n) => Number.between(n, { minimum: min, maximum: max }), {
    expected: `from ${min} to ${max}`,
    toJsonSchema: () => ({ minimum: min, maximum: max }),
    arbitraryConstraint: { minimum: min, maximum: max, order: Order.Number }
}));
/** The curve names, in the docs' order. */
const CURVES = [
    "linear",
    "ease",
    "ease-in",
    "ease-out",
    "ease-in-out",
    "spring",
    "snappy",
    "bouncy",
    "gentle",
    "overshoot",
    "anticipate"
];
/** A curve: a name, a Bezier, a spring (by frequency, or by stiffness, damping and mass) or steps. */
// dprint-ignore: the fields of each curve, a few per line
export const CurveSpecSchema = /*#__PURE__*/ (() => {
    const opt = Schema.optionalKey;
    return Schema.Union([
        Schema.Literals(CURVES),
        Schema.TaggedStruct("Bezier", { points: Schema.Tuple([within(0, 1), within(-4, 4), within(0, 1), within(-4, 4)]) }),
        Schema.TaggedStruct("Spring", { frequency: within(0.05, 50), damping: within(0, 4), velocity: opt(within(-500, 500)) }),
        Schema.TaggedStruct("SpringPhysics", {
            stiffness: within(0.01, 100_000), damping: within(0, 10_000), mass: opt(within(0.001, 1000)),
            velocity: opt(within(-500, 500))
        }),
        Schema.TaggedStruct("Steps", {
            count: within(1, 1000).check(Schema.isInt()), jump: opt(Schema.Literals(["start", "end", "none", "both"]))
        })
    ]).annotate({ identifier: "CurveSpec" });
})();
/** A preset: a name, or a pose to enter from. */
// dprint-ignore: the fields of a pose, a few per line
export const PresetSchema = /*#__PURE__*/ (() => {
    const opt = Schema.optionalKey;
    const far = within(-10_000, 10_000);
    const scale = within(-64, 64);
    const share = within(0, 1);
    const origin = Schema.Union([
        Schema.Literals(["center", "top-left", "top", "top-right", "left", "right", "bottom-left", "bottom", "bottom-right"]),
        Schema.Tuple([within(-4, 4), within(-4, 4)]), Schema.Struct({ x: far, y: far })
    ]);
    const from = Schema.Struct({
        x: opt(far), y: opt(far), scale: opt(Schema.Union([scale, Schema.Tuple([scale, scale])])),
        rotate: opt(within(-3600, 3600)), skew: opt(Schema.Tuple([within(-89, 89), within(-89, 89)])), origin: opt(origin)
    });
    const pose = Schema.TaggedStruct("Pose", {
        from: opt(from), opacity: opt(share), blur: opt(within(0, 128)),
        wipe: opt(Schema.Literals(["left", "right", "up", "down"])), draw: opt(Schema.Boolean), easing: opt(CurveSpecSchema),
        fade: opt(share), alternate: opt(Schema.Boolean)
    });
    return Schema.Union([Schema.String, pose]).annotate({ identifier: "Preset" });
})();
