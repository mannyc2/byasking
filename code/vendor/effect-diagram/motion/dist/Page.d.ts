import * as HashMap from "effect/HashMap";
import * as Layer from "effect/Layer";
import { type Box, Page, type Shape, type Snapshot, type Surface } from "./internal/motion/pageTypes.js";
export { Box, Page, PageError, Part, Point, Shape, Snapshot, Surface, Word } from "./internal/motion/pageTypes.js";
/**
 * A page that never changes: one recorded for a film, or a test's.
 * @stability unstable
 */
export declare const layerOf: (snapshot: Snapshot) => Layer.Layer<Page>;
/**
 * The top edge of each part's box: what can be stood on when a host reads nothing finer.
 * @stability unstable
 */
export declare const tops: (parts: HashMap.HashMap<string, Shape>) => ReadonlyArray<Surface>;
/**
 * A snapshot of parts given as boxes or shapes, with their tops as surfaces: a page for a test, or one read by
 * hand.
 * @stability unstable
 */
export declare const snapshotOf: (parts: Readonly<Record<string, Box | Shape>>, view: Box) => Snapshot;
