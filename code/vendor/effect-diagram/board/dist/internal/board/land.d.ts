/**
 * The commits that only draw: a re-form for a new width (`Board.resize`), and a new look from the host's live theme.
 * Neither is an edit: no version, nothing to undo, no veto. Each draws from the document as committed, outside any
 * transaction, then replaces the drawing (and the look, for a theme) in one, drawing again when the document's
 * version, its look or its drawing moved meanwhile.
 */
import * as Look from "@effect-diagram/scene/Look";
import * as Effect from "effect/Effect";
import type { Size } from "./boardTypes.js";
import { type Live } from "./live.js";
/**
 * The box changed: re-forms the drawing for the new width, each card at least as big as the page measured it. A drag
 * in hand ends. The first width a view measures re-forms at once: its page showed that form already, by container
 * queries; a later one plays from the scene on screen.
 */
export declare const reform: <M, E>(live: Live<M, E>, width: number, measured?: Readonly<Record<string, Size>>) => Effect.Effect<void>;
/**
 * A new look from the host's live theme (`Look.ThemeService`), landed as a look change draws (nothing, a repaint, or a
 * draw from the scene on screen) and played from it. It is the host's, not an edit: nothing to undo, no version, no
 * veto. A drag in hand ends first only when the look moves parts (`Look.affects` says `layout` or `redraw`); one that
 * only paints leaves it in hand, and the drag owns the screen (as for a change that lands under it: `commit.ts`'s
 * `after`), so nothing plays over it: the new paint shows as the drag ends.
 */
export declare const retheme: <M, E>(live: Live<M, E>, look: Look.Look) => Effect.Effect<void>;
