import * as Option from "effect/Option";
import type { Flat } from "./outline.js";
import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Matrix = Scene.Matrix;
type Box = Scene.Box;
type Group = Scene.Group;
type Point = Scene.Point;
/** The point an origin names in a box: a named spot, a share of the box (`[u, v]`), or a point as it is. */
export declare const originIn: (origin: Scene.Origin | undefined, b: Box) => Point;
/** A pose about its origin in `box`: scaled, skewed and turned about the origin (CSS's order), then moved. */
export declare const poseMatrix: (pose: Scene.Pose, box: Box) => Matrix;
/** A mark's own map: its transform, then its pose about the box it has after that transform. */
export declare const markMatrix: (m: Mark) => Matrix | undefined;
/** The groups a mark sits in, root first; none when it names no group or one the scene does not have. */
export declare const groupsOf: (scene: Scene.Scene, m: Mark) => ReadonlyArray<Group>;
/** A group's map in its parent's space: its transform, then its pose about the box its marks take. */
export declare const groupMatrix: (scene: Scene.Scene, g: Group) => Matrix | undefined;
/**
 * The box of what a group holds in its parent's space: its own map applied (transform and pose), its parents' and the
 * camera's not. None (all zero) for a group the scene lacks or one that holds nothing.
 */
export declare const groupBounds: (scene: Scene.Scene, id: string) => Box;
/**
 * The camera a mark under this root group sees: the scene's, mixed toward none by the group's parallax (under 1, a
 * layer behind the world, which moves less; over 1, one nearer, which moves more).
 */
export declare const cameraFor: (scene: Scene.Scene, root: Group | undefined) => Matrix | undefined;
/** A mark's whole map: its own, then each group's from the innermost out, then the camera. */
export declare const worldMatrix: (scene: Scene.Scene, m: Mark) => Matrix | undefined;
/**
 * The clips of the groups a mark sits in, each where it is drawn (through the group's map, those around it and the
 * camera): nothing of the mark shows outside any of them. Kept per group.
 */
export declare const cutsOf: (scene: Scene.Scene, m: Mark) => ReadonlyArray<Flat>;
/** Whether any group of a scene is cut to a clip. */
export declare const cuts: (scene: Scene.Scene) => boolean;
/** Whether anything but a mark's own transform places it: a group, a pose or a camera. */
export declare const spaced: (scene: Scene.Scene) => boolean;
/**
 * The scene with each mark's whole map in its `transform` and its groups' opacity in its own, and no pose, group or
 * camera left to apply: itself when nothing but marks' transforms places them. Kept per scene; placing it again
 * changes nothing.
 */
export declare const placed: (scene: Scene.Scene) => Scene.Scene;
/** A mark's opacity as drawn: its own times each of its groups'. */
export declare const opacityOf: (scene: Scene.Scene, m: Mark) => number;
/** Where a point of the drawing shows in the viewport: through the camera. */
export declare const project: (scene: Scene.Scene, point: Point) => Point;
/** The point of the drawing that shows at a point of the viewport: back through the camera; none when the camera flattens it. */
export declare const unproject: (scene: Scene.Scene, point: Point) => Option.Option<Point>;
/** Some marks added as one group: each takes the group's id, they follow the scene's marks, and the group is listed. */
export declare const group: (scene: Scene.Scene, g: Group, marks: ReadonlyArray<Mark>) => Scene.Scene;
/** What a writer opens around a run of marks: the camera, a group (with what it is cut to, its effects and blend) or a layer. */
type Open = {
    readonly _tag: "Camera";
    readonly transform: Matrix;
} | {
    readonly _tag: "Group";
    readonly id: string;
    readonly transform?: Matrix;
    readonly opacity?: number;
    readonly clip?: Scene.ClipShape;
    readonly effect?: string | ReadonlyArray<string>;
    readonly blend?: Scene.BlendMode;
} | {
    readonly _tag: "Layer";
    readonly id: string;
};
/** One mark drawn with a pose: the map its own element takes (its transform, then its pose). */
export interface Posed {
    /** A mark with its pose. */
    readonly _tag: "Posed";
    /** The mark, drawn in its own coordinates. */
    readonly mark: Mark;
    /** The map its element takes: its transform, then its pose. */
    readonly transform: Matrix;
}
/** A scene as writers draw it: marks in order, each run of a group (or layer) in one node, world runs in the camera. */
export type Nested = Mark | Posed | (Open & {
    readonly children: ReadonlyArray<Nested>;
});
/** The scene's marks as writers draw them, each consecutive run of a group, a layer or the camera opened once. */
export declare const nested: (scene: Scene.Scene) => ReadonlyArray<Nested>;
export {};
