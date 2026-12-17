/**
 * Gantt: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and agents
 * import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { Gantt } from "effect-diagram/types/gantt"
 * const drawn = yield* Diagram.draw(Gantt, { tasks: [{ id: "a", name: "Build", start: "2026-01-05", duration: "5d" }] })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import * as Chart from "@effect-diagram/core/kit/Chart";
import { type Gantt as Chart_ } from "./model.js";
export { timeSpan } from "./draw.js";
export * from "./model.js";
export type { Gantt as Model_ } from "./model.js";
export { plan } from "./plan.js";
export declare const Gantt: Diagram.Diagram<Chart_, unknown>;
/**
 * Gantt charts side by side on one time scale, as Vega-Lite's `resolve` shares a scale: each chart's `domain` set to
 * the span of all their tasks, so drawn at one width a day is as wide in each and a date lines up across them; `scale.x: "independent"`
 * keeps each chart's own axis.
 */
export declare const resolve: (charts: ReadonlyArray<Chart_>, options?: Chart.Resolve) => ReadonlyArray<Chart_>;
