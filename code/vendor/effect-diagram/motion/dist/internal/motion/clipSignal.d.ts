/**
 * Clips drawn from signals (spec 03 §3.5): a scene signal as an overlay (`fromSignal`), and a visual drawn from a
 * signal's value (`visualSignal`), laid out once when only its paint changes.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Text from "@effect-diagram/text/Text";
import type * as Signals from "./signal.js";
import type { Clip } from "./step.js";
/** A signal of scenes drawn over what shows, for its length. */
export declare const fromSignal: (signal: Signals.Signal<Scene.Scene>) => Clip;
/**
 * A visual drawn from a signal's value, over what shows: its marks with its groups, palette and defs. Its props say
 * what the value changes: paint only (colour, opacity: the visual is laid out once, as its first value draws it, and
 * each frame repaints it), its local geometry or its layout (laid out each frame). A frame whose tree differs from the
 * first's in more than paint is laid out whatever the props say; `auto` calls the clip paint-only, for its manifest,
 * when no frame at 60 a second does. Nothing is drawn or compared until a frame or the manifest is asked for. A
 * visual that does not lay out throws its `LayoutError`.
 */
export declare const visualSignal: <A>(signal: Signals.Signal<A>, render: (value: A) => Visual.Visual<"sync">, options?: {
    readonly props?: "auto" | "paint-only" | "local-geometry" | "layout" | undefined;
    readonly measure?: Text.Measure | undefined;
}) => Clip;
