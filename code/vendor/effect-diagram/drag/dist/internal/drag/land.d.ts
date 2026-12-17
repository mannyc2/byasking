/**
 * Renders landing. Which state the engine draws next (the shown one, a vary's newest solution, a blend's members and
 * its join, then the nearest the pointer by a spatial index over the press's targets) and the model it draws; each
 * landed render's target, admitted at the pointer's pace; a `vary`'s probes and solutions; a switch's new start, which
 * is never a state whose render draws no held part (`goingOnFrom` refuses one: there would be nothing to hold). Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import type { Choice, Spec } from "./dragTypes.js";
import { type BlendMemory, type Leaf, type Memory, type VaryMemory } from "./memory.js";
import { type Keys, type Params } from "./nodes.js";
/** A render to run: a leaf's state, a vary's numbers, a blend by its join. */
export type Job<M, A> = {
    readonly _tag: "Leaf";
    readonly leaf: Leaf<M, A>;
} | {
    readonly _tag: "Vary";
    readonly vary: VaryMemory<A>;
    readonly params: Params;
} | {
    readonly _tag: "Blend";
    readonly blend: BlendMemory<A>;
    readonly choice: Choice<A>;
};
/** How far a leaf is from the grabbed point where held (`heldAt`), by what the match uses now: a keep evicts by it. */
export declare const distance: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>) => number;
/**
 * The model a leaf's render draws, checked first (again, once its model was let go); undefined where it fails, or
 * where the check found it the start's own state, which is drawn already.
 */
export declare const nextModel: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>) => M | undefined;
/**
 * The next render, other than the one running. Checks each leaf it considers first: one the target refuses is out,
 * and one that is the start's own state is drawn already, as the start.
 */
export declare const next: <M, A>(m: Memory<M, A>, running: Job<M, A> | undefined) => Job<M, A> | undefined;
/** A blend's render landed: it is shown from now on, till a newer one lands. */
export declare const landBlend: <A>(b: BlendMemory<A>, choice: Choice<A>, scene: Scene.Scene | undefined) => void;
/**
 * A leaf's render landed (undefined: it failed, so the state is refused): its target is read from the scene, a zone's
 * box and reach too (`landZone`). Nothing the match uses moves until the pointer does: a guessed target glides from its
 * guess, an unguessed one enters owing the admission, and a blend's weight fades in. Scenes are kept for the nearest
 * `keep` states only.
 */
export declare const land: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>, scene: Scene.Scene | undefined) => void;
/**
 * A vary's render landed (`calibrate`). Where it was of numbers the solve has since left, as the first is (it
 * calibrates the guess, and lands after the solve has gone on), and nothing else is asked for, the newest numbers are:
 * a solve that stays where it is moves nothing, so no render would ever draw them.
 */
export declare const landVary: <M, A>(m: Memory<M, A>, v: VaryMemory<A>, params: Params, scene: Scene.Scene | undefined) => void;
/** A start the drag went on from: its state, and the action from the press to it and its keys. */
export interface Frame<M, A> {
    readonly model: M;
    readonly before: A | undefined;
    readonly beforeKeys: ReadonlyArray<string>;
}
/**
 * When the shown state is a switch (or the spec chains) and its render has landed, the drag goes on from it: a new
 * memory whose start is that state, matched at once, so what is shown stays the same state and nothing jumps, and
 * the spec it goes on with (the switch's `follow`, or the target's own for a chain). A switch back to a start the
 * drag went through pops the stack to it, so A → B → A is A again, with A's actions.
 */
export declare const switched: <M, A>(m: Memory<M, A>, stack: ReadonlyArray<Frame<M, A>>, respec: (model: M, scene: Scene.Scene, part: string) => Spec<M, A>, keys: Keys<A>) => {
    readonly memory: Memory<M, A>;
    readonly stack: ReadonlyArray<Frame<M, A>>;
    readonly spec: Spec<M, A>;
} | undefined;
