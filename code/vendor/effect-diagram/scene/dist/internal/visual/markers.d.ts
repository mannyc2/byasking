import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
/**
 * A path with its ends marked: the marks of its head and tail, and its outline shortened under filled ones. An
 * unknown marker name draws as the look's arrow.
 */
export declare const marked: (id: string, outline: Scene.Outline, ends: {
    readonly head?: string | undefined;
    readonly tail?: string | undefined;
}, look: Look.Look, stroke: {
    readonly color: string;
    readonly width: number;
}, base: Omit<Scene.Path, "_tag" | "id" | "outline" | "paint">) => {
    readonly outline: Scene.Outline;
    readonly marks: ReadonlyArray<Scene.Mark>;
};
