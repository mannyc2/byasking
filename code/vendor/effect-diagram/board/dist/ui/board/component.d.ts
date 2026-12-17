import { Component } from "effect/ui";
/**
 * The board's view, which `BoardView.make` writes: it starts saying nothing, and says what the board says from then on.
 * Its end cancels each press it left on the board.
 * @stability experimental
 */
export declare const BoardView: Component.Component<"BoardView", {
    readonly plugins: readonly import( "./definition.js").Placed[];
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
}, never, never, import("effect/ui/html/Html").Elements, {}, never>;
