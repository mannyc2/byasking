/**
 * Steps acting on the parts of whatever scene is showing. A name picks a mark by id, a part by key, or a group by id
 * (all it holds). Marks are hidden, faded and drawn one by one; a target that moves is held, for the moment, in a
 * group made for it: posed about its box, faded once, blurred, cut by a wipe, outside any such group an earlier step
 * made. Pure.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import { type Entrance, type State } from "./presets.js";
type Mark = Scene.Mark;
/** A target entering or leaving from `start` to `end`. */
export interface Vis {
    readonly kind: "reveal" | "hide";
    readonly start: number;
    readonly end: number;
    readonly name: string;
    readonly entrance: Entrance;
    /** Its place among every reveal and hide of the timeline, which keeps two at one time in the order given. */
    readonly order: number;
}
/** A target held in a group made for the moment, `id` naming it. */
export interface Wrap {
    readonly name: string;
    readonly id: string;
    readonly state: State;
}
/** What a scene's marks are to the reveals and hides: each mark's events, by its place; and the groups they name. */
export interface Named {
    readonly lists: ReadonlyArray<ReadonlyArray<Vis> | undefined>;
    readonly groups: ReadonlySet<string>;
}
/** Each mark's events, by its place in the scene, and the groups the events name; what a scene keeps while it shows. */
export declare const namedIn: (scene: Scene.Scene, vis: ReadonlyMap<string, ReadonlyArray<Vis>>) => Named;
/**
 * The scene with each target as its reveals and hides leave it at `time` (`named`, the scene's): gone, as drawn, or
 * on its way. Marks fade and lines draw one by one; a target that moves, or a group, is asked of `wraps` instead.
 */
export declare const visible: (scene: Scene.Scene, named: Named, time: number) => {
    readonly scene: Scene.Scene;
    readonly wraps: ReadonlyArray<Wrap>;
};
/**
 * The scene with each target held in a group made for it, in order: a later one holds an earlier one. A target that
 * names nothing in the scene is left.
 */
export declare const wrapAll: (scene: Scene.Scene, list: ReadonlyArray<Wrap>) => Scene.Scene;
/** The scene with `trim` of the open lines of what a name picks drawn, and every other mark dimmed by `dim`. */
export declare const touched: (scene: Scene.Scene, picks: (m: Mark) => boolean, trim: number | undefined, dim: number) => Scene.Scene;
/** Whether a mark is picked by a name: its id, a part it shows, or a group it sits in. */
export declare const picker: (scene: Scene.Scene, name: string) => (m: Mark) => boolean;
export {};
