/**
 * Info, part 1 of 4: the model Schema. Mermaid's way of asking which version drew a page: a title, a description, and
 * whether the text asked for the version with `showInfo`.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/info/model.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    showInfo: Schema.optionalKey<Schema.Boolean>;
}>;
export interface Info extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Info, unknown>;
export {};
