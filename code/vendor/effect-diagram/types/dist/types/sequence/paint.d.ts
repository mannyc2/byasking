/**
 * Sequence's painting. The pen: the marks every form draws with. A head by its kind (a card, a figure, a drum, a
 * stack), a line end by the look's arrow heads, a message's line, a block's tag and fill, a number's badge. Then the
 * list form (`list`): the rail, a message list. Who sends to whom over each message's words, notes as cards, blocks as
 * indented bands; what the list cannot draw is said.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import * as D from "@effect-diagram/core/kit/Draw";
import * as K from "@effect-diagram/core/kit/Order";
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { Sequence } from "./model.js";
import * as L from "./plan.js";
export type Marks = Array<Scene.Mark>;
export type Xy = readonly [number, number];
export type Head = {
    readonly d: string;
    readonly filled: boolean;
    readonly size: number;
};
export type Tag = {
    readonly tag: K.Measured;
    readonly label: K.Measured | undefined;
};
/** Where marks go: `marks` in order, `words` over everything; the look's sizes, the fonts, the tints. */
export type Pen = {
    readonly marks: Marks;
    readonly words: Marks;
    readonly context: Diagram.DrawEnv;
    readonly m: Look.Metrics;
} & {
    readonly fonts: L.Fonts;
    readonly tints: ReturnType<typeof D.tinter>;
};
export declare const pen: (context: Diagram.DrawEnv, words?: Marks) => Pen;
/** A line end: the unit path laid along (ux, 0) with its tip at `tip`. */
export declare const end: (P: Pen, id: string, part: string, h: Head, [tx, ty]: Xy, ux: number) => void;
/** A message's head: its path data, whether it is filled, and its length along the line. */
export declare const headOf: (look: Look.Look, step: L.Message) => Head | undefined;
export declare const lineOf: (P: Pen, s: L.Message) => {
    dash?: number[];
    fill: string;
    stroke: string;
    strokeWidth: number;
};
/** A drum's outline and its lid: a database standing up, or a queue on its side. */
export declare const drum: (x: number, y: number, w: number, h: number, c: number, side: boolean) => readonly [number[], number[]];
/** A head: its card, figure or drum, and its label, with `top` its top edge. Feet are heads drawn again below. */
export declare const head: (P: Pen, c: L.Col, top: number, suffix: string) => void;
/** Where a block's words sit, right of its tag. */
export declare const tagLabelAt: (o: Tag, label: K.Measured, [x, top]: Xy) => Xy;
/** A filled tag (a block's kind) or an outlined one (a branch's); its label goes with the words. */
export declare const tagged: (P: Pen, key: string, o: Tag, at: Xy, filled: boolean) => void;
/** A number in a pill, `w` wide, centred on `at`: the pill is the message's, the digits the autonumber step's. */
export declare const badge: (P: Pen, key: string, number: string, w: number, [cx, cy]: Xy, by?: string) => void;
export declare const fillOf: (P: Pen, key: string, step: L.Block, depth: number) => string;
/** One message per row: who sends to whom over its words, notes as cards, blocks as indented bands. */
export declare const list: (model: Sequence, context: Diagram.DrawEnv, extra: ReadonlyArray<Problem.Problem>, description: string) => Scene.Scene;
