import type * as Scene from "../scene/sceneTypes.js";
import * as Anchors from "./anchors.js";
import type { Route } from "./laid.js";
import type { AnchorExpr, ConnectOptions, Ref } from "./visualTypes.js";
type Point = Scene.Point;
/** A connector's ends cut where they leave their nodes, when they are the nodes' centres. */
export declare const cutEnds: (pts: ReadonlyArray<Point>, from: AnchorExpr, to: AnchorExpr, options: ConnectOptions, lookup: (ref: Ref) => Anchors.Target) => ReadonlyArray<Point>;
/** A connector routed at rest. */
export declare const route: (from: AnchorExpr, to: AnchorExpr, options: ConnectOptions, lookup: (ref: Ref) => Anchors.Target, obstacles: ReadonlyArray<Scene.Box>) => Route;
/** A route carried to new uncut ends (Stage 2's rubber band); the same route when they have not moved. */
export declare const band: (r: Route, b0: Point, b1: Point) => ReadonlyArray<Point>;
export {};
