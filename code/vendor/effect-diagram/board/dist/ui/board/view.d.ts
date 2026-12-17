import type { Html } from "effect/ui/html";
import { type Placed } from "./definition.js";
import type { Seen, Viewed } from "./seen.js";
/**
 * The board: its drawing, the live region and the description, on a box that takes the keys and the gestures; the
 * plugins' toolbar beside it.
 * @stability experimental
 */
export declare const view: (h: import("effect/ui/Component").ViewHelper<{
    readonly plugins: readonly Placed[];
    readonly adapter: Viewed;
    readonly label?: string | undefined;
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
}, Html.Elements, {}, never, {
    readonly board: {
        provider: import("effect/ui/UiAtom").Family<"effect-diagram/BoardView/board", Viewed, Seen>;
        select: (_model: {
            readonly seq: number;
            readonly said: string;
        }, props: {
            readonly plugins: readonly Placed[];
            readonly adapter: Viewed;
            readonly label?: string | undefined;
            readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
        }) => Viewed;
    };
    readonly heard: {
        provider: import("effect/ui/UiAtom").Family<"effect-diagram/BoardView/heard", Viewed, {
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
            readonly adapter: Viewed;
            readonly label?: string | undefined;
            readonly scheme?: "auto" | "dark" | "light" | "attribute" | undefined;
        }) => Viewed;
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
}, {}>, model: {
    readonly seq: number;
    readonly said: string;
}) => Html.Element<{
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
}, never, Html.Events, HTMLDivElement, "div">;
