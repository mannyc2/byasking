import { type State } from "./state.js";
/** One positioning pass over every layer, pulling each node toward its neighbours (mode 0 up, 1 down, 2 both). */
export declare const position: (st: State, mode: number) => number;
/** Each rank packed from zero, its nodes a gap apart: where positioning starts. */
export declare const pack: (st: State) => void;
/** Whether the placement keeps to the last scene's, up to one shift; if not, anchors each node to where it was. */
export declare const still: (st: State) => boolean;
/** `Align` across the flow, then verifies aligns, pins and `Order` across against final positions. */
export declare const alignAcross: (st: State) => void;
/**
 * Positions along the flow, layer by layer: a pinned node where it is pinned when the layer before allows, another
 * in the middle of its rank's band, or at the band's start or end when an `Align` along the flow asks. An `Align`
 * whose parts' sides still differ (a pin, another rule, another rank) is unmet.
 */
export declare const along: (st: State) => {
    layerH: Float64Array<ArrayBuffer>;
    width: number;
    height: number;
};
