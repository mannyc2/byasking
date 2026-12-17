import * as Scene from "@effect-diagram/scene/Scene";
import * as D from "./draw.js";
import type { Placed } from "./graphArrange.js";
import type { Prep } from "./graphPrepare.js";
/**
 * A graph's board (kit/Draw's `Board`): lines and boxes in `marks`, labels and their backings `over` them, the boxes
 * labels keep clear of, the groups of a node drawn as one (a node with a picture), and what painting this draw found
 * (a group holding nothing, a line with no route, an end the look lacks): its own, never the preparation's, which a
 * form's `needs` and its draw share and a draw may be run on again.
 */
export type Canvas = D.Board;
/** An empty canvas, for one draw. */
export declare const canvas: () => Canvas;
/** Groups outermost first, with captions; then lines and their ends. */
export declare const paintGroupsAndLines: (p: Prep, at: Placed, c: Canvas) => void;
/** Nodes: outline, details and label. */
export declare const paintNodes: (p: Prep, at: Placed, c: Canvas) => void;
/** Edge labels: the engine's place first, then along the line and beside it, clear of nodes and each other. */
export declare const placeLabels: (p: Prep, at: Placed, c: Canvas) => void;
/** The frame: the title above, the notes below, points and problems; a mark past the margin shifts everything. */
export declare const frame: (p: Prep, at: Placed, c: Canvas) => Scene.Scene;
