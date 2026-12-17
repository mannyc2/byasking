/**
 * One mark's geometry blended across weighted peers: a box, an ellipse, an outline of as many points, an icon's
 * place and size, a text's drawn box (across the peers that are one text with it), an image's box, corners and focus.
 * Paint and transforms are blended apart (`paint.ts`, `matrix.ts`); texts that are not one text cross-fade
 * (`text.ts`). Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
type Mark = Scene.Mark;
/** A weighted mean of what `get` reads off each peer, `fb` when none has it. */
export declare const avg: <A>(list: ReadonlyArray<readonly [A, number]>, get: (x: A) => number | undefined, fb: number) => number;
/** Whether two outlines have as many contours, each with as many numbers. */
export declare const sameCounts: (a: Scene.Outline, b: Scene.Outline) => boolean;
/** A text's widest line, as its box measures it: never under 0. */
export declare const widest: (t: Scene.Text) => number;
/**
 * Whether two texts are one text through a mix: the same words in the same face (family, weight, style and file),
 * laid out alike, so that only their box differs. An anchor lays one line out alike wherever it sits; two or more it
 * lays out otherwise, a short line at the start, the middle or the end of the box.
 */
export declare const sameText: (a: Scene.Text, b: Scene.Text) => boolean;
/** Blends one mark's numeric geometry across weighted peers (its transform is blended apart). */
export declare const mixMarks: (base: Mark, peers: ReadonlyArray<readonly [Mark, number]>) => Mark;
/**
 * A mark with no size under 0: a box, a corner, an ellipse, an icon or a text (its lines' widths, its size and its line
 * height) a curve shrinks past nothing stays nothing.
 */
export declare const floored: (m: Mark) => Mark;
/** A shape: a mark with an outline any other shape can morph into. */
export type Shape = Scene.Rect | Scene.Ellipse | Scene.Path;
/** Whether a mark is a shape. */
export declare const isShape: (m: Mark) => m is Shape;
/** A shape's fields but its kind and geometry: what a path it morphs into keeps. */
export declare const identity: (m: Shape) => {
    id: string;
    role: Scene.Role;
    part?: string | undefined;
    parts?: ReadonlyArray<string> | undefined;
    row?: number | undefined;
    key?: string | undefined;
    class?: string | undefined;
    paint?: Scene.Paint | undefined;
    layer?: string | undefined;
    group?: string | undefined;
    pose?: Scene.Pose | undefined;
    label?: string | undefined;
    link?: string | undefined;
    transform?: Scene.Matrix | undefined;
    clip?: Scene.ClipShape | undefined;
};
export {};
