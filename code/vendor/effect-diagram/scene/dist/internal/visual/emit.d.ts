import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
import { type Laid } from "./laid.js";
import { type Drawn, type Sink } from "./links.js";
import { type Node } from "./node.js";
import type { EvaluateOptions } from "./visualTypes.js";
/** What Stage 2 needs of a preparation. */
export interface Prepared {
    readonly root: Laid;
    readonly look: Look.Look;
    readonly width: number;
    readonly height: number;
    /** Every id the tree gives: what a mark drawn beside a node's own steps aside from (`apart`). */
    readonly taken: ReadonlySet<string>;
}
interface Out extends Sink {
    readonly look: Look.Look;
    readonly groups: Array<Scene.Group>;
    readonly links: Array<Drawn>;
}
/** A subtree drawn with its top-left at a point, for a link's label or a callout's content, in the link's frame. */
export declare const visitAt: (l: Laid, x: number, y: number, group: string | undefined, frame: Scene.Matrix | undefined, o: EvaluateOptions, out: Out) => void;
/** The scene a prepared visual draws, with the live overrides. */
export declare const evaluate: (p: Prepared, o: EvaluateOptions) => Scene.Scene;
/**
 * `next` drawn at a preparation's layout, when it lays out as the visual prepared (`sameLayout`): each node painted
 * as `next` paints it, under the id Stage 1 gave it. Undefined when `next` lays out otherwise.
 */
export declare const repaint: (p: Prepared, next: Node) => Scene.Scene | undefined;
export {};
