import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type * as Diagram from "./internal/run/diagramTypes.js";
type Prob = Problem.Problem;
/** A text read as a type: the type's name, the model, and what reading found on the way. */
type Read<M> = {
    readonly type: string;
    readonly model: M;
    readonly problems: ReadonlyArray<Prob>;
};
/** A model written as Mermaid text, and what could not be written. */
type Written = {
    readonly text: string;
    readonly problems: ReadonlyArray<Prob>;
};
type Budget = Partial<Kernel.Limits> | undefined;
/**
 * A type's Mermaid reader and writer, and the type itself, so a test can draw what it read. Everything a reader needs
 * is a field of the codec: `Mermaid.read` and `Mermaid.write` read only these, so a copy of a codec, or a wrapper that
 * forwards its fields, reads and writes as it does.
 */
export interface Codec<M> {
    /** Marks a codec: an own field, kept by a copy. */
    readonly _tag: "MermaidCodec";
    /** The type's first word, as Mermaid writes it. */
    readonly keyword: string;
    /** Every first word that picks this reader: the keyword, then its aliases. */
    readonly keywords: ReadonlyArray<string>;
    /** Whether a first word picks this reader in any case. */
    readonly ignoreCase: boolean;
    readonly codec: Schema.Codec<M, string>;
    readonly diagram: Diagram.Diagram<M, any>;
    /**
     * Reads a whole Mermaid text as this type, whatever its first word: front matter, directives and body. Past the
     * budget's `maxSource` it fails `too-large`.
     */
    readonly parseBody: (text: string, budget?: Budget) => Result.Result<Read<M>, Problem.DiagramError>;
    /** Writes a model as Mermaid text, front matter included (`layout:`, `look:` and the grammar's `writeFront`). */
    readonly printBody: (model: M) => Written;
}
/** Pairs a diagram type with its grammar (the type's `mermaid.ts` module does this). */
export declare const make: <M, E>(diagram: Diagram.Diagram<M, E>, grammar: Grammar.Grammar<M>) => Codec<M>;
/**
 * Reads any supported Mermaid text: detects the type from its first keyword (or alias). The codecs are taken as they
 * are when `read` is given them.
 */
export declare const read: (codecs: ReadonlyArray<Codec<any>>) => (text: string, options?: {
    readonly budget?: Partial<Kernel.Limits> | undefined;
}) => Result.Result<Read<unknown>, Problem.DiagramError>;
/** Writes a model back to Mermaid, front matter included (`layout:`, `look:` and `writeFront`). */
export declare const write: <M>(codec: Codec<M>) => (model: M) => Written;
export {};
