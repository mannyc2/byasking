/**
 * A value along a type's scale (a collection's `value`: `"value"`, `"values/0"` or `["x", "y"]`): a `vary` with no
 * guess, drawn exact and dropped rounded. A type that writes its own value drags uses `valueSpec`
 * (`Diagram.valueSpec`). Moved from v1's drag (B7). Plain.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import type { Choice, ValueAxis } from "./catalogTypes.js";
import type { Context } from "./context.js";
/**
 * A value along scales the drag solves for, one number per axis, each at its pointer `path` from `value`, kept within
 * `min` and `max` and nudged by `step`. Its states are drawn to `fine` (a millionth of the grid a drop rounds to unless
 * given), so the slope read off them is true, and a drop rounds to `precision` (100: hundredths). The keys step a
 * whole number of that grid's units a key (`onGrid`) from the value as it is, which a press does not move: a key's
 * move is the edit its drop lands, rounded, as `Diagram.moves` offers it (`Drag.actionsOf` applies the drop's map).
 */
export declare const valueSpec: <M>(axes: ReadonlyArray<ValueAxis>, label: (shown: ReadonlyArray<number>) => string, options?: {
    readonly precision?: number | undefined;
    readonly fine?: number | undefined;
}) => Drag.Spec<M, Choice>;
/**
 * Whether a choice sets a generated value past its reach: to more than `MOST` times what its collection's values at
 * that field come to in `model`, the state the choice is made on (1 where they come to less: a key's nudge is 1 at
 * least). A generated value has no scale but its collection's own numbers, and a type draws it by its share of them (a
 * pie's slice, a sankey's flow), which no value takes past the whole: a pointer past where the whole puts the part has
 * the solve run on after it, each step a little nearer (a slice of 85 among 526 to 25,948,261.82). At the bound the
 * part is over 99% of them all. A target refuses such a choice as it refuses one the Schema fails (`dragTarget`'s
 * `apply`), so the vary, which has no constraint, keeps the numbers it had (drag's `kept`), as it does at the Schema's
 * floor. A value a type drags by a spec of its own, in a collection that names no value, is not judged.
 */
export declare const pastReach: (catalog: Part.Catalog, model: unknown, choice: Choice) => boolean;
/** One or two values along the type's scale (`"value"`, `"values/0"`, or `["x", "y"]`): a vary with no guess. */
export declare const valueOf: <M>(cx: Context) => Drag.Spec<M, Choice> | undefined;
