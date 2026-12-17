import * as Option from "effect/Option";
import type { Author, History, HistoryEntry } from "./boardTypes.js";
/** No steps, no marks: the history of a new board. */
export declare const empty: History;
/** The undo steps a board keeps (`Options.history`, 100): a whole number, none below 0; anything else keeps 100. */
export declare const capOf: (history: number | undefined) => number;
/** A change to keep as an undo step, before it has an id. */
export interface Step {
    readonly target: "model" | "look";
    readonly patch: Patch;
    readonly inverse: Patch;
    readonly by: Author;
}
type Patch = HistoryEntry["patch"];
/** A new step, the newest: it takes the next id, the redo history is cleared, the oldest are trimmed to `cap`. */
export declare const record: (h: History, step: Step, cap: number) => History;
/**
 * A step of a squash batch: merged into the batch's own entry `into` while that is the newest step and changes the
 * same target, else a new step (`record`). An edit of another fiber's between two of the batch's stays its own step.
 */
export declare const squash: (h: History, into: number | undefined, step: Step, cap: number) => History;
/** The id of the newest step: what a squash batch merges into next. */
export declare const newest: (h: History) => number | undefined;
/**
 * After the newest step, `entry`, was undone: it moves to the redo history with the patches the undo found (`redo`
 * applies its `patch`). None when `entry` is no longer the newest step: the history moved since the undo was made.
 */
export declare const undone: (h: History, entry: HistoryEntry, redo: Step, cap: number) => Option.Option<History>;
/** After the newest redo step, `entry`, was redone: it moves back to the undo history. None as `undone`'s. */
export declare const redone: (h: History, entry: HistoryEntry, again: Step, cap: number) => Option.Option<History>;
/** After the newest step, `entry`, was undone for a bail: it is forgotten, with no redo. None as `undone`'s. */
export declare const dropped: (h: History, entry: HistoryEntry) => Option.Option<History>;
/**
 * How a history names a place in itself (`mark`) and finds the steps since one (`since`): by id. Planted mutants put
 * an index in its place (`test/board/`).
 */
export interface Marks {
    /** Names the history as it stands. */
    readonly mark: (h: History, name: string) => History;
    /** The kept steps since the mark `name`, oldest first; none when there is no such mark. */
    readonly since: (h: History, name: string) => Option.Option<ReadonlyArray<HistoryEntry>>;
}
/** Marks by id: a mark is the id the next entry takes, and "since" is every kept step with an id at or past it. */
export declare const byId: Marks;
/** The history without the mark `name`, and without the redo steps made since it: what a bail leaves. */
export declare const forget: (h: History, name: string) => History;
/**
 * Every kept step since the mark `name` as one undo step for each run of one target (a look change between two model
 * changes keeps them apart); the history as it stands when there is no such mark.
 */
export declare const squashToMark: (h: History, name: string, marks: Marks) => History;
export {};
