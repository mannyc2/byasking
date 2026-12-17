/**
 * Sequence, the plan: what the layout gives the paint (columns, messages, notes, frames, bars and boxes, in scene
 * px), the sizes and type scale both use, and how steps are keyed and walked. Plain; type-only model imports.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { Measured } from "@effect-diagram/core/kit/Order";
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Track from "@effect-diagram/layout/Track";
import type * as Look from "@effect-diagram/scene/Look";
import type * as Text from "@effect-diagram/text/Text";
import type { Sequence, Step } from "./model.js";
export type Kinded<T extends string> = Extract<Step, {
    readonly type: T;
}>;
export type Participant = Sequence["participants"][number];
export type Message = Kinded<"message">;
export type Note = Kinded<"note">;
export type Block = Kinded<"loop" | "alt" | "opt" | "par" | "critical" | "break" | "rect">;
export type Branch = Kinded<"else" | "and" | "option">;
export type Kind = NonNullable<Participant["kind"]>;
export type Mode = "wide" | "narrow";
export type Ref = {
    readonly item: string;
    readonly dy: number;
};
export type At = {
    x: number;
    y: number;
    w: number;
    h: number;
};
export type BoxAt = (id: string) => Track.Solved["boxes"] extends ReadonlyMap<string, infer B> ? B | undefined : never;
export { BLOCKS, STEPS } from "./kinds.js";
/** Whether a step is a block: narrowing on `type` cannot tell, as a branch's and an activation's are unions too. */
export declare const isBlock: (s: Step) => s is Block;
/** Walks steps with an open block stack, popping blocks whose id differs from `s.in` and closing the rest at end. */
export declare const walkSteps: <F extends {
    readonly step: Block;
}>(steps: ReadonlyArray<Step>, keys: ReadonlyArray<string>, open: Array<F>, close: (f: F) => void, visit: (s: Step, i: number, key: string) => void) => void;
export declare const HEAD_PAD = 16;
export declare const HEAD_BLOCK = 10;
export declare const AFTER_HEADS = 22;
export declare const LABEL_GAP = 7;
export declare const ROW_GAP = 20;
export declare const NO_LABEL = 8;
export declare const START = 16;
export declare const END = 28;
export declare const BAR_STEP = 4;
export declare const BAR_MIN = 14;
export declare const NOTE_INLINE = 12;
export declare const NOTE_GAP = 12;
export declare const NOTE_OVER = 16;
export declare const FRAME_PAD = 24;
export declare const FRAME_NEST = 10;
export declare const FRAME_TOP = 6;
export declare const CLOSE_H = 14;
export declare const OPEN = 18;
export declare const BOX_PAD = 12;
export declare const INSET = 22;
export declare const CROSS_DROP = 12;
export declare const GLYPH = 34;
export declare const GLYPH_GAP = 4;
export declare const STACK = 5;
export declare const CAP = 7;
export declare const SELF_W = 32;
export declare const SELF_H = 20;
export declare const BAR = 10;
export declare const NOTE_PAD = 8;
export declare const TAG_H = 20;
export declare const TAG_PAD = 7;
export declare const BADGE_H = 20;
export declare const CENTRAL_R = 4;
/** The type scale as sequence uses it (r11): heads 600, requests 500, replies 400, tags and numbers 12 px. */
export declare const fontsOf: (m: Look.Metrics) => {
    head: Text.Font;
    request: Text.Font;
    reply: Text.Font;
    note: Text.Font;
    tag: Text.Font;
    frame: Text.Font;
    number: Text.Font;
    title: Text.Font;
    caption: Text.Font;
};
export type Fonts = ReturnType<typeof fontsOf>;
/** A column: its head (`w` and `h` its words' and figure's size, or a Size rule's; `left` its left edge), lifeline. */
export type Col = {
    id: string;
    key: string;
    element: Participant;
    kind: Kind;
    label: Measured;
    box: string | undefined;
    w: number;
} & {
    h: number;
    x: number;
    left: number;
    top: number;
    lifeStart: number;
    lifeEnd: number;
} & {
    created: string | undefined;
    destroyed: string | undefined;
};
/**
 * A message: `numberedBy` is the autonumber step its digits come from (none under `options.numbered`); `crosses`,
 * that its words cross a lifeline or a bar, drawn in pieces around them.
 */
export type MessagePlan = {
    key: string;
    step: Message;
    a: Col;
    b: Col;
    label: Measured | undefined;
    number: string | undefined;
} & {
    numberedBy: string | undefined;
    fromDepth: number;
    toDepth: number;
    lineDy: number;
    y: number;
} & {
    labelX: number;
    labelY: number;
    crosses: boolean;
};
export type NotePlan = {
    key: string;
    step: Note;
    at: Col;
    and: Col | undefined;
    label: Measured;
    w: number;
    h: number;
} & {
    x: number;
    y: number;
    width: number;
};
export type Divider = {
    key: string;
    tag: Measured;
    label: Measured | undefined;
    y: number;
};
/** A block: `within` holds the messages inside and `inner` the blocks directly inside; it reaches over both. */
export type FramePlan = {
    key: string;
    step: Block;
    depth: number;
    tag: Measured | undefined;
    label: Measured | undefined;
} & {
    dividers: Array<Divider>;
    within: Array<MessagePlan>;
    inner: Array<FramePlan>;
    min: Col | undefined;
} & {
    max: Col | undefined;
    pad: number;
    need: number;
} & At;
/** A bar, with the step that opened it (an activate step, or a message with `+`) and the one that ended it. */
export type Bar = {
    col: Col;
    level: number;
    by: string;
    start: Ref;
    end: Ref | undefined;
    endedBy: string | undefined;
} & {
    x: number;
    y0: number;
    y1: number;
};
export type BoxPlan = {
    key: string;
    id: string;
    label: Measured | undefined;
    color: string | undefined;
    first: Col;
    last: Col;
} & At;
/**
 * The layout's working state, shared by the steps that build it. `start` and `end` are the room before a message's
 * words and after them (a head's length), closer on the tight rung; `wraps`, narrow's second pass: words wrapped
 * to the room from where they start.
 */
export type Lay = {
    model: Sequence;
    context: Diagram.DrawEnv;
    mode: Mode;
    narrow: boolean;
    room: number;
    margin: number;
} & {
    fonts: Fonts;
    em: number;
    wrapEm: number;
    full: number;
    start: number;
    end: number;
    gapX: number;
} & {
    keys: ReadonlyArray<string>;
    wraps: ReadonlyMap<string, number>;
    problems: Array<Problem.Problem>;
} & {
    measure: (text: string, font: Text.Font, maxWidth?: number) => Measured;
    cols: Array<Col>;
} & {
    items: Array<Track.Item>;
    rows: Array<string>;
    boxes: Array<BoxPlan>;
    messages: Array<MessagePlan>;
} & {
    notes: Array<NotePlan>;
    frames: Array<FramePlan>;
    bars: Array<Bar>;
    crosses: Array<Ref & {
        col: Col;
    }>;
} & {
    open: Array<FramePlan>;
    colOf: Map<string, Col>;
    createdBy: Map<string, string>;
} & {
    headSpan: Map<string, Track.Span>;
    active: Map<string, Array<Bar>>;
    nums: ReturnType<typeof numbering>;
} & {
    title: Measured | undefined;
    last: Ref | undefined;
    prev: Ref;
};
/** Everything the paint needs, in scene px. */
export type Plan = Pick<Lay, "mode" | "margin" | "fonts" | "cols" | "messages" | "notes" | "frames" | "bars" | "boxes" | "problems"> & {
    feet: boolean;
    footTop: number;
    width: number;
    height: number;
} & {
    title: {
        label: Measured;
        x: number;
        y: number;
    } | undefined;
};
/**
 * Each message's number (by index) and the autonumber step it comes from. An autonumber step is drawn as the digits
 * it numbers; one that numbers nothing (or turns numbering off) is reported, since it has no mark of its own.
 */
export declare const numbering: (model: Sequence, keys: ReadonlyArray<string>) => {
    of: Map<number, {
        readonly number: string;
        readonly by: string | undefined;
    }>;
    problems: {
        readonly at: string;
        readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
        readonly message: string;
        readonly severity: "error" | "warning" | "info";
        readonly span?: {
            readonly line: number;
            readonly column: number;
            readonly endLine: number;
            readonly endColumn: number;
        };
        readonly expected?: import("effect/Schema").Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
};
/** Who each step names. */
export declare const usedOf: (model: Sequence) => ReadonlySet<string>;
export declare const item: (id: string, x: Track.Span, y: Track.Span, width: number, height: number) => Track.Item;
export declare const first: (L: Lay) => string;
export declare const yOnly: (L: Lay, id: string, height: number) => Track.Item;
/** Boxes no drawn participant stands in: not drawn, and said. */
export declare const emptyBoxes: (model: Sequence, drawn: ReadonlyArray<Participant>) => {
    readonly at: string;
    readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
    readonly message: string;
    readonly severity: "error" | "warning" | "info";
    readonly span?: {
        readonly line: number;
        readonly column: number;
        readonly endLine: number;
        readonly endColumn: number;
    };
    readonly expected?: import("effect/Schema").Json;
    readonly fix?: readonly ({
        readonly path: string;
        readonly op: "add";
        readonly value: import("effect/Schema").Json;
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "remove";
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "replace";
        readonly value: import("effect/Schema").Json;
        readonly description?: string;
    })[];
    readonly related?: readonly string[];
}[];
/** A number's pill: as wide as its digits, at least round. */
export declare const badgeWidth: (context: Diagram.DrawEnv, font: Text.Font, number: string) => number;
