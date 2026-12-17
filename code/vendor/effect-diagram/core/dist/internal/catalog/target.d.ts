/**
 * A diagram as a drag's target (contract C2, core's side): the one bridge from a type's catalog to the drag. A press on
 * a part drags the catalog's generated drags, the type's own over them (`Options.drag`), and a page's over the type's
 * (`DragTargetOptions.drag`); a choice applies as its patch, checked by the type's Schema, and draws as `drawTotal`
 * draws it from the scene the drag started on. Two choices in turn are one (`chain`), a line is grabbed by its ends
 * (by its body past both ends' zones, where it has one: `hasBody`), and the held part goes by the key the drawing
 * gives it once the choice's whole patch lands on the state it applies to (`heldAfter`): a line keyed by its ends
 * takes its new ends, a repeat's `#n` counted there. A type that moves by a manner has a join for its `between`s
 * (`Generated.join`) and plays a change of state as its own move (`move`).
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import type * as Scene from "@effect-diagram/scene/Scene";
import { type Diagram, type DrawOptions } from "../run/diagramTypes.js";
import type { Choice, DragTarget, Generated, Override } from "./catalogTypes.js";
/** How `dragTarget` draws (`look`, `width`, ...) and whose drags it runs: a page's own, over the type's. */
export interface DragTargetOptions<M> extends DrawOptions {
    /** The page's drags over the type's own. */
    readonly drag?: Override<M> | undefined;
}
/**
 * The one bridge from a type's catalog to a drag: a `Drag.Target` over the type's models whose actions are its
 * choices. `apply` is `Patch.apply` of a choice's patch (a state the Schema refuses is never shown), but of a generated
 * value set past 100 times what its collection's come to, which it refuses too (`pastReach`); a state draws as
 * `drawTotal` draws it, at the width of the scene the drag started on and from it, so a render never fails; `keyOf` and
 * `labelOf` are a choice's own; `chain` concatenates two patches. A press drags the catalog's generated drags with the
 * type's own over them and `options.drag`'s (a page's) over the type's. A type that moves by a manner plays a change of
 * state as that manner's move (`move`, DESIGN-3 §17); one with none has no `move`, and a board cross-fades its
 * drawings. `options`' look and width go over the scene's.
 */
export declare const dragTarget: {
    <M>(options?: DragTargetOptions<M>): <E>(self: Diagram<M, E>) => DragTarget<M>;
    <M, E>(self: Diagram<M, E>, options?: DragTargetOptions<M>): DragTarget<M>;
};
/**
 * A part's generated drags on the scene on screen, for a press (at its middle unless given): `stay`, one spec per
 * gesture the part has (into a parent, a place in order, a move the engine meets in place, a value, a line's end), and
 * `all`, the default: the closest of them, floating, back to `stay` (or on to a free move or a value) far from every
 * one. On a layered drawing a move offers only the places the layout meets in place: another place in the part's
 * rank, or a later rank before its next line's end. Plain; one pass over the scene and the model.
 */
export declare const generate: {
    <M>(model: M, scene: Scene.Scene, part: Part.Ref, press?: Drag.Press): <E>(self: Diagram<M, E>) => Generated<M>;
    <M, E>(self: Diagram<M, E>, model: M, scene: Scene.Scene, part: Part.Ref, press?: Drag.Press): Generated<M>;
};
/**
 * Every choice a part's drags reach wherever a board grabs it that edits something (not `stay`) and that the model
 * takes (`Patch.apply` accepts its patch: a drag never shows a state its target refuses, so neither do the keys): a
 * line at each end, then at its middle where it has a body a press moves (a sequence's message, D7), any other part
 * at its middle; each key once, in the keyboard's order, a value nudged a step each way. What an agent and the
 * keyboard are offered. Plain.
 */
export declare const moves: {
    <M>(model: M, scene: Scene.Scene, part: Part.Ref, options?: {
        readonly drag?: Override<M> | undefined;
    }): <E>(self: Diagram<M, E>) => ReadonlyArray<Choice>;
    <M, E>(self: Diagram<M, E>, model: M, scene: Scene.Scene, part: Part.Ref, options?: {
        readonly drag?: Override<M> | undefined;
    }): ReadonlyArray<Choice>;
};
