import * as Schema_ from "effect/Schema";
import type * as Scene from "./Scene.js";
/** A viewport's brand: an own string key every viewport carries, so a spread keeps it. `isViewport` checks it. */
export declare const TypeId: "~effect-diagram/scene/Viewport";
/** The type of a viewport's brand. */
export type TypeId = typeof TypeId;
/** Margins in px a viewport keeps text out of, from each edge; 0 when not given. */
export interface Margins {
    /** Kept clear from the top edge, in px. */
    readonly top?: number | undefined;
    /** Kept clear from the right edge, in px. */
    readonly right?: number | undefined;
    /** Kept clear from the bottom edge, in px. */
    readonly bottom?: number | undefined;
    /** Kept clear from the left edge, in px. */
    readonly left?: number | undefined;
}
/** How a scene of another size takes a viewport: whole inside it, filling it, or as it is. */
export type FitMode = "contain" | "cover" | "none";
/** A fixed viewport: its size in px, how a scene fits it, what shows behind it and the margins text keeps out of. */
export interface Viewport {
    /** The viewport's brand. */
    readonly [TypeId]: TypeId;
    /** Its width in CSS px, above 0. */
    readonly width: number;
    /** Its height in CSS px, above 0. */
    readonly height: number;
    /** The margins text keeps out of: a player's controls, captions or a profile cover them. */
    readonly safe?: Margins | undefined;
    /** How a scene of another size takes it (`"contain"` when not given). */
    readonly fit?: FitMode | undefined;
    /** What shows behind the scene: the look's `"canvas"`, nothing (`"transparent"`), or any colour. */
    readonly backdrop?: string | undefined;
}
/** What the constructors and presets take: any field of a viewport, over the preset's own. */
export interface ViewportOptions {
    /** Its width in CSS px. */
    readonly width?: number | undefined;
    /** Its height in CSS px. */
    readonly height?: number | undefined;
    /** The margins text keeps out of. */
    readonly safe?: Margins | undefined;
    /** How a scene of another size takes it. */
    readonly fit?: FitMode | undefined;
    /** What shows behind the scene. */
    readonly backdrop?: string | undefined;
}
/** Whether a value is a viewport: it carries the viewport brand. Total: any value may be asked. */
export declare const isViewport: (u: unknown) => u is Viewport;
/**
 * A viewport as data, for configs, RPC and agents: decoding checks a finite size above 0 and brands it; encoding
 * leaves the brand out.
 */
export declare const Schema: Schema_.Codec<Viewport, unknown>;
/**
 * A viewport of the given size and fields. The size is taken as given: `Schema` is what checks it, for a viewport
 * from outside the program.
 */
export declare const make: (options: ViewportOptions & {
    readonly width: number;
    readonly height: number;
}) => Viewport;
/**
 * A vertical short video, as reels, shorts and stories take it: 1080 by 1920, its top 220 px and bottom 420 px kept
 * clear of the platforms' own controls and captions.
 */
export declare const vertical: (options?: ViewportOptions) => Viewport;
/** A widescreen video: 1920 by 1080. */
export declare const landscape: (options?: ViewportOptions) => Viewport;
/** A square post: 1080 by 1080. */
export declare const square: (options?: ViewportOptions) => Viewport;
/** A presentation slide: 1600 by 900, 60 px kept clear at the top and bottom and 80 px at the sides. */
export declare const slide: (options?: ViewportOptions) => Viewport;
/** A link's preview image (Open Graph): 1200 by 630. */
export declare const og: (options?: ViewportOptions) => Viewport;
/** The viewport with another fit. Subject first, or piped. */
export declare const withFit: {
    (fit: FitMode): (self: Viewport) => Viewport;
    (self: Viewport, fit: FitMode): Viewport;
};
/** The viewport with other margins. Subject first, or piped. */
export declare const withSafe: {
    (safe: Margins): (self: Viewport) => Viewport;
    (self: Viewport, safe: Margins): Viewport;
};
/** The viewport with another backdrop. Subject first, or piped. */
export declare const withBackdrop: {
    (backdrop: string): (self: Viewport) => Viewport;
    (self: Viewport, backdrop: string): Viewport;
};
/**
 * The box inside a viewport's margins, in its px: where text stays clear of what covers the edges. Any viewport-sized
 * value is taken (its width, height and margins).
 */
export declare const safeBox: (self: {
    readonly width: number;
    readonly height: number;
    readonly safe?: Margins | undefined;
}) => Scene.Box;
