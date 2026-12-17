import * as Look from "@effect-diagram/scene/Look";
import * as Solver from "@effect-diagram/scene/Solver";
import * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Drawable, Drawn, DrawOptions } from "./diagramTypes.js";
declare const DrawError_base: Schema.Class<DrawError, Schema.TaggedStruct<"DrawError", {
    readonly reason: Schema.Literals<readonly ["LayoutFailed", "BudgetExceeded", "InvalidModel"]>;
    /** The type's name. */
    readonly diagram: Schema.String;
    readonly detail: Schema.optionalKey<Schema.String>;
    readonly cause: Schema.optionalKey<Schema.Defect>;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/core/DrawError": unique symbol;
}>;
/**
 * Why a draw failed where it could: its layout ran past `Kernel.Budget`'s `maxUnits` (`BudgetExceeded`, its `detail`
 * the units it was allowed), an engine could not place it (`LayoutFailed`), or the model was not one the type draws
 * (`InvalidModel`). A drawing that throws is no `DrawError`: it is a defect, and `drawTotal` turns it into a scene.
 */
export declare class DrawError extends /*#__PURE__*/ DrawError_base {
}
/** The text measure for a look: the host's `TextMetrics` prepared for its font, else the built-in widths. */
export declare const measureFor: (look: Look.Look) => Effect.Effect<Text.Measure, never, Text.TextMetrics>;
/**
 * Draws in the Effect pipeline: stages as spans, layout in slices within `Kernel.Budget`, measuring with
 * `TextMetrics`, in `options.look` or else the look around it (`Look.Current`, `Look.standard` unless provided).
 * Engines beyond the type's own, for settings that name one (a custom engine, ELK), are offered with
 * `Layout.register`. An engine that waits is run on each graph the drawing asks it to place, and the drawing drawn
 * again with the placements, until it asks for none it lacks. The budget's `maxParts` is the cap the doors that take
 * unknown input check (`check`, `salvage`, `drawUnknown`), not this one: a model handed here is drawn whatever its
 * parts, its layout within `maxUnits`, past which it fails with `DrawError` (`BudgetExceeded`). A drawing that throws
 * is a defect, not a scene: `drawTotal` turns either into a scene that says so.
 */
export declare const drawWith: <M>(self: Drawable<M>, model: M, options?: DrawOptions) => Effect.Effect<Drawn<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
/**
 * `drawWith` for input one does not trust: a draw that fails gives a scene with nothing drawn that says `too-large`
 * (past the budget) or `omitted` (anything else), and a drawing that throws one that says `omitted` (an error), where
 * `drawWith` would fail or die. What a host that must always show something draws with. The host's text service is
 * not the drawing: a service that dies is no fault of the model, so it stays a defect (spec 08 G6).
 */
export declare const totalWith: <M>(self: Drawable<M>, model: M, options?: DrawOptions) => Effect.Effect<Drawn<M>, never, Text.TextMetrics>;
/**
 * Whether a value is something to draw: a name, a drawing and its forms. Total: any value may be asked; a model is
 * data and never holds a drawing.
 */
export declare const isDrawable: (u: unknown) => u is Drawable<unknown>;
/**
 * Draws a model (`drawWith`), the diagram first or last: `Diagram.draw(Flowchart, model)` or
 * `Flowchart.pipe(Diagram.draw(model))`. Past the budget it fails with `DrawError`; a drawing that throws is a
 * defect. `drawTotal` draws untrusted input.
 */
export declare const draw: {
    <M>(model: M, options?: DrawOptions): (self: Drawable<M>) => Effect.Effect<Drawn<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
    <M>(self: Drawable<M>, model: M, options?: DrawOptions): Effect.Effect<Drawn<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
};
/**
 * Draws a model whatever happens to its drawing (`totalWith`): a draw that fails or a drawing that throws gives a
 * scene that says so, never a failure. Only the host's text service dying is a defect. The diagram first or last, as
 * `draw`.
 */
export declare const drawTotal: {
    <M>(model: M, options?: DrawOptions): (self: Drawable<M>) => Effect.Effect<Drawn<M>, never, Text.TextMetrics>;
    <M>(self: Drawable<M>, model: M, options?: DrawOptions): Effect.Effect<Drawn<M>, never, Text.TextMetrics>;
};
export {};
