/**
 * The pipeline `Diagram.draw` runs, plainly: the settings layered (the model's `layout`, then the draw's), the look and the
 * room chosen (the look's reading width when no width is given, capped by the type's `maxWidth`), the type's drawing
 * fitted by `Fit.run`, the scene painted in the look, and every problem gathered: the type's lint, the layout's,
 * fitting's, each mark left out for a number past SVG's range (`omitted`), and each label overlap the drawing
 * leaves (`overlap`, by `Scene.lint`'s rule). `draw` adds spans, slices and the engines that wait; nothing here
 * loads Schema. A drawing comes out as `Diagram.Drawn` (`drawnOf`): the model, the scene, its problems and its form,
 * and the scene as a prepared visual made with no second layout, so every draw hands one on at the cost of one small
 * record.
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import type * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Solver from "@effect-diagram/scene/Solver";
import * as Visual from "@effect-diagram/scene/Visual";
import type * as Text from "@effect-diagram/text/Text";
import type * as Context from "effect/Context";
import * as Fit from "../../Fit.js";
import type * as Diagram from "./diagramTypes.js";
/**
 * What an attempt's scene was drawn from, for a type whose drawing gives a visual: the visual and its preparation,
 * which fitting carries beside the scene (`Fit.Shot`) for `finish` to prepare the drawing over.
 */
export type Drew = {
    readonly visual: Visual.Visual<"sync">;
    readonly prepared: Visual.PreparedVisual;
} | undefined;
/** A fitted scene and what it was drawn from. */
export type Fitted = Fit.Shot<Drew>;
/** What a draw takes, with its measure and the engines offered by name (`Layout.Engines`). */
type Options = Diagram.DrawOptions & {
    readonly measure: Text.Measure;
    readonly engines?: ReadonlyArray<Layout.Engine | Layout.EffectEngine> | undefined;
};
type Waiting = (engine: Layout.Engine | Layout.EffectEngine) => Layout.Engine;
type Prepared<M> = ReturnType<typeof prepare<M>>;
/** A model's lists as `Part.collection` keys them by default, by `id`, else by `from` and `to`: for a page with no catalog. */
export declare const listsOf: (model: unknown) => ReadonlyArray<Part.Keying>;
/**
 * What fitting needs: the drawing as one attempt per settings, the author's settings, the room and the floor. Each
 * engine reaches the drawing as the plain engine `waiting` makes of it (an engine that waits, or any engine when a
 * solver places). With no `waiting` (widths bisected plainly, `Diagram.responsive`), an engine that waits named by
 * the settings is left out and the type's default places.
 */
export declare const prepare: <M>(self: Diagram.Drawable<M>, model: M, options: Options, waiting?: Waiting) => {
    look: Look.Look;
    style: Look.Resolved;
    ownRules: (readonly [Look.Rule, `/look/rules/${number}`] | readonly [Look.Rule, `/look/types/${string}/rules/${number}`])[];
    scoped: readonly Look.Rule[] | undefined;
    engines: Layout.Engine[];
    authored: Layout.Settings | {
        direction?: Layout.Direction | undefined;
        spacing?: {
            readonly node?: number | undefined;
            readonly rank?: number | undefined;
        } | undefined;
        routes?: "curved" | "orthogonal" | "straight" | undefined;
        edgeLabels?: "inline" | "beside" | "notes" | undefined;
        forms?: ReadonlyArray<string> | undefined;
        rules?: ReadonlyArray<Layout.Rule> | undefined;
    };
    width: number;
    minText: number;
    measure: Text.Measure;
    previous: Visual.PreparedVisual | undefined;
    context: (settings: Layout.Settings, width?: number, previous?: Visual.PreparedVisual) => Diagram.DrawEnv;
    draw: (m: M, settings: Layout.Settings, width: number | undefined, previous?: Visual.PreparedVisual) => Kernel.Run<Fitted>;
};
/**
 * A graph a drawing asked an engine that waits (or, when a solver places, any engine) to place, and the placement
 * once the engine or the solver has run.
 */
export interface Wanted {
    readonly engine: Layout.Engine | Layout.EffectEngine;
    readonly graph: Layout.Graph;
    readonly spacing: Layout.Spacing;
    readonly request?: Solver.LayoutRequest | undefined;
    placed?: Layout.Placed | undefined;
}
/** Whether a solver is a hybrid route that sends some requests to built-in engines and others to a foreign solver. */
export declare const isHybridSolver: (solver: Context.Service.Shape<typeof Solver.Solver>) => boolean;
/**
 * An engine that waits, met plainly: a graph it has placed gets its placement; any other is added to `known`
 * unplaced and gets a blank one, so `draw` runs the engine on it and draws again. With a `solver`, every other engine
 * is met so too — running natively in slices whenever the solver routes that graph's request to built-ins, and
 * otherwise handing the request to the solver.
 */
export declare const waiting: (known: Array<Wanted>, solver?: Context.Service.Shape<typeof Solver.Solver>) => (engine: Layout.Engine | Layout.EffectEngine) => Layout.Engine;
/** The fitting run of a prepared draw, at the draw's room or at `width`. */
export declare const fit: <M>(self: Diagram.Drawable<M>, model: M, p: Prepared<M>, width?: number) => Kernel.Run<Fitted>;
/**
 * The fitted scene painted in the look, its text made to read on authors' colours (`legible`), with every problem
 * found on the way, and for a type whose drawing gave a visual, the visual the drawing is prepared from (what
 * `Diagram.toVisual` gives). A number past SVG's range (a stroke too wide to hold, or any other) draws nowhere: a mark
 * holding one is left out, and said `omitted` at each part it drew or showed; a named point holding one is dropped; a
 * size past the range is the size of the marks kept.
 */
export declare const finishWith: <M>(self: Diagram.Drawable<M>, model: M, p: Prepared<M>, { from, scene: fitted }: Fitted) => {
    readonly drawn: Diagram.Drawn<M>;
    readonly visual: Visual.Visual<"sync"> | undefined;
};
/** `finishWith`'s drawing. */
export declare const finish: <M>(self: Diagram.Drawable<M>, model: M, p: Prepared<M>, fitted: Fitted) => Diagram.Drawn<M>;
/** A drawing that threw (`omitted`) or ran past its units (`too-large`): an empty scene and why, so no door throws. */
export declare const failed: <M>(name: string, model: M, width: number | undefined, code: Problem.Code, why: unknown) => Diagram.Drawn<M>;
/** The scene as a prepared visual, with no second layout. */
export declare const preparedOf: (scene: Scene.Scene) => Visual.PreparedVisual;
/** A drawing of `model`: its scene, as a prepared visual too, its problems and its form. */
export declare const drawnOf: <M>(model: M, scene: Scene.Scene, problems: ReadonlyArray<Problem.Problem>) => Diagram.Drawn<M>;
export {};
