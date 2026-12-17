/**
 * Flowchart's drawing under a type's name: flowchart's (`draw.ts`), and swimlane's, whose model is a flowchart's.
 * Internal: the package exports `drawing` from `draw.ts`, not this module. The kit's spec carries the type's name, so
 * a look rule's `type` selector picks the type drawn.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Kernel from "@effect-diagram/doc/Kernel";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { Flowchart } from "./model.js";
export { DRAWS } from "@effect-diagram/core/kit/Graph";
/** Alt text: the title, the counts, and the first steps. */
export declare const describe: (model: Flowchart) => string;
/**
 * The drawing's scene under a type's name: flowchart gives it as a visual (kit/Draw's `pictured`), swimlane as it is.
 * `measured`: what the attempt's `needs` measured, when it did (flowchart's); `adjust`: the type's change to the spec
 * for the attempt (swimlane's narrow lanes).
 */
export declare const drawingOf: (type: string, measured?: typeof known, adjust?: (spec: Kit.Spec, context: Diagram.DrawEnv) => Kit.Spec) => (model: Flowchart, context: Diagram.DrawEnv) => Kernel.Run<Scene.Scene>;
/** What a form needs, `bound` read from the measured parts before layout, which the attempt's draw then takes. */
export declare const needsOf: (type: string, bound: (p: Kit.Prepared) => Fit.Need) => (model: Flowchart, context: Diagram.DrawEnv) => Fit.Need;
/** What the attempt's `needs` measured, when it measured this spec in a context of the same members. */
export declare const known: (spec: Kit.Spec, context: Diagram.DrawEnv) => Kit.Prepared | undefined;
