import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Board from "../../Board.js";
type Placing = Pick<Board.State<unknown>, "camera" | "scene">;
/** The camera's map of the scene into the view's px, as SVG's `transform`; none at home. */
export declare const transformOf: (s: Placing) => string | undefined;
/** The camera's map as CSS for a layer the drawing's size: the move in percent of the box, then the turn and zoom. */
export declare const cssTransformOf: (s: Placing) => string;
/** The box of the scene the camera shows: the view's corners read back through it. */
export declare const shownBox: (s: Placing) => Scene.Box;
export {};
