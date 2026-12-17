/**
 * Tree view, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { TreeView } from "effect-diagram/types/treeview"
 * const model = { entries: [{ id: "src", kind: "directory" }, { id: "main.ts", parent: "src" }, { id: "README.md" }] }
 * const { scene } = yield* Diagram.draw(TreeView, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { TreeView as Model_ } from "./model.js";
export declare const TreeView: Diagram.Diagram<import( "./model.js").TreeView, unknown>;
