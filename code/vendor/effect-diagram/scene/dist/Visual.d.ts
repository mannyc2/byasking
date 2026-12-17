/**
 * Visual: a declarative 2D tree of shapes, text, bulk marks and containers, with Bluefish relations between nodes
 * anywhere in it, Fletcher / CeTZ anchors, live connectors and callouts, and layouts of one's own, compiled to a
 * `Scene` in two stages.
 *
 * Stage 1 (`prepare`, an Effect that needs `Text.TextMetrics`) measures and lays out: constraints go down and sizes
 * come up, as Flutter's `BoxConstraints`; every container owns the places of the children it places; relations
 * (`align`, `distribute`, `surround`) attach to a subtree with `withRelations`, each claiming the dimensions it
 * writes, and a second owner of one fails with `LayoutError("Overconstrained")` naming both. Relations run in the
 * order of what they read and write; a cycle among them fails with `LayoutError("Cycle")`. Connectors are routed at
 * rest, and every subtree whose layout depends on nothing outside it is kept for the next preparation by its
 * structural hash, checked with `Equal.equals` (a closure is stood for by its `(key, version)` pair).
 *
 * Stage 2 (`evaluate`, pure) draws the prepared visual with live poses, opacities and paints by id and the camera:
 * connectors and callouts follow their nodes, their routes rubber-banded rather than routed again.
 *
 * A visual's mode is in its type: `Visual<"sync">` compiles with `compileSync` and a measure; a visual holding an
 * async `customLayout` is `Visual<"async">`, which only `prepare` and `compile` take. Names bound with `bind` are
 * prefixed by `qualify` and sealed by `localize`, as in `diagrams`.
 *
 * @since 1.0.0
 */
import * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Refs from "./internal/visual/refs.js";
import type { AnchorExpr, AnchorRef, BoxAnchor, CalloutOptions, CanvasOptions, CircleOptions, CombineMode, CompileOptions, ConnectOptions, CustomLayoutOptions, EllipseOptions, EvaluateOptions, FacetOptions, GridOptions, IconOptions, ImageOptions, LineOptions, MarksOptions, Mode, Padding, PreparedVisual, RectOptions, Ref, Relation, ShapePaintOptions, StackOptions, TextOptions, Visual } from "./internal/visual/visualTypes.js";
import type * as Scene from "./Scene.js";
import { LayoutError } from "./Solver.js";
export { PreparedTypeId, RefTypeId, RelationTypeId, TypeId } from "./internal/visual/visualTypes.js";
export type { AlignAxis, AlignOptions, AnchorExpr, AnchorRef, BoxAnchor, BoxConstraints, CalloutOptions, CanvasOptions, CircleOptions, Claim, CombineMode, CompileOptions, ConnectOptions, CustomLayoutOptions, Dimension, DistributeOptions, EllipseOptions, EvaluateOptions, FacetOptions, GridOptions, IconOptions, ImageOptions, LayoutResult, LineOptions, MarksOptions, Mode, Padding, PreparedVisual, RectOptions, Ref, Relation, ShapePaintOptions, StackOptions, SurroundOptions, TextOptions, Visual } from "./internal/visual/visualTypes.js";
/** Whether a value is a visual. */
export declare const isVisual: (u: unknown) => u is Visual;
/** Whether a value is a ref. */
export declare const isRef: (u: unknown) => u is Ref;
/**
 * Whether a value is a prepared visual: it carries the brand (`PreparedTypeId`), whether `prepare` made it or another
 * stage did (a diagram's drawing, `Diagram.Drawn.prepared`). Total: any value may be asked.
 */
export declare const isPreparedVisual: (u: unknown) => u is PreparedVisual;
/** Nothing, at no size. */
export declare const empty: Visual<"sync">;
/** A ref binding `name` (see `bind`); `select` gives a box of the prepared visual to use for it in `boxOf`. */
export declare const ref: (name: string, options?: {
    readonly select?: (prepared: PreparedVisual) => Scene.Box;
}) => Ref;
/** A rectangle: its own size, else the size it is given (a backdrop takes its host's). */
export declare const rect: (options: RectOptions) => Visual<"sync">;
/** A circle. */
export declare const circle: (options: CircleOptions) => Visual<"sync">;
/** An ellipse. */
export declare const ellipse: (options: EllipseOptions) => Visual<"sync">;
/** A line from one point to another, in its own coordinates. */
export declare const line: (from: Scene.Point, to: Scene.Point, options?: LineOptions) => Visual<"sync">;
/** A path, its box starting where its outline does. */
export declare const path: (outline: Scene.Outline, options?: ShapePaintOptions) => Visual<"sync">;
/** A closed polygon. */
export declare const polygon: (points: ReadonlyArray<Scene.Point>, options?: ShapePaintOptions) => Visual<"sync">;
/** Text, measured at the look's type scale and wrapped at the widest it may be. */
export declare const text: (content: string, options?: TextOptions) => Visual<"sync">;
/** A picture. */
export declare const image: (href: string, options: ImageOptions) => Visual<"sync">;
/** An icon by name. */
export declare const icon: (name: string, options?: IconOptions) => Visual<"sync">;
/**
 * A scene drawn as it is, at its size, its marks' and groups' ids kept; with an id, they take the id the node is drawn
 * with as a prefix (`x/m`). Brought in again, or beside another scene that holds the same ids, each of its ids drawn
 * already takes the first `#2`, `#3`, ... nothing holds (`m#2`, or `x#2/m` under `x` again), its marks' groups
 * following theirs. A node drawn as a mark whose id or number spells one of its marks (or as a group, one of its
 * groups) is drawn apart instead, so a drawing taken apart into scene leaves compiles back to itself.
 */
export declare const fromScene: (scene: Scene.Scene, options?: {
    readonly id?: string | undefined;
}) => Visual<"sync">;
/** A bulk leaf: one node of a declared size (a relayout boundary) holding a mark per datum. */
export declare const marks: <A>(options: MarksOptions<A>) => Visual<"sync">;
/** Children side by side, left to right, `gap` apart, aligned across. */
export declare const row: <Ms extends Mode = "sync">(children: ReadonlyArray<Visual<Ms>>, options?: StackOptions) => Visual<CombineMode<Ms>>;
/** Children one under another, `gap` apart, aligned across. */
export declare const column: <Ms extends Mode = "sync">(children: ReadonlyArray<Visual<Ms>>, options?: StackOptions) => Visual<CombineMode<Ms>>;
/** Children in rows of `columns`, each column as wide as its widest cell and each row as tall as its tallest. */
export declare const grid: <Ms extends Mode = "sync">(children: ReadonlyArray<Visual<Ms>>, options: GridOptions) => Visual<CombineMode<Ms>>;
/** Children on top of each other, at the anchor (default `"center"`) of the box of the largest. */
export declare const zStack: <Ms extends Mode = "sync">(children: ReadonlyArray<Visual<Ms>>, options?: {
    readonly anchor?: BoxAnchor | undefined;
}) => Visual<CombineMode<Ms>>;
/** Children where `place` or relations put them (else at the origin); the canvas holds them all. */
export declare const canvas: <Ms extends Mode = "sync">(children: ReadonlyArray<Visual<Ms>>, options?: CanvasOptions) => Visual<CombineMode<Ms>>;
/** Small multiples: a cell per datum in a grid, cells sharing one width and height unless `resolve` keeps their own. */
export declare const facet: <A>(options: FacetOptions<A>) => Visual;
/** A connector between two anchors, routed at rest and rubber-banded live; attach it with `withOverlay`. */
export declare const connect: (from: AnchorRef | AnchorExpr, to: AnchorRef | AnchorExpr, options?: ConnectOptions) => Visual<"sync">;
/** Content centred on an anchor (default above its target) with a leader to the target; attach with `withOverlay`. */
export declare const callout: (target: AnchorRef | AnchorExpr, content: Visual<"sync">, options?: CalloutOptions) => Visual<"sync">;
/** Refs aligned on an axis, to the first (default) or to the least, greatest or mean value among them. */
export declare const align: (axis: Refs.Align["axis"], refs: ReadonlyArray<Ref>, options?: Parameters<typeof Refs.align>[2]) => Relation;
/** Refs spaced along an axis in the order given, by a fixed gap or evenly between the first and the last. */
export declare const distribute: (axis: "horizontal" | "vertical", refs: ReadonlyArray<Ref>, options: Parameters<typeof Refs.distribute>[2]) => Relation;
/** A frame drawn around refs, with padding and a label; it moves none of them. */
export declare const surround: (refs: ReadonlyArray<Ref>, options?: Parameters<typeof Refs.surround>[1]) => Relation;
/** The anchor algebra (Fletcher / CeTZ): points between, across and off other anchors, resolved where nodes are drawn. */
export declare const Anchor: {
    /** The point between two anchors at `t` (0 at `a`, 1 at `b`). */
    readonly lerp: (a: AnchorRef | AnchorExpr, b: AnchorRef | AnchorExpr, t: number) => AnchorExpr;
    /** TikZ's `-|`: `b`'s x at `a`'s y. */
    readonly hv: (a: AnchorRef | AnchorExpr, b: AnchorRef | AnchorExpr) => AnchorExpr;
    /** TikZ's `|-`: `a`'s x at `b`'s y. */
    readonly vh: (a: AnchorRef | AnchorExpr, b: AnchorRef | AnchorExpr) => AnchorExpr;
    /** An anchor moved by `dx`, `dy`. */
    readonly offset: (a: AnchorRef | AnchorExpr, dx: number, dy: number) => AnchorExpr;
};
/**
 * A layout of one's own over measured children (PAT-19): `solve` gets each child's size and the constraints and
 * places them. `(key, version)` stands for `solve` in the Stage-1 cache: bump `version` whenever `solve` changes.
 * With `mode: "sync"` the solve returns its result; otherwise (the default) it returns an Effect.
 */
export declare const customLayout: <M extends Mode = "async">(options: CustomLayoutOptions<M>) => Visual<M>;
/** Binds a ref's name to the visual, for relations, anchors, poses and `boxOf`. */
export declare const bind: {
    (ref: Ref): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, ref: Ref): Visual<M>;
};
/** Prefixes every name bound inside with `prefix.` (`diagrams`' `.>>`); inside, the short names still find them. */
export declare const qualify: {
    (prefix: string): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, prefix: string): Visual<M>;
};
/** Seals the names bound inside: relations, connectors and `boxOf` outside it cannot see them. */
export declare const localize: <M extends Mode>(self: Visual<M>) => Visual<M>;
/** Room around the visual. */
export declare const pad: {
    (padding: Padding): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, padding: Padding): Visual<M>;
};
/** Puts the visual's top-left at a point of its parent, or at an anchor (which its scope's relations settle). */
export declare const place: {
    (at: Scene.Point | AnchorExpr): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, at: Scene.Point | AnchorExpr): Visual<M>;
};
/**
 * Gives the visual an id: its mark's, or its group's when it holds others, and the stem the marks inside are numbered
 * from (`card:a.0`, `card:a.1.0`), so they keep their ids wherever the visual moves among others. An id given twice in
 * one drawing is drawn apart the second time (`card:a#2`, its marks `card:a#2.0`), and a live pose, opacity or paint
 * given by it reaches both. So is `v`, which the root holds as its number, and an id that spells one a scene brought
 * in (`fromScene`) holds for its kind (a mark's for a mark, a group's for a group): the scene keeps its marks' ids and
 * parts as they are. It is also the part (`Mark.part`) the marks it draws name, but where an id inside names theirs:
 * what a press finds (`Scene.hit`) and a drag holds (spec 08 §2).
 */
export declare const withId: {
    (id: string): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, id: string): Visual<M>;
};
/** Draws the visual at an opacity. */
export declare const withOpacity: {
    (opacity: number): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, opacity: number): Visual<M>;
};
/** Holds the visual in a pose (about its box's centre unless the pose names an origin); layout ignores it. */
export declare const withPose: {
    (pose: Scene.Pose): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, pose: Scene.Pose): Visual<M>;
};
/**
 * Draws a backdrop behind the visual, at the visual's size, or larger where the backdrop asks (a rectangle's own
 * `width`, `height`, `minWidth` or `minHeight`): the two then take the backdrop's size, the visual at its top left.
 * Anchors and connectors trace the backdrop's outline.
 */
export declare const withBackdrop: {
    (backdrop: Visual<"sync">): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, backdrop: Visual<"sync">): Visual<M>;
};
/** Draws overlays over the visual: connectors, callouts, or anything placed or related. */
export declare const withOverlay: {
    <Ms extends Mode = "sync">(overlays: ReadonlyArray<Visual<Ms>>): <M extends Mode>(self: Visual<M>) => Visual<CombineMode<M | Ms>>;
    <M extends Mode, Ms extends Mode = "sync">(self: Visual<M>, overlays: ReadonlyArray<Visual<Ms>>): Visual<CombineMode<M | Ms>>;
};
/** Attaches relations to the visual: they settle over the nodes bound inside it. */
export declare const withRelations: {
    (relations: ReadonlyArray<Relation>): <M extends Mode>(self: Visual<M>) => Visual<M>;
    <M extends Mode>(self: Visual<M>, relations: ReadonlyArray<Relation>): Visual<M>;
};
/** How `beside` puts one visual against another. */
export interface BesideOptions {
    /** The direction `that` is put in, from `self`. */
    readonly direction: Scene.Point;
    /** Room between them. */
    readonly gap?: number | undefined;
}
/** `that` beside `self` along `direction`, touching (plus `gap`), their centres on one line (`diagrams`' `beside`). */
export declare const beside: {
    <M2 extends Mode>(that: Visual<M2>, options: BesideOptions): <M1 extends Mode>(self: Visual<M1>) => Visual<CombineMode<M1 | M2>>;
    <M1 extends Mode, M2 extends Mode>(self: Visual<M1>, that: Visual<M2>, options: BesideOptions): Visual<CombineMode<M1 | M2>>;
};
/**
 * Stage 1: measures with `Text.TextMetrics`, lays out, settles relations, resolves anchors and routes connectors at
 * rest. `previous` reuses its unchanged subtrees.
 */
export declare const prepare: {
    (options?: CompileOptions): (self: Visual) => Effect.Effect<PreparedVisual, LayoutError, Text.TextMetrics>;
    (self: Visual, options?: CompileOptions): Effect.Effect<PreparedVisual, LayoutError, Text.TextMetrics>;
};
/**
 * Stage 2 (pure): the scene with live poses, opacities and paints by id and the camera; connectors rubber-band. A
 * prepared visual not made by `prepare` has nothing to draw live, so it gives its scene at rest; so does one given no
 * options, its scene at rest being the one Stage 1 evaluated.
 */
export declare const evaluate: {
    (options?: EvaluateOptions): (self: PreparedVisual) => Scene.Scene;
    (self: PreparedVisual, options?: EvaluateOptions): Scene.Scene;
};
/**
 * Whether two visuals lay out alike: equal but for their paint's values (fill, stroke, dash, dashOffset, opacity, a
 * text's or icon's colour, not a stroke's width), which they give alike. A scene brought in, a bulk leaf's data, a
 * relation and a ref compare whole, a closure (a custom layout's solve, a bulk leaf's encoder) by reference: drawn
 * from one, the other is a repaint (`repaint`), with no layout.
 */
export declare const sameLayout: {
    (that: Visual): (self: Visual) => boolean;
    (self: Visual, that: Visual): boolean;
};
/**
 * Stage 2 for a visual that lays out as the one prepared (`sameLayout`): `next` drawn at the preparation's layout,
 * painted as it paints, each mark under the id Stage 1 gave it. `None` when `next` lays out otherwise (prepare it), or
 * the preparation was not made by `prepare`.
 */
export declare const repaint: {
    (next: Visual): (self: PreparedVisual) => Option.Option<Scene.Scene>;
    (self: PreparedVisual, next: Visual): Option.Option<Scene.Scene>;
};
/** Stage 1 and Stage 2 at once: the scene at rest. */
export declare const compile: {
    (options?: CompileOptions): (self: Visual) => Effect.Effect<Scene.Scene, LayoutError, Text.TextMetrics>;
    (self: Visual, options?: CompileOptions): Effect.Effect<Scene.Scene, LayoutError, Text.TextMetrics>;
};
/** What `compileSync` measures with, besides the compile options. */
export type CompileSyncOptions = CompileOptions & {
    readonly measure: Text.Measure;
};
/** Compiles a sync visual with a measure and no Effect; a `Visual<"async">` does not type-check. */
export declare const compileSync: {
    (options: CompileSyncOptions): (self: Visual<"sync">) => Result.Result<Scene.Scene, LayoutError>;
    (self: Visual<"sync">, options: CompileSyncOptions): Result.Result<Scene.Scene, LayoutError>;
};
/**
 * Stage 1 of a sync visual with a measure and no Effect, as `compileSync`, keeping the preparation: what a diagram's
 * drawing, a plain run, is prepared with. `previous` reuses its unchanged subtrees.
 */
export declare const prepareSync: {
    (options: CompileSyncOptions): (self: Visual<"sync">) => Result.Result<PreparedVisual, LayoutError>;
    (self: Visual<"sync">, options: CompileSyncOptions): Result.Result<PreparedVisual, LayoutError>;
};
/** How far a prepared visual reaches from its centre along a direction (`diagrams`' envelope), by its marks' boxes. */
export declare const envelope: {
    (direction: Scene.Point): (self: PreparedVisual) => number;
    (self: PreparedVisual, direction: Scene.Point): number;
};
/**
 * How a visual's marks are placed, counted mark by mark: the share a diagram's visual places by what it declares
 * (relations, containers, a solver) against what code places by hand.
 */
export interface Audit {
    /** Every mark the visual draws (a bulk leaf's data rows, a scene leaf's marks, one per shape). */
    readonly marks: number;
    /**
     * Placed by what the visual declares: a row, column, grid, stack, pad, backdrop or overlay, `beside`, a relation
     * (`align`, `distribute`, `surround`), a connector or callout, or a bulk leaf's encoding of its data.
     */
    readonly relation: number;
    /** Placed on a canvas a layout solver filled (`canvas(children, { solver })`). */
    readonly solver: number;
    /** Placed by a layout of one's own (`customLayout`), or on a canvas no solver filled. */
    readonly custom: number;
    /** Inside a scene leaf bound to no name and no id: placed by whatever drew that scene, which the visual can't see. */
    readonly opaque: number;
}
/**
 * Counts how a visual's marks are placed (`Audit`): what its relations, containers and solvers place, what a layout
 * of one's own or a hand-placed canvas places, and what sits inside opaque scene leaves. A diagram's visual
 * (`Diagram.toVisual`) is held to a floor on the first two, per type.
 */
export declare const audit: (self: Visual) => Audit;
