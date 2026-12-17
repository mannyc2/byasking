/**
 * Block diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Blocks fill their grid in order, row by row, as Mermaid fills it: so many columns (all in one row when unset), a
 * block across as many as it spans (wrapping to the next row when the row has too few left), a space as empty
 * cells, and a group as a block holding a grid of its own. Columns are as wide as the widest block's share and rows
 * as tall as their tallest; a block grows to fill its cells, but circles, diamonds and arrows keep their size in the
 * middle of theirs. An arrow block is a broad arrow pointing its ways (x both ways across, y both ways up and down).
 * Edges run between blocks and groups.
 *
 * The manual engine (the default) puts each block at its cell; layered and grid lay the blocks out as a graph
 * instead, each at its own size. Forms: `cells`, then `narrow` with line labels as numbered notes, then `halved` and
 * `stacked`, where each grid takes half its columns, then one (reported `form-changed` at each grid's `columns`).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { BlockDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first blocks. */
export declare const describe: (model: BlockDiagram) => string;
export declare const drawing: Diagram.Drawing<BlockDiagram>;
/** `cells`, `narrow` (line labels as numbered notes), then each grid at half its columns, then at one. */
export declare const forms: ReadonlyArray<Fit.Form<BlockDiagram>>;
/** The manual engine first (each block at its cell), then layered and grid. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<BlockDiagram>;
