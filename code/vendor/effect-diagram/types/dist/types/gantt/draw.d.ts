/**
 * Gantt, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Rows are tracks: one y line per task row and per section heading, solved by `Track.solve` with the author's rules
 * as written (targets named by task and section ids or selectors, `Nudge` in em), so `Order`, `Size`, `Gap` and
 * `Nudge` work as in every track type and the rest come back as `unhonored`. Times map through a `Scale` of kind
 * time on plain epoch ms; ticks fit the room, and a coarser step or a dropped authored tick is `thinned-ticks`.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Sizes come from the look and the settings: the row gap is `layout.spacing.node` (default four grid steps), a bar
 * is as tall as a label line (wide) or three grid steps (narrow) unless a `Size` rule sets its height.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): labels beside their bars (right, else left, else inside), the axis on top; at most
 *   the look's `maxWidth.gantt` wide.
 * - `narrow` (`direction: TB`), gantt's rail: each label above its bar at the room's width, the axis repeated at
 *   the foot.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Gantt } from "./model.js";
/**
 * The times a gantt's tasks span, as its time axis shows them before any shared scale: what siblings share. None
 * when no task is scheduled, as its axis would be its today's day, which no sibling shares.
 */
export declare const timeSpan: (model: Gantt) => readonly [number, number] | undefined;
export declare const drawing: Diagram.Drawing<Gantt>;
/** Alt text: the title, the counts, the span, and the first tasks. */
export declare const describe: (model: Gantt) => string;
/** Wide, then narrow; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<Gantt>>;
/** None: gantt lays out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members, the lint with them: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<Gantt>;
