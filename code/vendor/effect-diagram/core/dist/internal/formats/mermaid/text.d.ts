/**
 * Shared text, safe entity decoding (S4), quoting, decimal formatting, slugging, grouping and diagnostic helpers.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Grammar from "@effect-diagram/grammar/Grammar";
/** `T` with its fields writable: a grammar's state while it reads. */
export type Mut<T> = {
    -readonly [K in keyof T]: T[K];
};
/** An unset field of type `T`, for a state's initializer: `{ title: opt<string>() }`. */
export declare const opt: <T>() => T | undefined;
/** A writable array of `T`, for a state's initializer. */
export declare const arr: <T>(...xs: Array<T>) => Array<T>;
/** Decodes a Unicode scalar code point, returning `fallback` for out-of-range or surrogate values (S4). */
export declare const safeCodePoint: (cp: number, fallback: string) => string;
/**
 * `s` with each match of `re` replaced by what `by` makes of it and its groups: `String.prototype.replace` with a
 * replacer, which effect/String's `replace` does not take. The kit's and the types' one place to call it.
 */
export declare const replaceWith: (s: string, re: RegExp, by: (match: string, ...groups: Array<string>) => string) => string;
/** Strips outer quotes and markdown backticks, turns `<br>` into `\n`, and decodes `#entity;` safely (S4). */
export declare const clean: (raw: string) => string;
/** `clean` plus HTML/XML `&nbsp;` / `&#123;` entities (used by `block`). */
export declare const cleanXml: (raw: string) => string;
/** Quotes a label for Mermaid: markdown backticks on emphasis, quotes and `#` as entities. */
export declare const quote: (s: string) => string;
/** A label quoted as the chart grammars write it: backslashes and quotes escaped with `\`. */
export declare const chartQuote: (s: string) => string;
/** `chartQuote` with line breaks written as `\n`. */
export declare const escapeQuote: (s: string) => string;
/**
 * `s` with each `\x` escape undone: `x` as `escapes` maps it (`{ n: "\n" }`), else `x` itself. A `\` before a
 * line break stays as it is unless `breaks`.
 */
export declare const unescape: (s: string, escapes?: Readonly<Record<string, string>>, breaks?: boolean) => string;
/** How `unquote` reads a quoted string. */
export interface Quoting {
    /**
     * Single quotes too, besides double ones: `"''"` reads a doubled quote inside them as one (`'it''s'`); `"\\"` undoes
     * their escapes as in double quotes. None: single quotes stay.
     */
    readonly single?: "''" | "\\" | undefined;
    /** What a `\x` escape stands for besides `x` (`{ n: "\n" }`); `false`: a `\` is text, no escape. */
    readonly escapes?: Readonly<Record<string, string>> | false | undefined;
    /** Whether a `\` before a line break escapes it (`unescape`'s `breaks`). */
    readonly breaks?: boolean | undefined;
}
/**
 * The text inside quotes, its `\` escapes undone (`unescape`); text without quotes as it is. Double quotes by default,
 * single ones too as `o.single` says.
 */
export declare const unquote: (s: string, o?: Quoting) => string;
/** A number written without scientific notation. */
export declare const written: (v: number) => string;
/** `<br>` tags, and the spaces round them, as line breaks; trimmed. */
export declare const brs: (t: string) => string;
/**
 * A writer's label cleaner: text matching `bad`, which Mermaid's line cannot hold (`what` names it), is reported
 * `lossy` and becomes a space; line breaks are written as `<br>`.
 */
export declare const cleaner: (report: Grammar.Report) => (t: string, bad: RegExp, what: string) => string;
/** A non-empty string without a line break: what fits on one Mermaid line. */
export declare const oneLine: (s: string | undefined) => s is string;
/**
 * An id from text: each run of characters an id cannot hold becomes `_`, and a leading `-` too; `_` when nothing is
 * left.
 */
export declare const slug: (s: string) => string;
/** An id from text: each run of other characters becomes `-`, none at either end; `fallback` when nothing is left. */
export declare const dashSlug: (s: string, fallback?: string) => string;
/** `slug(raw)`, numbered `_2`, `_3`… past the ids already taken, and added to them. */
export declare const uniqueId: (ids: Set<string>, raw: string) => string;
/**
 * A part's id from a word that may be quoted: the word itself when it is a plain id, else a slug of it with the text
 * kept as its label (`fallback` when the slug is empty).
 */
export declare const idOf: (raw: string, fallback: string) => {
    readonly id: string;
    readonly label?: string;
};
/** `o` without its undefined values, or undefined when none is left. */
export declare const defined: (o: Record<string, unknown>) => Record<string, unknown> | undefined;
/** `list`'s items grouped by `key`, in order. */
export declare const groupBy: <A>(list: ReadonlyArray<A>, key: (a: A) => string) => Map<string, Array<A>>;
/** Where the trailing run of items that `held` holds for starts: `list.length` when the last item is not held. */
export declare const tail: <A>(list: ReadonlyArray<A>, held: (a: A) => boolean) => number;
/**
 * Reports that the text loses something on the way (`lossy`, a warning), at the pointer `at` and the span when given.
 */
export declare const lossy: (cx: {
    readonly report: Grammar.Report;
}, message: string, at?: string, span?: Problem.Span) => void;
/** Reports what the reader cannot take (`unsupported`, an error), at the pointer `at`. */
export declare const unsupported: (report: Grammar.Report, message: string, at?: string) => void;
/** Reports what the reader drops (`unsupported`, a warning), at the pointer `at`. */
export declare const warn: (cx: {
    readonly report: Grammar.Report;
}, message: string, at?: string) => void;
/** Fails the line being read: `expected <what>`. */
export declare const expected: <S>(cx: Pick<Grammar.Context<S>, "fail">, what: string) => undefined;
