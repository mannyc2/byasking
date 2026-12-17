/**
 * What an actor knows of where it acts, as `Page` shares it with its implementation: the parts of a page (each a box,
 * maybe an outline and the words inside it) and the surfaces that can be stood on, read once and handed to every seam
 * a plan calls. A host reads its page into a `Snapshot`; `Page` re-exports these.
 */
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as Stream from "effect/Stream";
/** A part of the page, in its own words: `copy`, `tab:Schedule`, `42`, or a board's `flow#nodes/review`. */
export declare const Part: Schema.String;
export type Part = typeof Part.Type;
/** A point in the page's space (document px for a web page). */
export declare const Point: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>;
export type Point = typeof Point.Type;
/** A box in the page's space. */
export declare const Box: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
export type Box = typeof Box.Type;
/** A word of a part's text and its box: what a line of code is walked along by. */
export declare const Word: Schema.Struct<{
    readonly text: Schema.String;
    readonly box: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
}>;
export type Word = typeof Word.Type;
/** One part as read: its box, the words inside it, and its outline when it is not its box (a drawn line). */
export declare const Shape: Schema.Struct<{
    readonly box: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly words: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly text: Schema.String;
        readonly box: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
    }>>>;
    /** An outline's points, flat (`x, y, x, y…`), when the part is a line or a shape other than its box. */
    readonly outline: Schema.optionalKey<Schema.$Array<Schema.Finite>>;
    /** Whether the outline is closed. */
    readonly closed: Schema.optionalKey<Schema.Boolean>;
    /** How the part names itself to a reader: its label or its text. */
    readonly label: Schema.optionalKey<Schema.String>;
}>;
export type Shape = typeof Shape.Type;
/** What can be stood on: a part's top edge, or a line of its text, from its left end to its right. */
export declare const Surface: Schema.Struct<{
    readonly part: Schema.String;
    readonly from: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
    }>;
    readonly to: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
    }>;
}>;
export type Surface = typeof Surface.Type;
/** A page as read at one moment: its parts by id, what can be stood on, and the view the reader had then. */
export declare const Snapshot: Schema.Struct<{
    readonly parts: Schema.HashMap<Schema.String, Schema.Struct<{
        readonly box: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly words: Schema.optionalKey<Schema.$Array<Schema.Struct<{
            readonly text: Schema.String;
            readonly box: Schema.Struct<{
                readonly x: Schema.Finite;
                readonly y: Schema.Finite;
                readonly width: Schema.Finite;
                readonly height: Schema.Finite;
            }>;
        }>>>;
        /** An outline's points, flat (`x, y, x, y…`), when the part is a line or a shape other than its box. */
        readonly outline: Schema.optionalKey<Schema.$Array<Schema.Finite>>;
        /** Whether the outline is closed. */
        readonly closed: Schema.optionalKey<Schema.Boolean>;
        /** How the part names itself to a reader: its label or its text. */
        readonly label: Schema.optionalKey<Schema.String>;
    }>>;
    readonly surfaces: Schema.$Array<Schema.Struct<{
        readonly part: Schema.String;
        readonly from: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>;
        readonly to: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>;
    }>>;
    /** The part of the page on screen when it was read (a web page's viewport, in document px). */
    readonly view: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
}>;
export type Snapshot = typeof Snapshot.Type;
declare const PageError_base: Schema.Class<PageError, Schema.TaggedStruct<"PageError", {
    readonly reason: Schema.String;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/motion/PageError": unique symbol;
}>;
/** A host could not read its page. */
export declare class PageError extends /*#__PURE__*/ PageError_base {
}
declare const Page_base: Context.ServiceClass<Page, "effect-diagram/Page/Page", {
    readonly now: Effect.Effect<Snapshot>;
    readonly changes: Stream.Stream<Snapshot, PageError>;
}>;
/**
 * What an actor knows of where it acts: the latest reading of the page, and a new one on each load, resize, end of a
 * scroll or change, never per frame. A host provides it; a plan reads it once.
 */
export declare class Page extends /*#__PURE__*/ Page_base {
}
export {};
