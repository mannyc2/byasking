/**
 * Leaves measured: each atomic visual's size within its constraints and what it draws, in its own box. Text is
 * measured once here with the look's type scale; shapes that take the size they are given (a rectangle with no size
 * of its own, a backdrop) draw at whatever size their node ends up with.
 */
import type * as Text from "@effect-diagram/text/Text";
import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
import { type Laid, type Leaf } from "./laid.js";
import type * as N from "./node.js";
import type { BoxConstraints, ShapePaintOptions, TextOptions } from "./visualTypes.js";
/** Who a leaf is: its qualified names, own id and prefix. */
export interface Named {
    readonly names: ReadonlyArray<string>;
    readonly ownId: string | undefined;
    readonly prefix: string;
}
/** A shape's paint from its options, with defaults for what it leaves out. */
export declare const paintOf: (o: ShapePaintOptions, defaults?: Scene.Paint) => Scene.Paint;
/**
 * What a leaf node paints with, from its options and the look: what Stage 1 draws it with, and what a repaint draws a
 * node alike but for its paint with (`emit.ts`'s `repaint`). None for a node that draws no paint of its own.
 */
export declare const paintFor: (node: N.Node, look: Look.Look) => Scene.Paint | undefined;
/** A leaf as Stage 1 laid it, painted as `node` (alike but for its paint) paints it. */
export declare const repaintLeaf: (leaf: Leaf, node: N.Node, look: Look.Look) => Leaf;
/** The font a text node draws in: its step of the look's scale (or its size), weight and face. */
export declare const fontOf: (o: TextOptions, m: Look.Metrics) => Text.Font;
/** A rectangle: its own size, else the smallest it is given (a backdrop is given at least its host's). */
export declare const rect: (node: N.RectNode, c: BoxConstraints, who: Named, look: Look.Look) => Laid;
/** A circle or an ellipse, in the box of its diameters. */
export declare const ellipse: (node: N.CircleNode | N.EllipseNode, c: BoxConstraints, who: Named, look: Look.Look) => Laid;
/** A path, a polygon or a line, drawn where its points are, its box starting at its own origin. */
export declare const path: (node: N.LineNode | N.PathNode | N.PolygonNode, c: BoxConstraints, who: Named, look: Look.Look) => Laid;
/** Text measured at the look's type scale, wrapped at the widest it may be. */
export declare const text: (node: N.TextNode, c: BoxConstraints, who: Named, env: {
    readonly measure: Text.Measure;
    readonly look: Look.Look;
}) => Laid;
/** A picture in its box. */
export declare const image: (node: N.ImageNode, c: BoxConstraints, who: Named) => Laid;
/** An icon, square. */
export declare const icon: (node: N.IconNode, c: BoxConstraints, who: Named) => Laid;
/**
 * A scene drawn as it is, at its own size, its marks and groups under their own ids: the ids they are drawn with (an
 * id's prefix, one drawn apart) are given once, by `ids.ts`.
 */
export declare const scene: (node: N.SceneNode, c: BoxConstraints, who: Named) => Laid;
/** A bulk leaf: its data encoded into marks under their own ids (`ids.ts` qualifies them), at its declared size. */
export declare const marks: (node: N.MarksNode, c: BoxConstraints, who: Named) => Laid;
/** Nothing, at no size. */
export declare const empty: (node: N.Node, c: BoxConstraints, who: Named) => Laid;
