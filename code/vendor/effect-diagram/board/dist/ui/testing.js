import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as TestClock from "effect/testing/TestClock";
import { Html } from "effect/ui/html";
import { TestAnimationFrames } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import * as Board from "../Board.js";
import * as BoardView from "../BoardView.js";
import { toScene, viewportOf } from "../internal/board/space.js";
import { Gesture, TrackGestures } from "./board/gestures.js";
import * as Hands from "./hands.js";
const KEY = { code: "", shift: false, ctrl: false, alt: false, meta: false, composing: false, repeat: false };
const FOCUS = { focusVisible: true };
const POINTER = { button: 0, shift: false, ctrl: false, alt: false, meta: false, pointerId: 1, pointerType: "mouse" };
/** An element's attributes, those it has. */
const attrsOf = (node) => node?._tag !== "Element"
    ? {}
    : Record.fromEntries(Array.filter(Record.toEntries(node.attrs), (e) => e[1] !== undefined));
const collect = (node, out) => {
    if (node._tag !== "Element")
        return;
    const id = node.attrs["data-mark"];
    if (id !== undefined)
        out.set(id, attrsOf(node));
    for (const child of node.children)
        collect(child, out);
};
/** The drawing's `svg` elements: the forms, the drawing and a film's, not a plugin's. */
const DRAWN = /*#__PURE__*/ Locator.and(
/*#__PURE__*/ Locator.tag("svg"), 
/*#__PURE__*/ Locator.not(
/*#__PURE__*/ Locator.inside(/*#__PURE__*/ Locator.attr("data-ed-plugin"), /*#__PURE__*/ Locator.tag("svg"))));
const COVER = /*#__PURE__*/ Locator.attr("data-ed-cover");
/**
 * Mounts a board for a model in a board's view on the test host, for the life of the scope. Provide
 * `TestHost.layer()` and `TestAnimationFrames.layer` beside the text layers; time moves on the TestClock.
 * @stability experimental
 */
export const make = (diagram) => (model, options) => Effect.flatMap(Board.makeRecorded(diagram)(model, options), (recorded) => mount(recorded, BoardView.make(recorded.board, { scheme: options?.scheme, label: options?.label, plugins: options?.plugins })));
/**
 * Mounts a view of a board that `Board.makeRecorded` made on the test host, for the life of the scope: the view as a
 * page makes it, such as `BoardView.make` over the board, or over a wrapper of its adapter. The board outlives the
 * mount, so a view mounted after it reads the board as the last one left it. Provide `TestHost.layer()` and
 * `TestAnimationFrames.layer`; time moves on the TestClock.
 * @stability experimental
 */
export const mount = (recorded, view) => Effect.gen(function* () {
    const { board } = recorded;
    const host = yield* TestHost.TestHost;
    const context = yield* Effect.context();
    const Page = Html.component({ name: "TestBoard", model: Schema.Null, message: Schema.Never }).make({
        init: () => null,
        update: ($) => $.model,
        view: (h) => view(h)
    });
    const root = yield* TestHost.mount(Page, {});
    const ui = Effect.provide(TestHost.settle, context);
    let frameCount = 0;
    const syncFrames = Effect.tap(recorded.frames, (f) => Effect.sync(() => void (frameCount = f.length)));
    const settle = Effect.all([ui, recorded.settle, ui, recorded.settle, ui, syncFrames], {
        concurrency: 1,
        discard: true
    });
    yield* settle;
    const counts = () => ({ ...recorded.cost(), frames: frameCount });
    let base = counts();
    const act = (send) => Effect.suspend(() => {
        base = counts();
        return Effect.andThen(send, settle);
    });
    const box = () => root.get(Locator.attr("role", "application"));
    const mountOf = (name) => {
        const node = name === TrackGestures.name ? box() : undefined;
        return Array.findFirst(host.host.mounts(), (m) => m.mount.name === name && (node === undefined || m.node === node));
    };
    const unmounted = (name) => Effect.die(new Error(`the view's ${name} mount is not mounted`));
    // What a mount reports, in order, which the view maps to its messages; answers queue, so they need no settle
    // between them. The gesture mount is the one on the board's box.
    const tell = (name, values) => Effect.suspend(() => {
        const mount = mountOf(name);
        if (Option.isNone(mount))
            return unmounted(name);
        for (const value of values)
            mount.value.answer(value);
        return Effect.void;
    });
    const answer = (...gestures) => tell(TrackGestures.name, gestures);
    const pointer = (phase, at) => Gesture[phase]({ ...at, pointer: 1 });
    const marks = () => {
        const out = new Map();
        const covers = root.all(COVER);
        for (const node of covers.length > 0 ? covers : root.all(DRAWN))
            collect(node, out);
        return out;
    };
    // What the view drew at a point, as a browser hits the drawing: the topmost mark there, by the board's scene read
    // through its camera, and the style the view gave it.
    const drawnAt = (at) => {
        const s = SubscriptionRef.getUnsafe(board.state);
        return Option.match(Scene.hit(s.scene, toScene(s, at), 0), {
            onNone: () => undefined,
            onSome: (mark) => marks().get(mark.id)?.["style"]
        });
    };
    // What the hands' mount reports while a late step holds it, for the view's mount once the TestClock moves on.
    let held;
    // With a DOM, the browser's events at the view's own gesture mount, which goes on to the one on the board's box.
    const hands = Hands.hasDom()
        ? yield* Hands.make((gesture) => held === undefined
            ? Option.map(mountOf(TrackGestures.name), (m) => m.answer(gesture))
            : held.push(gesture), () => Hands.argsOf(Option.getOrUndefined(mountOf(TrackGestures.name))?.mount.args), drawnAt, () => viewportOf(SubscriptionRef.getUnsafe(board.state).scene))
        : undefined;
    // A step whose report the view takes `late` ms on: the hands' mount hears its events now, and what it reports is
    // held while the TestClock moves on, then given to the view's mount.
    const later = (late, fired) => late <= 0 ? fired : Effect.gen(function* () {
        const taken = [];
        held = taken;
        yield* Effect.ensuring(Effect.andThen(fired, ui), Effect.sync(() => (held = undefined)));
        yield* TestClock.adjust(late);
        yield* answer(...taken);
    });
    const byHand = (fired, answered) => Effect.suspend(() => {
        if (hands === undefined)
            return answered();
        return Option.isNone(mountOf(TrackGestures.name)) ? unmounted(TrackGestures.name) : fired(hands);
    });
    // A finger's step, or the page's scroll: the mount's reading of them has no stand-in, so with no DOM it dies.
    const byDom = (fired) => act(byHand(fired, () => Effect.die(new Error("TestBoard's fingers and the page's scroll need a DOM: the gesture mount reads them"))));
    // A press lands on what covers the board there first, then on the board's box, as the browser's event bubbles.
    const pressCovers = (at) => Effect.sync(() => {
        for (const cover of root.all(COVER)) {
            Locator.fire(cover, "pointerdown", { ...POINTER, ...at });
        }
    });
    const fire = (key, ctrl = false, shift = false) => Effect.sync(() => Locator.fire(box(), "keydown", { ...KEY, key, ctrl, shift }));
    return {
        board,
        page: root,
        press: (at) => act(Effect.andThen(pressCovers(at), byHand((h) => h.press(at), () => answer(pointer("Down", at), pointer("Up", at))))),
        drag: (from, to, steps = 8) => Effect.gen(function* () {
            const n = Math.max(1, steps);
            yield* act(Effect.andThen(pressCovers(from), byHand((h) => h.down(from), () => answer(pointer("Down", from)))));
            const start = base;
            for (let i = 1; i <= n; i++) {
                const at = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n };
                yield* act(byHand((h) => h.move(at), () => answer(pointer("Move", at))));
            }
            yield* act(byHand((h) => h.up(to), () => answer(pointer("Up", to))));
            base = start;
        }),
        down: (at) => act(Effect.andThen(pressCovers(at), byHand((h) => h.down(at), () => answer(pointer("Down", at))))),
        move: (at, options) => {
            const late = Math.max(0, options?.late ?? 0);
            const merged = options?.merged ?? [];
            // With no DOM, the mount's report: the move at the TestClock's now, each merged point `before` ms before it.
            const answered = () => Effect.flatMap(Clock.currentTimeMillis, (now) => {
                const coalesced = Array.map(merged, (m) => ({ ...m.at, t: now - m.before }));
                const moved = Gesture.Move({ ...at, pointer: 1, t: now, ...(merged.length === 0 ? {} : { coalesced }) });
                return late > 0 ? Effect.andThen(TestClock.adjust(late), answer(moved)) : answer(moved);
            });
            return act(byHand((h) => later(late, h.move(at, merged)), answered));
        },
        up: (at) => act(byHand((h) => h.up(at), () => answer(pointer("Up", at)))),
        key: (key, shift = false) => act(fire(key === "Space" ? " " : key, false, shift)),
        resize: (width, sizes) => act(answer(Gesture.Measured({ width, sizes: sizes ?? {} }))),
        frame: (delta = 16) => act(TestClock.adjust(delta).pipe(Effect.andThen(Effect.provide(TestAnimationFrames.fire(delta), context)))),
        marks,
        svg: () => attrsOf(root.all(DRAWN)[0]),
        hover: (at) => act(byHand((h) => h.hover(at), () => answer(pointer("Move", at)))),
        wheel: (at, deltaY, key = "Control") => act(byHand((h) => h.wheel(at, deltaY, key), () => answer(Gesture.Wheel({ ...at, deltaX: 0, deltaY, ctrl: key === "Control", meta: key === "Command" })))),
        scroll: (at, by) => act(byHand((h) => h.scroll(at, by), () => answer(Gesture.Wheel({ ...at, deltaX: by.x, deltaY: by.y, ctrl: false, meta: false })))),
        pinch: (at, by) => act(byHand((h) => h.pinch(at, by), () => answer(Gesture.Pinch({ ...at, scale: by })))),
        touchDown: (at) => byDom((h) => h.touchDown(at)),
        touchMove: (at) => byDom((h) => h.touchMove(at)),
        touchUp: (at) => byDom((h) => h.touchUp(at)),
        scrollPage: (by) => byDom((h) => h.scrollPage(by)),
        zoomKey: (key) => act(fire(key)),
        copy: act(fire("c", true)),
        focus: act(Effect.sync(() => Locator.fire(box(), "focus", FOCUS))),
        click: (locator) => act(Effect.sync(() => Locator.fire(root.get(locator), "click", {}))),
        answer: (mount, ...values) => act(tell(mount, values)),
        said: () => Locator.textOf(root.get(Locator.attr("role", "status"))),
        camera: () => SubscriptionRef.getUnsafe(board.camera),
        cost: () => {
            const now = counts();
            return { draws: now.draws - base.draws, frames: now.frames - base.frames, states: now.reached };
        }
    };
});
