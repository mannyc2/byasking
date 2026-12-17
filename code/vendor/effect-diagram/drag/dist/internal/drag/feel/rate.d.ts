/**
 * The rate a continuous drag's frames are held to (spec 04 §4.1 items 3 and 5): how much the listed renders change per
 * screen px of the pointer, at most, any two of them over the distance between their anchors. A mark moves by its box's
 * move and, between two listed renders, by the move of any point of its outline where both draw it of the same contours
 * and points (a box's edge is its outermost point and moves no faster than its fastest point, but a join moving each
 * point straight may move it unevenly, and two renders keep a box it changes between them). It fades by its opacity's
 * change, a whole fade counted as the scene's diagonal. A text two listed renders draw in other words or another face
 * is crossfaded from one to the other, a whole fade of it shown. A frame outruns the rate where some mark moves more
 * than twice what the listed renders move over the pointer's move, and half a px, or fades more than twice what they
 * move or fade: a fade explains no move, and words changing explain a text's fade alone. Two listed renders whose
 * anchors lie under a px apart give no rate: the pointer cannot tell them apart (`Twins`), and a step that passes both
 * may change each mark as much as they change it, besides. The rate is read at the press and, where a frame outruns
 * that, where the frame's state is (`rateAt`), and the larger holds. `jitter` reads it a mark at a time where tremor
 * rests (item 11, `marksNear`): tremor may move a mark 4 px times the larger of 1 and its own rate (`outrunEach`).
 * Plain, apart from the renders `rateAt` and `marksNear` draw.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type * as Drag from "../../../Drag.js";
import { type Ctx } from "./context.js";
import type { Seen } from "./drive.js";
import { type Shown, type Starts } from "./epochs.js";
import { type Drawn, type Point } from "./space.js";
/** How much the listed renders change per screen px of the pointer, at most. */
export interface Rate {
    /** Any mark's move: its box's, or a point's of its outline. */
    readonly moves: number;
    /** Any mark's fade, a whole fade counted as the scene's diagonal. */
    readonly fades: number;
    /** A text's fade, where two listed renders draw it in other words or another face. */
    readonly words: number;
}
/** A drawing as a rate is read against it: its marks as drawn, by id, and its texts, by id. */
export interface Frame {
    readonly drawn: ReadonlyMap<string, Drawn>;
    readonly texts: ReadonlyMap<string, Scene.Text>;
}
/** A scene as a rate is read against it (cached per immutable scene). */
export declare const frameOf: (scene: Scene.Scene) => Frame;
/** How much a mark changes from one drawing to another, in screen px. */
export interface Change {
    /** Its move, by its box or its points. */
    readonly move: number;
    /** Its fade, a whole fade counted as the scene's diagonal; its move, or what a text's other words show, if more. */
    readonly fade: number;
}
/**
 * Two listed renders whose anchors lie under a px apart, which the pointer cannot tell apart and `rateAmong` reads no
 * rate off: a blend's weights between them swing as steeply as they lie close, so a step past them may show what one
 * draws, and the next the other. Where the pointer finds each, and how much each mark changes from one to the other.
 */
export interface Twins {
    readonly at: readonly [Point, Point];
    readonly changes: ReadonlyMap<string, Change>;
}
/** What the listed renders allow a frame: what they change per screen px of the pointer, and their twins. */
export interface Leeway {
    readonly rate: Rate;
    readonly twins: ReadonlyArray<Twins>;
}
/**
 * What the listed states allow a frame: their rate (`rateAmong`), and every two of them that are twins (`Twins`).
 * None with fewer than two whose anchors lie a px or more apart. Cached per `(ctx.listed, zoom, diag)`.
 */
export declare const leewayOf: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Option.Option<Leeway>;
/** A mark's change from one frame to another, and what it is allowed. */
export interface Outrun {
    readonly id: string;
    readonly change: number;
    readonly allowed: number;
}
/**
 * The mark that most outruns `rate` from one frame to the next, the pointer moving `d` px between them, against twice
 * the rate over `d`, half a px and `extra` px more, and as much as the twins the pointer passes change it (`passed`):
 * its move against what the listed renders move; its fade, a whole fade counted as the scene's diagonal, against what
 * they move or fade, and a text's against what its words show too. Where none outruns it, the one nearest to.
 */
export declare const outrun: <S, A, R, E>(ctx: Ctx<S, A, R, E>, a: Frame, b: Frame, rate: Rate, d: number, extra?: number, passed?: ReadonlyMap<string, Change>) => Outrun;
/**
 * What the listed renders change per screen px of the pointer where a drag shows a state (`rateAmong`), read off those
 * its spec reaches from there (`listingsAt`). Where fewer than two of those lie a px apart (one past where the held
 * part goes edge-on, say, which the pointer cannot find), the state itself is read with them. None where its render
 * does not draw the part.
 */
export declare const rateAt: <S, A, R, E>(ctx: Ctx<S, A, R, E>, at: Shown<S>) => Effect.Effect<Option.Option<Rate>, never, R>;
/** The rate where a seen preview's state is, or none. */
export type Near<A, R> = (s: Seen<A>) => Effect.Effect<Option.Option<Rate>, never, R>;
/**
 * The rate where each preview's state is (`rateAt`), its state drawn from its epoch's start (`shownFrom`): read once a
 * preview, and the starts, which `starts` reads, once a run, when first asked.
 */
export declare const ratesNear: <S, A, R, E>(ctx: Ctx<S, A, R, E>, starts: Effect.Effect<Starts<S, A>, never, R>) => Near<A, R>;
/**
 * The mark that most outruns the rate from one seen frame to the next, the pointer moving `d` px between them
 * (`outrun`): the listed renders' rate, or, where some mark outruns that, the largest of it and the rates where the
 * two frames' states are (`near`), whose listed renders may change faster there than at the press; either with what
 * the twins the pointer passes from one frame's sample to the other's change (`passedBy`).
 */
export declare const outrunNear: <S, A, R, E>(ctx: Ctx<S, A, R, E>, leeway: Leeway, near: Near<A, R>, seen: readonly [Seen<A>, Seen<A>], frames: readonly [Frame, Frame], d: number, extra?: number) => Effect.Effect<Outrun, never, R>;
/**
 * What each mark changes per screen px of the pointer where a preview's state is, by id: read as `rateAt` reads the
 * listed renders there, one mark at a time (`marksAmong`), and among those at the press, the larger of each. The
 * press's alone where the preview shows no state, or its state cannot be drawn from its epoch's start.
 */
export declare const marksNear: <S, A, R, E>(ctx: Ctx<S, A, R, E>, starts: Starts<S, A>, p: Drag.Preview<A>) => Effect.Effect<ReadonlyMap<string, Rate>, never, R>;
/**
 * The mark that most outruns its own rate under tremor from one frame to another (`jitter`): its move against `reach`
 * px times the larger of 1 and what the listed renders move it a px (`rates`); its fade, a whole fade counted as the
 * scene's diagonal, against `reach` px times the larger of 1 and what they move or fade it, and a text's against what
 * its words show too. Where none outruns it, the one nearest to.
 */
export declare const outrunEach: <S, A, R, E>(ctx: Ctx<S, A, R, E>, a: Frame, b: Frame, rates: ReadonlyMap<string, Rate>, reach: number) => Outrun;
