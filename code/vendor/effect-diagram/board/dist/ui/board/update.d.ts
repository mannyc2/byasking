import type * as Look from "@effect-diagram/scene/Look";
import { Command, Component } from "effect/ui";
import { BoardViewDef, type Placed } from "./definition.js";
import { BoardViewMessage } from "./messages.js";
import type { Viewed } from "./seen.js";
/**
 * The Commands that send to a board through its adapter, the same for every call with one adapter: what a Story
 * resolves the board's input with.
 * @stability experimental
 */
export declare const commandsOf: (adapter: Viewed) => {
    SendPointer: Command.Factory<{
        readonly x: number;
        readonly y: number;
        readonly seq: number;
        readonly pointer: number;
        readonly phase: "Cancel" | "Down" | "Move" | "Up";
        readonly t?: number | undefined;
        readonly coalesced?: readonly {
            readonly x: number;
            readonly y: number;
            readonly t: number;
        }[] | undefined;
    }, Component.Noop, false, never>;
    SendKey: Command.Factory<{
        readonly key: "0" | "-" | "End" | "+" | "Space" | "Enter" | "Escape" | "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "=";
        readonly shift: boolean;
    }, Component.Noop, false, never>;
    SendWheel: Command.Factory<{
        readonly x: number;
        readonly y: number;
        readonly deltaX: number;
        readonly deltaY: number;
        readonly ctrl: boolean;
        readonly meta: boolean;
    }, Component.Noop, false, never>;
    SendPinch: Command.Factory<{
        readonly x: number;
        readonly y: number;
        readonly scale: number;
    }, Component.Noop, false, never>;
    ResizeBoard: Command.Factory<{
        readonly width: number;
        readonly sizes: {
            readonly [x: string]: {
                readonly width?: number;
                readonly height?: number;
            };
        };
    }, Component.Noop, false, never>;
};
/**
 * Whether any plugin takes `(key, scheme)`, caching the matched effect for `update.ts` and `RunChord` so `plugin.chord`
 * is evaluated once per handled keypress.
 * @stability experimental
 */
export declare const matchChord: (plugins: ReadonlyArray<Placed>, key: string, scheme: Look.Scheme | undefined, fromView?: boolean) => boolean;
/**
 * The Command that runs a chord through the first of the page's plugins that takes it, the same for every call with one
 * array of plugins: what a Story resolves a chord with.
 * @stability experimental
 */
export declare const chordOf: (plugins: ReadonlyArray<Placed>) => Command.Factory<{
    readonly key: string;
    readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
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
} | Component.Noop, false, never>;
type Props = (typeof BoardViewDef)["props"]["Type"];
type Model = (typeof BoardViewDef)["model"]["Type"];
type Reads = NonNullable<(typeof BoardViewDef)["reads"]>;
/** `$` in the update, named so a declaration can name it: the view has no queries (`{}`) and reads the board. */
type Update = Component.Update<Model, BoardViewMessage, never, Props, {}, BoardViewMessage, Reads>;
/** What a message makes of the Model: the Model, or a step that runs a Command. */
type Next = Model | Component.Step<Model, BoardViewMessage, never>;
/**
 * What each message does to the Model, and the Commands it runs.
 * @stability experimental
 */
export declare const update: ($: Update, message: BoardViewMessage) => Next;
export {};
