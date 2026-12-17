/**
 * Whether a drag in hand survives changes that land under it (spec 04 §3.2): a pure decision over what the changes
 * write (φ(E)), what the shown choice writes and reads (φ ∪ ρ), and what the spec read to list its choices (σ).
 * `Abort` when the held part is gone or the changes touch the shown choice; `Regenerate` when they touch what the spec
 * read (the choices are listed again at the pointer, the session kept); otherwise `Rebase`, keeping the choices the
 * changes leave alone.
 *
 * A pointer is a list of tokens, and a collection's member is named by its key wherever it stands: `@b` for node b, so
 * `/nodes/1/label` written while b stood second is `/nodes/@b/label`. A change of a collection's members (one added or
 * taken, or one known by another key since) also writes its membership, `#`, and the keys that came or went. Two
 * pointers overlap when, token by token, one is the other's head: equal tokens meet, and a membership meets a membership
 * or a position (an array that is no collection keeps its positions), never a member named by its key.
 *
 * What the changes write is read from the board's landed operations (`Landed`: positions, each as its operation found
 * the document), walked from the model the drag's actions apply to; a choice's patch names parts by id against that
 * model and is resolved the way `Patch.apply` resolves it. A collection whose members are known by their places alone
 * (keys `#0`, `#1`) has no member a change leaves where it was once its membership changes: the whole of it is written.
 *
 * ρ, what a choice reads beyond its writes: the held part, and its collection's membership when the choice places it
 * among its siblings (`order`). Patch has no test operations, so a choice reads nothing more. σ, what the spec read to
 * list its choices: every collection's membership, and the held part.
 *
 * Salvaged from `v2/p4-board`, which never exported it, its pointers named by ids: internal, the board's `decide` for
 * `Session.rebase` (`decider`).
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as Patch from "@effect-diagram/doc/Patch";
import type * as Drag from "@effect-diagram/drag/Drag";
import * as Option from "effect/Option";
/** A pointer as its tokens. */
export type Pointer = ReadonlyArray<string>;
/** What a choice touches: the pointers it writes, and those it reads beyond its writes (ρ). */
export interface Footprint {
    readonly writes: ReadonlyArray<Pointer>;
    readonly reads: ReadonlyArray<Pointer>;
}
/** What the decision sees when changes land under a drag in hand, every pointer named by ids. */
export interface Seen {
    /** What the changes write (φ(E)). */
    readonly written: ReadonlyArray<Pointer>;
    /** Whether they took the held part away. */
    readonly deleted: boolean;
    /** The choice shown, if any: what a drop would land now. */
    readonly shown: Option.Option<Footprint>;
    /** What the spec read to list its choices (σ). */
    readonly support: ReadonlyArray<Pointer>;
    /** Every choice the spec listed, in its order: what `Rebase.keep` indexes. */
    readonly choices: ReadonlyArray<Footprint>;
}
/** The decision: end the drag, list its choices again, or keep it with the choices the changes leave alone. */
export type Decision = {
    readonly _tag: "Abort";
    readonly reason: "deleted" | "conflict";
} | {
    readonly _tag: "Regenerate";
} | {
    readonly _tag: "Rebase";
    readonly keep: ReadonlyArray<number>;
};
/** A decision from what it sees: the board's is `decide`, and a test plants another. */
export type Rule = (seen: Seen) => Decision;
/** Whether two pointers overlap: token by token they meet as far as the shorter goes (one is the other's head). */
export declare const overlaps: (p: Pointer, q: Pointer) => boolean;
/** Spec 04 §3.2's rule: the board's. */
export declare const decide: Rule;
/** A change landed under a drag in hand: its operations, each path a position as the operation found it. */
export interface Edit {
    readonly ops: Patch.Patch;
}
/** A change made on `before` as the board records it once it lands (`Landed`): its operations as positions. */
export declare const edited: <M, E>(diagram: Diagram.Diagram<M, E>, before: M, patch: Patch.Patch) => Edit;
/** What the board knows when changes land under a drag in hand. */
export interface Landing<M, E> {
    /** The board's diagram: its collections, as its parts are keyed. */
    readonly diagram: Diagram.Diagram<M, E>;
    /** The held part's key (`nodes/b`). */
    readonly part: string;
    /** The model the drag's actions apply to: its press's, or the last rebase's. */
    readonly origin: M;
    /** The changes landed since, oldest first. */
    readonly edits: ReadonlyArray<Edit>;
    /** The model they left. */
    readonly after: M;
}
/** What the decision sees: the changes landed and what the drag held, named by ids against the drag's model. */
export declare const seen: <M, E>(landing: Landing<M, E>, held: Drag.Held<Diagram.Choice>) => Seen;
/** The board's `decide` for `Session.rebase`: what the drag held read against the changes landed under it. */
export declare const decider: <M, E>(landing: Landing<M, E>, rule?: Rule) => (held: Drag.Held<Diagram.Choice>) => Decision;
