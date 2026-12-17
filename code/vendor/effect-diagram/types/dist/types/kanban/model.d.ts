/**
 * Kanban, the model Schema: columns in order, and cards in order, each in its column, with its ticket, who it is
 * assigned to and its priority.
 *
 * Collections are flat: `columns` (groups) and `cards` (items, in order). A card with no `id` is keyed by its place.
 * A card's place in its column is its `order` key where it has one (fractional, so a move rewrites one field and two
 * people moving cards at once never move each other's), else its place in the list.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Column: Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
}>;
export declare const Card: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    name: Schema.String;
    column: Schema.String;
    /** A ticket's name, such as MC-2037: a link where the board has a `ticketBaseUrl`. */
    ticket: Schema.optionalKey<Schema.String>;
    assigned: Schema.optionalKey<Schema.String>;
    /** How urgent: Very High, High, Medium, Low or Very Low. */
    priority: Schema.optionalKey<Schema.Literals<readonly ["Very High", "High", "Medium", "Low", "Very Low"]>>;
    /**
     * Where the card sits in its column, as a fractional key (`Order.OrderKey`): keyed cards come first, by key, then
     * the rest in the list's order. A move writes this one field (`move`), never the list.
     */
    order: Schema.optionalKey<Schema.brand<Schema.String, "OrderKey">>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** Where a ticket goes, with `#TICKET#` where its name belongs. */
    ticketBaseUrl: Schema.optionalKey<Schema.String>;
    columns: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        name: Schema.String;
    }>>;
    cards: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        name: Schema.String;
        column: Schema.String;
        /** A ticket's name, such as MC-2037: a link where the board has a `ticketBaseUrl`. */
        ticket: Schema.optionalKey<Schema.String>;
        assigned: Schema.optionalKey<Schema.String>;
        /** How urgent: Very High, High, Medium, Low or Very Low. */
        priority: Schema.optionalKey<Schema.Literals<readonly ["Very High", "High", "Medium", "Low", "Very Low"]>>;
        /**
         * Where the card sits in its column, as a fractional key (`Order.OrderKey`): keyed cards come first, by key, then
         * the rest in the list's order. A move writes this one field (`move`), never the list.
         */
        order: Schema.optionalKey<Schema.brand<Schema.String, "OrderKey">>;
    }>>;
}>;
export interface Kanban extends M.Of<typeof _Model> {
}
export type Card = typeof Card.Type;
export type Column = typeof Column.Type;
export declare const Model: Schema.Codec<Kanban, unknown>;
export {};
