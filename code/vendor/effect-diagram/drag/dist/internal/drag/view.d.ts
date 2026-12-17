import * as Camera from "@effect-diagram/scene/Camera";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Option from "effect/Option";
import type { Choice, Preview } from "./dragTypes.js";
import { type Display, type Memory, type OnScreen } from "./memory.js";
type Point = Scene.Point;
/** Where a scene point shows on the screen through a camera. */
export declare const toScreen: (camera: Camera.Camera, p: Point) => Point;
/** The scene point that shows at a screen point; the screen point itself where the camera's zoom is no number above 0. */
export declare const toScene: (camera: Camera.Camera, p: Point) => Point;
/**
 * A blend of scenes by weight (`Morph.blend`), marks matched by id over the union of the states: a mark one state
 * lacks fades by its weight instead of popping at a crossover; geometry, transforms and written colours blend.
 */
export declare const blend: (weights: ReadonlyArray<readonly [Scene.Scene, number]>) => Scene.Scene | undefined;
/** A state with the start a switch moved folded in; undefined is the start. */
export declare const fromStart: <M, A>(m: Memory<M, A>, own: Choice<A> | undefined) => Choice<A> | undefined;
/** The scene the match draws, the part held in it, and whether it stands in for a render still to land. */
interface Drawn {
    readonly scene: Scene.Scene;
    readonly part: string;
    readonly standIn: boolean;
}
/**
 * The scene a frame shows before the spec's `during`, the part held in it, and whether it stands in for a render
 * still to land (the start's scene, or the scene a rebase keeps on screen: `kept`); the parts drawn with the held part
 * where the match places it (`OnScreen`), a floating or varied part's, and those of the scene a render landing fades in
 * over; where the match places the held part's grabbed point, where it places it (`heldPointOf`); and where the frame
 * draws it off the pointer (`OnScreen.off`).
 */
export interface Framed extends Drawn {
    readonly follows: ReadonlyArray<string>;
    readonly held: Point | undefined;
    readonly off: Point | undefined;
}
/** The render the match draws whole, where it draws one: the shown leaf's, a vary's newest, a blend's by its join. */
export declare const drawnRender: <M, A>(m: Memory<M, A>) => Scene.Scene | undefined;
/**
 * The scene the match shows, before the spec's `during` (`placedOf`); a render that landed fading in over the scene
 * that was on screen then, whose parts drawn with the held part go on following it (`followedBy`), over every other
 * mark, so no mark jumps.
 */
export declare const framedOf: <M, A>(m: Memory<M, A>, kept?: Scene.Scene) => Framed;
/**
 * What a drop on the shown state does, `onDrop`'s maps applied, the start a switch moved folded in. A continuous
 * match whose state is drawn back where nothing seen differs from the start's scene (`unseen`; the current start's: a
 * switch's, a rebase's) lands nothing of its own: a solver comes back only as near as it converges, and a drag out and
 * back is no edit. Only a landed render is read: till the newest numbers are drawn, a drop lands them.
 */
export declare const choiceOf: <M, A>(m: Memory<M, A>) => Choice<A> | undefined;
/** The scene a frame shows as on screen (`OnScreen`): the match it draws, where the pointer is. */
export declare const onScreenOf: <M, A>(m: Memory<M, A>, framed: Framed) => OnScreen;
/** Whether the match is continuous: a vary, or a between's blend. */
export declare const continuous: <M, A>(m: Memory<M, A>) => boolean;
/**
 * Whether the scene the match draws changes nothing seen from the scene on screen (`unseen`; its parts drawn with the
 * held part following it): a render landing with nothing to see fade in, shown at once. Read with no landing fading in.
 */
export declare const landsUnseen: <M, A>(m: Memory<M, A>, onScreen: OnScreen) => boolean;
/**
 * How far the match's marks move per screen px of the pointer, at most (`glides` bounds a continuous preview by its
 * listed states' so). A blend's is read off its members' renders, whatever they weigh, as glides reads the listed
 * renders: the most one sees any mark's box, any point of its outline or its opacity move (`rendersMove`, a whole fade
 * `diag`) between two of them, over the screen px between where they put the grabbed point; 0 with fewer than two
 * placed and drawn a px apart. A vary lists no states, and the renders it has landed cannot tell a lever from a jump
 * (a re-layout at its first render would count as either), so its marks are taken to move with the grabbed point: 1.
 * 0 for any other match.
 */
export declare const leverageOf: <M, A>(m: Memory<M, A>, diag: number) => number;
/** A render that landed, as its fade reads it: all in screen px. */
export interface Landing {
    /** The render drawn before it, and itself. */
    readonly before: Scene.Scene | undefined;
    readonly after: Scene.Scene;
    /** The fade under way when it landed, if any. */
    readonly fading: Display | undefined;
    /** How far the pointer went since the render drawn last changed, a frame paying a third of `admitPx` at most. */
    readonly travel: number;
    /** Where the pointer was when the render drawn last changed, scene px: where `travel` set out from. */
    readonly from: Point;
    /** Whether the pointer is at rest. */
    readonly still: boolean;
    /** The press's scene's diagonal: a whole fade's worth. */
    readonly diag: number;
}
/**
 * The fade a landing that changed the render the match draws shows, from the scene on screen (its parts drawn with the
 * held part following it); none where it shows at once. At once where it changes nothing one sees from that scene
 * (`landsUnseen`), and where it goes on drawing a continuous match as the pointer moves (a vary's newer numbers, a
 * blend's newer weights: the match on screen, the pointer not at rest) and moves no mark further than the pointer's
 * travel explains: the match's own leverage (`leverageOf`) twice over that travel, and half a px, as `glides` bounds a
 * continuous preview, each mark as much more as the twins the pointer passed on its way change it (`twinsPassed`).
 * Such a landing over a fade under way is measured from the render before it and becomes that fade's end, the fade
 * going on. Else a fade from the scene on screen, over `admitMs` (or `admitPx` of travel), or over as many as the
 * fastest it moves what one sees is the press's scene's diagonals a fade (`span`), so nothing moves faster than a
 * whole fade over `admitMs` (spec 04 law 2). One sees a step as `seenMoves` counts it, a mark at a time, paint too,
 * and a fade as `fadePace` does, a lightness near white faster than its ends apart; a whole fade or change the
 * diagonal.
 */
export declare const landingFade: <M, A>(m: Memory<M, A>, onScreen: OnScreen, l: Landing) => Display | undefined;
/** What a session stamps a frame with: the sample it answers, the epoch, the velocity, and whether it settled. */
export interface Stamp {
    readonly pointerSeq: number;
    readonly epoch: number;
    readonly velocity: Point;
    readonly settled: boolean;
}
/**
 * The frame the memory shows, stamped: the actions bare, the spec's `during` drawn over its scene last. The scene is
 * the match's own (`framedOf`) unless the actor gives the one it shows instead (a rebase's, kept or reflowing).
 */
export declare const previewOf: <M, A>(m: Memory<M, A>, stamp: Stamp, scene?: Scene.Scene) => Preview<A>;
/** What the keyboard reads off a frame, plain and immutable: the targets on screen, or a vary's nudges. */
export interface Keyboard {
    /** Where the pointer lands every target but the shown one's (its target plus the press's offset), on screen. */
    readonly targets: ReadonlyArray<Point>;
    /** The shown vary's nudges, one step and five, each way along each number: how far each moves the grabbed point on screen. */
    readonly nudges: ReadonlyArray<Point> | undefined;
    readonly bigNudges: ReadonlyArray<Point> | undefined;
}
/** The keyboard's snapshot of a frame, through the camera. */
export declare const keyboardOf: <M, A>(m: Memory<M, A>, camera: Camera.Camera) => Keyboard;
/**
 * The keyboard, in screen px: from `from`, the nearest target within 45° of `direction`, or none; where a vary is
 * nudged, the nudge most along `direction` (within 45°), five steps when `big`.
 */
export declare const towards: (kb: Keyboard, from: Point, direction: Point, big: boolean) => Option.Option<Point>;
export {};
