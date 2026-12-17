/**
 * A change's next model or look, and a patch made against an older version moved past the changes landed since: a
 * position shifts past the adds and removes before it, a path that names a part by its id stays as written. Plain: each
 * reads the document a change was made on, as the change read it before its commit.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as Part from "@effect-diagram/doc/Part";
import * as Patch from "@effect-diagram/doc/Patch";
import type * as Problem from "@effect-diagram/doc/Problem";
import * as Look from "@effect-diagram/scene/Look";
import type { BoardDoc } from "./boardTypes.js";
import { type Landed } from "./live.js";
import { type On } from "./positions.js";
type Rec = {
    readonly [key: string]: unknown;
};
/** The patch that puts a look back: each top-level field as it was (an undo; a pull's look, `EventLog.sync`). */
export declare const lookBack: (before: Rec, after: Rec) => Patch.Patch;
/** A patch applied: the next model and look, and the patch that puts them back. */
export interface Applied<M> {
    readonly model: M;
    readonly look: Look.Look;
    readonly undo: Patch.Patch;
}
/** Why a patch is refused: its problems, and the error the change fails with. */
export interface Refusal {
    readonly problems: ReadonlyArray<Problem.Problem>;
    readonly error: Problem.DiagramError;
}
/** The next model or look and its inverse, or the problems that refuse it. */
export declare const apply: <M, E>(diagram: Diagram.Diagram<M, E>, s: On<M>, target: "model" | "look", patch: Patch.Patch) => Applied<M> | Refusal;
/** What a patch on the target is written against: the encoded model and its collections, or the look. */
export declare const docOf: <M, E>(diagram: Diagram.Diagram<M, E>, s: On<M>, target: "model" | "look") => {
    colls: readonly (Part.Keying & {
        readonly id: string;
    })[];
    doc: unknown;
};
/**
 * A patch made against version `base`, moved past the changes landed since. A path naming a part by its id is kept
 * as written (an id names the part wherever it moved); a position shifts past the adds and removes before it.
 */
export declare const since: <M, E>(diagram: Diagram.Diagram<M, E>, s: Pick<BoardDoc<M>, "model" | "look" | "version">, landed: ReadonlyArray<Landed>, target: "model" | "look", patch: Patch.Patch, base?: number) => Patch.Patch | {
    readonly at: string;
    readonly message: string;
};
export {};
