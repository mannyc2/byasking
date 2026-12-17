/**
 * Type-authoring drag helpers: building a part's value drag (`valueDrag`) and reading which end of a connector a
 * choice moved (`endMoved`, for a type's `Placeless` filter).
 */
import type * as Part from "@effect-diagram/doc/Part";
import * as Option from "effect/Option";
import type { Choice, Override } from "../catalog/catalogTypes.js";
import { valueSpec } from "../catalog/values.js";
/**
 * A type's drag that varies a part's numbers where `valuesOf` gives them, as `valueSpec`'s arguments, and the default
 * drags for any other part: a quadrant chart's points, a single-series chart's rows.
 */
export declare const valueDrag: <M>(valuesOf: (model: M, part: Part.Ref) => Option.Option<Readonly<Parameters<typeof valueSpec>>>) => Override<M>;
/**
 * The end a choice moves, as a type's `Placeless` reads it: which end (`from`, `to`) of a part in `collection` lands on
 * which part of `onto`, by id; none for any other choice (a move, a value, an end onto another collection). Parses only
 * the first two `:` delimiters so target ids containing `:` stay intact.
 */
export declare const endMoved: (part: Part.Ref, choice: Choice, collection: string, onto: string) => Option.Option<{
    readonly end: string;
    readonly id: string;
}>;
