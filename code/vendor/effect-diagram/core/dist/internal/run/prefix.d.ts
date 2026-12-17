import * as Result from "effect/Result";
/**
 * A reader: fed each chunk, it answers the value the text so far reads as when that changed (nothing before the first
 * `{`), with an `omitted` warning while any of the text lies outside it, and once the text does not read, a `syntax`
 * error with the last value that did, after which it answers nothing.
 */
export declare const reader: (parse: (json: string) => Result.Result<unknown, unknown>) => (chunk: string) => {
    value: unknown;
    problems: readonly {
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
        readonly expected?: import("effect/Schema").Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
}[];
