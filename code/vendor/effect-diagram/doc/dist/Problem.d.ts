import * as ErrorReporter from "effect/ErrorReporter";
import type * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as PatchSchema from "./internal/model/patch.js";
declare const CODES: readonly ["duplicate-id", "dangling-ref", "wrong-value", "missing-field", "unknown-field", "cycle", "too-large", "syntax", "unsupported", "lossy", "unhonored", "unmet", "clash", "pin-against-flow", "unknown-engine", "form-changed", "wrapped", "too-narrow", "text-floor", "scrolls", "omitted", "overflow", "moved-label", "thinned-ticks", "low-contrast", "small-text", "series-too-close", "unknown-shape", "unknown-marker", "overlap", "small-target", "split-group", "outside-safe-area", "missing-image", "unknown-effect", "unknown-preset"];
/** A range in source text; lines and columns count from 1. */
export declare const Span: Schema.Struct<{
    readonly line: Schema.Int;
    readonly column: Schema.Int;
    readonly endLine: Schema.Int;
    readonly endColumn: Schema.Int;
}>;
export type Span = typeof Span.Type;
export declare const Severity: Schema.Literals<readonly ["error", "warning", "info"]>;
export type Severity = typeof Severity.Type;
/** The built-in codes. Types add their own, namespaced and listed in their `codes`: `sequence/inactive`. */
export type Code = (typeof CODES)[number];
/** The Schema of a code: a built-in one, or a type's own namespaced one. Closed in shape, so agents can rely on it. */
export declare const CodeSchema: Schema.Union<readonly [Schema.Literals<readonly ["duplicate-id", "dangling-ref", "wrong-value", "missing-field", "unknown-field", "cycle", "too-large", "syntax", "unsupported", "lossy", "unhonored", "unmet", "clash", "pin-against-flow", "unknown-engine", "form-changed", "wrapped", "too-narrow", "text-floor", "scrolls", "omitted", "overflow", "moved-label", "thinned-ticks", "low-contrast", "small-text", "series-too-close", "unknown-shape", "unknown-marker", "overlap", "small-target", "split-group", "outside-safe-area", "missing-image", "unknown-effect", "unknown-preset"]>, Schema.TemplateLiteral<readonly [Schema.String, "/", Schema.String]>]>;
/** A problem. `at` is a JSON Pointer into the model (an id-pointer when the part has an id); `""` is the whole. */
export declare const Problem: Schema.Struct<{
    readonly code: Schema.Union<readonly [Schema.Literals<readonly ["duplicate-id", "dangling-ref", "wrong-value", "missing-field", "unknown-field", "cycle", "too-large", "syntax", "unsupported", "lossy", "unhonored", "unmet", "clash", "pin-against-flow", "unknown-engine", "form-changed", "wrapped", "too-narrow", "text-floor", "scrolls", "omitted", "overflow", "moved-label", "thinned-ticks", "low-contrast", "small-text", "series-too-close", "unknown-shape", "unknown-marker", "overlap", "small-target", "split-group", "outside-safe-area", "missing-image", "unknown-effect", "unknown-preset"]>, Schema.TemplateLiteral<readonly [Schema.String, "/", Schema.String]>]>;
    readonly severity: Schema.Literals<readonly ["error", "warning", "info"]>;
    readonly at: Schema.String;
    readonly message: Schema.String;
    /** What would fit: a JSON Schema fragment, an engine name, a width; for `scrolls`, `{ room, needs, overflow }` px. */
    readonly expected: Schema.optionalKey<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
    readonly fix: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>>;
    /** Where in source text, when the model came from text. */
    readonly span: Schema.optionalKey<Schema.Struct<{
        readonly line: Schema.Int;
        readonly column: Schema.Int;
        readonly endLine: Schema.Int;
        readonly endColumn: Schema.Int;
    }>>;
    /** Other places involved: the other rule of a clash, the parts of a cycle. */
    readonly related: Schema.optionalKey<Schema.$Array<Schema.String>>;
}>;
export type Problem = typeof Problem.Type;
/** One row of the codes table. */
export interface CodeInfo {
    readonly code: Code;
    readonly severity: Severity;
    readonly summary: string;
    /** What the fix does, when problems with this code carry one. */
    readonly fix?: string | undefined;
}
/** One of a type's own codes, namespaced by its name (`sankey/cycle`): the type lists each in `codes`. */
export interface TypeCodeInfo extends Omit<CodeInfo, "code"> {
    readonly code: `${string}/${string}`;
}
/** Every built-in code, its severity and its fix. The docs page, the agent guide and `guide` read this. */
export declare const codes: ReadonlyArray<CodeInfo>;
/** A built-in code's severity, as `codes` lists it. */
export declare const severityOf: (code: Code) => Severity;
/**
 * Builds a problem: a built-in code at the severity `codes` gives it, a type's own namespaced code
 * (`gantt/no-tasks`) as a warning. `more` adds a fix, the expected value, a span or related places, or sets
 * another severity.
 */
export declare const make: (code: Problem["code"], at: string, message: string, more?: Omit<Partial<Problem>, "code" | "at" | "message">) => Problem;
/** A problem whose fix removes what it is at (a rule not honoured or not met); at the whole document, no fix. */
export declare const removable: (code: Problem["code"], at: string, message: string) => Problem;
/**
 * The candidate nearest `name` within `most` edits, by default its reach (a third of its length, at least one, and
 * fewer than its letters, so none for a one-letter name), for a fix that names what was meant: a far name is a guess,
 * not a fix. Ties go to the first candidate; `avoid` loses them.
 */
export declare const suggest: (name: string, candidates: Iterable<string>, options?: {
    readonly avoid?: string | undefined;
    readonly most?: number | undefined;
}) => Option.Option<string>;
export declare const isError: (problem: Problem) => boolean;
/** The problems' fixes, concatenated in order. */
export declare const fixes: (problems: Iterable<Problem>) => PatchSchema.Patch;
/** A problem on one line: its code, where it is (`/` for the whole), and its message, line breaks as `; `. */
export declare const oneLine: (problem: Problem) => string;
/**
 * Problems on one line: how many errors and warnings, and the first error, else the first warning (`oneLine`);
 * `no problems` when there are neither. Information is not counted.
 */
export declare const summary: (problems: Iterable<Problem>) => string;
declare const Invalid_base: Schema.Class<Invalid, Schema.TaggedStruct<"Invalid", {
    readonly problems: Schema.NonEmptyArray<Schema.Struct<{
        readonly code: Schema.Union<readonly [Schema.Literals<readonly ["duplicate-id", "dangling-ref", "wrong-value", "missing-field", "unknown-field", "cycle", "too-large", "syntax", "unsupported", "lossy", "unhonored", "unmet", "clash", "pin-against-flow", "unknown-engine", "form-changed", "wrapped", "too-narrow", "text-floor", "scrolls", "omitted", "overflow", "moved-label", "thinned-ticks", "low-contrast", "small-text", "series-too-close", "unknown-shape", "unknown-marker", "overlap", "small-target", "split-group", "outside-safe-area", "missing-image", "unknown-effect", "unknown-preset"]>, Schema.TemplateLiteral<readonly [Schema.String, "/", Schema.String]>]>;
        readonly severity: Schema.Literals<readonly ["error", "warning", "info"]>;
        readonly at: Schema.String;
        readonly message: Schema.String;
        /** What would fit: a JSON Schema fragment, an engine name, a width; for `scrolls`, `{ room, needs, overflow }` px. */
        readonly expected: Schema.optionalKey<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        readonly fix: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly op: Schema.Literal<"add">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"remove">;
            readonly path: Schema.String;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"replace">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>]>>>;
        /** Where in source text, when the model came from text. */
        readonly span: Schema.optionalKey<Schema.Struct<{
            readonly line: Schema.Int;
            readonly column: Schema.Int;
            readonly endLine: Schema.Int;
            readonly endColumn: Schema.Int;
        }>>;
        /** Other places involved: the other rule of a clash, the parts of a cycle. */
        readonly related: Schema.optionalKey<Schema.$Array<Schema.String>>;
    }>>;
}>, {
    readonly "~effect-diagram/doc/Invalid": unique symbol;
}>;
/** The model failed its checks. */
export declare class Invalid extends /*#__PURE__*/ Invalid_base {
}
declare const Unreadable_base: Schema.Class<Unreadable, Schema.TaggedStruct<"Unreadable", {
    readonly problems: Schema.NonEmptyArray<Schema.Struct<{
        readonly code: Schema.Union<readonly [Schema.Literals<readonly ["duplicate-id", "dangling-ref", "wrong-value", "missing-field", "unknown-field", "cycle", "too-large", "syntax", "unsupported", "lossy", "unhonored", "unmet", "clash", "pin-against-flow", "unknown-engine", "form-changed", "wrapped", "too-narrow", "text-floor", "scrolls", "omitted", "overflow", "moved-label", "thinned-ticks", "low-contrast", "small-text", "series-too-close", "unknown-shape", "unknown-marker", "overlap", "small-target", "split-group", "outside-safe-area", "missing-image", "unknown-effect", "unknown-preset"]>, Schema.TemplateLiteral<readonly [Schema.String, "/", Schema.String]>]>;
        readonly severity: Schema.Literals<readonly ["error", "warning", "info"]>;
        readonly at: Schema.String;
        readonly message: Schema.String;
        /** What would fit: a JSON Schema fragment, an engine name, a width; for `scrolls`, `{ room, needs, overflow }` px. */
        readonly expected: Schema.optionalKey<Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        readonly fix: Schema.optionalKey<Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly op: Schema.Literal<"add">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"remove">;
            readonly path: Schema.String;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"replace">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>]>>>;
        /** Where in source text, when the model came from text. */
        readonly span: Schema.optionalKey<Schema.Struct<{
            readonly line: Schema.Int;
            readonly column: Schema.Int;
            readonly endLine: Schema.Int;
            readonly endColumn: Schema.Int;
        }>>;
        /** Other places involved: the other rule of a clash, the parts of a cycle. */
        readonly related: Schema.optionalKey<Schema.$Array<Schema.String>>;
    }>>;
}>, {
    readonly "~effect-diagram/doc/Unreadable": unique symbol;
}>;
/** Text could not be read (syntax, an unknown keyword). */
export declare class Unreadable extends /*#__PURE__*/ Unreadable_base {
}
declare const TooLarge_base: Schema.Class<TooLarge, Schema.TaggedStruct<"TooLarge", {
    readonly limit: Schema.Literals<readonly ["parts", "source", "units"]>;
    readonly max: Schema.Int;
    readonly actual: Schema.Int;
}>, {
    readonly "~effect-diagram/doc/TooLarge": unique symbol;
}>;
/** Input past `Kernel.Budget`: too many parts, too much text, a layout over its effort cap. */
export declare class TooLarge extends /*#__PURE__*/ TooLarge_base {
}
declare const DiagramError_base: Schema.Class<DiagramError, Schema.TaggedStruct<"DiagramError", {
    readonly reason: Schema.Union<readonly [typeof Invalid, typeof Unreadable, typeof TooLarge]>;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/doc/DiagramError": unique symbol;
}>;
/**
 * A failure, with a tagged `reason` so `Effect.catchReason("DiagramError", "Invalid", ...)` works and no problem
 * is hidden behind another. Input mistakes are expected, so the error reporter ignores it. Nothing throws.
 */
export declare class DiagramError extends /*#__PURE__*/ DiagramError_base {
    readonly [ErrorReporter.ignore] = true;
}
export {};
