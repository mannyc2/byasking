/**
 * Architecture diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * A service is its icon in a square with its title under it: Mermaid's five (`database`, `server`, `disk`,
 * `internet`, `cloud`) are drawn here, a pack's icon (`logos:aws-s3`) when the look has a shape by that name, and any
 * other as a card, reported. A service with words in place of an icon is a box holding them over its title. A
 * junction is a dot where its edges meet, a group a box round what it holds, its icon and title in the corner. An
 * edge leaves and enters by the sides it names (a `Port` rule at each end) with arrowheads where it says; `fromGroup`
 * and `toGroup` end it at the border of the group round its part.
 *
 * The grid engine places parts by those sides, and `Align` rules (Mermaid's `align`) put them in rows and columns.
 * Forms, each filling only what the author left unset: `grid` (the grid engine, square lines), `compact` (the grid
 * with tighter gaps and line labels as numbered notes), then `narrow` (the layered engine top to bottom, notes too)
 * where no grid fits. An engine that does not read sides (stress, manual) is not handed them, and the layered engine
 * only those along its flow (top and bottom, top to bottom), so no line turns back through its own service; there,
 * services joined to nothing take a rank each, down the flow, rather than all sharing the first.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Layout from "@effect-diagram/layout/Layout";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { ArchitectureDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first services. */
export declare const describe: (model: ArchitectureDiagram) => string;
export declare const drawing: (model: ArchitectureDiagram, context: Diagram.DrawEnv) => Kernel.Run<Scene.Scene>;
export declare const forms: ReadonlyArray<Fit.Form<ArchitectureDiagram>>;
/** The grid first (the default), then layered, stress and manual. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<ArchitectureDiagram>;
