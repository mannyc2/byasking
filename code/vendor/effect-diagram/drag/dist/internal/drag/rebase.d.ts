/**
 * An edit from elsewhere under a drag (spec 04 §3.2): what the drag held, read in the actor's turn, and the memory it
 * goes on with, drawn from the new scene. `Regenerate` lists the spec's choices again, as the target gives them for
 * the new state at the drag's grab, matched at the pointer; `Rebase` keeps the choices `keep` names, each at its
 * target as the drag last saw it, checked against the new state and drawn again, nearest first, the rest let go. Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import type { Held, Preview, Spec } from "./dragTypes.js";
import type { Memory } from "./memory.js";
import { type Keys } from "./nodes.js";
/** What the drag holds: the latest preview's choice, and every action the spec lists, leaves first, then varies. */
export declare const heldOf: <M, A>(m: Memory<M, A>, latest: Preview<A>) => Held<A>;
/**
 * `Regenerate`: the spec the target gives for the new state at the drag's grab, matched at the pointer; the chain
 * starts again.
 */
export declare const regenerated: <M, A>(m: Memory<M, A>, state: M, scene: Scene.Scene, spec: Spec<M, A>, keys: Keys<A>) => Memory<M, A>;
/**
 * `Rebase`: the same spec over the new state, the choices `keep` names (indices into `Held.choices`) kept at their
 * targets as the drag last saw them, faded in as far as they were, to be checked against the new state and drawn
 * again; the rest let go. Each pick a `closest` or `custom` made stands.
 */
export declare const rebased: <M, A>(m: Memory<M, A>, state: M, scene: Scene.Scene, keep: ReadonlyArray<number>) => Memory<M, A>;
