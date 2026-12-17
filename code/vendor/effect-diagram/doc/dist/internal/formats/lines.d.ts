import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type * as Part from "../../Part.js";
/** A JSON string; also a TOML basic string (`Data`'s writer quotes with it). Strips lone UTF-16 surrogates. */
export declare const quote: (s: string) => string;
/** Splits one line on whitespace outside double-quoted strings and arbitrary-depth `[]`/`{}` brackets. */
export declare const tokenize: (s: string) => Array<string>;
/** The first line that is neither blank nor a `#` comment, trimmed. */
export declare const firstLine: (text: string) => Option.Option<string>;
/** First non-blank, non-`#` line's type name when it matches a line-form header (name, optional title or `k=v`). */
export declare const headerName: (text: string) => string | undefined;
/** Prints a model's encoded form. */
export declare const print: (catalog: Part.Catalog, name: string) => (doc: unknown) => Result.Result<string, never>;
/** Reads the line form into a model's encoded form, or the lines it cannot read. */
export declare const read: (catalog: Part.Catalog, name: string, options?: {
    readonly maxSource?: number | undefined;
}) => (text: string) => Result.Result<Record<string, unknown>, {
    readonly message: string;
}>;
