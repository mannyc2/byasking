/**
 * Sequence's block kinds and how its steps are keyed, shared by its Schema (`model.ts`, `check.ts`) and its drawing
 * (`plan.ts`): plain data, no Schema, so a page that only draws loads none.
 */
import type * as Part from "@effect-diagram/doc/Part";
/** The kinds of block. */
export declare const blockKinds: readonly ["loop", "alt", "opt", "par", "critical", "break", "rect"];
/** The kinds of block, to ask of any step's `type`. */
export declare const BLOCKS: ReadonlySet<unknown>;
/** How steps are keyed, as the catalog keys them: an id, else `from->to`, else `#index`. */
export declare const STEPS: Part.Keying;
