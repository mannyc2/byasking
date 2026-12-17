import type * as Layout from "./internal/layout/layoutTypes.js";
/** Where an item sits on one axis: on a line (centred, or beside it) or between two lines. */
export type Span = {
    readonly on: string;
    readonly side?: "center" | "before" | "after" | undefined;
    readonly gap?: number | undefined;
} | {
    readonly from: string;
    readonly to: string;
    readonly align?: "start" | "center" | "end" | "stretch" | undefined;
};
export interface Item {
    readonly id: string;
    readonly x: Span;
    readonly y: Span;
    readonly width: number;
    readonly height: number;
}
export interface Tracks {
    readonly x: ReadonlyArray<string>;
    readonly y: ReadonlyArray<string>;
    readonly gap: {
        readonly x: number;
        readonly y: number;
    };
}
/** How `solve` reads rules written against the model. */
export interface Options {
    /** A rule's targets (part ids or a selector) as line and item names; default, the ids as given. */
    readonly names?: ((targets: Layout.Targets) => ReadonlyArray<string>) | undefined;
    /** Px per em, for `Nudge` offsets; default 16. */
    readonly em?: number | undefined;
    /** Which track axis counts as `flow` for `Order.axis`; default `"x"`. */
    readonly flow?: "x" | "y" | undefined;
}
/** Line positions and item boxes, plus the rules it could not honour or meet, each with its index in `rules`. */
export interface Solved {
    readonly lines: {
        readonly x: ReadonlyMap<string, number>;
        readonly y: ReadonlyMap<string, number>;
    };
    readonly boxes: ReadonlyMap<string, {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    }>;
    readonly width: number;
    readonly height: number;
    readonly unhonored: ReadonlyArray<{
        readonly rule: Layout.Rule;
        readonly index: number;
    }>;
    readonly unmet: ReadonlyArray<{
        readonly rule: Layout.Rule;
        readonly index: number;
    }>;
}
/** Solves tracks with 2-pass `Order` before `Gap`. Plain; linear in items and lines plus crossed spans. */
export declare const solve: (tracks: Tracks, items: ReadonlyArray<Item>, rules?: ReadonlyArray<Layout.Rule>, options?: Options) => Solved;
