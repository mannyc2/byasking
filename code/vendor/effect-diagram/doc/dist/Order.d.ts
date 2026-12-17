/**
 * Order keys: a list kept in order by a key on each element rather than by its place, so a reorder writes one field
 * (`/cards/@c7/order`) and two people reordering at once never move each other's elements. A key between two others
 * always exists (`keyBetween`): keys are fractions in base 62, compared as plain strings.
 *
 * @since 1.0.0
 */
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";
/** An order key: base-62 digits, not ending in `0`, compared as plain strings. */
export declare const OrderKey: Schema.brand<Schema.String, "OrderKey">;
export type OrderKey = typeof OrderKey.Type;
/** Whether a value is an order key. */
export declare const isOrderKey: (u: unknown) => u is OrderKey;
/** Order keys in their order: as plain strings compare. */
export declare const order: Order.Order<OrderKey>;
/**
 * A key that sorts after `before` and before `after`: none for either end is the list's start or end. Keys out of
 * order (`before` not below `after`) are a defect: the caller holds the list in order.
 */
export declare const keyBetween: (before: Option.Option<OrderKey>, after: Option.Option<OrderKey>) => OrderKey;
