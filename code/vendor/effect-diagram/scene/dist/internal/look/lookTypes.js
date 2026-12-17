/**
 * The look vocabulary `Look` shares with its plain code (`./look.ts`, `../scene/scene.ts`): a look's types, and the
 * Schemas that read a look, an override and their parts. `Look` re-exports them.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Text from "@effect-diagram/text/Text";
import * as Number from "effect/Number";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";
import * as Defs from "../scene/schema.js";
import * as Motions from "./motion.js";
/** The Schema of a shape: SVG path data, and whether it is filled. */
export const ShapeDefSchema = /*#__PURE__*/ Schema.Struct({
    path: Schema.String,
    filled: /*#__PURE__*/ Schema.optionalKey(Schema.Boolean)
});
const opt = Schema.optionalKey;
/** A number a real look keeps, `min` to `max`; `Testing.arbitrary` draws only from `lo` to `hi` within it. */
const within = (min, max, lo = min, hi = max) => Schema.Finite.check(Schema.makeFilter((n) => Number.between(n, { minimum: min, maximum: max }), {
    expected: `from ${min} to ${max}`,
    toJsonSchema: () => ({ minimum: min, maximum: max }),
    arbitraryConstraint: { minimum: lo, maximum: hi, order: Order.Number }
}));
/** Any finite number, as Mermaid's CSS writes one; `Testing.arbitrary` draws only from `minimum` to `maximum`. */
const drawn = (minimum, maximum) => Schema.Finite.check(Schema.makeFilter(() => true, { arbitraryConstraint: { minimum, maximum, order: Order.Number } }));
/** The Schema of a line end: SVG path data, its size in line widths, and whether it is filled. */
export const MarkerDefSchema = /*#__PURE__*/ Schema.Struct({
    path: Schema.String,
    size: /*#__PURE__*/ opt(/*#__PURE__*/ within(1, 16)),
    filled: /*#__PURE__*/ opt(Schema.Boolean)
});
/** The Schema of what a rule sets. */
// dprint-ignore: the fields without a comment, a few per line
export const StyleSchema = /*#__PURE__*/ (() => Schema.Struct({
    fill: opt(Schema.String), stroke: opt(Schema.String),
    strokeWidth: opt(Schema.Union([Schema.Literals(["grid", "border", "edge", "emphasis"]), drawn(0, 8)])),
    dash: opt(Schema.Array(drawn(0, 16))), opacity: opt(drawn(0, 1)),
    shape: opt(Schema.String), head: opt(Schema.String), tail: opt(Schema.String), icon: opt(Schema.String),
    hidden: opt(Schema.Boolean), color: opt(Schema.String), effect: opt(Defs.EffectNames), blend: opt(Defs.BlendMode),
    size: opt(Schema.Literals(["caption", "body", "label", "heading", "title"])),
    weight: opt(Schema.Literals([400, 500, 600, 700])),
    font: opt(Schema.Literals(["body", "mono"]))
}).annotate({ identifier: "Style" }))();
/** The Schema of a style rule. */
export const RuleSchema = 
/*#__PURE__*/ (() => Schema.Struct({ when: Part.Select, set: StyleSchema }).annotate({ identifier: "LookRule" }))();
/** A rule from what it picks and what it sets: `rule({ role: "edge" }, { stroke: "accent" })`. */
export const rule = (when, set) => ({ when, set });
/**
 * A look's brand: an own string key every look carries, so a spread keeps it. Its Schema fills it in when decoding and
 * leaves it out when encoding.
 */
export const TypeId = "~effect-diagram/scene/Look";
/** The look and override Schemas, built on first use of either. */
// dprint-ignore: the fields of `Metrics` and `Palette`, a few per line
const codecs = () => {
    const str = Schema.String;
    const may = opt;
    const part = (s) => may(s.mapFields(Struct.map(opt)));
    // Generated looks keep the floor at or under 12 px and steps from 12, every built-in look's floor and least step,
    // so a merged look's text stays over its floor as `audit` asks; decoding keeps the wider ranges.
    const px = within(11, 48, 12);
    const floor = within(11, 32, 11, 12);
    const pad = within(0, 64);
    const weight = within(100, 900);
    const room = within(320, 4096);
    const line = within(0.5, 8);
    const step = Schema.Struct({ size: px, line: within(11, 96), weight });
    const type = Schema.Struct({ caption: step, body: step, label: step, heading: step, title: step });
    const margin = Schema.Struct({ wide: pad, narrow: pad });
    const space = Schema.Struct({ grid: within(1, 16), nodePadding: Schema.Tuple([pad, pad]), groupPadding: pad, margin });
    const density = Schema.Literals(["compact", "regular", "airy"]);
    const stroke = Schema.Struct({ grid: line, border: line, edge: line, emphasis: line });
    const radius = Schema.Struct({ node: pad, group: pad, bar: pad });
    const arrowhead = Schema.Struct({ lengthPerStroke: within(1, 16), halfWidthPerStroke: within(0.5, 8) });
    const curve = Schema.Literals(["curved", "orthogonal", "straight"]);
    const label = Schema.Struct({ wrap: within(4, 80), maxLines: within(1, 20).check(Schema.isInt()) });
    const font = Text.Font.mapFields((f) => ({ ...f, size: px, weight: opt(weight), lineHeight: opt(within(1, 2.5)) }));
    const maxWidth = Schema.Record(str, room);
    const list = Schema.Array(str);
    const palette = Schema.Struct({
        canvas: str, surface: str, subtle: str, muted: str, grid: str, border: str, edge: str, strong: str, text: str,
        text2: str, textOnAccent: str, accent: str, accentTint: str, accentLine: str, accentText: str, danger: str,
        dangerTint: str, warning: str, success: str, categorical: list, sequential: list, diverging: list,
        dash: Schema.Struct({ reply: str, deadEnd: str })
    });
    const shapes = Schema.Record(str, ShapeDefSchema);
    const markers = Schema.Record(str, MarkerDefSchema);
    const rules = Schema.Array(RuleSchema);
    const motion = Schema.Struct({ duration: within(0, 10_000), easing: Motions.CurveSpecSchema, reveal: may(Motions.PresetSchema) });
    const override = Schema.Struct({
        name: may(str), metrics: may(Schema.Struct({
            font: part(font), mono: part(font), type: part(type), space: part(space), density: may(density),
            stroke: part(stroke), radius: part(radius), arrowhead: part(arrowhead), curve: may(curve), label: part(label),
            minText: may(floor), maxWidth: may(maxWidth), readingWidth: may(room)
        })),
        light: part(palette), dark: part(palette), shapes: may(shapes), markers: may(markers),
        motion: part(motion), rules: may(rules), defs: may(Defs.Defs)
    }).annotate({ identifier: "LookOverride" });
    const look = Schema.Struct({
        [TypeId]: Schema.tagDefaultOmit(TypeId), name: str, metrics: Schema.Struct({
            font, mono: font, type, space, density, stroke, radius, arrowhead, curve, label, minText: floor, maxWidth,
            readingWidth: room
        }),
        light: palette, dark: Schema.optional(palette), shapes, markers, motion, rules,
        types: Schema.optional(Schema.Record(str, override)), defs: Schema.optional(Defs.Defs)
    }).annotate({ identifier: "Look" });
    return { look: () => look, override: () => override };
};
const built = /*#__PURE__*/ codecs();
/**
 * The Schema of a look, for files, tools and a board's restyle. Its numbers keep the ranges a real look keeps: text
 * from the 11 px floor to 48 px (line heights to 96, weights 100 to 900, a font's line height 1 to 2.5), the floor to
 * 32 px, spaces, paddings and corners 0 to 64 px (the grid 1 to 16), strokes 0.5 to 8 px, arrowheads 1 to 16 and 0.5
 * to 8 strokes, a label's wrap 4 to 80 and its lines 1 to 20, widths 320 to 4,096 px, motion 0 to
 * 10,000 ms, and a marker 1 to 16 line widths. A rule's style keeps any finite number, as Mermaid's CSS does (the
 * styles `Testing.arbitrary` draws keep strokes to 8 px, dashes to 16 and opacity 0 to 1).
 */
export const LookSchema = /*#__PURE__*/ built.look();
/**
 * The Schema of an override. Its JSON Schema stays small enough for an agent's context. Its numbers keep the look
 * Schema's ranges; the overrides `Testing.arbitrary` draws also keep their floor at or under 12 px and their type
 * steps and fonts from 12, every built-in look's floor and least step, so the look they make with any built-in one
 * keeps its text over its floor.
 */
export const OverrideSchema = /*#__PURE__*/ built.override();
