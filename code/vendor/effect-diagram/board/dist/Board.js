/**
 * A board is a live diagram session, headless: its document (model, look, version, clock and history) in one `TxRef`
 * that every change commits to in one transaction, the state a view reads in a SubscriptionRef published from it, an
 * unbounded mailbox that never drops a pointer event, a bounded bus of events, and a stream of frames. Every change, to
 * the model or to the look, is a Patch; undo applies the inverse; the page may veto any change before it lands, and
 * its veto runs outside the commit, so two changes can contend: one made against a `base` the board has moved past is
 * refused, one made against the document now is made again on the new one. A host's `Persistence` keeps each commit.
 *
 * The session needs no DOM and no Effect UI, so it lives outside `effect-diagram/ui`, which renders it
 * (`BoardView`); `TestSession` in `effect-diagram/testing` drives it on the TestClock, through `makeRecorded`.
 *
 * Keyboard: with nothing held, the arrow keys, Tab/Shift+Tab, Home and End walk the parts that move, in order
 * (nodes and groups before lines), and stop at an end. Space or Enter picks the part up where a pointer would press
 * its middle (a sequence's message by its body, its place among the steps), and with Shift a line by its end `from`
 * (re-pointing it), Shift with either again, that end held, taking its end `to` in its place; then the arrows go to
 * the next target in their direction (a `vary` is nudged by its step, five times with Shift), Space drops and Escape
 * cancels. A page's tools (`Options.tools`, `ToolState.tool`) hear every input, in order, before the board handles it,
 * as a stage's do. A page's code that throws as an input is handled (a tool, its drags) fails that input alone, its
 * defect logged, and the board goes on with the next.
 *
 * Aloud (`A11y`): the board says the part selected or pinned (a press's as it lands, at its release; a drag a press
 * begins says its own words), a part picked up (by its body, or a line by an end), the place its drag shows (the
 * move's label), its drop landed or put back, and each zoom, through the page's `A11y.Announcer`, read optionally as
 * the board is made; given none, through its own, which its view's live region shows (`ViewAdapter.changes`). Each
 * kind says at most one thing every 250 ms, the latest of a burst as it ends.
 *
 * A pointer drag past the 3 px slop starts a `Drag.start` session in a child scope of the board, with the type's
 * drags and the page's `drag` over them. Its frames are the board's while it lasts, a change of state playing from
 * the scene on screen; a release drops through `accept` like any edit and the drop travels to its place, and Escape
 * or a pointer cancel puts the live state back, the part travelling home. A press shows the selection it makes at
 * once; cancelled or escaped before it moves past the slop, it leaves the selection as it was, unsaid (a pinch's first
 * finger, a touch the page takes for a scroll). Changes play for 200 ms on the Clock (a page or a test that keeps the
 * clock steps them), in their reduced form for a reader who asks for less motion. A type whose target plays a change
 * as its own move (`Drag.Target.move`, a character's manner) plays a switch of state, a drop and the way home as that
 * move instead, for as long as the move lasts; the pointer, moving a `vary` or a `between`, cuts it.
 *
 * A board is also a film's host and one of a film's cast (DESIGN-3 §15, §9 item 7): `page` reads its parts as the
 * page a line plans on, `host` adds its view as the screen and its pointer as the input, and `cast` draws it in a
 * film at any time, its drags replayed from their presses.
 *
 * Sources: d3 (session with SubscriptionRef, mailbox, PubSub, versioned patches, veto, restyle by patch, resize
 * re-forms), d2 (drag states drive gestures), d4 (snapshot for agents), s1 (the session), today's board (motion).
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Predicate from "effect/Predicate";
import * as Live from "./internal/board/board.js";
import { TypeId } from "./internal/board/boardTypes.js";
import * as Casts from "./internal/board/cast.js";
import * as Hosts from "./internal/board/host.js";
import * as Space from "./internal/board/space.js";
export { TypeId } from "./internal/board/boardTypes.js";
export { layerMemory as layerPersistenceMemory, Persistence } from "./internal/board/persistence.js";
/** The page's yes to a change (`Options.accept`). */
export const accepted = { _tag: "Accept" };
/** The page's no to a change, and why (`Options.accept`): the board refuses it with the reason as its problem. */
export const rejected = (reason) => ({ _tag: "Reject", reason });
/** A yes when `ok` holds, else a no for `reason` (`Options.accept` from a plain check). */
export const acceptWhen = (ok, reason) => (ok ? accepted : rejected(reason));
/** Whether a value is a board (`make`), by the brand it carries as its own field. Total: any value may be asked. */
export const isBoard = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/**
 * A board for a model, the diagram first or last; it lives as long as the scope. Its error is `never` (the first draw
 * is total). The page's `accept` may need services (`R`): the board takes them from where it is made. The host's
 * `Persistence`, the motion `Preferences`, a live theme (`Look.ThemeService`) and the page's `A11y.Announcer` are read
 * optionally.
 */
export const make = /*#__PURE__*/ dual((args) => Diagram.isDiagram(args[0]), (diagram, model, options = {}) => Effect.map(Live.make(diagram, model, options), (made) => made.board));
/**
 * A board for a model that keeps a log of every event it tells and every frame it shows, and can wait until it is
 * idle: for a harness that drives it as a hand would (`TestSession`, `TestBoard`), or a recording of a session. A page
 * wants `make`, which keeps no log. It lives as long as the scope.
 *
 * @stability unstable
 */
export const makeRecorded = (diagram) => (model, options = {}) => Live.makeRecorded(diagram, model, options);
/**
 * Runs `effect` as a batch of the board's: the fiber's changes are each an undo step (`record`), one step (`squash`,
 * merged while the batch's own step is the newest), or none (`ignore`); a `mark` is set first. A batch is its
 * fiber's: another fiber's edits meanwhile stay their own steps. It adds nothing to `R`.
 */
export const batch = /*#__PURE__*/ dual(3, (self, effect, options) => self.batch(effect, options));
/** Names the history as it stands: the id of the next step, so trimming older steps never moves it. */
export const mark = /*#__PURE__*/ dual(2, (self, name) => self.mark(name));
/** Every kept step since the mark as one undo step (one for each run of one target); nothing with no such mark. */
export const squashToMark = /*#__PURE__*/ dual(2, (self, name) => self.squashToMark(name));
/** Every kept step since the mark undone and forgotten (no redo); nothing when there is no such mark. */
export const bailToMark = /*#__PURE__*/ dual(2, (self, name) => self.bailToMark(name));
/**
 * A board's parts as a page (DESIGN-3 §15): each part's box and label, the top of each box a surface, the whole
 * scene in view, read again whenever the board's model or scene changes (an edit, a drop, a re-form), never on a
 * drag's frames. Under a `name`, a part is `name#key` (`flow#nodes/review`), as a page with several boards names them.
 *
 * @stability unstable
 */
export const page = Hosts.page;
/**
 * A board as a film's host (DESIGN-3 §15): its parts as the page (`page`), its view as the screen (each frame's
 * picture shown over the board, in the board's space, as `BoardView` draws it), and its pointer as the input. A grip
 * is `Down`, the held point each frame a `Move`, a drop `Up`, a press `Down` then `Up` (once a click), a hover a
 * `Move`; a contact with no point touches the middle of its part. A drop that names a part to land in is checked once
 * the board has handled it: where the board's model puts the part elsewhere (by its parent field), the drop fails with
 * a `HostError`, which a live line reports as `script/input` at its fact (§11). A board takes no typing and doesn't
 * scroll: those contacts fail.
 *
 * @stability unstable
 */
export const host = Hosts.host;
/**
 * A board as one of a film's cast (DESIGN-3 §9 item 7, §11), drawn under the lines acting on it: at any time, the
 * board as it shows then, answering those lines' inputs as `Film.perform` sends them to a host and a live board
 * answers `host`'s. A grip presses it, the part held is carried to its holder's point on each frame, the first move
 * past the slop starts the part's drag, and a drop lands what the drag shows through the board's checks and its
 * `accept`. A frame inside a drag is found by replaying the drag's own inputs from its press, at the film's frame
 * times, every render landed (`Drag.play`); a change of the state shown plays as the board plays it, sampled at the
 * film's time. The frames are worked out once, the first time one is asked for, so the film gives the same frame for
 * the same time in any order. The board starts as it stands when the cast is made, and is not changed by it.
 *
 * @stability unstable
 */
export const cast = Casts.cast;
/**
 * Where a board's model puts a part, against the part a drop named: inside it or not, and the part it is in, by the
 * part's parent field (a reference marked `parent`, which a drop into a part writes). None where the model doesn't
 * say. What `host`'s input checks a drop against, and what a page asks after a drop it made itself.
 *
 * @stability unstable
 */
export const landed = Hosts.landed;
/**
 * Where a scene point shows in a board's view, in the px its pointer samples are in: the board's camera centring a
 * viewport, the scene on screen's box, so that until the page moves the camera a scene point is its own px. A host that
 * knows its pointer in the scene (a test, a film) samples it there; the board takes each sample back into the scene,
 * and a drag reads it through the camera of its press.
 *
 * @stability unstable
 */
export const toScreen = Space.toScreen;
