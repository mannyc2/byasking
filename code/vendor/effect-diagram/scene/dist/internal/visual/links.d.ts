import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
import type { Laid } from "./laid.js";
import type { EvaluateOptions } from "./visualTypes.js";
/** Where every node is at rest, and the maps of those posed. */
interface Live {
    readonly boxes: Map<Laid, Scene.Box>;
    readonly matrices: Map<Laid, Scene.Matrix>;
}
/** A link met on the way down, drawn once every node is placed. */
export interface Drawn {
    readonly l: Laid;
    readonly group: string | undefined;
    /** The map of the frame the link is drawn in (the poses of the groups around it): none when nothing poses them. */
    readonly frame: Scene.Matrix | undefined;
}
/** Where marks go, and the ids the tree gives, which a mark drawn beside a node's own steps aside from. */
export interface Sink {
    readonly marks: Array<Scene.Mark>;
    readonly live: Live;
    readonly taken: ReadonlySet<string>;
}
/** Marks drawn beside a node's own (its markers), each under the id `Ids.apart` gives it. */
export declare const beside: (taken: ReadonlySet<string>, marks: ReadonlyArray<Scene.Mark>) => ReadonlyArray<Scene.Mark>;
/** Draws a subtree with its top-left at a point, in a group whose frame has the given map. */
export type VisitAt<S extends Sink> = (l: Laid, x: number, y: number, group: string | undefined, frame: Scene.Matrix | undefined, o: EvaluateOptions, out: S) => void;
/** A link drawn: a connector or a callout. */
export declare const drawLink: <S extends Sink>(d: Drawn, look: Look.Look, o: EvaluateOptions, out: S, visitAt: VisitAt<S>) => void;
export {};
