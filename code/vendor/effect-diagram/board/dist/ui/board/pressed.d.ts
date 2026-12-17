import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import type { Viewed } from "./seen.js";
/** A sample's phase, as the view sends it to the board. */
type Phase = "Down" | "Move" | "Up" | "Cancel";
declare const Pressed_base: Context.ServiceClass<Pressed, "~effect-diagram/board/BoardView/Pressed", {
    readonly sent: (phase: Phase, pointer: number, seq: number, adapter: Viewed) => void;
}>;
/**
 * What the view's pointer Command tells of each sample it sends: a press holds its pointer, through the adapter that
 * took it, and a release or a cancel lets it go. Told of a press before the board takes it, and of a release once it
 * has, so the view's end cancels any press the board may hold, at worst one it never took (a cancel that ends nothing).
 * @stability unstable
 */
export declare class Pressed extends /*#__PURE__*/ Pressed_base {
}
/**
 * A view's pressed pointers, for the life of the view's instance: provided on it with `local`, so each view lets go of
 * its own presses alone.
 * @stability unstable
 */
export declare const layer: Layer.Layer<Pressed>;
export {};
