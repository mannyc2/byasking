/**
 * What a styled drawing defines once and names from its marks and groups: the gradients and patterns its fills name,
 * the filters its effects make, and the shapes it is cut to. Nodes for any writer: `Svg.ts` writes them as text, each
 * colour a class, and `ui/BoardView.ts` as elements, each colour inline (through `Svg`'s public pieces).
 *
 * - A gradient spans the box it fills, its angle taken on the box as if it were square, so one serves every mark. A
 *   pattern's tiles are px in the space of what it fills.
 * - A filter's region is the drawn box and as far as its effects reach past it, in shares of the box, so that marks
 *   of one size share one filter and a mark keeps its filter as it moves. A box with no width or no height (a
 *   straight line) takes its region in px, as no share of nothing reaches past it.
 * - Effects chain in order, each reading what the one before drew: a shadow under it, a sticker's outline under it
 *   (and the outline's shadow under that), a glow under it or inside its edge, a blur, grain over it.
 */
import * as Scene from "@effect-diagram/scene/Scene";
/**
 * A colour a definition paints: the property it sets, and a token or a CSS colour.
 * @stability unstable
 */
export interface DefColour {
    /** What it colours: a gradient's stop, a shadow's or a glow's flood, a pattern tile's fill or line. */
    readonly property: "stop-color" | "flood-color" | "fill" | "stroke";
    /** A palette token or a CSS colour, as the scene names it. */
    readonly value: string;
}
/**
 * One definition, or a part of one: an element, its attributes, the colour it paints, what it holds. A writer writes
 * it once in its `<defs>`, under an id of its own, and names it from what it fills, filters or cuts.
 * @stability unstable
 */
export interface DefNode {
    /** The element: `linearGradient`, `stop`, `filter`, `feGaussianBlur`, `clipPath`, `rect`... */
    readonly tag: string;
    /** Its attributes, each number in `num`'s format; one left out where it is undefined. */
    readonly attrs: Readonly<Record<string, string | undefined>>;
    /** Attributes that name another definition, written as they are: the id named holds the drawing's prefix. */
    readonly refs?: Readonly<Record<string, string>> | undefined;
    /** The colour it paints, which a writer writes its own way (a class, a style, a value). */
    readonly colour?: DefColour | undefined;
    /** What it holds: a gradient's stops, a filter's primitives, a clip's shape. */
    readonly children?: ReadonlyArray<DefNode> | undefined;
}
/** The effects `names` names that `defs` defines, in order; lint reports the rest (`unknown-effect`). */
export declare const effectsOf: (defs: Scene.Defs | undefined, names: string | ReadonlyArray<string> | undefined) => ReadonlyArray<Scene.EffectDef>;
/** The gradient or pattern `name` names in `defs`, if it names one. */
export declare const fillOf: (defs: Scene.Defs | undefined, name: string) => Scene.FillDef | undefined;
/**
 * A gradient or a pattern as a definition: a gradient spans the box it fills, a pattern's tiles are px in the space of
 * what it fills. Plain.
 * @stability unstable
 */
export declare const fillNode: (def: Scene.FillDef) => DefNode;
/** How far past what is drawn a run of effects draws, each reading what the one before drew. */
export declare const reach: (effects: ReadonlyArray<Scene.EffectDef>) => number;
/**
 * A tile of the noise grain of `size` and `seed` draws, `TILE` px square and seamless, as the address of the image a
 * filter repeats (`#id`); none to compute the noise in the filter (`feTurbulence`). A renderer that draws many frames
 * makes each tile once (`Frames`).
 */
export type Noise = (size: number, seed: number) => string | undefined;
/** A noise tile's side, in the space of what grain falls on. */
export declare const TILE = 256;
/**
 * The tile `Noise` names for grain of `size` and `seed`, as SVG to draw once: the noise the filter would compute,
 * stitched so that its edges meet when it repeats.
 */
export declare const noiseTile: (size: number, seed: number) => string;
/**
 * A shape to cut to as a definition (`<clipPath>`), in the space of what it cuts. Plain.
 * @stability unstable
 */
export declare const clipNode: (c: Scene.ClipShape) => DefNode;
/** A definition as text, with `id` when given; `paint` writes its colour as an attribute (a class, or a style). */
export declare const writeNode: (n: DefNode, paint: (c: DefColour) => string, id?: string) => string;
/** What a mark draws its lines with: its stroke's width, none without a stroke. */
export declare const strokeOf: (m: Scene.Mark) => number;
/**
 * Whether a mark is drawn through definitions or a wrapper: it is cut, takes effects, or blends. The writer draws such
 * a mark inside a `<g>` for its clip, inside one for its filter and blend. Plain.
 * @stability unstable
 */
export declare const styledMark: (m: Scene.Mark) => boolean;
/**
 * The filter for a mark's effects (those `defs` defines), on the mark's box and line; none when it takes none or they
 * draw nothing. Grain repeats `noise`'s tile when it gives one.
 */
export declare const markFilter: (m: Scene.Mark, defs: Scene.Defs | undefined, noise?: Noise) => DefNode | undefined;
type Matrix = Scene.Matrix;
/** What nodes draw, in the space that holds them (through `t`, a group's map): its box and its widest line. */
export declare const drawnBy: (all: ReadonlyArray<Scene.Nested>, t: Matrix | undefined) => {
    readonly box: Scene.Box;
    readonly stroke: number;
};
/** A run of a group as writers draw it (`Scene.nested`): its map, opacity, clip, effects and blend, and what it holds. */
type GroupNode = Extract<Scene.Nested, {
    readonly _tag: "Group";
}>;
/**
 * The filter for a group's effects (those `defs` defines), on all it draws at once, in the space that holds it; none
 * when it takes none or they draw nothing. Grain repeats `noise`'s tile when it gives one.
 */
export declare const groupFilter: (g: GroupNode, defs: Scene.Defs | undefined, noise?: Noise) => DefNode | undefined;
export {};
