/**
 * A board as a film's host (DESIGN-3 §15): its parts as the page, its view as the screen, and its pointer as the
 * input. The page is the board's scene as a reader would point at it, read again whenever the board's model or scene
 * changes (never on a drag's frames, which are the board's own); the screen is the picture a film shows over the
 * board's view; and a contact reaches the board as a pointer would: a grip is `Down`, the held point each frame a
 * `Move`, a drop `Up`, a press `Down` then `Up`, a hover a `Move`. A drop that names a part to land in is checked
 * against the board's model once the board has handled it: a part its model puts elsewhere fails the drop (§11).
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as Host from "@effect-diagram/motion/Host";
import * as Page from "@effect-diagram/motion/Page";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { Board, PageOptions } from "./boardTypes.js";
/** A board's part as the page names it: `name#key` under a name, else its key. */
export declare const pageKey: (options: PageOptions | undefined, key: string) => string;
/** A page's part as the board keys it: none for a part of another board, under a name. */
export declare const boardKey: (options: PageOptions | undefined, part: string) => Option.Option<string>;
/** A board's scene read as a page: each part's box and label, each box's top a surface, the whole scene in view. */
export declare const snapshotOf: (scene: Scene.Scene, options?: PageOptions) => Page.Snapshot;
/** A board's parts as a page, read again whenever its model or scene changes. */
export declare const page: <M>(board: Board<M>, options?: PageOptions) => Layer.Layer<Page.Page>;
/**
 * Where a model puts a part, against the part a drop named: inside it or not, and where it is.
 * @stability unstable
 */
export interface Landed {
    /** Whether the model puts the part in the one the drop named. */
    readonly inside: boolean;
    /** The part the model puts it in, by key, or `no part`. */
    readonly where: string;
}
/**
 * Where a model puts a part, against the part its drop named: the part its parent field names (a reference marked
 * `parent`, which a drop into a part writes). None where the part's collection has no such field into the named
 * part's collection, or the model has no such part: the model doesn't say.
 */
export declare const landedIn: (diagram: Diagram.Any, model: unknown, drop: {
    readonly part: string;
    readonly into: string;
}) => Option.Option<Landed>;
/** Where a board's model puts a part now, against the part a drop named (`landedIn`). */
export declare const landed: <M>(board: Board<M>, drop: {
    readonly part: string;
    readonly into: string;
}) => Effect.Effect<Option.Option<Landed>>;
/**
 * A board's pointer as a film's input: a grip presses it, the held point moves it, a drop lets it go and is checked
 * against the board's model once the board has handled it, a press presses and lets go, a hover moves it. A contact
 * with no point touches the middle of the part it names. A board takes no typing and doesn't scroll.
 */
export declare const input: <M>(board: Board<M>, options?: PageOptions) => Layer.Layer<Host.Input>;
/** A board's view as a film's screen: each frame's picture shown over the board, in the board's space. */
export declare const screen: <M>(board: Board<M>) => Layer.Layer<Host.Screen>;
/** A board as a film's host: its parts as the page, its view as the screen, its pointer as the input. */
export declare const host: <M>(board: Board<M>, options?: PageOptions) => Layer.Layer<Page.Page | Host.Screen | Host.Input>;
