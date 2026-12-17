import type * as Effect from "effect/Effect";
import * as Drag from "./Drag.js";
import type { Case, Law, Result } from "./internal/drag/feel/types.js";
export type { Case, Law, Result } from "./internal/drag/feel/types.js";
/**
 * Every law (or `laws`) over every draggable part of every case, at zoom 0.5, 1 and 2 (or `zoomLevels`), read from the
 * previews alone, against the `VarySolver` in context (Levenberg-Marquardt where none is given), seeded alike on every
 * run. A law that checked nothing is not ok. Its error is `never`: a failing render refuses its state, as in
 * `Drag.start`, and a law it starves fails as unchecked.
 *
 * @since 1.0.0
 */
export declare const feel: <S, A, R, E>(target: Drag.Target<S, A, R, E>, cases: ReadonlyArray<Case<S>>, options?: {
    readonly laws?: ReadonlyArray<Law> | undefined;
    readonly zoomLevels?: ReadonlyArray<number> | undefined;
}) => Effect.Effect<ReadonlyArray<Result>, never, R>;
