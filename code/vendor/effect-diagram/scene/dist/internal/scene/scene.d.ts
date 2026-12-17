import type * as Look from "../look/lookTypes.js";
import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Point = Scene.Point;
type Box = Scene.Box;
export declare const find: (scene: Scene.Scene, id: string) => Mark | undefined;
export declare const ofPart: (scene: Scene.Scene, part: string) => ReadonlyArray<Mark>;
export declare const empty: (width: number, height: number) => Scene.Scene;
export declare const fromPage: (boxes: ReadonlyArray<Scene.PageBox>, space: "viewport" | "document") => Scene.Scene;
export declare const parts: (scene: Scene.Scene) => {
    part: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
    label: string;
    box: Scene.Box;
}[];
export declare const boundsOf: (scene: Scene.Scene, ids?: ReadonlyArray<string>, padding?: number) => Box;
export declare const surfaces: (scene: Scene.Scene) => {
    id: string;
    from: {
        x: number;
        y: number;
    };
    to: {
        x: number;
        y: number;
    };
}[];
export declare const deform: (scene: Scene.Scene, ids: ReadonlyArray<string>, by: Scene.Deform) => Scene.Scene;
export declare const repaint: (scene: Scene.Scene, look: Look.Look) => Scene.Scene;
export declare const overlay: (scene: Scene.Scene, marks: ReadonlyArray<Mark>) => Scene.Scene;
export declare const translate: (scene: Scene.Scene, by: Point) => Scene.Scene;
export declare const filter: (scene: Scene.Scene, keep: (mark: Mark) => boolean) => Scene.Scene;
export {};
