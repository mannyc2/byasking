/**
 * What one law run reads: the engine (`Driver`), the target, one case, one draggable part pressed at a grip, the
 * states its spec reaches (each drawn by the law itself, through the target's own `render`), and the zoom. Built once
 * per case and part, the zoom and the seed added per run. Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type * as Drag from "../../../Drag.js";
import type { Driver, Feel } from "./driver.js";
import { type Grip, type Point } from "./space.js";
/** A state the spec reaches, as the law drew it: the action, the state it makes, its render, and its anchor. */
export interface Listed<S, A> {
    readonly action: A;
    readonly state: S;
    readonly scene: Scene.Scene;
    /**
     * Where the pointer finds the state, in the scene's space: where the grab sits on the held part in this render, and
     * the press's offset from it (`Pressed.offset`).
     */
    readonly anchor: Option.Option<Point>;
    /** The held part's key in this state. */
    readonly held: string;
}
/** One case's part, pressed: what every law run on it shares. */
export interface Pressed<S, A, R, E> {
    readonly driver: Driver;
    readonly feel: Feel;
    readonly target: Drag.Target<S, A, R, E>;
    readonly state: S;
    readonly scene: Scene.Scene;
    readonly caseIndex: number;
    readonly part: string;
    /**
     * Where the press grabbed the part, by the engine's rule: a line by its nearer end, where the target has ends, but by
     * its body where it has one (`hasBody`) and the press is past both ends' zones.
     */
    readonly grab: Drag.Grab;
    /** The press, in the scene's space. */
    readonly press: Point;
    /**
     * The press's offset from the grabbed point, in the scene's space (none where the pressed scene draws no grab): a
     * line grabbed by an end, pressed along it, holds that end that far from the pointer, and the engine reads the
     * grabbed point there, the pointer less the offset, as `Drag.targetOf` answers (drag-semantics §7).
     */
    readonly offset: Point;
    readonly spec: Drag.Spec<S, A>;
    readonly listed: ReadonlyArray<Listed<S, A>>;
    /**
     * Edits from elsewhere a rebase can hand the drag: what the case's other parts reach (each changing the state), or
     * this part's own when it is the only one.
     */
    readonly edits: ReadonlyArray<A>;
}
/** One law run: a pressed part at a zoom, with a seeded generator and the count of what it checked. */
export interface Ctx<S, A, R, E> extends Pressed<S, A, R, E> {
    readonly zoom: number;
    /** Every zoom the suite runs at, this one among them. */
    readonly zooms: ReadonlyArray<number>;
    readonly seed: number;
    /** The scene's diagonal in screen px: a whole fade counts as crossing it. */
    readonly diag: number;
    readonly random: () => number;
    readonly tally: {
        checked: number;
    };
}
/** `p` moved by `offset`: a grabbed point, where the pointer holds it. */
export declare const heldFrom: (p: Point, offset: Point) => Point;
/** Draws a state the law's way: the target's `render`, ungated; none where it refuses. */
export declare const drawn: <S, A, R, E>(target: Drag.Target<S, A, R, E>, state: S, from: Scene.Scene) => Effect.Effect<Option.Option<Scene.Scene>, never, R>;
/**
 * A part pressed at a grip (a point of its main mark's box), when its spec reaches anything: the states listed, each
 * applied and drawn by the law. None for a part a press does not drag.
 */
export declare const press: <S, A, R, E>(base: {
    readonly driver: Driver;
    readonly feel: Feel;
    readonly target: Drag.Target<S, A, R, E>;
    readonly state: S;
    readonly scene: Scene.Scene;
    readonly caseIndex: number;
}, part: string, mark: Scene.Mark, grip: Grip) => Effect.Effect<Option.Option<Pressed<S, A, R, E>>, never, R>;
/** Where the pointer finds each listed state, in the scene's space. */
export declare const anchors: <S, A>(listed: ReadonlyArray<Listed<S, A>>) => ReadonlyArray<Point>;
