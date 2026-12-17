/**
 * Cynefin, part 1 of 4: the model Schema. The domains named (`domains`, of the five: complex, complicated, clear and
 * chaotic round the edge, confusion at the middle; all five are drawn, named or not), the things that belong in
 * each (`items`, in order, each in its domain), and the moves from one domain to another (`moves`).
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/cynefin/model.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** One of the five domains. */
export declare const Name: Schema.Literals<readonly ["complex", "complicated", "clear", "chaotic", "confusion"]>;
export declare const Domain: Schema.Struct<{
    id: Schema.String;
    name: Schema.Literals<readonly ["complex", "complicated", "clear", "chaotic", "confusion"]>;
}>;
export declare const Item: Schema.Struct<{
    id: Schema.String;
    domain: Schema.String;
    text: Schema.String;
}>;
export declare const Move: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    id: Schema.String;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    domains: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        name: Schema.Literals<readonly ["complex", "complicated", "clear", "chaotic", "confusion"]>;
    }>>;
    items: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        domain: Schema.String;
        text: Schema.String;
    }>>;
    moves: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
        id: Schema.String;
    }>>;
    seed: Schema.optionalKey<Schema.Int>;
    showDescriptions: Schema.optionalKey<Schema.Boolean>;
}>;
export interface Cynefin extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Cynefin, unknown>;
export {};
