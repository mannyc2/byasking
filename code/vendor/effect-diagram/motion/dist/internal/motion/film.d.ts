import * as Scene from "@effect-diagram/scene/Scene";
import type * as Units from "@effect-diagram/scene/Units";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Rational from "effect/Rational";
import * as Stream from "effect/Stream";
import { type AuditOptions } from "./audit.js";
import { type Cast, type Cue, type Film, type Frame } from "./filmTypes.js";
import type { Point } from "./pageTypes.js";
import { Frame as FrameNumber, type Line } from "./scriptTypes.js";
import { type Finding, type Timeline, type Transition } from "./step.js";
import type { View } from "./viewTypes.js";
/**
 * How a line or a timeline is cast: drawn in the frame's own space if `fixed`.
 * @stability unstable
 */
export interface CastOptions {
    /** Drawn in the frame's own space, not riding the page's scroll: a caption, a title. */
    readonly fixed?: boolean;
}
/**
 * A line as one of a film's cast under another name, and drawn in the frame's own space if `fixed`: a line is a cast
 * as it is, under its actor's name, riding the page's scroll. A timeline (a `Motion.build` reveal) or a transition is
 * cast too, drawn at the film's time as it draws itself, its camera kept, with no moments and no contacts.
 */
export declare function castOf<S, R>(line: Line<S, R>, name: string, options?: CastOptions): Cast<R>;
export declare function castOf(timeline: Timeline | Transition, name: string, options?: CastOptions): Cast<never>;
/**
 * What a film is made of: its lines in drawing order, the frame's size, and the page's scroll and camera.
 * @stability unstable
 */
export interface FilmOptions<R> {
    /** Lines, or anything drawn at a time: a line is drawn by its actor. */
    readonly cast: ReadonlyArray<Cast<R>>;
    readonly width: number;
    readonly height: number;
    /** The page's scroll, as a line of numbers: document px from its top. */
    readonly scroll?: Line<number, R> | undefined;
    /**
     * The camera: its line of views (`View.plan`), drawn as the crop each view takes of the frame, kept inside the
     * picture; or a map from the frame to the screen at a time.
     */
    readonly camera?: Line<View, R> | ((time: number) => Effect.Effect<Scene.Matrix, never, R>) | undefined;
    /** The rate, when it is not the lines' own. */
    readonly rate?: Rational.Rational | undefined;
}
/**
 * A film: lines drawn together, the first underneath, each in the page's space, riding its scroll. It lasts until
 * every line's last move ends, and through the frame of every contact.
 */
export declare const make: <R>(options: FilmOptions<R>) => Film<R>;
/** Draws one time: every line at it, placed in the page's space, scrolled, under the camera. */
export declare const frame: <R>(film: Film<R>, time: Duration.Input) => Effect.Effect<Frame, never, R>;
/** The film's picture at a time, as its frame then shows it: a seek, the same whenever and in whatever order. */
export declare const sceneAt: <R>(film: Film<R>, t: number) => Effect.Effect<Scene.Scene, never, R>;
/** Whether a value is a film: it carries the film brand. Total: any value may be asked. */
export declare const isFilm: (u: unknown) => u is Film<unknown>;
/** How a film is played as scenes: at a rate of its own or the film's, and paced on the `Clock` or not. */
export interface PlayOptions {
    readonly fps?: Units.Fps | undefined;
    readonly paced?: boolean | undefined;
}
/**
 * A film's frames as scenes, as `Film.record` takes them (frame `i` at `i / rate`, up to the one showing its end): each
 * a seek, due at its time on the `Clock` to the whole ms (as `perform` shows it), or as fast as it is pulled.
 */
export declare const framesOf: <R>(film: Film<R>, options?: PlayOptions) => Stream.Stream<Scene.Scene, never, R>;
/** A film driven by any stream of times in ms: each a seek, in the order the times come. */
export declare const playOf: <R, E, R2>(film: Film<R>, times: Stream.Stream<number, E, R2>) => Stream.Stream<Scene.Scene, E, R | R2>;
/**
 * The time of a frame, kept to the nanosecond: frame `index` at `rate` is at `index / rate` s, worked out from the
 * rate's integers, as a film times every frame it shows.
 */
export declare const timeOf: (rate: Rational.Rational, index: number) => Duration.Duration;
/**
 * The frame that first shows a time (a number is ms): the first at or after it, at `rate`. A moment or a contact at
 * that time is on it, as the planner puts them, and a film sends a contact on it.
 */
export declare const indexOf: (rate: Rational.Rational, time: Duration.Input) => FrameNumber;
/**
 * The frame showing a time once it has come (a number is ms): the last at or before it, at `rate`; the frame a seek
 * of it draws.
 */
export declare const indexAt: (rate: Rational.Rational, time: Duration.Input) => FrameNumber;
/**
 * What a film sends a host's input on a frame: the part held since an earlier frame carried to its point, then the
 * contacts due on the frame.
 * @stability unstable
 */
export interface Inputs {
    /** Where the held part is carried on this frame, sent first: a drag's move. None when nothing is held. */
    readonly move: Option.Option<Point>;
    /** The contacts due on this frame, in order, sent after the move. */
    readonly cues: ReadonlyArray<Cue>;
}
/**
 * The input a film sends on a frame, as `perform` and `record` send it to a host that takes input: the part held since
 * an earlier frame carried to its holder's named point (else where it was gripped), then each contact due on the
 * frame, in order. A cast that answers the film's input itself, as a page would, reads it here.
 */
export declare const inputsOn: <R>(film: Film<R>, index: number) => Effect.Effect<Inputs, any, any>;
/** How many frames a film has: every frame up to and including the one showing its end. */
export declare const length: <R>(film: Film<R>) => number;
/**
 * Plays a film on a host in real time, paced on the `Clock`: each frame shown when it is due, and the contacts due on
 * it performed, if the host takes input.
 */
export declare const perform: <R>(film: Film<R>) => Effect.Effect<void, any, any>;
/**
 * Records a film from a host: holds the page's own time, and for each frame shows it, performs the contacts due on
 * it, steps the page's time to the frame's and captures the page as shown. A contact is sent before the step, as a
 * frame shows what happened since the one before it: the page answers it over the step, so what it does with a
 * press (a tab lit, a result shown) is on the press's own frame as far as the page's own time allows, not the next.
 * The page's time is let go when the stream ends.
 */
export declare const record: <R>(film: Film<R>) => Stream.Stream<{
    frame: Frame;
    image: Uint8Array<ArrayBufferLike>;
}, any, any>;
/**
 * A film's problems with the frames they show on: text a viewer sees under `minText` as drawn, or outside the safe
 * area; in order of when they start.
 */
export declare const auditFilm: <R>(film: Film<R>, options?: AuditOptions | undefined) => Effect.Effect<Finding[], never, R>;
