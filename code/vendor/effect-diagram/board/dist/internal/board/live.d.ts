/**
 * The live board's context, which every step of the session shares (`Live`): its type and options; its document and
 * the drawing of it, in `TxRef`s only a commit writes; the state a view reads, published from them; its streams, the
 * drag it holds and what it costs. With it, the small steps every other part takes: draw, publish the state, show a
 * frame, tell an event, run a commit's transaction.
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import type * as Patch from "@effect-diagram/doc/Patch";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Drag from "@effect-diagram/drag/Drag";
import type * as Camera from "@effect-diagram/scene/Camera";
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import type * as FiberHandle from "effect/FiberHandle";
import type * as Latch from "effect/Latch";
import * as Option from "effect/Option";
import * as PubSub from "effect/PubSub";
import * as Queue from "effect/Queue";
import type * as Scope from "effect/Scope";
import * as ScopedRef from "effect/ScopedRef";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as TxPubSub from "effect/TxPubSub";
import * as TxQueue from "effect/TxQueue";
import * as TxRef from "effect/TxRef";
import type { Pointers } from "../stage/pointers.js";
import type { Running } from "../stage/stageTypes.js";
import type * as A11y from "./a11y.js";
import type { AcceptResult, Author, Binding, BoardDoc, Change, Event, History, Input, Interaction, Options, Size, State } from "./boardTypes.js";
import type * as Conflict from "./conflict.js";
import type { Marks } from "./history.js";
import type { Entry } from "./persistence.js";
export declare const IDLE: Interaction;
export declare const issue: (message: string, at?: string) => Problem.Problem;
export declare const invalid: (message: string, at?: string) => Problem.DiagramError;
export declare const presentParts: (scene: Scene.Scene) => Set<string>;
/** The drawing of the committed document: its scene, the problems drawing it found, and the width it is drawn for. */
export interface Drawn {
    readonly scene: Scene.Scene;
    readonly problems: ReadonlyArray<Problem.Problem>;
    readonly width: number | undefined;
}
/**
 * A landed change, each path a position in the document as its operation found it: what a rebase moves past
 * (`Patch.rebase`).
 */
export interface Landed {
    readonly version: number;
    readonly target: "model" | "look";
    readonly ops: Patch.Patch;
}
/** What a change read before it was made: the document, its drawing and the changes landed lately, as committed. */
export interface Base<M> {
    readonly doc: BoardDoc<M>;
    readonly drawn: Drawn;
    readonly landed: ReadonlyArray<Landed>;
}
/** The document, its drawing and the changes landed lately, as committed now. */
export declare const baseOf: <M, E>(live: Live<M, E>) => Base<M>;
/**
 * A change made ready outside any transaction (`commit.ts`): what it lands, and how; the drawing of what it lands; and
 * the history it leaves, worked out from the history its commit reads (none when that history moved so that the change
 * must be made again).
 */
export interface Prepared<M> {
    readonly base: Base<M>;
    readonly target: "model" | "look";
    readonly patch: Patch.Patch;
    readonly by: Author;
    readonly model: M;
    readonly look: Look.Look;
    readonly drawn: Drawn;
    /** The patch as positions (`positions`), for a later patch made against an older version. */
    readonly ops: Patch.Patch;
    readonly history: (history: History) => Option.Option<History>;
    /**
     * A pull's (`commit.ts`'s `Pull`, `EventLog.sync`): what other replicas' edits leave, already in the host's event log,
     * so its commit offers the store no entry.
     */
    readonly pulled?: boolean | undefined;
}
/**
 * How a commit came out: landed, the document it left and whether the part under the mouse went with the scene; the
 * document moved past the version the change was made on; or the change must be made again on the document now (its
 * look, its drawing or its history moved, its version did not).
 */
export type Outcome<M> = {
    readonly _tag: "Landed";
    readonly doc: BoardDoc<M>;
    readonly hoverGone: boolean;
} | {
    readonly _tag: "Moved";
    readonly version: number;
} | {
    readonly _tag: "Retry";
};
/** Commits a prepared change (`commit.ts`'s `commit`): the seam where `test/board/` plants a split commit. */
export type Commit = <M, E>(live: Live<M, E>, prepared: Prepared<M>) => Effect.Effect<Outcome<M>>;
/** Every event told and frame shown, oldest first (`Board.makeRecorded`): a commit's event is logged in its transaction. */
export interface Log {
    readonly events: TxQueue.TxQueue<Event>;
    readonly told: Array<Event>;
    readonly frames: Array<Scene.Scene>;
}
/** Who started the held drag: a pointer by its id, or the keyboard (eliminates sentinel `pointer: -1`). */
type Source = {
    readonly _tag: "Pointer";
    readonly id: number;
} | {
    readonly _tag: "Keyboard";
};
/**
 * A character's drag as the board plays it (`move.ts`): a change of its state as its move (`Diagram.DragTarget.move`),
 * each state drawn as the drag draws its states, and the state a preview shows, made from the drag's start.
 */
export interface Mover<M> {
    readonly move: (from: M, to: M) => Effect.Effect<Diagram.Played<M>, never, Text.TextMetrics>;
    readonly render: (model: M) => Effect.Effect<Scene.Scene, never, Text.TextMetrics>;
    /** The state a preview shows (`Drag.Preview.shown`); undefined where the model refuses it. */
    readonly shownIn: (preview: Drag.Preview<Diagram.Choice>) => M | undefined;
}
/**
 * A drag in hand: its session (whose scope `Live.drag` holds), what it showed last, the model its actions apply to
 * (the press's, then each rebase's), a character's mover, and its words: the part's name, and what it said last.
 */
export interface Dragging<M> {
    readonly _tag: "Dragging";
    readonly session: Drag.Session<M, Diagram.Choice>;
    /** A character's, which plays its changes as its move; none for a plain type, or for less motion. */
    mover: Mover<M> | undefined;
    preview: Drag.Preview<Diagram.Choice>;
    origin: M;
    /** The part's name, as the scene it began on gives it (`words.ts`'s `labelOf`). */
    readonly label: string;
    /** The words the drag said last (`input.ts`'s `show`): a preview says only new ones. None before its first. */
    said: string | undefined;
}
/** Lifecycle of a held interaction: pressed within slop, or dragging. */
type DragPhase<M> = {
    readonly _tag: "Pressed";
} | Dragging<M>;
export interface Held<M> {
    readonly part: string;
    readonly source: Source;
    /** The line's end the keys took it by (D7, Shift with Space or Enter); none for its body, or a pointer's press. */
    readonly end?: "from" | "to" | undefined;
    /** The press's sample, in the view's px: where the drag starts. */
    readonly from: Drag.PointerSample;
    /** The camera of the press, as a drag reads it (`space.ts`): a drag keeps it. */
    readonly camera: Camera.Camera;
    readonly start: Scene.Scene;
    /** The version the drag's actions are made against: the press's, then each rebase's. */
    baseVersion: number;
    /** A rebase onto a newer version is waiting in the mailbox. */
    rebasing: boolean;
    /** The newest sample's `seq` sent to the drag: a sample the board makes (a key) comes after it. */
    seq: number;
    /** The part's drag for this press on `start`, built to test the press and handed to the session. */
    readonly spec: Drag.Spec<M, Diagram.Choice>;
    /** The part was the selection before this press: with `pin`, a press that drags nothing lets it go. */
    readonly was: boolean;
    phase: DragPhase<M>;
}
/**
 * A pointer's press as the selection goes (`input.ts`): the selection it makes is shown at once and said once the press
 * lands (its release; a drag it begins says its own words), and where it ends before its drag begins (its cancel, or
 * Escape) the selection goes back to `before`, unsaid (PINCH_SELECTS).
 */
export interface Press {
    readonly pointer: number;
    /** The selection before the press. */
    readonly before: ReadonlyArray<string>;
}
/** What the board's mailbox reads in order: an input, or a drag in hand to rebase onto the document now. */
export type Message = Input | {
    readonly _tag: "Rebase";
};
/** The mailbox's message to rebase the drag in hand. */
export declare const REBASE: Message;
/** A live board's parts, shared by the steps below. */
export interface Live<M, E> {
    readonly diagram: Diagram.Diagram<M, E>;
    readonly options: Omit<Options<M>, "accept">;
    /** The drags (`Options.target`, else the diagram's own). */
    readonly target: Diagram.DragTarget<M>;
    /** The page's veto, given the services it was made with (`Options.accept`). */
    readonly accept: ((change: Change<M>) => Effect.Effect<AcceptResult>) | undefined;
    readonly bindings: ReadonlyArray<Binding<M>>;
    /** The most rounds the bindings react in after one edit (`commit.ts`'s `ROUNDS`, or a test's mutant). */
    readonly rounds: number;
    readonly scope: Scope.Scope;
    readonly services: Context.Context<Text.TextMetrics>;
    /** The inputs and the rebases, read in order by one fiber. */
    readonly mailbox: Queue.Queue<Message>;
    /**
     * The page's tools as they stand (`Options.tools`): each started once, with the board, and stepped with every input
     * before the board handles it (`input.ts`'s `stepped`).
     */
    tools: ReadonlyArray<Running>;
    /** The camera a page moves (`Board.camera`); the state shows it. */
    readonly camera: SubscriptionRef.SubscriptionRef<Camera.Camera>;
    /** The scope of the drag in hand, its session in it: a new drag's replaces it, a drag's end closes it. */
    readonly drag: ScopedRef.ScopedRef<Option.Option<Drag.Session<M, Diagram.Choice>>>;
    /** The document: one commit writes it whole (`commit.ts`). */
    readonly doc: TxRef.TxRef<BoardDoc<M>>;
    /** The document's drawing, written with it. */
    readonly drawn: TxRef.TxRef<Drawn>;
    /** The changes landed lately, as many as the history keeps, for a patch made against an older version. */
    readonly landed: TxRef.TxRef<ReadonlyArray<Landed>>;
    /** Every event, told in the transaction a commit lands in: what `Board.events` reads. */
    readonly bus: TxPubSub.TxPubSub<Event>;
    /** Each commit's entry for the host's `Persistence`, offered in its transaction; none without one. */
    readonly outbox: TxQueue.TxQueue<Entry> | undefined;
    readonly log: Log | undefined;
    /** The state, published from the document and its drawing (`publish`). */
    readonly ref: SubscriptionRef.SubscriptionRef<State<M>>;
    /**
     * What the board says aloud (`say`): the page's `A11y.Announcer`, where it gives one, else the board's own, which
     * writes `heard`.
     */
    readonly voice: A11y.Announcer["Service"];
    /**
     * What the board's own voice said last (`A11y.layerRef` over it), where the page gave no announcer: its view's live
     * region shows it, each new one coming on `ViewAdapter.changes`. None where the page's announcer speaks.
     */
    readonly heard: SubscriptionRef.SubscriptionRef<A11y.Announcement | undefined> | undefined;
    readonly frames: PubSub.PubSub<Scene.Scene>;
    /** The pictures a film shows over the board (`Board.host`), and the one shown last. */
    readonly shows: PubSub.PubSub<Scene.Scene>;
    shown: Scene.Scene | undefined;
    readonly playing: FiberHandle.FiberHandle<void, never>;
    /** The undo steps kept (`Options.history`). */
    readonly cap: number;
    /** The model and look the board was made with: where a replica's event log replays from (`EventLog.sync`). */
    readonly made: Pick<BoardDoc<M>, "model" | "look">;
    readonly marks: Marks;
    readonly commit: Commit;
    /** How a drag in hand meets changes landed under it (`Conflict.decide`, or a test's mutant). */
    readonly decide: Conflict.Rule;
    /** How a drag reads the board's camera (`space.ts`'s `dragCamera`, or a test's mutant). */
    readonly dragCamera: (camera: Camera.Camera, scene: Scene.Scene) => Camera.Camera;
    /** Whether the reader asks for less motion (`Preferences`), as they ask now. */
    readonly reduced: () => boolean;
    onScreen: Scene.Scene;
    held?: Held<M> | undefined;
    /**
     * The pointer's press whose selection is shown and not yet said (`Press`), till it lands or goes; none once anything
     * else sets the selection (`publish`), which is then no longer the press's to say or put back.
     */
    press?: Press | undefined;
    /**
     * Whether the drag let go is ending (`input.ts`'s `end`: its drop through `accept` and landing, or its cancel), its
     * end not yet settled. While it is, the state shows the drag, whatever lands meanwhile (another change, while the
     * drop waits in `accept`): the change that shows it ended shows what it landed, the drop's own commit (`Dropping`)
     * or the end itself, so a drag is never shown ended before the board knows whether its drop landed.
     */
    ending: boolean;
    /**
     * The pointers followed for the hover (`../stage/pointers.ts`, `input.ts`): those pressed, and the mouse's last point
     * in the view's px, where every camera change re-hovers (`rehover`).
     */
    readonly pointers: Pointers;
    /**
     * The cameras the board moved itself to in a write that publishes them (`write`): to frame the drawing it follows
     * (`framing`), which re-hovers nothing, or an input's move, re-hovered in the same step (`rehover`). The camera's
     * follower (`board.ts`) passes over each once, taking it out, as the state shows it already, however many come
     * before it wakes; the page's or a minimap's move re-hovers there, though it sets a camera the board made before.
     */
    readonly own: WeakSet<Camera.Camera>;
    sizes: Readonly<Record<string, Size>>;
    /**
     * Which parts move in the scene last asked about, as far as the keys have walked: a pure memo (a part moves or not
     * in a scene whatever asked before), dropped when another scene is asked about.
     */
    moves: {
        readonly scene: Scene.Scene;
        readonly known: Map<string, boolean>;
    } | undefined;
    /** Inputs offered and not yet handled. */
    pending: number;
    /** The transition playing, if any, and whether it is computing a frame (not waiting for the next). */
    play?: object | undefined;
    busy: boolean;
    /** The state a character's move drew last, with its drawing: the state on screen while that drawing is. */
    drawnAs?: {
        readonly scene: Scene.Scene;
        readonly model: M;
    } | undefined;
    /** Open when `pending === 0 && !busy`; awaited by `TestSession.settle` instead of busy-spinning. */
    readonly settled: Latch.Latch;
    /** What presses cost (`TestBoard`): the draws run, a drag's renders among them, and the states the last press reached. */
    readonly cost: {
        draws: number;
        reached: number;
    };
    /** Every form of the document as committed while the board has no width (`formed`); none once it has one. */
    forms: Forms<M> | undefined;
}
/** A document's every form, each from the width it starts at: what a view given no width draws until it measures. */
export interface Forms<M> {
    readonly model: M;
    readonly look: Look.Look;
    readonly forms: ReadonlyArray<{
        readonly from: number;
        readonly scene: Scene.Scene;
    }>;
}
/**
 * Draws every form of the document as committed, while the board is drawn at no width (`ViewAdapter.forms`, which a
 * view's render reads, plainly): again only when the document's model or look moved, and kept only while the document
 * still holds what they were drawn from and the board still has no width. A board drawn at a width keeps none.
 */
export declare const formed: <M, E>(live: Live<M, E>) => Effect.Effect<void>;
/**
 * Where a board keeps its live context for the board's own functions that replay or host it (`Board.cast`, `host`,
 * `landed`): a field of the board's own, which a copy, a spread or a forwarding proxy of the board keeps. A view reads
 * a board only through its `viewAdapter`.
 */
export declare const LIVE: unique symbol;
/** The live context behind a board, or a defect: only `Board.make` makes a board. */
export declare const liveOf: (board: object) => Live<unknown, unknown>;
export declare const syncLatch: <M, E>(live: Live<M, E>) => void;
/**
 * A drawing, each card at least as big as the page measured it on the scene before (`last`). An edit (`near`)
 * starts from that scene, so it moves only what it must; a re-form draws as a fresh board does.
 */
export declare const draw: <M, E>(live: Live<M, E>, model: M, look: Look.Look, width?: number, last?: Scene.Scene, near?: boolean) => Effect.Effect<Diagram.Drawn<M>, never, never>;
/** A drawing as `draw` makes it, not counted among the board's draws: what a film of the board lands a drop with. */
export declare const drawOf: <M, E>(live: Live<M, E>, model: M, look: Look.Look, width?: number, last?: Scene.Scene, near?: boolean) => Effect.Effect<Diagram.Drawn<M>, never, never>;
/** Ends the held drag, if any, without playing a transition: its scope closed, its session with it. */
export declare const abortDrag: <M, E>(live: Live<M, E>) => Effect.Effect<void>;
/** The middle of a part's main mark: where the keys pick the part up, and a press tests whether it moves. */
export declare const middle: (scene: Scene.Scene, part: string) => Scene.Point | undefined;
/**
 * The part's drag for a press at `at` (a scene point) and how many actions it reaches; undefined where none of them
 * changes the model (as `Diagram.moves` leaves out `stay`).
 */
export declare const pressed: <M, E>(live: Live<M, E>, s: State<M>, part: string, at: Scene.Point) => {
    readonly spec: Drag.Spec<M, Diagram.Choice>;
    readonly reached: number;
} | undefined;
/** Whether a part moves, pressed at its centre; kept for the scene, so a walk tests each part once while drawn. */
export declare const movable: <M, E>(live: Live<M, E>, s: State<M>, part: string) => boolean;
/** Says `words` aloud under `key` (`drag`, `selection` or `zoom`, each throttled on its own); none says nothing. */
export declare const say: <M, E>(live: Live<M, E>, words: string, key: string) => Effect.Effect<void>;
/** What the state holds of the view's own, beside the document, its drawing and the camera. */
type Viewing<M> = Pick<State<M>, "selection" | "interaction">;
/**
 * A drag in hand made against a version a change has since landed on goes to the mailbox to be rebased onto the
 * document now (`input.ts`), in order with the inputs, once.
 */
export declare const due: <M, E>(live: Live<M, E>) => void;
/**
 * Publishes the state from the committed document and its drawing, with `next`'s changes to the view's own: it and
 * `rehover` are the only ways the state is written, so it never holds a model the document does not. A drag in hand
 * made against an older version is sent to be rebased, and a change of the selection is said (`told`), but a press's
 * own (`quiet`), which is said once the press lands (`saySelection`). A selection set otherwise ends the press's hold
 * on it (`Live.press`). Says whether the part under the mouse went with the scene.
 */
export declare const publish: <M, E>(live: Live<M, E>, next?: Partial<Viewing<M>>, quiet?: boolean) => Effect.Effect<boolean>;
/** Publishes the state with `next`'s changes to the view's own (selection, interaction); a press's own `quiet`. */
export declare const set: <M, E>(live: Live<M, E>, next: Partial<Viewing<M>>, quiet?: boolean) => Effect.Effect<void, never, never>;
/**
 * The camera moved, and the hover read again under the mouse's last point (`Pointers.mouse`) through it: the part there,
 * or none, published with the camera moved to `camera` where given, in the same step, under the state's lock, so no
 * state shows the camera moved and the hover left behind (the camera's follower, `board.ts`, woken by the move, passes
 * over it: `Live.own`). The page is told (`Hovered`) where the part changed. With no mouse, or a part in hand,
 * the hover is left as it is: a touch never hovers.
 */
export declare const rehover: <M, E>(live: Live<M, E>, camera?: Camera.Camera) => Effect.Effect<void>;
/** Says a press's change of the selection as the press lands (`input.ts`): from `before`, the selection before it. */
export declare const saySelection: <M, E>(live: Live<M, E>, before: ReadonlyArray<string>) => Effect.Effect<void>;
export declare const emit: <M, E>(live: Live<M, E>, scene: Scene.Scene) => Effect.Effect<boolean, never, never>;
/** An event in the log, in the transaction it is told in. */
export declare const logged: <M, E>(live: Live<M, E>, event: Event) => Effect.Effect<void>;
/** Tells an event on the bus, and logs it, in one transaction. */
export declare const tell: <M, E>(live: Live<M, E>, event: Event) => Effect.Effect<void>;
declare const Dropping_base: Context.Reference<readonly object[]>;
/**
 * The boards whose drag's drop the fiber lands (`input.ts`'s `decided`): a commit there that moves the document's
 * version is the drop's own, and settles the drag's end as landed (`Live.ending`). The fiber's own, so another's
 * change landing while the drop waits in `accept` settles nothing.
 */
export declare class Dropping extends /*#__PURE__*/ Dropping_base {
}
/** `effect` run as the fiber that lands `live`'s drop (`Dropping`). */
export declare const dropping: <M, E, A, Err, R>(live: Live<M, E>, effect: Effect.Effect<A, Err, R>) => Effect.Effect<A, Err, R>;
/**
 * Runs a commit's transaction, then publishes the state from what it left, whatever its exit: an interrupt in the
 * transaction or just after it leaves the state agreeing with the document. A board with no width draws its forms
 * first (`formed`), so a view that reads the state reads the forms of its document. A change the fiber lands for the
 * drag's drop settles the drag's end first (`Dropping`), so the state shows the drag ended in the drop's own commit.
 * Says, beside the transaction's answer, whether the part under the mouse went with the scene.
 */
export declare const committing: <M, E, A>(live: Live<M, E>, transaction: Effect.Effect<A>) => Effect.Effect<{
    readonly value: A;
    readonly hoverGone: boolean;
}>;
/** Shows a film's picture over the board (`Board.host`'s screen). */
export declare const show: <M, E>(live: Live<M, E>, picture: Scene.Scene) => Effect.Effect<void>;
/** Waits until every input offered so far is handled. */
export declare const handled: <M, E>(live: Live<M, E>) => Effect.Effect<void>;
export {};
