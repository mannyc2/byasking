/**
 * The live board's context, which every step of the session shares (`Live`): its type and options; its document and
 * the drawing of it, in `TxRef`s only a commit writes; the state a view reads, published from them; its streams, the
 * drag it holds and what it costs. With it, the small steps every other part takes: draw, publish the state, show a
 * frame, tell an event, run a commit's transaction.
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Drag from "@effect-diagram/drag/Drag";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as PubSub from "effect/PubSub";
import * as Queue from "effect/Queue";
import * as Record from "effect/Record";
import * as ScopedRef from "effect/ScopedRef";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as TxPubSub from "effect/TxPubSub";
import * as TxQueue from "effect/TxQueue";
import * as TxRef from "effect/TxRef";
import { atHome, home, sceneAt } from "./space.js";
import { labelOf, selected, unpinned } from "./words.js";
export const IDLE = { _tag: "Idle" };
export const issue = (message, at = "") => Problem.make("wrong-value", at, message);
export const invalid = (message, at = "") => new Problem.DiagramError({ reason: new Problem.Invalid({ problems: [issue(message, at)] }) });
export const presentParts = (scene) => {
    const out = new Set();
    for (const m of scene.marks)
        if (m.part !== undefined)
            out.add(m.part);
    return out;
};
/** Measured sizes (in CSS px, converted to scene units by `fit.scale`) as `Size` rules with qualified part keys. */
const sized = (scene, sizes) => {
    const scale = scene.fit.scale > 0 && Number.isFinite(scene.fit.scale) ? scene.fit.scale : 1;
    const rules = [];
    for (const [key, size] of Record.toEntries(sizes)) {
        const m = Drag.mainMarks(scene).get(key);
        const b = m && Scene.bounds([m]);
        if (b === undefined)
            continue;
        const rawW = size.width === undefined ? undefined : size.width / scale;
        const rawH = size.height === undefined ? undefined : size.height / scale;
        const width = rawW !== undefined && Number.isFinite(rawW) && rawW > b.width ? rawW : undefined;
        const height = rawH !== undefined && Number.isFinite(rawH) && rawH > b.height ? rawH : undefined;
        if (width !== undefined || height !== undefined) {
            rules.push({
                _tag: "Size",
                targets: [key],
                ...(width !== undefined && { width }),
                ...(height !== undefined && { height })
            });
        }
    }
    return rules.length === 0 ? undefined : { rules };
};
/** The document, its drawing and the changes landed lately, as committed now. */
export const baseOf = (live) => ({
    doc: live.doc.value,
    drawn: live.drawn.value,
    landed: live.landed.value
});
/** The mailbox's message to rebase the drag in hand. */
export const REBASE = { _tag: "Rebase" };
/** The document and its drawing as committed now, read in one transaction. */
const standing = (live) => Effect.tx(Effect.all([TxRef.get(live.doc), TxRef.get(live.drawn)], { concurrency: 1 }));
/**
 * Draws every form of the document as committed, while the board is drawn at no width (`ViewAdapter.forms`, which a
 * view's render reads, plainly): again only when the document's model or look moved, and kept only while the document
 * still holds what they were drawn from and the board still has no width. A board drawn at a width keeps none.
 */
export const formed = (live) => Effect.gen(function* () {
    const [doc, drawn] = yield* standing(live);
    if (drawn.width !== undefined) {
        live.forms = undefined;
        return;
    }
    const was = live.forms;
    if (was !== undefined && was.model === doc.model && was.look === doc.look)
        return;
    const all = yield* Effect.provideContext(Diagram.responsive(live.diagram, doc.model, { look: doc.look, min: 320, max: 1440 }), live.services);
    const [now, still] = yield* standing(live);
    if (still.width !== undefined || now.model !== doc.model || now.look !== doc.look)
        return yield* formed(live);
    live.forms = {
        model: doc.model,
        look: doc.look,
        forms: Array.map(all, (d) => ({ from: d.from, scene: d.drawn.scene }))
    };
});
/**
 * Where a board keeps its live context for the board's own functions that replay or host it (`Board.cast`, `host`,
 * `landed`): a field of the board's own, which a copy, a spread or a forwarding proxy of the board keeps. A view reads
 * a board only through its `viewAdapter`.
 */
export const LIVE = /*#__PURE__*/ Symbol("effect-diagram/board/Live");
const isLive = (u) => Predicate.hasProperty(u, "doc") && Predicate.hasProperty(u, "diagram") && Predicate.hasProperty(u, "ref");
/** The live context behind a board, or a defect: only `Board.make` makes a board. */
export const liveOf = (board) => Option.getOrThrowWith(Option.liftPredicate(Predicate.hasProperty(board, LIVE) ? board[LIVE] : undefined, isLive), () => new Error("a board's live context is made by Board.make"));
export const syncLatch = (live) => {
    if (live.pending === 0 && !live.busy)
        live.settled.openUnsafe();
    else
        live.settled.closeUnsafe();
};
/**
 * A drawing, each card at least as big as the page measured it on the scene before (`last`). An edit (`near`)
 * starts from that scene, so it moves only what it must; a re-form draws as a fresh board does.
 */
export const draw = (live, model, look, width, last, near = false) => Effect.map(drawOf(live, model, look, width, last, near), (drawn) => (live.cost.draws++, drawn));
/** A drawing as `draw` makes it, not counted among the board's draws: what a film of the board lands a drop with. */
export const drawOf = (live, model, look, width, last, near = false) => Diagram.drawTotal(live.diagram, model, {
    look,
    width,
    previous: near ? last : undefined,
    layout: last && sized(last, live.sizes)
}).pipe(Effect.provideContext(live.services));
/** Ends the held drag, if any, without playing a transition: its scope closed, its session with it. */
export const abortDrag = (live) => Effect.suspend(() => {
    const h = live.held;
    if (h === undefined)
        return Effect.void;
    live.held = undefined;
    return h.phase._tag === "Dragging" ? ScopedRef.set(live.drag, Effect.succeedNone) : Effect.void;
});
/** The middle of a part's main mark: where the keys pick the part up, and a press tests whether it moves. */
export const middle = (scene, part) => {
    const m = Drag.mainMarks(scene).get(part);
    if (m === undefined)
        return undefined;
    const b = Scene.bounds([m]);
    return { x: b.x + 0.5 * b.width, y: b.y + 0.5 * b.height };
};
/**
 * The part's drag for a press at `at` (a scene point) and how many actions it reaches; undefined where none of them
 * changes the model (as `Diagram.moves` leaves out `stay`).
 */
export const pressed = (live, s, part, at) => {
    const spec = live.target.specAt(s.model, s.scene, part, at);
    const reached = Drag.reach(spec, live.target);
    return Array.some(reached, (choice) => choice.patch.length > 0) ? { spec, reached: reached.length } : undefined;
};
/** Whether a part moves, pressed at its centre; kept for the scene, so a walk tests each part once while drawn. */
export const movable = (live, s, part) => {
    const known = live.moves?.scene === s.scene ? live.moves.known : new Map();
    live.moves = { scene: s.scene, known };
    const was = known.get(part);
    if (was !== undefined)
        return was;
    const moves = pressed(live, s, part, middle(s.scene, part) ?? { x: 0, y: 0 }) !== undefined;
    known.set(part, moves);
    return moves;
};
/** Says `words` aloud under `key` (`drag`, `selection` or `zoom`, each throttled on its own); none says nothing. */
export const say = (live, words, key) => words === "" ? Effect.void : live.voice.announce(words, { key });
/**
 * What a change of the selection says once it is published, as the board's view said it till M2: the part now selected
 * (pinned where presses pin, and how Space takes it where it moves), or a pin let go. A change that begins or ends a
 * drag says nothing of the selection: the drag says its own words. Whether the part moves asks the page's drags, which
 * may throw: the words go unsaid and the defect is logged, the state published all the same.
 */
const told = (live, before, now) => {
    const [was, part] = [before.selection[0], now.selection[0]];
    const pin = live.options.pin === true;
    if (part === was || before.interaction._tag === "Dragging" || now.interaction._tag === "Dragging") {
        return Effect.void;
    }
    if (part === undefined) {
        return pin && was !== undefined ? say(live, unpinned(labelOf(before.scene, was)), "selection") : Effect.void;
    }
    return Effect.catchDefect(Effect.suspend(() => say(live, selected(labelOf(now.scene, part), pin, !pin && movable(live, now, part)), "selection")), (defect) => Effect.logError("A board's words for its selection died: they go unsaid", defect));
};
/**
 * The state as a view reads it: the document and its drawing as committed, and the camera, over the view's own (`s`'s
 * selection and interaction). A part the scene no longer draws is let go: unselected, no longer hovered; a drag no
 * longer held shows as idle once its end is settled: its drop's own commit, or the end itself (`ending`).
 */
const project = (live, s) => {
    const doc = live.doc.value;
    const drawn = live.drawn.value;
    const present = s.scene === drawn.scene ? undefined : presentParts(drawn.scene);
    const kept = (part) => present === undefined || present.has(part);
    const i = s.interaction;
    const gone = (i._tag === "Dragging" && live.held === undefined && !live.ending) ||
        (i._tag === "Hover" && !kept(i.part));
    return {
        ...s,
        model: doc.model,
        look: doc.look,
        version: doc.version,
        hlc: doc.hlc,
        canUndo: doc.history.done.length > 0,
        canRedo: doc.history.undone.length > 0,
        scene: drawn.scene,
        problems: drawn.problems,
        width: drawn.width,
        camera: SubscriptionRef.getUnsafe(live.camera),
        selection: present === undefined ? s.selection : Array.filter(s.selection, kept),
        interaction: gone ? IDLE : i
    };
};
/**
 * A drag in hand made against a version a change has since landed on goes to the mailbox to be rebased onto the
 * document now (`input.ts`), in order with the inputs, once.
 */
export const due = (live) => {
    const h = live.held;
    if (h === undefined || h.phase._tag !== "Dragging" || h.rebasing || h.baseVersion === live.doc.value.version)
        return;
    h.rebasing = true;
    live.pending += 1;
    syncLatch(live);
    Queue.offerUnsafe(live.mailbox, REBASE);
};
/**
 * A camera that frames the scene on screen as drawn follows the drawing to the scene it is published with, the camera
 * it moves to kept as the board's own (`Live.own`); any other camera is left as it is, unpublished.
 */
const framing = (live) => Effect.suspend(() => {
    const [shown, next] = [SubscriptionRef.getUnsafe(live.ref).scene, live.drawn.value.scene];
    if (shown === next)
        return Effect.void;
    return SubscriptionRef.updateSome(live.camera, (c) => {
        if (!atHome(c, shown))
            return Option.none();
        const framed = home(next);
        live.own.add(framed);
        return Option.some(framed);
    });
});
/** The part a state hovers, or none. */
const hovered = (s) => (s.interaction._tag === "Hover" ? s.interaction.part : undefined);
/**
 * The hover under the mouse's last point (`Pointers.mouse`), read through a state's own camera: the part there, or
 * none. The state's own interaction where the mouse has no point (none has moved, or it left the box) or a part is in
 * hand: pressed, dragged, or let go and not yet ended.
 */
const underMouse = (live, s) => {
    const mouse = live.pointers.mouse;
    if (mouse === undefined || live.held !== undefined || s.interaction._tag === "Dragging")
        return s.interaction;
    const part = Option.getOrUndefined(Scene.hit(s.scene, sceneAt(live.dragCamera(s.camera, s.scene), mouse.at)))?.part;
    return part === undefined ? IDLE : { _tag: "Hover", part };
};
/**
 * Writes the state from the committed document and its drawing, as `publish` and `rehover` ask: the camera moved and
 * the hover read in the same step, under the state's lock. The state before, the state asked, and the state now.
 */
const write = (live, ask) => Effect.gen(function* () {
    const { camera, next, quiet = false } = ask;
    if (next?.selection !== undefined && !quiet)
        live.press = undefined;
    due(live);
    yield* framing(live);
    const moved = camera === undefined ? Effect.void : (live.own.add(camera), SubscriptionRef.set(live.camera, camera));
    const [before, asked, now] = yield* SubscriptionRef.modifyEffect(live.ref, (s) => Effect.map(moved, () => {
        const asked = next === undefined ? s : { ...s, ...next };
        const projected = project(live, asked);
        const now = ask.rehover === true ? { ...projected, interaction: underMouse(live, projected) } : projected;
        return [[s, asked, now], now];
    }));
    if (!quiet)
        yield* told(live, before, now);
    return [before, asked, now];
});
/**
 * Publishes the state from the committed document and its drawing, with `next`'s changes to the view's own: it and
 * `rehover` are the only ways the state is written, so it never holds a model the document does not. A drag in hand
 * made against an older version is sent to be rebased, and a change of the selection is said (`told`), but a press's
 * own (`quiet`), which is said once the press lands (`saySelection`). A selection set otherwise ends the press's hold
 * on it (`Live.press`). Says whether the part under the mouse went with the scene.
 */
export const publish = (live, next, quiet = false) => Effect.map(write(live, { next, quiet }), ([, asked, now]) => asked.interaction._tag === "Hover" && now.interaction._tag !== "Hover");
/** Publishes the state with `next`'s changes to the view's own (selection, interaction); a press's own `quiet`. */
export const set = (live, next, quiet = false) => Effect.asVoid(publish(live, next, quiet));
/**
 * The camera moved, and the hover read again under the mouse's last point (`Pointers.mouse`) through it: the part there,
 * or none, published with the camera moved to `camera` where given, in the same step, under the state's lock, so no
 * state shows the camera moved and the hover left behind (the camera's follower, `board.ts`, woken by the move, passes
 * over it: `Live.own`). The page is told (`Hovered`) where the part changed. With no mouse, or a part in hand,
 * the hover is left as it is: a touch never hovers.
 */
export const rehover = (live, camera) => Effect.gen(function* () {
    const [before, , now] = yield* write(live, { camera, rehover: true });
    const part = hovered(now);
    if (part !== hovered(before))
        yield* tell(live, { _tag: "Hovered", part: Option.fromUndefinedOr(part) });
});
/** Says a press's change of the selection as the press lands (`input.ts`): from `before`, the selection before it. */
export const saySelection = (live, before) => Effect.flatMap(SubscriptionRef.get(live.ref), (now) => told(live, { ...now, selection: before }, now));
export const emit = (live, scene) => Effect.suspend(() => (live.onScreen = scene, live.log?.frames.push(scene), PubSub.publish(live.frames, scene)));
/** An event in the log, in the transaction it is told in. */
export const logged = (live, event) => live.log === undefined ? Effect.void : Effect.asVoid(TxQueue.offer(live.log.events, event));
/** Tells an event on the bus, and logs it, in one transaction. */
export const tell = (live, event) => Effect.tx(Effect.andThen(TxPubSub.publish(live.bus, event), logged(live, event)));
/**
 * The boards whose drag's drop the fiber lands (`input.ts`'s `decided`): a commit there that moves the document's
 * version is the drop's own, and settles the drag's end as landed (`Live.ending`). The fiber's own, so another's
 * change landing while the drop waits in `accept` settles nothing.
 */
export class Dropping extends /*#__PURE__*/ Context.Reference("~effect-diagram/board/Dropping", { defaultValue: () => [] }) {
}
/** `effect` run as the fiber that lands `live`'s drop (`Dropping`). */
export const dropping = (live, effect) => Effect.gen(function* () {
    return yield* Effect.provideService(effect, Dropping, [...(yield* Dropping), live]);
});
/** The transaction, and whether it moved the document's version: a change it landed. */
const moving = (live, transaction) => {
    const version = Effect.map(TxRef.get(live.doc), (doc) => doc.version);
    return Effect.tx(Effect.gen(function* () {
        const was = yield* version;
        const value = yield* transaction;
        return { value, moved: (yield* version) !== was };
    }));
};
/**
 * Runs a commit's transaction, then publishes the state from what it left, whatever its exit: an interrupt in the
 * transaction or just after it leaves the state agreeing with the document. A board with no width draws its forms
 * first (`formed`), so a view that reads the state reads the forms of its document. A change the fiber lands for the
 * drag's drop settles the drag's end first (`Dropping`), so the state shows the drag ended in the drop's own commit.
 * Says, beside the transaction's answer, whether the part under the mouse went with the scene.
 */
export const committing = (live, transaction) => Effect.suspend(() => {
    const told = { hoverGone: false };
    return Effect.map(Effect.onExit(Effect.tap(moving(live, transaction), () => formed(live)), (exit) => Effect.gen(function* () {
        const drops = Exit.isSuccess(exit) && exit.value.moved && (yield* Dropping).includes(live);
        if (drops)
            live.ending = false;
        told.hoverGone = yield* publish(live);
    })), ({ value }) => ({ value, hoverGone: told.hoverGone }));
});
/** Shows a film's picture over the board (`Board.host`'s screen). */
export const show = (live, picture) => Effect.suspend(() => (live.shown = picture, Effect.asVoid(PubSub.publish(live.shows, picture))));
/** Waits until every input offered so far is handled. */
export const handled = (live) => Effect.andThen(Effect.yieldNow, live.settled.await);
