import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import type { Pooling } from "./pool.js";
import { PngError, Rasterizer } from "./rasterizer.js";
import type { Session, SessionOptions } from "./rasterizer.js";
export declare const WASM = "@resvg/resvg-wasm";
/** How many workers a pool takes: as given, else one fewer than the machine's cores. */
export declare const sizeOf: (size: number | undefined) => number;
export declare const wasmService: (pool: Pooling | undefined) => Effect.Effect<{
    readonly rasterize: (svg: string, options: import( "./rasterizer.js").RasterizeOptions) => Effect.Effect<Uint8Array, PngError>;
    readonly session?: ((options: SessionOptions) => Effect.Effect<Session, PngError, Scope.Scope>) | undefined;
}, never, Scope.Scope | FileSystem.FileSystem | Path.Path>;
/** Imported by a name the type checker does not follow. */
export declare const NATIVE = "@resvg/resvg-js";
export declare const nativeService: Effect.Effect<{
    readonly rasterize: (svg: string, options: import( "./rasterizer.js").RasterizeOptions) => Effect.Effect<Uint8Array, PngError>;
    readonly session?: ((options: SessionOptions) => Effect.Effect<Session, PngError, Scope.Scope>) | undefined;
}, never, Scope.Scope | FileSystem.FileSystem | Path.Path>;
/** A layer that builds only where `pkg` loads, so `layerAuto` falls through to the next. */
export declare const where: <E, R>(pkg: string, service: Effect.Effect<Rasterizer["Service"], E, R>) => Layer.Layer<Rasterizer, PngError | E, Exclude<R, Scope.Scope>>;
