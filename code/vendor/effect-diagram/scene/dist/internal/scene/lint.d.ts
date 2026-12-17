/**
 * A scene checked as drawn, every group, pose and the camera applied: text over text, over lines or over another
 * part's shape (`overlapsOf`, which every draw reports); the lint (ids used twice, groups that loop or are missing,
 * see-through groups drawn in pieces, marks not finite or outside, small text and targets, text outside the safe area,
 * text contrast); and `legible`, which repaints the authored colours that words (4.5:1) or lines (3:1) cannot be read
 * on. No Schema and no Effect.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Look from "../look/lookTypes.js";
import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Box = Scene.Box;
/** Whether a mark's middle lies on one of `shapes`' fills. */
export declare const lies: (m: Mark, shapes: ReadonlyArray<Mark>) => boolean;
/** Text over text, lines or another part's shape, the one check a draw reports (the pipeline's finish). */
export declare const overlapsOf: (authored: Scene.Scene) => ReadonlyArray<Problem.Problem>;
/** What a lint asks beyond its defaults. */
export interface LintOptions {
    /** The smallest text it passes, in pixels as drawn (each map, the camera and the fit's scale applied): 11. */
    readonly minText?: number | undefined;
    /** Where text must stay, in the scene's pixels: a frame's safe box, clear of a player's controls. */
    readonly safeArea?: Box | undefined;
}
/**
 * Checks any scene as drawn: duplicate ids, groups that loop or are missing, see-through groups drawn in pieces,
 * non-finite or outside marks, overlaps, small text and targets, text outside the safe area, and text contrast.
 */
export declare const lint: (authored: Scene.Scene, options?: LintOptions) => ReadonlyArray<Problem.Problem>;
/**
 * Words (4.5:1) and lines/borders (3:1) on authored colours (WCAG 1.4.3, 1.4.11), run in every draw's finish. Measured
 * where the marks are drawn; the colours chosen go back onto the marks as authored.
 */
export declare const legible: (scene: Scene.Scene, look: Look.Look) => [Scene.Scene, Array<Problem.Problem>];
export {};
