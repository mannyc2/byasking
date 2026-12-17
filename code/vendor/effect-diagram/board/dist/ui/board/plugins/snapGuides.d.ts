import type * as Scene from "@effect-diagram/scene/Scene";
import type { BoardPlugin } from "../definition.js";
/**
 * A guide: `x` a line down at `at` from `from` to `to`, `y` a line across. In the scene's units.
 * @stability experimental
 */
export interface Guide {
    readonly axis: "x" | "y";
    readonly at: number;
    readonly from: number;
    readonly to: number;
}
/**
 * The guides for a part held in a scene, the camera at `zoom`: each line of another part that one of the held part's
 * lies on, within half a screen px, once, running over every box that lines up on it.
 * @stability experimental
 */
export declare const guidesOf: (scene: Scene.Scene, held: string, zoom: number) => ReadonlyArray<Guide>;
/**
 * Guide lines over the board while a drag's preview lines the held part up with another part.
 * @stability experimental
 */
export declare const snapGuides: <M>() => BoardPlugin<M>;
