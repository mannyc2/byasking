/**
 * A picture's kind and size read from its own bytes, before any decoder sees them: its kind from the whole signature
 * its format defines (PNG, JPEG, WebP, GIF, AVIF; SVG is none), its size from the header a decoder reads, so a header
 * cut short, out of place or smuggled past a marker is no size at all, never a small one. Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
/** The raster kinds a picture may be. */
export type Mime = "image/png" | "image/jpeg" | "image/webp" | "image/gif" | "image/avif";
/** A picture's own size, in pixels. */
type Size = Scene.Size;
/** A picture's kind from its signature; none for anything else, SVG included. */
export declare const mimeOf: (b: Uint8Array) => Mime | undefined;
/** A picture's own size from its header; none when the header does not read. */
export declare const sizeOf: (b: Uint8Array) => Size | undefined;
export {};
