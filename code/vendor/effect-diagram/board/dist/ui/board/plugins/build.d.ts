/**
 * `plugins.build`: plays `Motion.build` on the board's scene from when the board mounts, each part `step` ms (400 unless
 * given) in `order`, held `hold` ms between parts, a frame at a time, paused while the tab is hidden (`Query.Visibility`).
 * While it plays, its frame covers the board's drawing, under the board's camera, and the drawing beneath hides. A
 * reader's press on the board ends it, the whole drawing at once, as does any key or press that changes what the board
 * selects or holds.
 */
import * as Motion from "@effect-diagram/motion/Motion";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import type { BoardPlugin } from "../definition.js";
/**
 * How a build plays: `Motion.build`'s order, step and preset, and a rest between parts.
 * @stability experimental
 */
export interface BuildOptions extends Motion.BuildOptions {
    /** A rest between parts, in ms; none unless given. */
    readonly hold?: number | undefined;
}
type Walk = (scene: Scene.Scene) => Motion.Timeline;
/**
 * The build's messages: a frame, a reader's press on its cover, a change of the board, and the tab shown or hidden.
 * @stability experimental
 */
export declare const BuildMessage: UiSchema.TaggedEnum<{
    readonly TickedFrame: Schema.TaggedStruct<"TickedFrame", {
        readonly delta: Schema.Finite;
    }>;
    readonly PressedCover: Schema.TaggedStruct<"PressedCover", {}>;
    readonly ChangedBoard: Schema.TaggedStruct<"ChangedBoard", {}>;
    readonly ChangedVisibility: Schema.TaggedStruct<"ChangedVisibility", {
        readonly visible: Schema.Boolean;
    }>;
}>;
/**
 * The build's layer: a component over the board's adapter and the build's timeline, which `build` places.
 * @stability experimental
 */
export declare const Build: Component.Component<"BoardBuild", {
    readonly adapter: import( "../seen.js").Viewed;
    readonly walk: Walk;
}, {
    readonly held: string;
    readonly visible: boolean;
    readonly at?: number | undefined;
}, {
    readonly _tag: "TickedFrame";
    readonly delta: number;
} | {
    readonly _tag: "PressedCover";
} | {
    readonly _tag: "ChangedBoard";
} | {
    readonly _tag: "ChangedVisibility";
    readonly visible: boolean;
}, never, never, Html.Elements, {}, never>;
/**
 * A build on the board's scene: `Motion.build` played from when the board mounts, each part `step` ms (400 unless
 * given) in `order`, held `hold` ms between parts; a reader's press, or a key that selects or picks up, ends it.
 * @stability experimental
 */
export declare const build: <M>(options?: BuildOptions) => BoardPlugin<M>;
export {};
