/**
 * The board's view's definition (`BoardView.make`), which its update, view and subscriptions are typed against: its
 * props, Model and messages, and what a plugin is. The board's view adapter rides in the props through
 * `Schema.declare`, never serialized, as do the page's plugins, each placed over that adapter by `make`.
 */
import type * as Look from "@effect-diagram/scene/Look";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import type * as Board from "../../Board.js";
import { Seen } from "./seen.js";
/**
 * A piece of a board's view: what it draws over the board (`overlay`, in the drawing's box) and beside it (`toolbar`),
 * from the board's view adapter alone, and what Control or Command with a key does on the board (`chord`): the words the
 * live region says once it is done, or none where the plugin leaves that key. Generic in `M` with generic makers
 * (`plugins.minimap<M>()`): the adapter's state is invariant, so a `BoardPlugin<unknown>` fits no board.
 * @stability experimental
 */
export interface BoardPlugin<M> {
    readonly id: string;
    readonly overlay?: (<Msg>(h: Html.H<Msg>, adapter: Board.ViewAdapter<M>) => View.Content<Msg>) | undefined;
    readonly toolbar?: (<Msg>(h: Html.H<Msg>, adapter: Board.ViewAdapter<M>) => View.Content<Msg>) | undefined;
    readonly chord?: ((key: string, adapter: Board.ViewAdapter<M>, scheme: Look.Scheme | undefined) => Effect.Effect<string> | undefined) | undefined;
}
/**
 * A plugin placed over its board's adapter by `make`: the same members, the adapter given, so the view, which knows
 * no model, calls them.
 * @stability experimental
 */
export interface Placed {
    readonly id: string;
    readonly overlay?: (<Msg>(h: Html.H<Msg>) => View.Content<Msg>) | undefined;
    readonly toolbar?: (<Msg>(h: Html.H<Msg>) => View.Content<Msg>) | undefined;
    readonly chord?: ((key: string, scheme: Look.Scheme | undefined) => Effect.Effect<string> | undefined) | undefined;
}
/**
 * A plugin placed over `adapter`.
 * @stability experimental
 */
export declare const placedOf: <M>(plugin: BoardPlugin<M>, adapter: Board.ViewAdapter<M>) => Placed;
/**
 * The page's plugins placed over `adapter` (`placedOf`), the same array for the same adapter and plugins, each told by
 * its id and members (L6): so `plugins.zoomHud()` made again is the same, and a view that calls `BoardView.make` on
 * every render keeps its chord Command (`update.ts`'s `chordOf`). A plugin made with arguments (`build`, `cards`,
 * `copy`) is the same only when the page keeps it.
 * @stability experimental
 */
export declare const placedAll: <M>(adapter: Board.ViewAdapter<M>, plugins: ReadonlyArray<BoardPlugin<M>>) => readonly Placed[];
/**
 * The board's view's props: the board's adapter, the scheme and label it is drawn with, and the page's plugins.
 * @stability experimental
 */
export declare const BoardViewProps: Schema.Struct<{
    readonly adapter: Schema.declare<import( "./seen.js").Viewed, import( "./seen.js").Viewed>;
    readonly scheme: Schema.optional<Schema.Literals<readonly ["light", "dark", "attribute", "auto"]>>;
    readonly label: Schema.optional<Schema.String>;
    readonly plugins: Schema.declare<readonly Placed[], unknown>;
}>;
/**
 * The board's view's Model: the pointer's samples counted, so the board reads them in order whatever adapter it was
 * given, and the live region's words: the board's, as it says them (`Heard`), and the view's own (focus from the
 * keyboard, a plugin's chord). The board's words are the board's to say since M2, so the view keeps nothing of the
 * board's last change to read the next one against.
 * @stability unstable
 */
export declare const BoardViewModel: Schema.Struct<{
    readonly seq: Schema.Finite;
    readonly said: Schema.String;
}>;
/**
 * The board's view's definition, which `make` writes once `component.ts` finishes it. It reads the board through
 * `Seen` and hears what the board says through `Heard`, each picked by the adapter in its props: each new
 * announcement comes to the update as the words its live region says (`Said`).
 * @stability experimental
 */
export declare const BoardViewDef: import("effect/ui/Component").Definition<"BoardView", {
    readonly plugins: readonly Placed[];
    readonly adapter: import( "./seen.js").Viewed;
    readonly label?: string | undefined;
    readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
}, {
    readonly seq: number;
    readonly said: string;
}, {
    readonly _tag: "FocusedBoard";
} | {
    readonly _tag: "Said";
    readonly words: string;
} | {
    readonly _tag: "PressedPointer";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined;
} | {
    readonly _tag: "MovedPointer";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined;
    readonly coalesced?: readonly {
        readonly x: number;
        readonly y: number;
        readonly t: number;
    }[] | undefined;
} | {
    readonly _tag: "ReleasedPointer";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined;
} | {
    readonly _tag: "CancelledPointer";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined;
} | {
    readonly _tag: "PressedKey";
    readonly key: "0" | "-" | "End" | "+" | "Space" | "Enter" | "Escape" | "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "=";
    readonly shift: boolean;
} | {
    readonly _tag: "PressedChord";
    readonly key: string;
} | {
    readonly _tag: "Wheeled";
    readonly x: number;
    readonly y: number;
    readonly deltaX: number;
    readonly deltaY: number;
    readonly ctrl: boolean;
    readonly meta: boolean;
} | {
    readonly _tag: "Pinched";
    readonly x: number;
    readonly y: number;
    readonly scale: number;
} | {
    readonly _tag: "MeasuredBoard";
    readonly width: number;
    readonly sizes: {
        readonly [x: string]: {
            readonly width?: number;
            readonly height?: number;
        };
    };
}, never, Html.Elements, {}, never, never, {
    readonly board: {
        provider: import("effect/ui/UiAtom").Family<"effect-diagram/BoardView/board", import( "./seen.js").Viewed, Seen>;
        select: (_model: {
            readonly seq: number;
            readonly said: string;
        }, props: {
            readonly plugins: readonly Placed[];
            readonly adapter: import( "./seen.js").Viewed;
            readonly label?: string | undefined;
            readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
        }) => import( "./seen.js").Viewed;
    };
    readonly heard: {
        provider: import("effect/ui/UiAtom").Family<"effect-diagram/BoardView/heard", import( "./seen.js").Viewed, {
            readonly message: string;
            readonly level: "polite" | "assertive";
            readonly key: string;
            readonly at: number;
        } | undefined>;
        select: (_model: {
            readonly seq: number;
            readonly said: string;
        }, props: {
            readonly plugins: readonly Placed[];
            readonly adapter: import( "./seen.js").Viewed;
            readonly label?: string | undefined;
            readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
        }) => import( "./seen.js").Viewed;
        onChange: (said: {
            readonly message: string;
            readonly level: "polite" | "assertive";
            readonly key: string;
            readonly at: number;
        } | undefined) => {
            readonly _tag: "Said";
            readonly words: string;
        } | undefined;
    };
}, never, never, never, {}>;
