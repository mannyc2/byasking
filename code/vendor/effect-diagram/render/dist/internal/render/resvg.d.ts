/**
 * One frame through resvg, for every rasterizer that draws many (`Png`'s sessions: in WASM, natively, and in a pool's
 * workers): the SVG read with the session's fonts at its scale, each picture handed over by the address the SVG names
 * it by, drawn, and returned as straight-alpha RGBA or as PNG. Plain: a worker runs it with no Effect runtime.
 */
/** The family the default face's files carry, and what every generic family resolves to. */
export declare const FACE = "Geist ED";
/**
 * The reserved address of the `n`th picture a rasterizer is handed beside the SVG: a domain that never resolves (RFC
 * 2606), so nothing fetches it.
 */
export declare const pictureAt: (n: number) => string;
/** The reserved address of the `n`th sprite `Frames` draws, pastes and hands back to the session beside a frame. */
export declare const layerAt: (n: number) => string;
/** A reader of SVG: at a scale, with the faces it was made with beside the default face. */
export type Parse = (svg: string, scale: number) => Tree;
/** Each picture the tree names that `images` holds (then `extra`, a frame's own), handed to it. */
export declare const resolved: (tree: Tree, images: ReadonlyMap<string, Uint8Array>, extra?: ReadonlyMap<string, Uint8Array>) => Tree;
/** SVG text to PNG, fitted so its longer side stays within `LONGEST`: one parse, or two when it must shrink. */
export declare const pngOf: (parse: Parse, svg: string, scale: number, images: ReadonlyMap<string, Uint8Array>) => Uint8Array;
/**
 * Pictures under their reserved addresses (`pictureAt`, in order), for a rasterizer handed them beside the SVG: each
 * address the scene names them by (`named`), and the bytes by reserved address (`images`).
 */
export declare const reserved: (pictures: Iterable<readonly [string, Uint8Array]>) => {
    readonly named: ReadonlyMap<string, string>;
    readonly images: ReadonlyMap<string, Uint8Array>;
};
/** A parsed SVG as both resvgs give it: WASM's is freed by hand, the native one by the garbage collector. */
export interface Tree {
    readonly width: number;
    readonly height: number;
    readonly imagesToResolve: () => ReadonlyArray<unknown>;
    readonly resolveImage: (href: string, bytes: Uint8Array) => void;
    readonly render: () => Drawn;
    readonly free?: (() => void) | undefined;
}
/** What resvg drew: premultiplied RGBA pixels, or PNG bytes. */
interface Drawn {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
    readonly asPng: () => Uint8Array;
    readonly free?: (() => void) | undefined;
}
/** How a session draws each frame: the pictures it hands over and what it returns. */
export interface Setup {
    readonly format: "rgba" | "png";
    readonly images: ReadonlyMap<string, Uint8Array>;
}
/** A frame as drawn: its bytes in the session's format and its size in device pixels. */
export interface Frame {
    readonly data: Uint8Array;
    readonly width: number;
    readonly height: number;
    /** Whether `data` is the buffer handed over for it, refilled. */
    readonly filled?: boolean | undefined;
}
/**
 * One frame: `parse` reads the SVG with the session's fonts and scale; its pictures handed over, the session's and
 * `extra`, this frame's alone; drawn and freed. Raw pixels go into `target` when it is exactly their size (resvg
 * hands its pixels out as a fresh copy, so the caller's buffer is filled from it and the copy dropped).
 */
export declare const drawFrame: (parse: (svg: string) => Tree, setup: Setup, svg: string, extra?: ReadonlyMap<string, Uint8Array>, target?: Uint8Array) => Frame;
export {};
