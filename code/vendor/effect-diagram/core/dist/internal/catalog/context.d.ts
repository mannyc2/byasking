/**
 * What every gesture of the catalog's drags reads, in one pass over the model and the scene on screen: the grabbed
 * part's collection and element, its siblings the scene draws, every part's box. Also the helpers the gestures share
 * to name a state and place its guess. Moved from v1's drag (B7: the drag imports no `Part` or `Patch`). Plain.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import * as Scene from "@effect-diagram/scene/Scene";
import type { Choice } from "./catalogTypes.js";
type Box = Scene.Box;
type Point = Scene.Point;
export type Rec = {
    readonly [key: string]: unknown;
};
/** A collection as the gestures read it: its catalog entry, its elements, their keys and each key's first index. */
export interface Coll {
    readonly info: Part.Collection;
    readonly elements: ReadonlyArray<unknown>;
    readonly keys: ReadonlyArray<string>;
    readonly index: ReadonlyMap<string, number>;
}
/** A part the scene draws, by its index in its collection, its id and its main mark's box. */
export interface Placed {
    readonly j: number;
    readonly id: string;
    readonly box: Box;
}
/** What every gesture reads: the model, the scene's boxes and the grabbed part, in one pass. */
export interface Context {
    readonly catalog: Part.Catalog;
    readonly rec: Rec;
    readonly scene: Scene.Scene;
    readonly part: Part.Ref;
    readonly grab: Drag.Grab;
    readonly boxes: ReadonlyMap<string, Box>;
    readonly coll: (key: string) => Coll | undefined;
    readonly own: Coll;
    readonly i: number;
    readonly element: Rec;
    readonly label: string;
    readonly home: Box | undefined;
    /** The part's siblings (sharing its parent) that the scene draws, the part among them. */
    readonly placed: ReadonlyArray<Placed>;
}
/**
 * One choice, keyed and worded as itself (so a spec reached with no target keys it the same), its target where
 * `guess` says until its state is drawn.
 */
export declare const fixed: <M>(choice: Choice, guess?: Point) => Drag.Spec<M, Choice>;
export declare const center: (b: Box) => Point;
export declare const boxSize: (b: Box, axis: "x" | "y") => number;
export declare const boxMid: (b: Box, axis: "x" | "y") => number;
/** A part's name: its label, else its key. */
export declare const nameOf: (c: Coll, j: number) => string;
/** Where a slot between two placed parts sits along `axis`: between them, `pad` past the one there is, or `fallback`. */
export declare const slotPos: (prev: Placed | undefined, nxt: Placed | undefined, axis: "x" | "y", pad: number, fallback: number) => number;
/** A slot in words: before the next part, after the one before it, or alone. */
export declare const slotWhere: (cx: Context, prev: Placed | undefined, nxt: Placed | undefined) => string;
/** The id-pointer to one of the grabbed part's fields. */
export declare const at: (cx: Context, field: string) => string;
/** The grabbed point when the part's box is centred on `c`. */
export declare const grabAt: (cx: Context, home: Box, c: Point) => Point;
/** What the gestures read for a press on `part`; undefined where the model has no such part. */
export declare const contextOf: (catalog: Part.Catalog, model: unknown, scene: Scene.Scene, part: Part.Ref, grab: Drag.Grab) => Context | undefined;
export {};
