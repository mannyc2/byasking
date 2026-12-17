/**
 * The drag algebra as data: a spec is its node tree behind the public `Drag.Spec`. What a spec reaches, in the
 * keyboard's order, and the transitions it asks for are read off the tree. The engine runs it: `match.ts` builds a
 * drag's memory from it and matches the pointer, `glide.ts` pays each landed target in, `land.ts` lands each render,
 * `view.ts` shows the result and `engine.ts` is the actor that owns all of it.
 *
 * A written spec holds its states as written (`Written<A>`: an action, and a key and words where the author gave
 * them); `resolve` keys them by the target before the engine runs it (`Choice<A>`): `Target.keyOf`, else the key a
 * spec gave the state, else its place in the spec. A `vary` and a `between` carry their own id, their place: a
 * continuous state's match id is its combinator's, never its numbers or weights (drag-semantics 4).
 */
import type * as Transition from "@effect-diagram/morph/Transition";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Inspectable from "effect/Inspectable";
import type * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
import type * as Types from "effect/Types";
import { type Choice, type CustomView, type Preview, type Spec, SpecTypeId, type Target, type Written } from "./dragTypes.js";
type Point = Scene.Point;
export type Params = ReadonlyArray<number>;
/** A `vary`: numbers solved so the grabbed point follows the pointer, each giving a state. */
export interface VaryNode<L> {
    readonly _tag: "Vary";
    /** Its place in the spec (`resolve` sets it): its match id, whatever its numbers. */
    readonly id: string;
    readonly params: Params;
    readonly state: (params: Params) => L;
    readonly constraint?: ((params: Params) => Params) | undefined;
    readonly guess?: ((params: Params) => Point) | undefined;
    readonly step?: Params | undefined;
    /** Screen px per unit per number, where the author knows it. */
    readonly scale?: Params | undefined;
}
/** A `between`'s states blended by the target's own join: the action from the start to the weighted states mixed. */
export type Join<M, A> = (from: M, weighted: ReadonlyArray<readonly [M, number]>) => A;
/** A user-defined operator: picks among its children by what it sees (`CustomView`). Plain and total. */
export interface CustomNode<M, A, L> {
    readonly _tag: "Custom";
    readonly name: string;
    readonly nodes: ReadonlyArray<Node<M, A, L>>;
    readonly choose: (view: CustomView) => Option.Option<number>;
}
/** A `between`: a blend of its states, hull and Delaunay weighted, by the target's join where it has one. */
export interface BetweenNode<M, A, L> {
    readonly _tag: "Between";
    /** Its place in the spec (`resolve` sets it): its match id, whatever its weights. */
    readonly id: string;
    readonly nodes: ReadonlyArray<Node<M, A, L>>;
    readonly sharpness: number;
    readonly join?: Join<M, A> | undefined;
}
/** The drag algebra's tree over a state `M`, its states held as `L`: written (`Written<A>`) or keyed (`Choice<A>`). */
export type Node<M, A, L> = {
    readonly _tag: "Fixed";
    readonly state: L;
    readonly guess?: Point | undefined;
} | VaryNode<L> | {
    readonly _tag: "DropTarget";
    readonly zone: string;
    readonly state: L;
    readonly in: "state" | "start";
} | {
    readonly _tag: "Closest";
    readonly nodes: ReadonlyArray<Node<M, A, L>>;
    /** Screen px; absent, `Feel`'s `stickinessPx`. */
    readonly stickiness?: number | undefined;
    readonly lockPast?: number | undefined;
} | BetweenNode<M, A, L> | {
    readonly _tag: "WhenFar";
    readonly node: Node<M, A, L>;
    readonly background: Node<M, A, L>;
    /** Screen px; absent, `Feel`'s `farPx` less its `stickinessPx`. */
    readonly gapIn?: number | undefined;
    /** Screen px; absent, `Feel`'s `farPx`. */
    readonly gapOut?: number | undefined;
} | {
    readonly _tag: "Switch";
    readonly state: L;
    /** The spec the drag goes on with from the state reached, as written: the engine keys it when it switches. */
    readonly follow: (model: M) => Node<M, A, Written<A>>;
} | {
    readonly _tag: "Floating";
    readonly node: Node<M, A, L>;
    readonly snap?: number | undefined;
} | {
    readonly _tag: "OnDrop";
    readonly node: Node<M, A, L>;
    readonly f: (choice: L, model: M) => L;
} | {
    readonly _tag: "During";
    readonly node: Node<M, A, L>;
    readonly f: (scene: Scene.Scene, preview: Preview<A>) => Scene.Scene;
} | {
    readonly _tag: "Chaining";
    readonly node: Node<M, A, L>;
} | {
    readonly _tag: "Transition";
    readonly node: Node<M, A, L>;
    readonly which: "drop" | "branch";
    readonly options: Transition.TransitionOptions;
} | CustomNode<M, A, L>;
/** A spec as written: its states as their authors wrote them. */
export type WrittenNode<S, A> = Node<S, A, Written<A>>;
/** A spec the engine runs: every state keyed. */
export type Keyed<S, A> = Node<S, A, Choice<A>>;
/** The node behind a public spec. */
export declare class SpecImpl<S, A> extends Pipeable.Class implements Spec<S, A> {
    readonly node: WrittenNode<S, A>;
    readonly [SpecTypeId]: {
        readonly _S: Types.Invariant<S>;
        readonly _A: Types.Covariant<A>;
    };
    constructor(node: WrittenNode<S, A>);
    toJSON(): unknown;
    toString(): string;
    [Inspectable.NodeInspectSymbol](): unknown;
}
export declare const make: <S, A>(node: WrittenNode<S, A>) => Spec<S, A>;
export declare const isSpec: (u: unknown) => u is Spec<unknown, unknown>;
export declare const nodeOf: <S, A>(spec: Spec<S, A>) => WrittenNode<S, A>;
/**
 * A vary's numbers, `from` where they stand (its spec's unless given), with number `i` nudged by `sign` steps (8
 * unless given), `shift` times.
 */
export declare const nudged: <L>(node: VaryNode<L>, i: number, sign: number, shift?: number, from?: Params) => Params;
/** Whether some numbers meet a vary's constraints, to the one tolerance the solver and `reach` share. */
export declare const fitsConstraint: <L>(node: VaryNode<L>, q: Params) => boolean;
export type StateNode<M, A, L> = Extract<Node<M, A, L>, {
    readonly state: L;
}>;
export declare const isState: <M, A, L>(s: Node<M, A, L>) => s is StateNode<M, A, L>;
/** How a target keys and words an action: what `resolve` reads of a target. */
export type Keys<A> = Pick<Target<unknown, A, unknown, unknown>, "keyOf" | "labelOf">;
/** A written state keyed: the target's key, else the author's, else `fallback` (its place in the spec). */
export declare const choiceOf: <A>(keys: Keys<A>, w: Written<A>, fallback: string) => Choice<A>;
/**
 * A written spec keyed for the engine: every state's key and words read off the target. A state with no key of its
 * own or the target's is keyed by its path in the spec, so two of them never share a key; a vary's and a between's
 * own id is their path.
 */
export declare const resolve: <S, A>(root: WrittenNode<S, A>, keys: Keys<A>) => Keyed<S, A>;
/**
 * Every state a keyed spec reaches, each key once, in the keyboard's order: a vary offers its numbers nudged by a step
 * each way, within its constraints, each keyed by the target or else by its nudge (never by its numbers). From a state
 * given (`from`), each is mapped as a drop there lands it (`OnDrop`'s maps, the innermost first), as a drop reads it.
 */
export declare const reach: <M, A>(root: Keyed<M, A>, keys: Keys<A>, from?: {
    readonly state: M;
}, shift?: number) => ReadonlyArray<Choice<A>>;
/** The transitions a spec asks for: the first `withDropTransition` and `withBranchTransition` on its tree. */
export declare const transitions: <M, A, L>(root: Node<M, A, L>) => {
    drop?: Transition.TransitionOptions;
    branch?: Transition.TransitionOptions;
};
export {};
