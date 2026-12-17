/**
 * Sequence, the rows: what each participant and step asks of the layout. First the participants drawn, their heads
 * (wrapped to their share of the room when narrow) and their boxes; then, a step at a time, its row, the items on it
 * and the rules that hold them: a message's words between its two lifelines, a note beside, over or across them, an
 * activation's bar, a block's frame past its outer lifelines. layout.ts places what these give. Plain; type-only model
 * imports.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as Problem from "@effect-diagram/doc/Problem";
import type { Sequence } from "./model.js";
import { type Block, type Branch, type FramePlan, type Kinded, type Lay, type Message, type Mode, type Note, type Participant } from "./plan.js";
/** The participants drawn: duplicates skipped, unused ones left out when asked, a box that is none reported. */
export declare const participants: (model: Sequence, problems: Array<Problem.Problem>) => Array<Participant>;
export declare const begin: (model: Sequence, context: Diagram.DrawEnv, mode: Mode, wraps: ReadonlyMap<string, number>) => Lay;
/** Heads: narrow fits them across the room, each its longest word at least (a word is never broken). */
export declare const heads: (L: Lay, people: ReadonlyArray<Participant>) => void;
/** Participant boxes: runs of neighbouring columns in one box. */
export declare const boxes: (L: Lay) => void;
export declare const close: (L: Lay, f: FramePlan) => void;
export declare const message: (L: Lay, s: Message, i: number, key: string) => void;
export declare const note: (L: Lay, s: Note, i: number, key: string) => void;
export declare const activation: (L: Lay, s: Kinded<"activate" | "deactivate">, i: number, key: string) => void;
export declare const branch: (L: Lay, s: Branch, i: number, key: string) => undefined;
export declare const block: (L: Lay, b: Block, key: string) => void;
