/**
 * Layers: what `Frames` draws once and pastes. A layer is a top-level group that holds effects or pictures, drawn in
 * one run, whose blends fall inside effects of its own, so that it composes as one picture. What it holds is drawn
 * into a picture (a sprite) at the map one frame draws it at; a later frame that draws the same content pastes that
 * sprite instead of drawing it:
 *
 * - in place, the same pixels, where its map differs only by whole device pixels (`Frames` moves the camera by whole
 *   pixels, so a layer the camera pans over stays exact);
 * - scaled and turned, while it moves (`"moving"`): from the sprite whose scale is nearest, never more than a little
 *   larger. A frame where the layer rests (the frame before or after draws it at the same map) draws it exactly.
 *
 * A layer whose root takes no effect, clip or blend leaves its own map and fade to the paste, so a group that pops in
 * is drawn once however it scales; a root with effects keeps its map, as its effects fall in its parent's space. A
 * layer off the canvas is not drawn, nor one fully faded. Layers are read from the scene as writers draw it
 * (`Scene.nested`): a group drawn in one run is one node there. Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
type Matrix = Scene.Matrix;
type Box = Scene.Box;
/** How frames reuse layers: scaled and turned while they move, or only where the pixels are the same. */
export type Reuse = "moving" | "exact";
/** A layer as one frame draws it. */
export interface Layer {
    /** Its root group's id. */
    readonly id: string;
    /** What it draws: the scene of what it holds, the root's own map and fade left out when the paste takes them. */
    readonly content: Scene.Scene;
    /** The objects that content is made of: when each is the one a frame before held, so is the content. */
    readonly parts: ReadonlyArray<unknown>;
    /** What it draws, as SVG: two frames with the same key draw the same picture at the same map. */
    readonly key: string;
    /** Device pixels from the content's own coordinates. */
    readonly map: Matrix;
    /** How far the content draws, in its own coordinates: each mark's box, its lines, and its effects' reach. */
    readonly box: Box;
    /** The paste's fade and blend. */
    readonly opacity: number;
    readonly blend: Scene.BlendMode | undefined;
    /** Its marks: `count` in a row from `first`, where its paste goes. */
    readonly first: number;
    readonly count: number;
}
/** A sprite to draw: its address, its SVG, and its size in device pixels. */
export interface Fresh {
    readonly address: string;
    readonly svg: string;
    readonly width: number;
    readonly height: number;
    /** The pictures its marks name, by the scene's addresses: read off its marks, never off its SVG. */
    readonly hrefs: ReadonlyArray<string>;
}
/** The addresses a scene's pictures are named by, once each, read off its marks. */
export declare const hrefsOf: (scene: Scene.Scene) => ReadonlyArray<string>;
/** A frame as planned: its scene with each layer pasted, the sprites it pastes, those first drawn for it, and those no frame pastes again. */
interface Plan {
    readonly scene: Scene.Scene;
    readonly pastes: ReadonlyArray<string>;
    readonly fresh: ReadonlyArray<Fresh>;
    readonly dropped: ReadonlyArray<string>;
}
/**
 * A planner over one video: `read` finds a frame's layers (in order: it keeps each layer's key and box while what it
 * holds stays the same objects), and `plan` decides, frame by frame, what each frame pastes and which sprites it draws
 * first. `scale` is the device pixels a scene unit takes; `write` writes a scene as the frames are written.
 */
export declare const planner: (options: {
    readonly scale: number;
    readonly reuse: Reuse;
    readonly write: (scene: Scene.Scene) => string;
}) => {
    read: (scene: Scene.Scene) => ReadonlyArray<Layer>;
    plan: (scene: Scene.Scene, now: ReadonlyArray<Layer>, before: ReadonlyArray<Layer> | undefined, after: ReadonlyArray<Layer> | undefined) => Plan;
};
/**
 * The scene with its camera moved by under half a device pixel to a whole one, so that what the camera pans over
 * moves by whole pixels and keeps its sprites exact. `scale` is the device pixels a scene unit takes.
 */
export declare const snapped: (scene: Scene.Scene, scale: number) => Scene.Scene;
export {};
