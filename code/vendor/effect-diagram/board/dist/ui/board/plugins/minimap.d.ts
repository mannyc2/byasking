import type { BoardPlugin } from "../definition.js";
/**
 * The whole scene small in the board's corner, each part a box, with the rectangle the board's camera shows; a press
 * on it centres the camera there.
 * @stability experimental
 */
export declare const minimap: <M>() => BoardPlugin<M>;
