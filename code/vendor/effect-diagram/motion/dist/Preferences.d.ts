/**
 * What the reader asked of motion, as it changes: whether they want less of it (`reducedMotion`). A page feeds it from
 * the platform's media query (`Layers.browser`, kept with the board's views); a test or a renderer sets it once
 * (`layerStatic`). A `Player` reads it on every frame, so a reader who asks for less mid-play gets the reduced form from
 * the next frame.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as SubscriptionRef from "effect/SubscriptionRef";
declare const Preferences_base: Context.ServiceClass<Preferences, "~effect-diagram/motion/Preferences", {
    readonly reducedMotion: SubscriptionRef.SubscriptionRef<boolean>;
}>;
/** The reader's motion preferences, each a `SubscriptionRef` to read now or follow. */
export declare class Preferences extends /*#__PURE__*/ Preferences_base {
}
/** Preferences that start as given (and change only when set). */
export declare const layerStatic: (reducedMotion: boolean) => Layer.Layer<Preferences>;
export {};
