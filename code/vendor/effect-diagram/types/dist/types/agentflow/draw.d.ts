/**
 * Agent flow, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * A step is drawn in its kind's shape: a task rounded, a tool a subroutine, an input a parallelogram, a decision a
 * diamond, a reference document a lined document, an action a hexagon, a connector a cylinder. A flow is a group
 * round its steps; a collapsed one is a box that says how many steps it holds, the lines to them drawn to it and
 * what it hides reported `omitted`. A line that follows is solid with an arrow, one that reads dotted with no ends,
 * one that fails solid with a cross.
 *
 * Forms and engines: the graph kit's (tall, wide, narrow, stacked; layered and manual, and grid when the host offers it
 * by name with `Layout.register([Layout.grid])`).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { AgentFlow } from "./model.js";
/** Alt text: the title, the counts, and the flows. */
export declare const describe: (model: AgentFlow) => string;
export declare const drawing: Diagram.Drawing<AgentFlow>;
export declare const forms: readonly import("@effect-diagram/core/Fit").Form<unknown>[];
export declare const engines: readonly import("@effect-diagram/layout/Layout").Engine[];
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<AgentFlow>;
