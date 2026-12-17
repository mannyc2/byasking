import * as Inspectable from "effect/Inspectable";
import type * as Pipeable from "effect/Pipeable";
import type * as Solver from "../../Solver.js";
import type * as Scene from "../scene/sceneTypes.js";
import { type AnchorExpr, type BoxAnchor, type BoxConstraints, type CalloutOptions, type CanvasOptions, type CircleOptions, type ConnectOptions, type EllipseOptions, type GridOptions, type IconOptions, type ImageOptions, type LineOptions, type Mode, type Padding, type RectOptions, type Relation, type ShapePaintOptions, type StackOptions, type TextOptions, TypeId, type Visual } from "./visualTypes.js";
/** What every node may carry besides its kind: an id, bound names, an opacity, a pose and a place. */
export interface Common extends Pipeable.Pipeable, Inspectable.Inspectable {
    readonly [TypeId]: TypeId;
    readonly _mode: Mode;
    /** Its own id (`withId`): its marks' and group's. */
    readonly id?: string | undefined;
    /** The ref names bound to it (`bind`). */
    readonly names: ReadonlyArray<string>;
    readonly opacity?: number | undefined;
    readonly pose?: Scene.Pose | undefined;
    /** Where its top-left goes in its parent (`place`). */
    readonly at?: Scene.Point | AnchorExpr | undefined;
}
export interface Empty extends Common {
    readonly _tag: "Empty";
}
export interface RectNode extends Common {
    readonly _tag: "Rect";
    readonly options: RectOptions;
}
export interface CircleNode extends Common {
    readonly _tag: "Circle";
    readonly options: CircleOptions;
}
export interface EllipseNode extends Common {
    readonly _tag: "Ellipse";
    readonly options: EllipseOptions;
}
export interface LineNode extends Common {
    readonly _tag: "Line";
    readonly from: Scene.Point;
    readonly to: Scene.Point;
    readonly options: LineOptions;
}
export interface PathNode extends Common {
    readonly _tag: "Path";
    readonly outline: Scene.Outline;
    readonly options: ShapePaintOptions;
}
export interface PolygonNode extends Common {
    readonly _tag: "Polygon";
    readonly points: ReadonlyArray<Scene.Point>;
    readonly options: ShapePaintOptions;
}
export interface TextNode extends Common {
    readonly _tag: "Text";
    readonly content: string;
    readonly options: TextOptions;
}
export interface ImageNode extends Common {
    readonly _tag: "Image";
    readonly href: string;
    readonly options: ImageOptions;
}
export interface IconNode extends Common {
    readonly _tag: "Icon";
    readonly name: string;
    readonly options: IconOptions;
}
export interface SceneNode extends Common {
    readonly _tag: "FromScene";
    readonly scene: Scene.Scene;
    readonly prefix?: string | undefined;
}
export interface MarksNode extends Common {
    readonly _tag: "Marks";
    readonly key: string;
    readonly version: number;
    readonly size: Solver.Size;
    readonly data: ReadonlyArray<unknown>;
    /** The encoder, kept as given: what `sameLayout` compares by reference (`(key, version)` stands for it in `Equal`). */
    readonly encode: (datum: never, index: number) => Scene.Mark;
    /** Every datum's mark, by the encoder. */
    readonly marks: () => ReadonlyArray<Scene.Mark>;
}
export interface StackNode extends Common {
    readonly _tag: "Row" | "Column";
    readonly children: ReadonlyArray<Node>;
    readonly options: StackOptions;
}
export interface GridNode extends Common {
    readonly _tag: "Grid";
    readonly children: ReadonlyArray<Node>;
    readonly options: GridOptions;
    /** Whether every column shares one width and every row one height (a facet's `resolve`). */
    readonly shared?: {
        readonly x: boolean;
        readonly y: boolean;
    } | undefined;
}
export interface ZStackNode extends Common {
    readonly _tag: "ZStack";
    readonly children: ReadonlyArray<Node>;
    readonly anchor: BoxAnchor;
}
export interface CanvasNode extends Common {
    readonly _tag: "Canvas";
    readonly children: ReadonlyArray<Node>;
    readonly options: CanvasOptions;
}
export interface CustomNode extends Common {
    readonly _tag: "Custom";
    readonly key: string;
    readonly version: number;
    readonly children: ReadonlyArray<{
        readonly id: string;
        readonly visual: Visual;
    }>;
    /** The solve: a layout result, or an Effect of one for an async layout; checked where it is run. */
    solve(measured: ReadonlyMap<string, Solver.Size>, constraints: BoxConstraints): unknown;
}
export interface ConnectNode extends Common {
    readonly _tag: "Connect";
    readonly from: AnchorExpr;
    readonly to: AnchorExpr;
    readonly options: ConnectOptions;
    readonly label?: Node | undefined;
}
export interface CalloutNode extends Common {
    readonly _tag: "Callout";
    readonly target: AnchorExpr;
    readonly content: Node;
    readonly options: CalloutOptions;
}
export interface PadNode extends Common {
    readonly _tag: "Pad";
    readonly child: Node;
    readonly padding: Padding;
}
export interface BackdropNode extends Common {
    readonly _tag: "Backdrop";
    readonly child: Node;
    readonly backdrop: Node;
}
export interface OverlayNode extends Common {
    readonly _tag: "Overlay";
    readonly child: Node;
    readonly overlays: ReadonlyArray<Node>;
}
export interface RelationsNode extends Common {
    readonly _tag: "Relations";
    readonly child: Node;
    readonly relations: ReadonlyArray<Relation>;
}
export interface QualifyNode extends Common {
    readonly _tag: "Qualify";
    readonly child: Node;
    readonly prefix: string;
}
export interface LocalNode extends Common {
    readonly _tag: "Local";
    readonly child: Node;
}
export interface BesideNode extends Common {
    readonly _tag: "Beside";
    readonly self: Node;
    readonly that: Node;
    readonly direction: Scene.Point;
    readonly gap: number;
}
/** A node of any kind. */
export type Node = Empty | RectNode | CircleNode | EllipseNode | LineNode | PathNode | PolygonNode | TextNode | ImageNode | IconNode | SceneNode | MarksNode | StackNode | GridNode | ZStackNode | CanvasNode | CustomNode | ConnectNode | CalloutNode | PadNode | BackdropNode | OverlayNode | RelationsNode | QualifyNode | LocalNode | BesideNode;
/** Whether a value is a node (any visual). */
export declare const isNode: (u: unknown) => u is Node;
/** A node's own fields: what a constructor gives (the prototype gives the rest). */
type Fields<N extends Node> = Omit<N, typeof TypeId | "names" | "pipe" | "toJSON" | "toString" | typeof Inspectable.NodeInspectSymbol> & {
    readonly names?: ReadonlyArray<string> | undefined;
};
/** A node of a kind, with its fields. */
export declare const make: <N extends Node>(fields: Fields<N>) => N;
/** The common fields `update` may change. */
export type Change = Partial<Pick<Common, "id" | "names" | "opacity" | "pose" | "at">>;
/** A node with some of its common fields changed. */
export declare const update: <N extends Node>(node: N, change: Change) => N;
/** The node behind a public visual (every visual this module makes is one). */
export declare const nodeOf: (visual: Visual) => Node;
/** The public visual a node is, at a mode: the mode the combinator that made it computed. */
export declare function visualOf<M extends Mode>(node: Node): Visual<M>;
/**
 * A node's child nodes in the order layout lays them, and so numbers them (`ids.ts`): a backdrop before what it is
 * behind. The one order every walk of a tree takes (`emit.ts`'s repaint zips a laid tree with a node's by it); what
 * layout adds of its own (a custom layout's routes, a surround's frames) is no child of the node.
 */
export declare const layoutChildren: (n: Node) => ReadonlyArray<Node>;
/** The mode of nodes together: async when any is. */
export declare const modeOf: (nodes: ReadonlyArray<Node>) => Mode;
/** An object's own string-keyed fields, in order (a node's are all its own and enumerable). */
export declare const entries: (o: object) => ReadonlyArray<readonly [string, unknown]>;
/** Whether two objects of one prototype have equal fields, closures aside where a key and version stand for them. */
export declare const sameFields: (a: object, b: object) => boolean;
/**
 * A hash of an object's fields, consistent with `sameFields`: each field's key and value hashed together, the fields
 * mixed by xor, so the order they were added in (a modifier before or after another) does not count, as it does not
 * for `sameFields`.
 */
export declare const fieldsHash: (o: object) => number;
/** Two nodes of one kind with equal fields. */
export declare const nodeEquals: (a: object, b: object) => boolean;
/** A node's structural hash. */
export declare const nodeHash: (node: object) => number;
/**
 * Whether two nodes lay out alike: of one kind, with the same fields, equal but for paint's values (in their options,
 * and their own opacity), which they give alike (a paint taken away, or an opacity given that makes a node a group,
 * is no paint-only change). A scene brought in, a bulk leaf's data, a relation and a ref compare whole; a closure by
 * reference.
 */
export declare const sameLayout: (a: object, b: object) => boolean;
export {};
