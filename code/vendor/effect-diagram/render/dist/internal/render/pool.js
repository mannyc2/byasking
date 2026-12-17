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
import * as Url from "effect/http/Url";
import * as Pool from "effect/Pool";
import * as Schema from "effect/Schema";
import * as String from "effect/String";
import * as Transferable from "effect/workers/Transferable";
import { badScale, failed, PngError } from "./rasterizer.js";
import { Reply } from "./worker.js";
/** A Web Worker as a `Thread`. */
export const webThread = (worker) => ({
    post: (message, transfer) => worker.postMessage(message, [...transfer]),
    listen: (onMessage, onError) => {
        worker.onmessage = (e) => onMessage(e.data);
        worker.onerror = (e) => onError(e.message === "" ? "a worker failed" : e.message);
    },
    terminate: () => worker.terminate()
});
/** Whether a message is an answer a worker gives, checked before the pool reads it. */
const isReply = /*#__PURE__*/ Schema.is(Reply);
/** One request to a worker and its reply; a worker answers one at a time, as the pool lends it to one fiber. */
const ask = (thread, request, transfer = []) => Effect.callback((resume) => {
    thread.listen((data) => resume(isReply(data) ? Effect.succeed(data) : Effect.fail("a worker answered something else")), (reason) => resume(Effect.fail(reason)));
    thread.post(request, transfer);
});
/**
 * What a render request hands over rather than copies: the frame's buffer, which goes to the worker and comes back
 * filled the same way (`Transferable.Uint8Array`'s transfer: the buffer behind the bytes).
 */
const transfersOf = (target) => {
    if (target === undefined)
        return [];
    const collector = Transferable.makeCollectorUnsafe();
    collector.addAllUnsafe([target.buffer]);
    return collector.clearUnsafe();
};
const unexpected = (r, due) => r._tag === "Failed" ? r.reason : `a worker answered ${r._tag} when ${due} was due`;
const ready = (r) => r._tag === "Ready" ? Effect.void : Effect.fail(unexpected(r, "Ready"));
const done = (r) => r._tag === "Done" ? Effect.succeed(r) : Effect.fail(unexpected(r, "Done"));
/** A worker spawned and set up, terminated when the pool lets it go. */
const worker = (spawn, setup) => Effect.acquireRelease(Effect.sync(spawn), (w) => Effect.sync(() => w.terminate())).pipe(Effect.tap((w) => Effect.flatMap(ask(w, { _tag: "Setup", ...setup }), ready)));
/** `size` workers, each set up once; a frame drawn by whichever is free, its worker dropped if it is interrupted. */
export const poolSession = (spawn, size, setup) => Effect.map(Pool.make({ acquire: worker(spawn, setup), size }), (pool) => ({
    render: (svg, images, target) => Effect.scoped(Effect.flatMap(Pool.get(pool), (w) => ask(w, { _tag: "Render", svg, images: images === undefined ? undefined : [...images], target }, transfersOf(target)).pipe(Effect.onInterrupt(() => Pool.invalidate(pool, w)), Effect.flatMap(done))))
}));
/** Web Workers, each started from a one-line module that imports the worker at `href` and runs it. */
const webSpawn = (href) => Effect.gen(function* () {
    if (typeof Worker === "undefined") {
        return yield* new PngError({
            reason: "layerWasmPool needs Web Workers (Bun, Deno or a browser) or a host's spawn: use layerWasm"
        });
    }
    // A URL's text holds no quote: it is percent-encoded, so it is written into the module as it is.
    const boot = yield* Effect.acquireRelease(Effect.sync(() => URL.createObjectURL(new Blob([`import { run } from "${href}"; run()`], { type: "text/javascript" }))), (url) => Effect.sync(() => URL.revokeObjectURL(url)));
    return () => webThread(new Worker(boot, { type: "module" }));
});
/** A session over the pool's workers, each running the worker module beside this one. */
export const pooled = (wasm, fonts, pool, options) => Effect.gen(function* () {
    const invalid = badScale(options.scale);
    if (invalid !== undefined)
        return yield* invalid;
    // The worker beside this module, as source (.ts) or as built (.js).
    const ext = String.endsWith(".ts")(import.meta.url) ? "ts" : "js";
    const worker = yield* Effect.mapError(Effect.fromResult(Url.fromString(`./worker.${ext}`, import.meta.url)), failed);
    const host = pool.spawn;
    const spawn = host === undefined ? yield* webSpawn(worker.href) : () => host(worker.href);
    const session = yield* poolSession(spawn, pool.size, {
        wasm,
        fonts,
        images: [...(options.images ?? [])],
        scale: options.scale,
        format: options.format
    });
    return {
        concurrency: pool.size,
        render: (svg, images, target) => Effect.mapError(session.render(svg, images, target), (reason) => new PngError({ reason }))
    };
});
