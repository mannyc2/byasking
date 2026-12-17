import * as Part from "@effect-diagram/doc/Part";
import * as Schema from "effect/Schema";
export const Direction = /*#__PURE__*/ Schema.Literals(["TB", "BT", "LR", "RL"]);
export const Axis = /*#__PURE__*/ Schema.Literals(["x", "y"]);
/** A port side: flow-relative sides turn with the drawing; fixed sides do not. */
export const Side = /*#__PURE__*/ Schema.Literals(["before", "after", "start", "end", "top", "right", "bottom", "left"]);
export const Targets = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.Array(Schema.String),
    Part.Select
]);
/** A layout rule. Every rule is JSON: in a model's `layout`, a file, Mermaid front matter, props, or an agent's edit. */
const RuleSchema = /*#__PURE__*/ Schema.TaggedUnion({
    /** Fix a part on one axis or both, in px from the drawing's origin; with `form`, only in that form. */
    Pin: {
        part: Schema.String,
        x: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        y: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        form: /*#__PURE__*/ Schema.optionalKey(Schema.String)
    },
    /**
     * Move parts after placement, in em, labels included; a line follows the parts it joins. Every type honours it
     * but packet, railroad and treemap, whose places are their meaning (a bit grid, a track, cells that tile): they
     * say it is `unhonored`, and why.
     */
    Nudge: {
        targets: Targets,
        dx: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        dy: /*#__PURE__*/ Schema.optionalKey(Schema.Finite)
    },
    Align: {
        targets: Targets,
        axis: Axis,
        at: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Literals(["start", "center", "end"]))
    },
    Distribute: { targets: Targets, axis: Axis },
    /** Keep parts in order along the flow or across it; with `by`, in the order of a model field (`priority`). */
    Order: {
        targets: Targets,
        axis: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Literals(["flow", "across"])),
        by: /*#__PURE__*/ Schema.optionalKey(Schema.String)
    },
    Rank: { targets: Targets, rank: /*#__PURE__*/ Schema.Literals(["same", "first", "last"]) },
    /** `to` sits at least `min` px past `from` along an axis. */
    Gap: { from: Schema.String, to: Schema.String, axis: Axis, min: Schema.Finite },
    /** Keep parts close: a soft pull. */
    Near: { targets: Targets, gap: /*#__PURE__*/ Schema.optionalKey(Schema.Finite) },
    /** Where lines meet their parts: the side, and the order among lines on that side. */
    Port: {
        lines: Targets,
        end: /*#__PURE__*/ Schema.Literals(["from", "to", "both"]),
        side: Side,
        order: /*#__PURE__*/ Schema.optionalKey(Schema.Finite)
    },
    /** A group laid out on its own, then placed in the outer layout as one sized part. */
    Group: {
        group: Schema.String,
        direction: /*#__PURE__*/ Schema.optionalKey(Direction),
        engine: /*#__PURE__*/ Schema.optionalKey(Schema.String),
        gap: /*#__PURE__*/ Schema.optionalKey(Schema.Finite)
    },
    Size: {
        targets: Targets,
        width: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        height: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        minWidth: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        aspect: /*#__PURE__*/ Schema.optionalKey(Schema.Finite)
    }
});
export const Rule = RuleSchema;
export const Settings = /*#__PURE__*/ Schema.Struct({
    engine: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    /**
     * Honoured wherever the drawing fits. At a width where it would scroll, the fitting ladder turns it and reports
     * `form-changed`; `forms: ["as-written"]` keeps it at every width.
     */
    direction: /*#__PURE__*/ Schema.optionalKey(Direction),
    spacing: /*#__PURE__*/ Schema.optionalKey(
    /*#__PURE__*/ Schema.Struct({
        node: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
        rank: /*#__PURE__*/ Schema.optionalKey(Schema.Finite)
    })),
    routes: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Literals(["curved", "orthogonal", "straight"])),
    /** On the line, beside it, or as numbered notes under the drawing (narrow forms choose notes). */
    edgeLabels: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Literals(["inline", "beside", "notes"])),
    /** The author's order of forms, before the type's; `["as-written"]` keeps these settings at every width. */
    forms: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Array(Schema.String)),
    rules: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Array(Rule))
}).annotate({ identifier: "LayoutSettings" });
