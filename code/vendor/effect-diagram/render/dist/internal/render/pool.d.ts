/**
 * `Png.layerWasmPool`'s sessions: workers that each hold resvg in WASM, set up once with the session's fonts and
 * pictures, lent from a `Pool` one frame at a time. The pool is open while the session's scope is, and each worker is
 * terminated when it closes. Frames keep as many in flight as there are workers, in order (`Frames` maps with that
 * concurrency).
 *
 * A worker is a `Thread`: a Web Worker (`webThread`), or whatever a host starts (Node's `worker_threads`) that speaks
 * as one. A frame interrupted while its worker draws takes the worker with it: the worker is invalidated, so the pool
 * terminates it and starts another rather than lend it on with a stale answer on its way.
 */
import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import { PngError } from "./rasterizer.js";
import type { Session, SessionOptions } from "./rasterizer.js";
import type { Frame } from "./resvg.js";
import type { Request } from "./worker.js";
type Setup = Omit<Extract<Request, {
    readonly _tag: "Setup";
}>, "_tag">;
/**
 * A worker thread as a pool speaks to it: a message posted with what it hands over rather than copies, every message
 * and failure it answers with, and its end.
 */
export interface Thread {
    readonly post: (message: unknown, transfer: ReadonlyArray<Transferable>) => void;
    /** Where the thread's answers go from now on, replacing where they went before. */
    readonly listen: (onMessage: (data: unknown) => void, onError: (reason: string) => void) => void;
    readonly terminate: () => void;
}
/** A Web Worker as a `Thread`. */
export declare const webThread: (worker: Worker) => Thread;
/** `size` workers, each set up once; a frame drawn by whichever is free, its worker dropped if it is interrupted. */
export declare const poolSession: (spawn: () => Thread, size: number, setup: Setup) => Effect.Effect<{
    readonly render: (svg: string, images?: ReadonlyMap<string, Uint8Array>, target?: Uint8Array) => Effect.Effect<Frame, string>;
}, never, Scope.Scope>;
/** A pool's workers: how many, and how a host starts one (`layerWasmPool`'s `spawn`), Web Workers unless given. */
export interface Pooling {
    readonly size: number;
    readonly spawn: ((module: string) => Thread) | undefined;
}
/** A session over the pool's workers, each running the worker module beside this one. */
export declare const pooled: (wasm: WebAssembly.Module, fonts: ReadonlyArray<Uint8Array>, pool: Pooling, options: SessionOptions) => Effect.Effect<Session, PngError, Scope.Scope>;
export {};
