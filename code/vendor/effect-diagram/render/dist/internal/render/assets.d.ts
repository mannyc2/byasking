/**
 * Pictures for the writers that carry them, with no file system: the `Assets` service (a picture's kind and size read
 * from its bytes by `imageHeader.ts`), the resolution the writers read (`pictures`, `resolveAll`, `findAll`) and the
 * memory layer. The
 * file layer is `assetFiles.ts`, so a page that writes SVG (a board among them) loads no `FileSystem` or `Path`.
 * `Assets.ts` re-exports both.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Request from "effect/Request";
import * as Schema from "effect/Schema";
import type { Mime } from "./imageHeader.js";
declare const AssetError_base: Schema.Class<AssetError, Schema.TaggedStruct<"AssetError", {
    readonly href: Schema.String;
    readonly reason: Schema.String;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/render/AssetError": unique symbol;
}>;
export declare class AssetError extends /*#__PURE__*/ AssetError_base {
}
/** A picture's bytes and their kind, read from the bytes themselves. */
export interface Resolved {
    readonly bytes: Uint8Array;
    readonly mime: Mime;
}
declare const Assets_base: Context.ServiceClass<Assets, "effect-diagram/Assets/Assets", {
    readonly resolve: (href: string) => Effect.Effect<Resolved, AssetError>;
    readonly probe: (href: string) => Effect.Effect<Scene.Size, AssetError>;
}>;
/** Pictures by address: their bytes, and their size from their header. */
export declare class Assets extends /*#__PURE__*/ Assets_base {
}
/** An address refused, and why: the address shortened for messages. */
export declare const refuse: (href: string, reason: string) => AssetError;
/** What a layer asks of every picture's bytes, a data URL's too, before it serves them: these bytes, or why not. */
type Check = (href: string, bytes: Uint8Array) => Effect.Effect<Uint8Array, AssetError>;
declare const ResolveImage_base: new <A extends Record<string, any>, Success, Error = never, Services = never>(args: import("effect/Types").Equals<Omit<A, "~effect/Request">, {}> extends true ? void : { readonly [P in keyof A as P extends "_tag" | "~effect/Request" ? never : P]: A[P]; }) => Request.Request<Success, Error, Services> & Readonly<A> & {
    readonly _tag: "ResolveImage";
};
/**
 * A picture asked for by its address: the request `Assets.resolve` makes of a layer's resolver. Equal requests (the
 * same address) are one: asked together in a batch or again in a later frame, the layer reads the address once.
 */
export declare class ResolveImage extends /*#__PURE__*/ ResolveImage_base<{
    readonly href: string;
}, Resolved, AssetError> {
}
/**
 * The service over `load`: each address read once through a `RequestResolver` whose requests are kept in a cache
 * (`RequestResolver.asCache`), so lookups asked at once are one read and a later frame's lookup is none; what reads is
 * kept, and what fails is tried again next time (a failure is kept for no time, which `withCache` cannot say). `check`
 * is asked of every picture's bytes, a raster data URL's (decoded here, never through `load`) among them.
 */
export declare const make: (load: (href: string) => Effect.Effect<Uint8Array, AssetError>, capacity?: number, check?: Check) => Effect.Effect<{
    readonly resolve: (href: string) => Effect.Effect<Resolved, AssetError>;
    readonly probe: (href: string) => Effect.Effect<Scene.Size, AssetError>;
}, never, never>;
/**
 * Pictures from a map of addresses to bytes: tests, and pages that hold their pictures.
 * @stability unstable
 */
export declare const layerMemory: (pictures: ReadonlyMap<string, Uint8Array> | Readonly<Record<string, Uint8Array>>) => Layer.Layer<Assets>;
/**
 * Every picture a scene's images name, through the program's `Assets` when it has one: each address's bytes and kind,
 * those nothing resolves left out with a warning (they draw as placeholders). Raster data URLs need no service.
 */
export declare const pictures: (scene: Scene.Scene) => Effect.Effect<ReadonlyMap<string, Resolved>>;
/**
 * The pictures at `hrefs`, as `pictures` reads a scene's: through the program's `Assets` when it has one, those
 * nothing resolves left out with a warning. `Frames` reads every picture of a video's frames this way, once.
 */
export declare const resolveAll: (hrefs: ReadonlyArray<string>) => Effect.Effect<ReadonlyMap<string, Resolved>>;
/** What `findAll` reads: each picture that resolves, and each address nothing resolves with why. */
export interface Found {
    readonly pictures: ReadonlyMap<string, Resolved>;
    readonly missing: ReadonlyMap<string, AssetError>;
}
/**
 * The pictures at `hrefs`, read as `resolveAll` reads them, and each address nothing resolves with why, both keyed by
 * the address. Nothing is logged: the caller reports the misses (an agent's answer has a `missing-image` problem each).
 * @stability unstable
 */
export declare const findAll: (hrefs: ReadonlyArray<string>) => Effect.Effect<Found>;
export {};
