/**
 * A worker of `Png.layerWasmPool`. `run` answers its pool: one `Setup` (resvg's compiled WASM, the fonts, the
 * pictures, the scale and the format), then a frame per `Render` with any pictures that frame alone draws, its bytes
 * handed back without a copy: into the buffer the pool handed over with it when there is one (the pool's buffers go
 * back and forth, so the frames of a video reuse them). The pool starts a worker from a one-line module that imports
 * this one and calls `run` (a host's thread hands it its port), so importing it does nothing. Plain: a worker carries
 * no Effect runtime: it checks each message against the pool's `Request` schema and answers in plain JS.
 */
import * as Schema from "effect/Schema";
import { drawFrame, FACE } from "./resvg.js";
/** Pictures by address, as a message carries them. */
const Images = /*#__PURE__*/ Schema.Array(/*#__PURE__*/ Schema.Tuple([Schema.String, Schema.Uint8Array]));
/** What the pool asks: to set up once, then to draw a frame. */
export const Request = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.TaggedStruct("Setup", {
        wasm: /*#__PURE__*/ Schema.instanceOf(WebAssembly.Module),
        fonts: /*#__PURE__*/ Schema.Array(Schema.Uint8Array),
        images: Images,
        scale: Schema.Finite,
        format: /*#__PURE__*/ Schema.Literals(["rgba", "png"])
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Render", {
        svg: Schema.String,
        /** Pictures for this frame alone, beside the setup's. */
        images: /*#__PURE__*/ Schema.optional(Images),
        /** A buffer handed over for the frame's raw pixels, when it is exactly their size: filled and handed back. */
        target: /*#__PURE__*/ Schema.optional(Schema.Uint8Array)
    })
]);
/** What a worker answers: it is set up, a frame, or why it failed. */
export const Reply = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.TaggedStruct("Ready", {}),
    /*#__PURE__*/ Schema.TaggedStruct("Done", {
        data: Schema.Uint8Array,
        width: Schema.Finite,
        height: Schema.Finite,
        filled: /*#__PURE__*/ Schema.optional(Schema.Boolean)
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Failed", { reason: Schema.String })
]);
/** Whether a message is one the pool sends: checked before the worker acts on it. */
const isRequest = /*#__PURE__*/ Schema.is(Request);
const reasonOf = (e) => (e instanceof Error ? e.message : String(e));
/** Answers the pool until it is terminated, on `port` (a host's thread's: Node's `parentPort`) or its global scope. */
export const run = (port) => {
    const io = port ?? self;
    let draw;
    const reply = (r, transfer = []) => io.postMessage(r, transfer);
    const setUp = (m) => import("@resvg/resvg-wasm").then((resvg) => resvg.initWasm(m.wasm).then(() => {
        const setup = { format: m.format, images: new Map(m.images) };
        const font = {
            fontBuffers: [...m.fonts],
            defaultFontFamily: FACE,
            sansSerifFamily: FACE,
            monospaceFamily: FACE
        };
        const parse = (svg) => new resvg.Resvg(svg, { fitTo: { mode: "zoom", value: m.scale }, font });
        draw = (svg, extra, target) => drawFrame(parse, setup, svg, extra, target);
        reply({ _tag: "Ready" });
    })).catch((e) => reply({ _tag: "Failed", reason: reasonOf(e) }));
    io.addEventListener("message", (event) => {
        const m = event.data;
        if (!isRequest(m))
            return reply({ _tag: "Failed", reason: "the worker was asked something it does not read" });
        if (m._tag === "Setup")
            return void setUp(m);
        if (draw === undefined)
            return reply({ _tag: "Failed", reason: "the worker was asked to draw before its setup" });
        try {
            const frame = draw(m.svg, m.images === undefined ? undefined : new Map(m.images), m.target);
            reply({ _tag: "Done", ...frame }, frame.data.buffer instanceof ArrayBuffer ? [frame.data.buffer] : []);
        }
        catch (e) {
            reply({ _tag: "Failed", reason: reasonOf(e) });
        }
    });
};
