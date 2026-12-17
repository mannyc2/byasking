import * as Layer from "effect/Layer";
/** A source of animation frames: `listen` calls its listener on each frame until the function it returns is called. */
export interface Frames {
    readonly listen: (listener: (time: number) => void) => () => void;
}
/** The frame clock on `frames`, for everything inside: listened to while its ticks are read. */
export declare const layerUi: (frames: Frames) => Layer.Layer<never>;
