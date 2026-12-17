import type * as Differ from "effect/Differ";
import type * as Equivalence from "effect/Equivalence";
import * as Option from "effect/Option";
import * as Reducer from "effect/Reducer";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Plain from "./internal/model/patch.js";
import type * as Kernel from "./Kernel.js";
import * as Part from "./Part.js";
import type * as Problem from "./Problem.js";
export { Operation, Patch } from "./internal/model/patch.js";
/**
 * Whether two values are the same as a patch sees them: records, arrays, Map, Set, Date and RegExp compared deeply,
 * cycles guarded, and a key whose value is undefined taken as absent (`{ a: 1, b: undefined }` is `{ a: 1 }`).
 */
export declare const same: Equivalence.Equivalence<unknown>;
/** A value as an operation carries it: itself when it is JSON, null for nothing, else its text (a bigint). */
export declare const toJson: (value: unknown) => Schema.Json;
type Patch = Plain.Patch;
export declare const empty: Patch;
/** Concatenation. */
export declare const combine: {
    (that: Patch): (self: Patch) => Patch;
    (self: Patch, that: Patch): Patch;
};
/** Concatenation as a Reducer: an undo history folds with it. */
export declare const ReducerConcat: Reducer.Reducer<Patch>;
/**
 * Applies a patch to the encoded model, then decodes through the diagram, so every check runs. One `apply(diagram)`
 * encodes a model once however many patches it is given (a part's moves try each choice on the one encoding):
 * `JsonPatch` copies what an operation changes, so no patch writes the encoding another reads.
 */
export declare const apply: <M, E>(diagram: Part.Cataloged<M, E>) => {
    (patch: Patch): (model: M) => Result.Result<M, Problem.DiagramError>;
    (model: M, patch: Patch): Result.Result<M, Problem.DiagramError>;
};
/**
 * Applies a patch to input that does not decode yet, then checks it: how a checker's fix reaches a broken model
 * (id-pointers resolve against the raw input). Past `maxParts` it fails `too-large`.
 */
export declare const applyUnknown: <M, E>(diagram: Part.Cataloged<M, E>) => (input: unknown, patch: Patch, options?: {
    readonly budget?: Partial<Kernel.Limits> | undefined;
}) => Result.Result<M, Problem.DiagramError>;
/**
 * Applies a patch to input that need not decode, and checks nothing: the document it gives back need not decode
 * either. How a checker's fix lands on a broken model before the next is found, or an editor builds a document an
 * operation at a time. Id-pointers resolve against the input as each operation finds it, and a failed operation is a
 * problem at its path. The operations are taken as typed: decode a patch that arrives as JSON with the `Patch` Schema
 * first, which `apply` and `applyUnknown` do themselves.
 *
 * @stability unstable
 */
export declare const applyUnchecked: <M, E>(diagram: Part.Cataloged<M, E>) => (input: unknown, patch: Patch) => Result.Result<unknown, Problem.DiagramError>;
/**
 * The patch from `before` to `after`; collection elements are matched by id (`TextDiff` over their keys), so a
 * reorder is a few operations. Each path names its element by key as the document stands when it applies.
 */
export declare const diff: <M, E>(diagram: Part.Cataloged<M, E>) => (before: M, after: M) => Patch;
/** The patch that undoes `patch` when it was applied to `before`, or a `DiagramError` if `patch` does not apply. */
export declare const invert: <M, E>(diagram: Part.Cataloged<M, E>) => (before: M, patch: Patch) => Result.Result<Patch, Problem.DiagramError>;
/** Renames a part and every reference to it, found through the catalog. */
export declare const rename: <M, E>(diagram: Part.Cataloged<M, E>) => (model: M, part: Part.Ref, id: string) => Patch;
/** Removes a part and what depends on it: parts that must name it go too; optional references to it are unset. */
export declare const remove: <M, E>(diagram: Part.Cataloged<M, E>) => (model: M, part: Part.Ref) => Patch;
/** Rewrites id-pointer paths to index paths against a model (what `apply` does first), validating once. */
export declare const resolve: <M, E>(diagram: Part.Cataloged<M, E>) => (model: M, patch: Patch) => Result.Result<Patch, Problem.DiagramError>;
/**
 * Patches as Effect's `Differ` for a type's models: `diff` is `Patch.diff`, `combine` concatenation, and `patch` is
 * `Patch.apply`, a patch that does not apply leaving the model as it was. `patch(a, diff(a, b))` is `b` for models
 * that encode and decode back.
 */
export declare const differ: <M, E>(diagram: Part.Cataloged<M, E>) => Differ.Differ<M, Patch>;
/** What `rebase` keeps as written. */
export interface RebaseOptions {
    /**
     * Whether an operation's path, as RFC 6901 tokens, names its target so that no change moves it (an id-pointer: an
     * id names the part wherever it moved). Such an operation is kept as written. None by default.
     */
    readonly fixed?: ((path: ReadonlyArray<string>) => boolean) | undefined;
}
/**
 * A patch made against a document, moved past `over`, a patch that landed on that document first (its paths as
 * positions, each as its operation finds the document): a position on an array `over` adds to or removes from shifts
 * past it, and an insert at the place `over` inserted at goes after it. None when `over` removed or replaced what the
 * patch reaches: the patch no longer says what it meant. An operation `options.fixed` names is kept as written.
 */
export declare const rebase: {
    (over: Patch, options?: RebaseOptions): (self: Patch) => Option.Option<Patch>;
    (self: Patch, over: Patch, options?: RebaseOptions): Option.Option<Patch>;
};
