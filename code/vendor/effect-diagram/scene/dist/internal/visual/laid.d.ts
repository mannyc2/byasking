/**
 * A visual laid out (Stage 1): every node with its size and its place in its parent's frame, as numbers that the
 * relations of its scope may still move. Frames only translate, so a node's box in any ancestor's frame is its own
 * box plus the places on the way up, which is how a relation reads its participants in their lowest common
 * ancestor's frame. A leaf keeps what it draws (`Leaf`) in its own coordinates; the scene is made from it at the end.
 */
import type * as Text from "@effect-diagram/text/Text";
import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
import type { Node } from "./node.js";
import type { AnchorExpr, BoxConstraints, CalloutOptions, ConnectOptions, Padding } from "./visualTypes.js";
/** The shape a node's outline has, in its own box: what anchors and connectors trace. */
export type Shape = {
    readonly _tag: "Box";
} | {
    readonly _tag: "Rect";
    readonly radius: number;
} | {
    readonly _tag: "Ellipse";
}
/** A path's or polygon's outline, every contour of it, moved so that its box starts at the node's origin. */
 | {
    readonly _tag: "Poly";
    readonly outline: Scene.Outline;
}
/** A backdrop's: the node is traced as its backdrop is. */
 | {
    readonly _tag: "Like";
    readonly index: number;
};
/** What a leaf draws, in its own box. */
export type Leaf = {
    readonly _tag: "None";
} | {
    readonly _tag: "Rect";
    readonly radius: number;
    readonly paint: Scene.Paint;
    readonly role: Scene.Role;
    readonly label?: string | undefined;
} | {
    readonly _tag: "Ellipse";
    readonly paint: Scene.Paint;
    readonly role: Scene.Role;
    readonly label?: string | undefined;
} | {
    readonly _tag: "Path";
    readonly outline: Scene.Outline;
    readonly paint: Scene.Paint;
    readonly role: Scene.Role;
    readonly label?: string | undefined;
} | {
    readonly _tag: "Text";
    readonly box: Text.Box;
    readonly font: Text.Font;
    readonly anchor: "start" | "middle" | "end";
    readonly paint: Scene.Paint;
    readonly role: Scene.Role;
} | {
    readonly _tag: "Image";
    readonly image: Omit<Scene.Image, "x" | "y" | "width" | "height" | "id">;
} | {
    readonly _tag: "Icon";
    readonly name: string;
    readonly paint: Scene.Paint;
}
/**
 * Marks as they are (a scene's, a bulk encoder's, a custom layout's routes), ids their own, or with `scope` under the
 * node's id.
 */
 | {
    readonly _tag: "Marks";
    readonly marks: ReadonlyArray<Scene.Mark>;
    readonly groups: ReadonlyArray<Scene.Group>;
    readonly scope?: boolean | undefined;
};
/** A connector's or callout's ends and options, resolved after every relation has run. */
export type Link = {
    readonly _tag: "Connect";
    readonly from: AnchorExpr;
    readonly to: AnchorExpr;
    readonly options: ConnectOptions;
} | {
    readonly _tag: "Callout";
    readonly target: AnchorExpr;
    readonly options: CalloutOptions;
};
/** Why a child is where it is in its parent: its main content, a backdrop, an overlay, a label, a frame. */
export type Role = "main" | "backdrop" | "overlay" | "label" | "content" | "extra";
/** A place or size a container or a relation owns: a node's x or y place, its width or its height. */
export type Slot = "x" | "y" | "w" | "h";
/**
 * A connector's route at rest, in world coordinates: the anchor points its ends were made from, and its points (a
 * polyline, or one cubic's four points for a curve), its centred ends cut at their nodes' outlines.
 */
export interface Route {
    readonly kind: "straight" | "curved" | "orthogonal";
    readonly ends: readonly [Scene.Point, Scene.Point];
    readonly points: ReadonlyArray<Scene.Point>;
}
/**
 * The ids a scene leaf's marks and groups are drawn with (`ids.ts`), by those it laid them with: where one is drawn
 * apart, or under the id its node is drawn with.
 */
export interface DrawnAs {
    readonly marks: ReadonlyMap<string, string>;
    readonly groups: ReadonlyMap<string, string>;
}
/** A laid-out node. Places are in the parent's frame; the numbers move while the node's scope settles. */
export interface Laid {
    readonly node: Node;
    role: Role;
    /** The names bound to it, qualified. */
    readonly names: ReadonlyArray<string>;
    /** Its own id, qualified (`withId`, else its first name); the scene's id adds a sealed scope's prefix. */
    readonly ownId: string | undefined;
    /** The qualify prefix it was laid under, for a bulk leaf's or a scene's own ids. */
    readonly prefix: string;
    x: number;
    y: number;
    width: number;
    height: number;
    children: Array<Laid>;
    readonly leaf: Leaf;
    shape: Shape;
    /** The constraints it was laid out in. */
    c: BoxConstraints;
    /** Who owns each of its places and sizes, and by which dimension: a container's label or a relation's id. */
    owner: {
        [S in Slot]?: readonly [owner: string, dimension: string] | undefined;
    };
    /** True for a `localize`d node: names inside stay inside. */
    readonly sealed: boolean;
    readonly link?: Link | undefined;
    /** A link's nodes by ref name, and its route at rest: set once every relation has run. */
    targets: ReadonlyMap<string, Laid> | undefined;
    route: Route | undefined;
    /**
     * Set after Stage 1: its key (its path), its id in the scene, its parent, and for a scene leaf the ids its marks and
     * groups are drawn with where any differs.
     */
    key: string;
    id: string;
    parent: Laid | undefined;
    drawnAs: DrawnAs | undefined;
}
/** A laid node with nothing in it yet. */
export declare const laid: (node: Node, fields: {
    readonly names: ReadonlyArray<string>;
    readonly ownId: string | undefined;
    readonly prefix: string;
    readonly width: number;
    readonly height: number;
    readonly children?: Array<Laid> | undefined;
    readonly leaf?: Leaf | undefined;
    readonly shape?: Shape | undefined;
    readonly sealed?: boolean | undefined;
    readonly link?: Link | undefined;
}) => Laid;
/** A deep copy: what the Stage-1 cache keeps and hands out, so later moves never reach a kept subtree. */
export declare const clone: (l: Laid) => Laid;
/** The same largest sizes, no smallest. */
export declare const loosen: (c: BoxConstraints) => BoxConstraints;
/** Exactly this size. */
export declare const tight: (width: number, height: number) => BoxConstraints;
/** A size kept within the constraints. */
export declare const fit: (c: BoxConstraints, width: number, height: number) => readonly [number, number];
/**
 * What a backdrop is laid out in behind a host `width` × `height`: at least the host's size, and as much more as the
 * backdrop asks for (a rectangle's own width or least height), within what its pair was given.
 */
export declare const behind: (c: BoxConstraints, width: number, height: number) => BoxConstraints;
/** Whether two sets of constraints are the same. */
export declare const sameConstraints: (a: BoxConstraints, b: BoxConstraints) => boolean;
/** Padding as four sides. */
export declare const sides: (p: Padding) => {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
};
/** Constraints with room taken off for padding. */
export declare const deflate: (c: BoxConstraints, s: ReturnType<typeof sides>) => BoxConstraints;
/** A node's box in the frame of its ancestor `frame` (the node's own when it is `frame`'s child, and so on up). */
export declare const boxIn: (l: Laid, frame: Laid | undefined) => Scene.Box;
/** Every node of a subtree, the root first. */
export declare const walk: (l: Laid, visit: (node: Laid) => void) => void;
/** Links each child to its parent, all the way down. */
export declare const link: (l: Laid) => void;
/** What Stage 1 measures with: the measure and the look. */
export interface Env {
    readonly measure: Text.Measure;
    readonly look: Look.Look;
}
/** Whether `a` is `b` or one of its ancestors. */
export declare const holds: (a: Laid, b: Laid) => boolean;
/** A name under a qualify prefix. */
export declare const qualified: (prefix: string, name: string) => string;
/**
 * The box everything below a node takes in its frame, at any depth: every node's box but a link's and what it holds
 * (drawn in Stage 2). Infinite (from `Infinity` to `-Infinity`) when there is nothing.
 */
export declare const reach: (l: Laid) => {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
};
/** The bounds of the children that take room (not links), from the node's origin: what a free container's size is. */
export declare const extent: (l: Laid) => readonly [number, number];
