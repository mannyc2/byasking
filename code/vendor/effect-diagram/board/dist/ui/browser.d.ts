/**
 * A page's own services for `Layers.browser`: the frame clock on the window's animation frames, the motion preferences
 * from its `prefers-reduced-motion` query, and the announcer's live regions in its document. The window's frames and
 * queries are given to the frame clock and the preferences in the shapes of effect/ui's `HtmlSubscription` sources, so
 * a test hands them `TestAnimationFrames` and `TestMediaQueries`. The window is read as the layer is built, and a build
 * with none dies saying so.
 */
import type * as Preferences from "@effect-diagram/motion/Preferences";
import * as Layer from "effect/Layer";
import type * as A11y from "../internal/board/a11y.js";
/** The page's frame clock, motion preferences and announcer, on the window the layer is built in. */
export declare const layer: Layer.Layer<Preferences.Preferences | A11y.Announcer>;
