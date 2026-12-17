import * as Drag from "@effect-diagram/drag/Drag";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Choice } from "./catalogTypes.js";
import { type Context } from "./context.js";
type Spec<M> = Drag.Spec<M, Choice>;
/** A part's moves: a free engine's pin, or the places the engine that drew the scene keeps; none for a line's end. */
interface Moves<M> {
    readonly free: Spec<M> | undefined;
    readonly places: ReadonlyArray<Spec<M>>;
}
export declare const moveSpecs: <M>(cx: Context, engines: ReadonlyArray<Layout.Engine>) => Moves<M>;
export {};
