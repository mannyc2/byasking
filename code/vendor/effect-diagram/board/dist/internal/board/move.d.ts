/**
 * A character's changes on the live board (DESIGN-3 §17): a switch of its drag's state, its drop and its way home play
 * as its own move (`Diagram.DragTarget.move`), each state of the move drawn as the drag draws its states, where a plain
 * type cross-fades the two drawings (`play.ts`). A state that moves with the pointer shows as it comes. For a reader
 * who asks for less motion, or with `animate: false`, a character plays as a plain type does: it has no mover.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Drag from "@effect-diagram/drag/Drag";
import type * as Transition from "@effect-diagram/morph/Transition";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import { type Live, type Mover } from "./live.js";
/** A preview of a diagram's drag. */
type Preview = Drag.Preview<Diagram.Choice>;
/**
 * A drag's mover, where its target moves by a manner and the board plays motion in full; else none. `start` is the
 * model the drag's actions apply to (its press's, or a rebase's) and `scene` its drawing.
 */
export declare const moverOf: <M, E>(live: Live<M, E>, target: Diagram.DragTarget<M>, start: M, scene: Scene.Scene) => Mover<M> | undefined;
/** A move that takes some time, and ends. */
export declare const lasts: (length: Duration.Duration) => boolean;
/**
 * A character's drag preview: a switch to another of the spec's states plays its move from the state on screen to the
 * one shown; a state that moves with the pointer shows at once, any change that plays cut short; the first, with a
 * change still playing as the drag begins, plays on from the scene on screen (`plain`); any other preview shows once
 * no change plays. `latest()` is the newest preview's scene, which a switch ends on.
 */
export declare const follow: <M, E>(live: Live<M, E>, mover: Mover<M>, prev: Preview, preview: Preview, initial: boolean, latest: () => Scene.Scene, plain: Effect.Effect<void>) => Effect.Effect<void, never, never>;
/**
 * How a character's drop plays where it lands (`land`'s): as its move from the state on screen to the state landed,
 * ending on its drawing; with nothing to move, as a plain type's drop does.
 */
export declare const landing: <M, E>(live: Live<M, E>, mover: Mover<M>, last: Preview, motion: Transition.TransitionOptions | undefined) => (scene: Scene.Scene, model: M) => Effect.Effect<void>;
/** A character's way home, after a cancel or a refused drop: its move back to the board's state. */
export declare const home: <M, E>(live: Live<M, E>, mover: Mover<M>, last: Preview, motion: Transition.TransitionOptions | undefined) => Effect.Effect<void>;
export {};
