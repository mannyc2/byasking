import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import * as Part from "../../Part.js";
import * as Problem from "../../Problem.js";
import * as Plain from "../run/run.js";
import * as Keys from "./keys.js";
type Path = Keys.Path;
type Codec<M> = Schema.Codec<M, unknown>;
type Budget = Partial<Plain.Limits> | undefined;
type Problems = ReadonlyArray<Problem.Problem>;
export declare const format: SchemaIssue.Formatter<string>;
/** An error problem. */
export declare const error: (code: Problem.Problem["code"], at: string, message: string, more?: Partial<Problem.Problem>) => {
    readonly at: string;
    readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
    readonly message: string;
    readonly severity: "error" | "warning" | "info";
    readonly span?: {
        readonly line: number;
        readonly column: number;
        readonly endLine: number;
        readonly endColumn: number;
    };
    readonly expected?: Schema.Json;
    readonly fix?: readonly ({
        readonly path: string;
        readonly op: "add";
        readonly value: Schema.Json;
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "remove";
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "replace";
        readonly value: Schema.Json;
        readonly description?: string;
    })[];
    readonly related?: readonly string[];
};
/** A failed result with one `wrong-value` problem. */
export declare const wrong: (at: string, message: string) => Result.Result<never, Problem.DiagramError>;
/**
 * What a dangling reference's removal takes: the smallest prefix of `inPart` that leaves `element` valid (an array
 * entry, record key, optional field, or optional container), or `[]` when the part itself must go.
 */
export declare const holder: (site: Part.RefSite, inPart: Path, tests?: Tests, element?: unknown) => Path;
/** Per collection, tests that an encoded element decodes as its kind: one per model member that declares it. */
export type Tests = ReadonlyMap<string, ReadonlyArray<(element: unknown) => boolean>>;
export declare const elementTests: (schema: Schema.Top) => Tests;
/** Deduplicates paths and drops any path whose strict ancestor is also present, sorted descending for safe removal. */
export declare const prunePaths: (paths: Iterable<Path>) => Array<Path>;
/**
 * Whether removing paths inside an element breaks it: it decoded as its kind before and does not after. A reference
 * optional in one union member can be required in another, so a deep remove asks the element before it unsets.
 */
export declare const breaks: (tests: Tests, key: string, element: unknown, inner: ReadonlyArray<Path>) => boolean;
/** The `too-large` error when `doc` holds more parts than `budget.maxParts`. */
export declare const overParts: (cat: Part.Catalog, doc: unknown, budget?: Budget) => Option.Option<Problem.DiagramError>;
/** Encodes a model through its Schema, falling back to the input if encoding fails. */
export declare const encode: <M>(schema: Codec<M>, value: unknown) => unknown;
/** Flattens a `DiagramError` into its problems (including `too-large`). */
export declare const problemsOf: (e: Problem.DiagramError) => Problems;
/** Decodes and checks: every problem, warnings included, and the model when it has no errors. */
export declare const inspect: <M>(schema: Codec<M>, doc: unknown, reach?: number) => {
    model: M | undefined;
    problems: {
        readonly at: string;
        readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
        readonly message: string;
        readonly severity: "error" | "warning" | "info";
        readonly span?: {
            readonly line: number;
            readonly column: number;
            readonly endLine: number;
            readonly endColumn: number;
        };
        readonly expected?: Schema.Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: Schema.Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: Schema.Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
};
/** The check: the model, or every error at once; past `maxParts`, `too-large`. */
export declare const check: <M>(schema: Codec<M>, doc: unknown, budget?: Budget) => Result.Result<M, Problem.DiagramError>;
/** Every problem; past `maxParts`, only `too-large`. */
export declare const problems: <M>(schema: Codec<M>, doc: unknown, budget?: Budget, reach?: number) => {
    model: M | undefined;
    problems: {
        readonly at: string;
        readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
        readonly message: string;
        readonly severity: "error" | "warning" | "info";
        readonly span?: {
            readonly line: number;
            readonly column: number;
            readonly endLine: number;
            readonly endColumn: number;
        };
        readonly expected?: Schema.Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: Schema.Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: Schema.Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
} | {
    model: undefined;
    problems: Problems;
};
/**
 * The largest drawable model: past `maxParts` the first parts in document order, duplicate ids renamed, references
 * that name nothing unset or their holders removed, then whatever still fails its Schema dropped, the smallest holder
 * first. Every problem found in the input is kept. `example` is the type's guide example.
 */
export declare const salvage: <M>(schema: Codec<M>, input: unknown, budget: Budget, example: unknown) => {
    model: M;
    applied: ({
        readonly path: string;
        readonly op: "add";
        readonly value: Schema.Json;
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "remove";
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "replace";
        readonly value: Schema.Json;
        readonly description?: string;
    })[];
    problems: {
        readonly at: string;
        readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
        readonly message: string;
        readonly severity: "error" | "warning" | "info";
        readonly span?: {
            readonly line: number;
            readonly column: number;
            readonly endLine: number;
            readonly endColumn: number;
        };
        readonly expected?: Schema.Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: Schema.Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: Schema.Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
};
export {};
