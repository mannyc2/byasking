/**
 * Shared logical line splitters, zero-throw RFC 4180 CSV reader, comma splitter, and `@{ ... }` metadata helpers.
 */
import type * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Result from "effect/Result";
/** Joins logical lines while `more(current)` holds. */
export declare const joinLines: (text: string, more: (line: string) => boolean) => Array<Grammar.Line>;
/** Whether a line opens an `accDescr { … }` block it does not close: `joinLines` runs it on to its `}`. */
export declare const opensDescr: (t: string) => boolean;
/** Logical lines that run an `accDescr { … }` block on to its `}`, every other line as it is. */
export declare const descrLines: (text: string) => Array<Grammar.Line>;
/** Splits `{` and `}` outside double quotes (`\"`/`\\`-aware, ignoring `%%` outside quotes); optional `%%` strip. */
export declare const braced: (text: string, stripComments?: boolean) => Array<Grammar.Line>;
/** Single-row RFC 4180 CSV splitter returning `Result.fail` on an unclosed quote. */
export declare const csvRow: (row: string) => Result.Result<Array<string>, string>;
/** Splits `a, "b, c", d` at commas outside double quotes (respecting `\"` escapes). */
export declare const splitComma: (inside: string) => Array<string>;
/**
 * The `key: value` pairs inside `@{ … }` (a value quoted, or up to the next comma), each value cleaned (`clean`). With
 * `single`, a value may be single-quoted too, `''` in it standing for a quote (`label: 'it''s'`): taken as it is
 * written, not cleaned.
 */
export declare const metaOf: (t: string, o?: {
    readonly single?: boolean | undefined;
}) => Map<string, string>;
/**
 * `@{ … }` metadata to write: `first` as given, then each pair as `key: "value"` (`quote`); empty when there is
 * nothing.
 */
export declare const formatMeta: (pairs?: Readonly<Record<string, string>>, first?: ReadonlyArray<string>) => string;
