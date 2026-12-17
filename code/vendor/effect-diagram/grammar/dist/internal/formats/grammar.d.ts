import type * as Grammar from "./grammarTypes.js";
/** Logical lines: one runs on while a quote or `{` is open, at most 50 lines more. */
export declare const lines: (text: string) => Array<Grammar.Line>;
/**
 * Compiles a `Grammar.Spec<M, S, B>` into an encapsulated `Grammar<M>`. A pattern that names a slot tag no inline slot
 * has (`{n:Nmber}`) and its `slots` do not define is a mistake in the grammar, not in a text it reads: `make` throws
 * on it, once, where the grammar is made, rather than read the slot as the rest of the line.
 */
export declare const make: <M, S, B>(spec: Grammar.Spec<M, S, B>) => Grammar.Grammar<M>;
/** Clones a grammar under a different header keyword (used by `swimlane`). */
export declare const withKeyword: <M>(g: Grammar.Grammar<M>, keyword: string, aliases?: ReadonlyArray<string>) => Grammar.Grammar<M>;
/** Reads text, from its front matter when given; the front travels to `init` and patterns as `mermaid/front`. */
export declare const read: <M>(g: Grammar.Grammar<M>) => (t: string, options?: Grammar.ReadOptions) => Grammar.ReadOut<M>;
/** Prints a model via `write` (or each pattern's `print` in table order). */
export declare const print: <M>(g: Grammar.Grammar<M>) => (m: M) => Grammar.PrintOut;
