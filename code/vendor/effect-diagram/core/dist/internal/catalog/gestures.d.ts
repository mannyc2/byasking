import * as Drag from "@effect-diagram/drag/Drag";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Choice } from "./catalogTypes.js";
import { type Context } from "./context.js";
type Spec<M> = Drag.Spec<M, Choice>;
/**
 * Into: a parent reference takes each part of its collections (never the part itself or what it holds), or none, each
 * a drop zone (`intoOne`). In a collection that keeps runs (a sequence's steps, each block's right after it), a move
 * into one of its own parts, or out, carries the part and its run to where the parent holds them (`putIn`).
 */
export declare const intoSpecs: <M>(cx: Context) => Array<Spec<M>>;
/**
 * Order: an ordered collection puts the part before each sibling, or after the last, with the parts after it that it
 * holds (a sequence's block moves with its steps, which must follow it): before a sibling is where the sibling
 * stands, after the last is past the parts that one holds. A slot is guessed across from the sibling it goes by,
 * but a line's across from itself: its ends keep it there (a sequence's message, between its lifelines; D7).
 */
export declare const orderSpecs: <M>(cx: Context) => Array<Spec<M>>;
/**
 * End: the grabbed end of a line goes to each other part its reference may name, but where the line would only
 * repeat one already drawn (the same ends, words and look), and, where an engine the move's drawing may be laid out
 * by lays groups out level by level (`drawnBy`, by name among `engines`), where the line would join a part to a group
 * around it, which that layout draws not at all. A repeat is legal, as Mermaid's `A --> B` twice is, and drawn bowed
 * apart; a drag that makes one adds nothing a reader sees but a second copy.
 */
export declare const endSpecs: <M>(cx: Context, engines: ReadonlyArray<Layout.Engine>, drawnBy: ReadonlyArray<string>) => Array<Spec<M>>;
export {};
