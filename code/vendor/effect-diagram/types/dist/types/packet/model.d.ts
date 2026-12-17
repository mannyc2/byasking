/**
 * Packet, part 1 of 4: the model Schema. A header's fields in order from bit 0, each a label and a width in bits, so
 * a field's place is wherever the fields before it end and no field can leave a gap or overlap another. Fields are
 * drawn in rows of `bitsPerRow` bits; one wider than the rest of its row goes on into the next, as RFCs draw them.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/packet/model.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** The most rows a packet takes: a drawing longer than that can't be shown. */
export declare const MAX_ROWS = 10000;
export declare const Field: Schema.Struct<{
    id: Schema.String;
    label: Schema.String;
    bits: Schema.Int;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    fields: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.String;
        bits: Schema.Int;
    }>>;
    bitsPerRow: Schema.optionalKey<Schema.Int>;
    bitWidth: Schema.optionalKey<Schema.Finite>;
    showBits: Schema.optionalKey<Schema.Boolean>;
    bitOrder: Schema.optionalKey<Schema.Literals<readonly ["ascending", "descending"]>>;
}>;
export interface Packet extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Packet, unknown>;
export {};
