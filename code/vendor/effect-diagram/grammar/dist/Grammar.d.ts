import type { Grammar, ModelSpec, PrintOut, ReadOptions, ReadOut, StateSpec, Values } from "./internal/formats/grammarTypes.js";
import { TypeId } from "./internal/formats/grammarTypes.js";
export { 
/** A grammar's brand: an own string key every grammar carries, so a spread keeps it. `isGrammar` checks it. */
TypeId };
/** Whether a value is a grammar: it carries the grammar brand. Total: any value may be asked. */
export declare const isGrammar: (u: unknown) => u is Grammar<unknown>;
export type { BaseSpec, Block, Context, FailOptions, FrontField, FrontSpec, Grammar, Line, ModelSpec, NoScope, Open, Pattern, PrintOut, ReadOptions, ReadOut, Report, Scoped, Slot, Spec, StateSpec, Value, Values, Writer } from "./internal/formats/grammarTypes.js";
/**
 * Compiles a spec into a grammar. `B` types each open block's scope (`cx.scope`, `cx.enclosing`). A pattern naming
 * a slot tag that no inline slot has and its `slots` lack (a typo, `{n:Nmber}`) throws here, where the grammar is
 * made: a mistake in the grammar, not in a text it reads.
 */
export declare function make<M>(spec: ModelSpec<M>): Grammar<M>;
export declare function make<M, S>(spec: StateSpec<M, S>): Grammar<M>;
export declare function make<M, S, B>(spec: StateSpec<M, S, B>): Grammar<M>;
export declare function make<M, B>(spec: ModelSpec<M, B>): Grammar<M>;
/** A slot's value as text: a number written out; empty when the slot is unset. */
export declare const text: (values: Values, name: string) => string;
/**
 * Reads text, from the front matter it came with when given one (`options.front`, which `init` gets and patterns see
 * as `front`). Each problem has a span, and `spans` keeps where each element a pattern tracked was read. Plain.
 */
export declare const read: <M>(grammar: Grammar<M>) => (text: string, options?: ReadOptions) => ReadOut<M>;
/** Prints a model via `write` (or each pattern's `print` in table order). Plain. */
export declare const print: <M>(grammar: Grammar<M>) => (model: M) => PrintOut;
/**
 * The grammar under another header keyword (and its aliases): it reads text that opens with one of them and prints
 * the new keyword, as swimlane reads flowchart's lines under `swimlane-beta`. Plain.
 */
export declare const withKeyword: {
    (keyword: string, aliases?: ReadonlyArray<string>): <M>(grammar: Grammar<M>) => Grammar<M>;
    <M>(grammar: Grammar<M>, keyword: string, aliases?: ReadonlyArray<string>): Grammar<M>;
};
