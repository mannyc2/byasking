import type { BoardPlugin } from "../definition.js";
/** A zoom in the toolbar's words: the camera's zoom in percent, rounded. */
export declare const zoomWords: (zoom: number) => string;
/**
 * The board's zoom in its toolbar, in percent, with buttons that zoom out, in and back to 1 as the keys `-`, `+` and
 * `0` do on the board.
 * @stability experimental
 */
export declare const zoomHud: <M>() => BoardPlugin<M>;
