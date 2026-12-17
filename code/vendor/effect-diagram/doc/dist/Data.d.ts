import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type * as Kernel from "./Kernel.js";
import * as Part from "./Part.js";
import type * as Patch from "./Patch.js";
import * as Problem from "./Problem.js";
export type Format = "json" | "json5" | "jsonc" | "yaml" | "toml" | "lines";
/** A type's reading of a table (`csv`): header and rows as text in, a model input out, which the Schema checks. */
export interface Table {
    (header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): unknown;
}
/** A model codec for one text format. */
export declare const codec: <M, E>(diagram: Part.Cataloged<M, E>, format: Format) => Schema.Codec<M, string>;
/** The format a file name or a text's first characters suggest. */
export declare const detect: (name: string | undefined, text: string) => Format;
/**
 * A text in a format read to the document it holds, not checked: what `JSON.parse` is to JSON, so each format's
 * document goes through `Diagram.check`, `problems` or `salvage` as JSON's does, each field's issue at its pointer,
 * where `codec` fails on the whole text at once. A text the format does not read is `Unreadable`, a `syntax` problem.
 */
export declare const parse: <M, E>(diagram: Part.Cataloged<M, E>, format: Format, options?: {
    readonly maxSource?: number | undefined;
}) => (text: string) => Result.Result<unknown, Problem.DiagramError>;
/**
 * CSV rows to a chart model: the type's `table` maps them when its rows are not the table's (an XY chart's series
 * are its columns); otherwise columns map to the first collection's fields by header or by `columns`.
 */
export declare const csv: <M, E>(diagram: Part.Cataloged<M, E> & {
    readonly table?: Option.Option<Table> | undefined;
}, options?: {
    readonly columns?: Readonly<Record<string, string>> | undefined;
    readonly maxSource?: number | undefined;
}) => (text: string) => Result.Result<M, Problem.DiagramError>;
/** What a check reads besides the document. */
export interface Checking {
    /** The limits; `maxParts` caps the parts a document may hold. */
    readonly budget?: Partial<Kernel.Limits> | undefined;
}
/**
 * Checks a document against a model Schema: the model, or every error at once (`Invalid`), each problem at its
 * id-pointer with a fix where one is safe; past the budget's `maxParts`, `TooLarge`. `Diagram.check` is this.
 */
export declare const check: <M, E>(schema: Schema.Codec<M, E>, input: unknown, options?: Checking) => Result.Result<M, Problem.DiagramError>;
/** What `problems` and `inspect` find: every problem, and the model when none is an error. */
export interface Inspected<M> {
    /** The model, when no problem is an error. */
    readonly model: M | undefined;
    /** Every problem found, warnings included. */
    readonly problems: ReadonlyArray<Problem.Problem>;
}
/**
 * Every problem in a document, warnings included, and the model when none is an error; past `maxParts`, only
 * `too-large`. `reach` is how many edits from a misspelt id a fix looks for the part it meant: by default a third of
 * the id's length.
 */
export declare const problems: <M, E>(schema: Schema.Codec<M, E>, input: unknown, options?: Checking & {
    readonly reach?: number | undefined;
}) => Inspected<M>;
/** `problems` for a reader that stops at the part cap: past `maxParts` it fails `TooLarge` and checks no further. */
export declare const inspect: <M, E>(schema: Schema.Codec<M, E>, input: unknown, options?: Checking & {
    readonly reach?: number | undefined;
}) => Result.Result<Inspected<M>, Problem.DiagramError>;
/**
 * The largest model in a document that decodes: past `maxParts` its first parts in document order, duplicate ids
 * renamed, references that name nothing unset or their holders removed, then whatever still fails dropped, the
 * smallest holder first; `example` when nothing is left. Every problem found is kept, and `applied` is the patch
 * that made the model. `Diagram.salvage` is this with the type's guide example.
 */
export declare const salvage: <M, E>(schema: Schema.Codec<M, E>, input: unknown, example: M, options?: Checking) => {
    readonly model: M;
    readonly applied: Patch.Patch;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
/** A string as a JSON string, which is also a TOML basic string: control characters escaped, lone surrogates dropped. */
export declare const quote: (s: string) => string;
/**
 * A document in the line form, not checked: what `codec(diagram, "lines")` writes for a model, written for a document
 * that need not decode (a broken model shown back to its author, a fix written to its file). `parse(diagram, "lines")`
 * reads it back.
 *
 * @stability unstable
 */
export declare const printLines: <M, E>(diagram: Part.Cataloged<M, E>) => (doc: unknown) => string;
/**
 * The type a text in the line form names: the first word of its first line that is neither blank nor a `#` comment,
 * when that line reads as the form's header (the word alone, or before a quoted title or a `key=value`). None for a
 * text whose first line is no header, such as Mermaid's `flowchart LR`.
 *
 * @stability unstable
 */
export declare const linesType: (text: string) => Option.Option<string>;
/**
 * One line of the line form as its tokens: split at whitespace outside double-quoted strings and outside `[]` and `{}`
 * brackets however deep, so `a "A b" tags=[1, 2]` is three tokens.
 *
 * @stability unstable
 */
export declare const lineTokens: (line: string) => Array<string>;
