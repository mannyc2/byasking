/**
 * Shared pattern constructors and declarative front-matter field helpers for Mermaid grammars. A field checks its
 * value through a Schema codec built once, when the field is made.
 */
import type * as Grammar from "@effect-diagram/grammar/Grammar";
import type * as Layout from "@effect-diagram/layout/Layout";
/** A model's title and accessible description, which most grammars read and write. */
export type Titled = {
    readonly title?: string | undefined;
    readonly description?: string | undefined;
};
type KeysOf<M, V> = {
    [K in keyof M]-?: [Exclude<M[K], undefined>] extends [V] ? K : never;
}[keyof M] & string;
type NumOpts = {
    readonly min?: number;
    readonly max?: number;
    readonly scale?: number;
    readonly round?: "floor" | "round";
};
/** Mermaid's direction words and arrows as layout directions: `TD` is `TB`, and `v`, `^`, `>` and `<` point the way. */
export declare const DIRECTIONS: Readonly<Record<string, Layout.Direction>>;
/**
 * Reads a `title …`, `accTitle: …`, `accDescr: …` or `accDescr { … }` line into `s`'s title or description; undefined
 * when `t` is none of them.
 */
export declare const readMeta: <S extends Titled>(s: S, t: string) => S | undefined;
/** A line that starts with `word`: `read` gets the rest of it. */
export declare const rest: <S, B = Grammar.NoScope>(word: string, read: (s: S, rest: string, cx: Grammar.Context<S, B>) => S | void) => Grammar.Pattern<S, B>;
/** Any line: `read` gets all of it, as a grammar's catch-all. */
export declare const stmt: <S, B = Grammar.NoScope>(read: (s: S, text: string, cx: Grammar.Context<S, B>) => S | void) => Grammar.Pattern<S, B>;
/** The header line: any of `words` alone (a type's keyword and its aliases), read as nothing. */
export declare const header: <S>(...words: ReadonlyArray<string>) => Grammar.Pattern<S>;
/**
 * A header that may carry a direction (`flowchart LR`): `set` gets it, and a word that is no direction fails the line.
 * `onWord` sees which of `words` it was.
 */
export declare const directedHeader: <S, B = Grammar.NoScope>(words: ReadonlyArray<string>, set: (s: S, d: Layout.Direction, kw: string, cx: Grammar.Context<S, B>) => void, onWord?: (s: S, kw: string, cx: Grammar.Context<S, B>) => void) => Grammar.Pattern<S, B>;
/** A `direction TB` line (or TD, BT, LR, RL): `set` gets the layout direction. */
export declare const direction: <S, B = Grammar.NoScope>(set: (s: S, d: Layout.Direction, cx: Grammar.Context<S, B>) => void) => Grammar.Pattern<S, B>;
/** Lines that start with `word`, read and dropped: each is reported `lossy`, `msg` saying what of the rest is lost. */
export declare const skipLine: <S>(word: string, msg?: (rest: string) => string) => Grammar.Pattern<S>;
/** A `title …` line into the title, through `map`. */
export declare const title: <S extends Titled>(map?: (s: string) => string) => Grammar.Pattern<S>;
/** An `accTitle: …` line into the title; with `ifMissing`, only when no title is set, else reported `lossy`. */
export declare const accTitle: <S extends Titled>(ifMissing?: boolean) => Grammar.Pattern<S>;
/**
 * An `accDescr: …` line or `accDescr { … }` block into the description, through `map`. `stripBlank` trims a block's
 * lines and drops the blank ones.
 */
export declare const accDescr: <S extends Titled>(stripBlank?: boolean, map?: (s: string) => string) => Grammar.Pattern<S>;
/**
 * `title` and `accTitle` lines into the title (an `accTitle` only while no title is set, else reported `lossy`), and
 * `accDescr` (`accDescr(true, mapDescr)`).
 */
export declare const titles: <S extends Titled>(mapTitle?: (s: string) => string, mapDescr?: (s: string) => string) => ReadonlyArray<Grammar.Pattern<S>>;
/** Front matter to write: the title and description when set, then `extra`. */
export declare const plainFront: (m: Titled, extra?: Record<string, unknown>) => Record<string, unknown>;
/**
 * A chart's front matter: its title and description only when they span lines (`writeChartMeta` writes one-line ones as
 * lines), and `config` under `config.<section>`, its unset keys dropped.
 */
export declare const chartFront: (m: Titled, section?: string, config?: Readonly<Record<string, unknown>>) => {
    config?: {
        [x: string]: Record<string, unknown>;
    };
    description?: never;
    title?: never;
};
/**
 * Writes a one-line title (`title …`, through `fmt`) and description (`accDescr: …`) as lines: the ones `chartFront`
 * leaves out.
 */
export declare const writeChartMeta: (m: Titled, w: Grammar.Writer, fmt?: (s: string) => string) => void;
/** Writes a one-line description as `accDescr: …`. */
export declare const writeDescr: (m: Titled, w: Grammar.Writer) => void;
/**
 * A numeric front-matter field for `key`: read when finite and at least `min`, capped at `max`, times `scale`, rounded
 * as `round` says; written divided by `scale`. Any other value is a warning that says what the field takes, and the
 * model keeps its default.
 */
export declare const num: <M, K extends KeysOf<M, number>>(key: K, o?: NumOpts) => Grammar.FrontField<M>;
/**
 * A boolean front-matter field for `key`; read as `omitWhen`, it leaves the model as it is. Any other value than true
 * or false is a warning, and the model keeps its default.
 */
export declare const bool: <M, K extends KeysOf<M, boolean>>(key: K, omitWhen?: boolean) => Grammar.FrontField<M>;
/** A string front-matter field for `key`. Any other value is a warning, and the model keeps its default. */
export declare const str: <M, K extends KeysOf<M, string>>(key: K) => Grammar.FrontField<M>;
/**
 * A front-matter field for `key` that takes one of `values`; `def`, the default, leaves the model as it is, and any
 * other value is a warning that names the values, the model keeping its default.
 */
export declare const oneOf: <M, A extends string, K extends { [P in keyof M]-?: [A] extends [Exclude<M[P], undefined>] ? P : never; }[keyof M] & string>(key: K, values: ReadonlyArray<A>, def?: string) => Grammar.FrontField<M>;
export {};
