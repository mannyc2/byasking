/**
 * Radar, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * The axes a share of a turn apart, clockwise from the top, each a spoke to the rim with its name past the rim on the
 * side it points; the scale's rings behind, round or straight-sided (`graticule`), from `min` at the middle to `max`
 * at the rim; each curve a closed shape through its values, faintly filled, round through its corners on round rings.
 * The circle shrinks to its room, to 3/8 of its size at the least (2/3 with the legend beside it, so a narrow room
 * takes the legend below), and a name wraps between words to a quarter of the room: no name is dropped. A curve whose
 * values do not match the axes is not drawn and is said; a value past the scale is drawn at its end and said.
 *
 * Rules: `Size` sizes the circle (targets `radar`); `Gap` sets the room from the radar to its legend or title;
 * `Nudge` moves a part's marks. Forms, widest first: `beside` (the legend right of the circle) and `below`.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Radar } from "./model.js";
/** Alt text: the title, the kind, the scale and each curve's values by axis. */
export declare const describe: (model: Radar) => string;
export declare const lint: ReadonlyArray<Diagram.Lint<Radar>>;
export declare const drawing: Diagram.Drawing<Radar>;
/** Widest first: the legend beside the circle, then below it (the radar's rail). */
export declare const forms: ReadonlyArray<Fit.Form<Radar>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws a radar; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Radar>;
