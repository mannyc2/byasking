/**
 * Swimlane, part 2 of 4: the drawing, flowchart's with lanes. Type-only imports of the model: no Schema here.
 *
 * Its engines are flowchart's, each run with lanes: the lanes leave the graph the engine sees, so it places the flow
 * as if they were not there; then each lane's parts move across into its band, keeping their places along the flow
 * and among themselves. A band is as deep as its parts or its title, the bands follow the groups' order 8 px apart
 * (the parts in no lane last), the titles take the start of the flow (a column at the left of rows, a row at the top
 * of columns), and the lines are routed again where their ends now sit. A line to a lane goes to its first node; a
 * group inside a lane is laid out by the engine and moves with its lane.
 *
 * Forms: flowchart's wide, tall and narrow; in narrow, the lanes are as narrow as words allow (each step's words and
 * each lane's title wrapped at the longest word, the lanes 4 px apart and in), so four lanes fit 390 px.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { Swimlane } from "./model.js";
/** Alt text: the title, the counts, and the lanes. */
export declare const describe: (model: Swimlane) => string;
export declare const drawing: Diagram.Drawing<Swimlane>;
/** Flowchart's first three forms: wide, tall and narrow. */
export declare const forms: ReadonlyArray<Fit.Form<Swimlane>>;
/** Flowchart's layered (the default), grid and manual, each with lanes. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Swimlane>;
