/**
 * A worker of `Png.layerWasmPool`. `run` answers its pool: one `Setup` (resvg's compiled WASM, the fonts, the
 * pictures, the scale and the format), then a frame per `Render` with any pictures that frame alone draws, its bytes
 * handed back without a copy: into the buffer the pool handed over with it when there is one (the pool's buffers go
 * back and forth, so the frames of a video reuse them). The pool starts a worker from a one-line module that imports
 * this one and calls `run` (a host's thread hands it its port), so importing it does nothing. Plain: a worker carries
 * no Effect runtime: it checks each message against the pool's `Request` schema and answers in plain JS.
 */
import * as Schema from "effect/Schema";
/** What the pool asks: to set up once, then to draw a frame. */
export declare const Request: Schema.Union<readonly [Schema.TaggedStruct<"Setup", {
    readonly wasm: Schema.instanceOf<WebAssembly.Module, unknown>;
    readonly fonts: Schema.$Array<Schema.Uint8Array>;
    readonly images: Schema.$Array<Schema.Tuple<readonly [Schema.String, Schema.Uint8Array]>>;
    readonly scale: Schema.Finite;
    readonly format: Schema.Literals<readonly ["rgba", "png"]>;
}>, Schema.TaggedStruct<"Render", {
    readonly svg: Schema.String;
    /** Pictures for this frame alone, beside the setup's. */
    readonly images: Schema.optional<Schema.$Array<Schema.Tuple<readonly [Schema.String, Schema.Uint8Array]>>>;
    /** A buffer handed over for the frame's raw pixels, when it is exactly their size: filled and handed back. */
    readonly target: Schema.optional<Schema.Uint8Array>;
}>]>;
export type Request = typeof Request.Type;
/** What a worker answers: it is set up, a frame, or why it failed. */
export declare const Reply: Schema.Union<readonly [Schema.TaggedStruct<"Ready", {}>, Schema.TaggedStruct<"Done", {
    readonly data: Schema.Uint8Array;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly filled: Schema.optional<Schema.Boolean>;
}>, Schema.TaggedStruct<"Failed", {
    readonly reason: Schema.String;
}>]>;
export type Reply = typeof Reply.Type;
/** Answers the pool until it is terminated, on `port` (a host's thread's: Node's `parentPort`) or its global scope. */
export declare const run: (port?: MessagePort) => void;
