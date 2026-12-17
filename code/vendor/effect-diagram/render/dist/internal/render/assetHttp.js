/**
 * Pictures from the web: `Assets.layerHttp`, over the program's `HttpClient`, in a module of its own so a page that
 * reads no web address loads no HTTP client. Every address passes six checks before its bytes reach a writer:
 *
 * 1. the caller's `allow` on the address, and again on every redirect, which is followed here, by hand, never by the
 *    client (fetch is asked for `redirect: "manual"`), at most `maxRedirects` times;
 * 2. the host: an address written as an IP is refused when it is loopback, link-local, private (RFC 1918), unique-local,
 *    shared, multicast or reserved, in any form a socket reads (octal and hex IPv4, IPv4 carried in IPv6), as is
 *    `localhost`; with `resolveHost`, every address a name resolves to is checked the same way; and the addresses
 *    checked are handed to the client (`PinnedHost`), for it to connect to;
 * 3. the bytes' own signature, never `Content-Type`: PNG, JPEG, GIF or WebP, and SVG or XML (anything that opens with
 *    `<`) refused whatever the label says;
 * 4. size, counted as the body streams in and cut past `maxBytes` (`Content-Length` is never trusted, only used to
 *    refuse early), and every response released as its hop ends (`HttpClient.withScope`): a redirect, a refusal or a
 *    body cut short aborts its request, so no connection waits on a collector;
 * 5. pixels, read from the header (PNG IHDR, JPEG SOF, GIF, WebP) before any decoder sees the bytes: past `maxPixels`,
 *    refused;
 * 6. each refusal and each network failure an `AssetError` naming the address and why.
 *
 * What reads is kept (`RequestResolver.asCache`, `cacheCapacity` addresses), so the frames of a video fetch a picture
 * once and lookups asked at once are one fetch; what fails is tried again next time.
 *
 * The library resolves no names and opens no connections itself (it reads no platform): a host that wants every
 * address a name resolves to checked passes `resolveHost` (the command's host through its own resolver), and a host
 * that wants the connection pinned to the addresses checked, so a name that answers otherwise when looked up again
 * (DNS rebinding) is never reached, gives a client that connects only to the addresses `PinnedHost` hands it. A
 * client that resolves the name again itself, as fetch does, is checked but not pinned.
 */
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as Headers from "effect/http/Headers";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Url from "effect/http/Url";
import * as Layer from "effect/Layer";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schedule from "effect/Schedule";
import * as Stream from "effect/Stream";
import { canonicalIp, isLocalName, isPublicIp, readIp } from "./assetAddress.js";
import { Assets, make, refuse } from "./assets.js";
import { mimeOf, sizeOf } from "./imageHeader.js";
/**
 * The addresses `layerHttp` checked for the host of the request a client runs, in the context it runs the request in
 * (`Context.getOption(fiber.context, PinnedHost)` in an `HttpClient.make` runner). The library resolves no names and
 * opens no connections, so pinning is the client's: one that connects only to these addresses (the host kept for TLS
 * and `Host`) never reaches an address a name answers with when it is looked up again (DNS rebinding). A name is
 * handed over only when `resolveHost` resolved it.
 * @stability unstable
 */
export class PinnedHost extends /*#__PURE__*/ Context.Service()("effect-diagram/Assets/PinnedHost") {
}
const MIB = 1024 * 1024;
/** The most redirects any options may ask to follow. */
const MOST_REDIRECTS = 10;
/** The kinds fetched: no AVIF, which no header check here reads before decoding. */
const FETCHED = /*#__PURE__*/ new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
// Fetching ------------------------------------------------------------------------------------------------------------
const REDIRECTS = /*#__PURE__*/ new Set([301, 302, 303, 307, 308]);
/** The bytes as they stream in, cut once they pass `most`. */
const bounded = (href, response, most) => Effect.map(Stream.runFoldEffect(Stream.mapError(response.stream, (e) => refuse(href, `its body did not arrive: ${e.message}`)), () => ({ chunks: [], size: 0 }), (acc, chunk) => {
    const size = acc.size + chunk.length;
    if (size > most)
        return Effect.fail(refuse(href, `it is larger than ${most} bytes`));
    acc.chunks.push(chunk);
    return Effect.succeed({ chunks: acc.chunks, size });
}), ({ chunks, size }) => {
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
    }
    return bytes;
});
/** Whether the bytes open with `<` (after a byte-order mark and white space): SVG, XML or HTML. */
const isMarkup = (bytes) => {
    let at = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
    while (at < bytes.length && (bytes[at] === 0x20 || bytes[at] === 0x09 || bytes[at] === 0x0a || bytes[at] === 0x0d)) {
        at++;
    }
    return bytes[at] === 0x3c;
};
/** The bytes, if they are a picture this layer passes on: its kind from its signature, its pixels from its header. */
const vetted = (href, bytes, maxPixels) => {
    if (isMarkup(bytes))
        return Effect.fail(refuse(href, "it is SVG or XML, which is never fetched, whatever its label"));
    const mime = mimeOf(bytes);
    if (mime === undefined || !FETCHED.has(mime)) {
        return Effect.fail(refuse(href, "it is not a PNG, JPEG, GIF or WebP picture, whatever its label"));
    }
    const size = sizeOf(bytes);
    if (size === undefined)
        return Effect.fail(refuse(href, "its size does not read from its header"));
    if (size.width * size.height > maxPixels) {
        return Effect.fail(refuse(href, `it is ${size.width}×${size.height}, more than ${maxPixels} pixels`));
    }
    return Effect.succeed(bytes);
};
/**
 * Pictures from web addresses over the program's `HttpClient`, each checked six ways before a writer sees it (the
 * caller's `allow` on every hop, the host's addresses, the bytes' signature with SVG refused, size as it streams,
 * pixels from the header, and every refusal an `AssetError`), and kept once read. Raster data URLs decode in place,
 * held to the same signature, `maxBytes` and `maxPixels`; any other address is refused.
 * @stability unstable
 */
export const layerHttp = (options) => Layer.effect(Assets, Effect.gen(function* () {
    const maxRedirects = Number.clamp(options.maxRedirects ?? 5, { minimum: 0, maximum: MOST_REDIRECTS });
    const maxBytes = options.maxBytes ?? 20 * MIB;
    const maxPixels = options.maxPixels ?? 64_000_000;
    const timeout = options.timeout ?? Duration.seconds(10);
    const given = yield* HttpClient.HttpClient;
    // Every request the client sends (each try again included) belongs to the scope of the hop that sent it, and is
    // aborted when that scope closes: a response this layer does not read to its end (a redirect, a refusal, a body
    // past `maxBytes`) releases its connection then, not when a collector finds it.
    const client = HttpClient.withScope(options.retry === undefined
        ? HttpClient.retryTransient(given, { schedule: Schedule.exponential(Duration.millis(200)), times: 2 })
        : HttpClient.retryTransient(given, { schedule: options.retry }));
    // The client is asked to leave redirects to this layer: fetch follows them itself unless told not to.
    const manual = Effect.map(Effect.serviceOption(FetchHttpClient.RequestInit), (given) => ({ ...Option.getOrUndefined(given), redirect: "manual" }));
    /**
     * Whether `url` may be fetched (allowed, on the web, without credentials, and on a public address), and the
     * addresses checked for its host: none for a name when no `resolveHost` resolves it.
     */
    const vet = (href, url) => Effect.gen(function* () {
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            return yield* refuse(href, `${url.protocol} is not fetched: only http and https are`);
        }
        if (url.username !== "" || url.password !== "")
            return yield* refuse(href, "it carries credentials");
        if (!options.allow(url))
            return yield* refuse(href, `${url.host} is not allowed`);
        if (isLocalName(url.hostname))
            return yield* refuse(href, `${url.hostname} is this machine`);
        const literal = readIp(url.hostname);
        if (Option.isSome(literal)) {
            if (!isPublicIp(literal.value))
                return yield* refuse(href, `${url.hostname} is not a public address`);
            return Option.some({ hostname: url.hostname, addresses: [canonicalIp(literal.value)] });
        }
        if (options.resolveHost === undefined)
            return Option.none();
        const addresses = yield* options.resolveHost(url.hostname);
        if (addresses.length === 0)
            return yield* refuse(href, `${url.hostname} resolves to no address`);
        const read = Array.map(addresses, (a) => [a, readIp(a)]);
        const inner = Array.findFirst(read, ([, ip]) => !Option.exists(ip, isPublicIp));
        if (Option.isSome(inner)) {
            return yield* refuse(href, `${url.hostname} resolves to ${inner.value[0]}, which is not a public address`);
        }
        return Option.some({
            hostname: url.hostname,
            addresses: Array.map(Array.getSomes(Array.map(read, ([, ip]) => ip)), canonicalIp)
        });
    });
    /** The response to a GET of `url`, the addresses checked for its host handed to the client. */
    const get = (href, url, pinned) => {
        const request = HttpClientRequest.get(url, { headers: { accept: "image/png,image/jpeg,image/gif,image/webp" } });
        const sent = client.execute(request).pipe(Effect.provideServiceEffect(FetchHttpClient.RequestInit, manual), Effect.mapError((e) => refuse(href, `it did not load: ${e.message}`)));
        return Option.match(pinned, { onNone: () => sent, onSome: (p) => Effect.provideService(sent, PinnedHost, p) });
    };
    /**
     * One hop: the picture's bytes, or the address it redirects to, its requests released as it ends, whatever they
     * answered.
     */
    const hop = (href, url, hops) => Effect.scoped(Effect.gen(function* () {
        const response = yield* get(href, url, yield* vet(href, url));
        if (REDIRECTS.has(response.status)) {
            if (hops >= maxRedirects)
                return yield* refuse(href, `it redirects more than ${maxRedirects} times`);
            const location = Headers.get(response.headers, "location");
            if (Option.isNone(location))
                return yield* refuse(href, `it answered ${response.status} with no Location`);
            const next = Url.fromString(location.value, url);
            if (Result.isFailure(next))
                return yield* refuse(href, `its redirect ${location.value} does not read`);
            return { _tag: "Redirect", url: next.success };
        }
        if (!Number.between(response.status, { minimum: 200, maximum: 299 })) {
            return yield* refuse(href, `it answered ${response.status}`);
        }
        const declared = Option.flatMap(Headers.get(response.headers, "content-length"), (n) => Option.fromUndefinedOr(globalThis.Number.isFinite(+n) ? +n : undefined));
        if (Option.isSome(declared) && declared.value > maxBytes) {
            return yield* refuse(href, `it says it is ${declared.value} bytes, more than ${maxBytes}`);
        }
        return { _tag: "Bytes", bytes: yield* bounded(href, response, maxBytes) };
    }));
    const load = (href) => Effect.gen(function* () {
        let url = yield* Effect.fromResult(Result.mapError(Url.fromString(href), () => refuse(href, "it is not a web address")));
        let hops = 0;
        while (true) {
            const next = yield* hop(href, url, hops);
            if (next._tag === "Bytes")
                return next.bytes;
            url = next.url;
            hops = hops + 1;
        }
    }).pipe(Effect.timeoutOrElse({
        duration: timeout,
        orElse: () => Effect.fail(refuse(href, `it took longer than ${Duration.format(Duration.fromInputUnsafe(timeout))}`))
    }));
    return yield* make((href) => (/^https?:/i.test(href) ? load(href) : Effect.fail(refuse(href, "layerHttp fetches web addresses"))), options.cacheCapacity ?? 128, 
    // Every picture, a data URL's too, which no fetch counted: its size, its signature and its pixels.
    (href, bytes) => bytes.length > maxBytes
        ? Effect.fail(refuse(href, `it is larger than ${maxBytes} bytes`))
        : vetted(href, bytes, maxPixels));
}));
