/**
 * Pairing two scenes' marks for a transition: first the pieces a split names with their whole, then by id, part, key
 * (text by its words) and data row in the order `match` gives, and by nearness within a role when it asks. A mark
 * pairs only with one it can turn into: a shape with any shape, any other mark with one of its own kind; and, when a
 * transition asks, only with one of its `Kind` (the reduced form's: where a mark stands, and what it draws there).
 * Every match but nearness looks pairs up by key, the kind's key in it, so pairing takes time in proportion to the
 * marks.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import type { Match } from "./blend.js";
type Mark = Scene.Mark;
/**
 * Which marks may pair, beyond what they can turn into: those whose key `of` gives is the same (none pairs with
 * nothing) and that are `alike`. The key is worked out once a mark; `alike` runs only on marks whose keys are equal.
 */
export interface Kind {
    readonly of: (m: Mark) => string | undefined;
    readonly alike: (a: Mark, b: Mark) => boolean;
}
/** The pairs (with each target's index), the targets left unpaired (entering) and the sources (leaving). */
export declare const pair: (from: ReadonlyArray<Mark>, to: ReadonlyArray<Mark>, options: {
    readonly match?: Match | ReadonlyArray<Match> | ((mark: Mark) => string | undefined) | undefined;
    readonly splits?: ReadonlyArray<{
        readonly whole: string;
        readonly pieces: ReadonlyArray<string>;
    }> | undefined;
}, kind?: Kind) => {
    pairs: (readonly [Scene.Mark, Scene.Mark, number])[];
    entering: number[];
    leaving: Scene.Mark[];
};
export {};
