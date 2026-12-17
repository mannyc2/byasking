import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import type { AssetError } from "./assets.js";
import { Assets } from "./assets.js";
/**
 * A parsed web address as `allow` reads it: the parts of a `URL` it may decide on, written out so a program without
 * the DOM's types can name it. A `URL` is one.
 */
export interface WebAddress {
    readonly href: string;
    readonly origin: string;
    readonly protocol: string;
    readonly host: string;
    readonly hostname: string;
    readonly port: string;
    readonly pathname: string;
    readonly search: string;
}
/**
 * What `Assets.layerHttp` may fetch, and how much: `allow` is required, every other field has a default.
 * @stability unstable
 */
export interface HttpAssetsOptions {
    /** Which addresses may be fetched: asked of the first address and of every redirect. */
    readonly allow: (url: WebAddress) => boolean;
    /** The most redirects followed (`5`; never more than `10`). */
    readonly maxRedirects?: number | undefined;
    /** The most bytes a picture may have, counted as they stream in (`20 * 1024 * 1024`). */
    readonly maxBytes?: number | undefined;
    /** The most pixels a picture may have, read from its header before any decoder sees it (`64_000_000`). */
    readonly maxPixels?: number | undefined;
    /** How long one picture may take, redirects included (`"10 seconds"`). */
    readonly timeout?: Duration.Input | undefined;
    /** When to try again after a network failure or a 5xx (two tries more, exponentially apart from 200 ms). */
    readonly retry?: Schedule.Schedule<unknown, unknown> | undefined;
    /** How many addresses' pictures are kept (`128`). */
    readonly cacheCapacity?: number | undefined;
    /**
     * The addresses a name resolves to, each checked as an address written as an IP is, and handed to the client in
     * `PinnedHost` (none: names are not resolved here, and the client resolves them).
     */
    readonly resolveHost?: ((hostname: string) => Effect.Effect<ReadonlyArray<string>, AssetError>) | undefined;
}
/**
 * A host a request of `layerHttp` goes to, and the addresses checked for it, each in its one canonical form: IPv4 in
 * dotted decimal, IPv6 as its eight groups in hex.
 * @stability unstable
 */
export interface Pinned {
    /** The host as the address names it: a name, or an IP as the URL writes it. */
    readonly hostname: string;
    /** The addresses checked: the IP itself, or every address `resolveHost` gave the name. */
    readonly addresses: ReadonlyArray<string>;
}
declare const PinnedHost_base: Context.ServiceClass<PinnedHost, "effect-diagram/Assets/PinnedHost", Pinned>;
/**
 * The addresses `layerHttp` checked for the host of the request a client runs, in the context it runs the request in
 * (`Context.getOption(fiber.context, PinnedHost)` in an `HttpClient.make` runner). The library resolves no names and
 * opens no connections, so pinning is the client's: one that connects only to these addresses (the host kept for TLS
 * and `Host`) never reaches an address a name answers with when it is looked up again (DNS rebinding). A name is
 * handed over only when `resolveHost` resolved it.
 * @stability unstable
 */
export declare class PinnedHost extends /*#__PURE__*/ PinnedHost_base {
}
/**
 * Pictures from web addresses over the program's `HttpClient`, each checked six ways before a writer sees it (the
 * caller's `allow` on every hop, the host's addresses, the bytes' signature with SVG refused, size as it streams,
 * pixels from the header, and every refusal an `AssetError`), and kept once read. Raster data URLs decode in place,
 * held to the same signature, `maxBytes` and `maxPixels`; any other address is refused.
 * @stability unstable
 */
export declare const layerHttp: (options: HttpAssetsOptions) => Layer.Layer<Assets, never, HttpClient.HttpClient>;
export {};
