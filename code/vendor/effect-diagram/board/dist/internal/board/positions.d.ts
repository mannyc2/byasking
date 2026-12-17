/**
 * A patch that has applied, its paths as positions in the document as each operation found it: what the board records
 * of a landed change (`Landed`), which a patch made against an older version is moved past (`rebase.ts`) and a drag in
 * hand reads (`Conflict`). Plain JSON steps, on a model's encoding or on the look.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as Patch from "@effect-diagram/doc/Patch";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type { BoardDoc } from "./boardTypes.js";
/**
 * Plain RFC 6902 operations on a JSON document, which has no parts to name by id (a look, or a patch already resolved
 * to positions): Effect's `JsonPatch`, which throws on a path it cannot follow.
 */
export declare const applyPlain: (doc: unknown, patch: Patch.Patch) => Result.Result<Schema.Json, unknown>;
/** A model as the document a patch's positions are read in: its Schema's encoding, else the model as it is. */
export declare const encoded: <M, E>(diagram: Diagram.Diagram<M, E>, model: M) => unknown;
/** What a patch applies to: a document's model and look. */
export type On<M> = Pick<BoardDoc<M>, "model" | "look">;
/**
 * A patch that has just applied to the target, its paths as positions, each against the document as its operation
 * finds it (a trailing `/-` as the length it appends at). A model patch's id-pointers resolve as `Patch.apply`
 * resolved them, a look's paths are positions already.
 */
export declare const positions: <M, E>(diagram: Diagram.Diagram<M, E>, s: On<M>, target: "model" | "look", patch: Patch.Patch) => Patch.Patch;
/** A patch that has just applied to a model, its paths as positions (`positions`). */
export declare const modelPositions: <M, E>(diagram: Diagram.Diagram<M, E>, model: M, patch: Patch.Patch) => Patch.Patch;
