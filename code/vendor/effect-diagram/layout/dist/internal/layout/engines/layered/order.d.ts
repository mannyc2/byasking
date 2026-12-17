import type { State } from "./state.js";
/** One barycentre sweep, down or up, then crossings; the best order so far is kept. */
export declare const sweep: (st: State, downward: boolean) => number;
/** Whether the order keeps the last scene's order across each rank. */
export declare const kept: (st: State) => boolean;
/** Restarts sweeps from the last scene's order, keeping a new one only with fewer crossings. */
export declare const restart: (st: State) => void;
