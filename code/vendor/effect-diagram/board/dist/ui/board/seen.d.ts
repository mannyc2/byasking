/**
 * How the board reaches its view and its plugins: one `UiAtom.family` over the board's view adapter (spec 04 §3.3, in
 * place of v1's change counter in the Model). A reader picks its member by the adapter in its props; the member's
 * value is what the view draws from (the state, the scene on screen and a film's picture over it), read again at every
 * change of the board (`ViewAdapter.changes`: the state's, each frame and each picture). Nothing of it is serialized:
 * a server render reads the board it is given, and hydration ships only the Models.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiAtom } from "effect/ui";
import type * as Board from "../../Board.js";
/**
 * What the view reads of a board's adapter (`Board.ViewAdapter`), whatever the board's model: the members that name no
 * model, and the state as it stands (its `SubscriptionRef`'s value).
 */
export interface Viewed extends Omit<Board.ViewAdapter<unknown>, "state" | "snapshot"> {
    readonly state: {
        readonly value: Board.State<unknown>;
    };
}
/** A view adapter, as the view's props declare it: any value with the adapter's state and dispatch. */
export declare const isViewed: (u: unknown) => u is Viewed;
/** The props field of a board's view adapter, never serialized. */
export declare const ViewedSchema: Schema.declare<Viewed, Viewed>;
/** What a reader sees of the board at a change: the state, the scene on screen and a film's picture over it. */
export interface Seen {
    readonly state: Board.State<unknown>;
    readonly onScreen: Scene.Scene;
    readonly shown: Option.Option<Scene.Scene>;
}
/**
 * The board as its view and plugins read it: `reads: { board: { provider: Seen, select: (_, props) => props.adapter } }`.
 * Its readers take an `AtomRegistry` from their services (`provided`).
 * @stability experimental
 */
export declare const Seen: UiAtom.Family<"effect-diagram/BoardView/board", Viewed, Seen>;
