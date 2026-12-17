/**
 * Timeline: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and agents
 * import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { Timeline } from "effect-diagram/types/timeline"
 * const drawn = yield* Diagram.draw(Timeline, { periods: [{ name: "2004", events: ["Facebook"] }] })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import type * as Chart from "@effect-diagram/core/kit/Chart";
import { type Timeline as Line } from "./model.js";
export * from "./model.js";
export type { Timeline as Model_ } from "./model.js";
export declare const Timeline: Diagram.Diagram<Line, unknown>;
/**
 * Timelines side by side on one time scale, as Vega-Lite's `resolve` shares a scale: every timeline gets every
 * period any of them names, in one order, a period it lacks added with no events and in no section, so the same
 * period sits in the same place along each. Periods named by numbers (years, ages) are in number order; otherwise in
 * the order they first appear, timeline by timeline. `scale.x: "independent"` keeps each timeline's own periods.
 */
export declare const resolve: (timelines: ReadonlyArray<Line>, options?: Chart.Resolve) => ReadonlyArray<Line>;
