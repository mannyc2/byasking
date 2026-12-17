/**
 * `effect-diagram/ui/testing`: `TestBoard` drives a board's view (`BoardView.make`) on Effect UI's test host, with no
 * browser: a board from `Board.makeRecorded`, settled as `TestSession` settles one, plus the DOM. Where the test has a
 * DOM (happy-dom), a hover, a press, a drag (or its press, moves and release one at a time), a wheel, with a key held
 * or none, a pinch and the page's scroll fire the pointer, wheel and scroll events Chrome fires for them, in its order,
 * at the view's own gesture mount, run on a box of the hands' own (`hands.ts`), and what the mount makes of them goes
 * on to the view: so a browser's event the mount misreads (a `lostpointercapture` after a release, taken as a cancel)
 * reaches the board as it would in Chrome. A finger's press lands on what the view drew under it, as the board's scene
 * hits it through the board's camera: the mark's style says whether the page may take the touch for its scroll
 * (`touch-action`). With no DOM, the mount cannot run: the hands answer for it with what it reports for a mouse inside
 * the board's box, points in the drawing's box, which the view maps to its messages, and a finger or the page's scroll,
 * whose reading is the mount's alone, dies. A key fires at the board's box, so every input reaches the board through
 * the view's own handlers and Commands. `frame` moves the TestClock and fires an animation frame; `marks` and `svg`
 * read what the view drew, and `page` is the mounted page, for a locator and the view's message log. `mount` mounts the
 * view a page makes of a recorded board, one at a time over the same board.
 *
 * @stability experimental
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Camera from "@effect-diagram/scene/Camera";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { TestAnimationFrames } from "effect/ui/html/testing";
import type { Play } from "effect/ui/testing";
import { Locator, TestHost } from "effect/ui/testing";
import * as Board from "../Board.js";
import * as BoardView from "../BoardView.js";
import * as Hands from "./hands.js";
/**
 * A mounted board's view and the hands that drive it. Every action settles the test host and the board before it
 * returns. Points are in the drawing's box: the view's px, which the board reads through its camera.
 * @stability experimental
 */
export interface TestBoard<M> {
    readonly board: Board.Board<M>;
    /** The mounted page: a locator's root over the view, and its message log (`page.log()`). */
    readonly page: TestHost.TestRoot<null, never, never>;
    /** A mouse's press and release at a point, on what covers the board there too (a build). */
    readonly press: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /** A mouse's drag in `steps` moves (default 8), each settled, as a hand makes it. */
    readonly drag: (from: Scene.Point, to: Scene.Point, steps?: number) => Effect.Effect<void, Play.StepError>;
    readonly key: (key: Extract<Board.Input, {
        readonly _tag: "Key";
    }>["key"], shift?: boolean) => Effect.Effect<void, Play.StepError>;
    /** The box resized, with the sizes the hidden copies of the page's cards measured at. */
    readonly resize: (width: number, sizes?: Readonly<Record<string, Board.Size>>) => Effect.Effect<void, Play.StepError>;
    /** One animation frame, `delta` ms after the last (default 16): the TestClock moves and the frame fires. */
    readonly frame: (delta?: number) => Effect.Effect<void, Play.StepError>;
    /**
     * The marks a reader sees, by id, with their attributes: those of what covers the board while something does (a
     * build), else the drawing's and a film's over it. A plugin's own drawing (a minimap) is none of them.
     */
    readonly marks: () => ReadonlyMap<string, Readonly<Record<string, string>>>;
    /** The drawing's `svg` element's attributes. */
    readonly svg: () => Readonly<Record<string, string>>;
    /** A press, the main button held: with a DOM, its events as Chrome fires them; with none, the mount's report. */
    readonly down: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * A move with the main button held: with a DOM, a `pointermove` as Chrome fires it, listing the points the browser
     * merged into it (`merged`, each `before` ms before it) and then its own; with none, the mount's report of it. Where
     * `late` is given, the view takes what the mount reports that many ms on the TestClock after the event, as a busy
     * page would.
     */
    readonly move: (at: Scene.Point, options?: {
        readonly merged?: ReadonlyArray<Hands.Merged> | undefined;
        readonly late?: number | undefined;
    }) => Effect.Effect<void, Play.StepError>;
    /** The main button let go: with a DOM, its events as Chrome fires them; with none, the mount's report. */
    readonly up: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * The mouse moved to a point with no button held, a hover: with a DOM, a `pointermove` as Chrome fires it, none where
     * the mouse is there already; with none, the mount's report of it.
     */
    readonly hover: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * Control with the wheel, or Command (`key`), `deltaY` px at a point: with a DOM, the board's only where its
     * `wheelBehavior` takes it, as the gesture mount sends it; with none, the board's always.
     */
    readonly wheel: (at: Scene.Point, deltaY: number, key?: Hands.WheelKey) => Effect.Effect<void, Play.StepError>;
    /**
     * The wheel with no key held, `by` px across (`x`) and down (`y`) at a point, as a mouse's wheel or a trackpad's two
     * fingers turn it: with a DOM, the board's only where its `wheelBehavior` takes every wheel ("zoom", "pan"), as the
     * gesture mount sends it, and the page's otherwise; with none, the board's always.
     */
    readonly scroll: (at: Scene.Point, by: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * Two fingers spread `by` times about a point: with a DOM, pressed 100 px apart, the first above the point, then
     * spread in four moves each, as Chrome fires them; with none, one pinch of `by` about the point, as the gesture
     * mount sends a pinch.
     */
    readonly pinch: (at: Scene.Point, by: number) => Effect.Effect<void, Play.StepError>;
    /** A finger lands at a point, on what the view drew there, as Chrome fires a touch's press. Needs a DOM. */
    readonly touchDown: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * The finger moves, its capture shown at its first move. A touch that landed where the page may take it (nothing
     * there drawn with `touch-action:none`) is the page's scroll from its first move: Chrome fires the move, then cancels
     * the pointer, and nothing more of it. Needs a DOM.
     */
    readonly touchMove: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /** The finger lifts: its release, the capture lost, and the finger off the screen; nothing where the page took it. */
    readonly touchUp: (at: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /**
     * The page scrolls `by` px across (`x`) and down (`y`) under the still mouse, as Chrome scrolls it: the board's box
     * moves as far up and left on the screen, and the document hears `scroll`, no pointer event; the mouse, where it was
     * on the screen, is over the view's point `by` further on. Needs a DOM.
     */
    readonly scrollPage: (by: Scene.Point) => Effect.Effect<void, Play.StepError>;
    /** A camera key on the board's box: `+`/`=` and `-` step the zoom, `0` sets it back to 1. */
    readonly zoomKey: (key: "+" | "=" | "-" | "0") => Effect.Effect<void, Play.StepError>;
    /** Control or Command with C at the board's box: its picture to the clipboard through the `copy` plugin. */
    readonly copy: Effect.Effect<void, Play.StepError>;
    /** Tab onto the board's box: focus from the keyboard, its ring showing. */
    readonly focus: Effect.Effect<void, Play.StepError>;
    /** A click on what a locator finds in the page: a plugin's button. */
    readonly click: (locator: Locator.Locator) => Effect.Effect<void, Play.StepError>;
    /** What a mount of the view (by its name) reports, in order, as the browser's events would make it report them. */
    readonly answer: (mount: string, ...values: ReadonlyArray<unknown>) => Effect.Effect<void, Play.StepError>;
    /** The live region's words. */
    readonly said: () => string;
    /** The board's camera now: the scene point at the middle of the view, and its zoom. */
    readonly camera: () => Camera.Camera;
    /** What the last action cost: the draws it ran (a drag's renders among them), the frames it showed, and the states the last press reached. */
    readonly cost: () => {
        readonly draws: number;
        readonly frames: number;
        readonly states: number;
    };
}
/**
 * Mounts a board for a model in a board's view on the test host, for the life of the scope. Provide
 * `TestHost.layer()` and `TestAnimationFrames.layer` beside the text layers; time moves on the TestClock.
 * @stability experimental
 */
export declare const make: <M, E>(diagram: Diagram.Diagram<M, E>) => (model: M, options?: Board.Options<M> & BoardView.Options<M>) => Effect.Effect<TestBoard<M>, Play.StepError, TestHost.TestHost | TestAnimationFrames.TestAnimationFrames | Scope.Scope | Text.TextMetrics>;
/**
 * Mounts a view of a board that `Board.makeRecorded` made on the test host, for the life of the scope: the view as a
 * page makes it, such as `BoardView.make` over the board, or over a wrapper of its adapter. The board outlives the
 * mount, so a view mounted after it reads the board as the last one left it. Provide `TestHost.layer()` and
 * `TestAnimationFrames.layer`; time moves on the TestClock.
 * @stability experimental
 */
export declare const mount: <M>(recorded: Board.Recorded<M>, view: <Msg>(h: Html.H<Msg>) => View.Content<Msg>) => Effect.Effect<TestBoard<M>, Play.StepError, TestHost.TestHost | TestAnimationFrames.TestAnimationFrames | Scope.Scope>;
