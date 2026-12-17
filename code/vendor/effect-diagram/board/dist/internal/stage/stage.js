/**
 * The stage's runtime (`Stage.make`, contract C4). One fiber, the stage's actor, owns its memory: the state and its
 * drawing, the camera, the tools and the drag in hand. It reads a mailbox in order: the inputs and the new states, each
 * answered once handled, and the previews of the drag in hand, which a fiber of that drag's own forwards there. A drag
 * lives in a scope of its own forked from the stage's, one at a time, and closing that scope ends it and its forwarder,
 * so a preview read late never shows over what came after (the actor also checks the drag it names is still in hand).
 * In each turn the interaction changes last, so a reader who sees it change sees the scene and state that go with it.
 * A clip plays in a fiber of the stage's films, on the motion services the stage was made with; a press ends the
 * films and starts its drag from the scene they left on screen, which is also what it hits. The drag owns the screen
 * while it is in hand: a clip begun then shows nothing.
 */
import * as Drag from "@effect-diagram/drag/Drag";
import { FrameClock } from "@effect-diagram/motion/FrameClock";
import * as Motion from "@effect-diagram/motion/Motion";
import * as Player from "@effect-diagram/motion/Player";
import * as Preferences from "@effect-diagram/motion/Preferences";
import * as Camera from "@effect-diagram/scene/Camera";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FiberSet from "effect/FiberSet";
import * as Inspectable from "effect/Inspectable";
import * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
import * as PubSub from "effect/PubSub";
import * as Queue from "effect/Queue";
import * as Scope from "effect/Scope";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as A11y from "../board/a11y.js";
import { ended, holding, labelOf, percentOf, selected, zoomed } from "../board/words.js";
import { cameraAfter, isZoomKey, toScene, toView } from "./camera.js";
import * as Pointers from "./pointers.js";
import { TypeId } from "./stageTypes.js";
/** A drag takes the screen: the clips playing end, and none begun from now on shows a frame until it gives it back. */
const holdScreen = (films) => films.lock.withPermits(1)(Effect.andThen(Effect.sync(() => (films.held = true)), FiberSet.clear(films.plays)));
/** The drag gives the screen back: a clip begun from now on plays. */
const freeScreen = (films) => Effect.sync(() => (films.held = false));
const IDLE = { _tag: "Idle" };
/** A rebase's decision on `setState`: the drag goes on from the new state, its choices listed again at the pointer. */
const REGENERATE = { decide: () => ({ _tag: "Regenerate" }) };
/** The arrows' directions, in view px. */
const DIRS = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }
};
/** A scene on screen and on `frames`: each change once, the same scene shown twice in a row published once. */
const show = (shown, scene) => Effect.flatMap(SubscriptionRef.get(shown.scene), (now) => now === scene
    ? Effect.void
    : Effect.andThen(SubscriptionRef.set(shown.scene, scene), PubSub.publish(shown.frames, scene)));
const interact = (shown, next) => SubscriptionRef.set(shown.interaction, next);
/** Says `words` under `key` through the page's announcer, if it gave one; none, or no words, says nothing. */
const say = (a, words, key) => Option.match(a.voice, {
    onNone: () => Effect.void,
    onSome: (voice) => (words === "" ? Effect.void : voice.announce(words, { key }))
});
/**
 * A preview's words, said where they are new: the label of the action a drop would land (`Target.labelOf`, none
 * without one), else how the part is held (by its body, or by the end the keys took).
 */
const spoken = (a, h, preview) => {
    const words = Option.match(preview.choice, {
        onNone: () => holding(h.label, h.end),
        onSome: (action) => a.target.labelOf?.(action) ?? ""
    });
    if (words === h.said)
        return Effect.void;
    h.said = words;
    return say(a, words, "drag");
};
/** `next` drawn from the state's drawing, made the stage's state and shown; false where its drawing fails (refused). */
const draw = (a, next) => Effect.gen(function* () {
    const scene = yield* Effect.option(a.target.render(next, a.drawn));
    if (Option.isNone(scene))
        return false;
    a.state = next;
    a.drawn = scene.value;
    yield* SubscriptionRef.set(a.shown.state, next);
    yield* show(a.shown, scene.value);
    return true;
});
/** The part whose mark is under a view point, on the scene on screen. */
const partAt = (a, at) => Effect.map(SubscriptionRef.get(a.shown.scene), (scene) => Option.getOrUndefined(Option.flatMap(Scene.hit(scene, toScene(a.view, at)), (m) => Option.fromUndefinedOr(m.part))));
/** The middle of a part's main mark, in the scene's space: where the keys pick a part up. */
const middle = (scene, part) => {
    const m = Drag.mainMarks(scene).get(part);
    if (m === undefined)
        return undefined;
    const b = Scene.bounds([m]);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/**
 * Starts a drag of `part`, pressed at `sample`, in a scope of its own; its previews are forwarded to the mailbox. The
 * clips playing end first, and the drag starts from the scene they left on screen, so no mark jumps; it holds the
 * screen until it is over (a press that fails before the drag is in hand gives it back).
 */
const press = (a, part, sample, hand = {}) => Effect.onError(pressed(a, part, sample, hand), () => (a.held === undefined ? freeScreen(a.films) : Effect.void));
const pressed = (a, part, sample, hand) => Effect.gen(function* () {
    yield* holdScreen(a.films);
    const scene = yield* SubscriptionRef.get(a.shown.scene);
    const scope = yield* Scope.fork(a.scope);
    const session = yield* Drag.start(a.target, {
        state: a.state,
        scene,
        part,
        pointer: sample,
        camera: a.view
    }).pipe(Scope.provide(scope));
    const first = yield* session.latest;
    const held = {
        part,
        pointer: hand.pointer,
        session,
        scope,
        last: sample,
        shown: first,
        label: labelOf(scene, part),
        end: hand.end,
        said: undefined
    };
    a.held = held;
    yield* Stream.runForEach(session.previews, (preview) => Queue.offer(a.mailbox, { _tag: "Preview", held, preview }))
        .pipe(Effect.forkIn(scope));
    yield* show(a.shown, first.scene);
    yield* spoken(a, held, first);
    yield* interact(a.shown, { _tag: "Dragging", part, preview: first });
});
/**
 * A preview of the drag in hand, shown and said, its interaction last; one of a drag no longer in hand, or shown
 * already, is passed over.
 */
const previewed = (a, held, preview) => {
    if (a.held !== held || held.shown === preview)
        return Effect.void;
    held.shown = preview;
    return Effect.andThen(Effect.andThen(show(a.shown, preview.scene), spoken(a, held, preview)), interact(a.shown, { _tag: "Dragging", part: held.part, preview }));
};
/**
 * A drag over, however it ended: its scope closed, and the drawing of the state the stage has shown, idle; the screen
 * given back. A switch of ends leaves the interaction holding the line, for the press of its other end (`switched`).
 */
const after = (a, h, switching) => Effect.gen(function* () {
    yield* Scope.close(h.scope, Exit.void);
    yield* show(a.shown, a.drawn);
    if (!switching)
        yield* interact(a.shown, IDLE);
    yield* freeScreen(a.films);
});
/**
 * Ends the drag in hand: a drop lands its action through `apply` and draws it; a cancel, or a refusal, puts back, and
 * it is said so: dropped where it landed, else put back (a switch of ends is a cancel the next press speaks for).
 * Ended however it ends, the page's code failing too (`apply`, the drawing): what it lands is shown, else the state's
 * drawing as it was, and the stage is idle, the defect told to the caller.
 */
const end = (a, h, how) => Effect.ensuring(Effect.gen(function* () {
    a.held = undefined;
    const choice = how === "drop" ? yield* h.session.drop : yield* Effect.as(h.session.cancel, Option.none());
    yield* Scope.close(h.scope, Exit.void);
    const next = Option.flatMap(choice, (action) => a.target.apply(a.state, action));
    const landed = Option.isSome(next) && (yield* draw(a, next.value));
    if (how !== "switch")
        yield* say(a, ended(h.label, landed), "drag");
}), after(a, h, how === "switch"));
/** A sample given to the drag in hand. */
const moved = (h, sample) => {
    h.last = sample;
    return h.session.move(sample);
};
/** The part under the pointer, as `Hover`, or `Idle` over nothing: set only when it changes. */
const hover = (a, at) => Effect.gen(function* () {
    const part = at === undefined ? undefined : yield* partAt(a, at);
    const now = yield* SubscriptionRef.get(a.shown.interaction);
    if ((now._tag === "Hover" ? now.part : undefined) === part && now._tag !== "Dragging")
        return;
    yield* interact(a.shown, part === undefined ? IDLE : { _tag: "Hover", part });
});
/** Whether a part moves: its drag, pressed at its middle, reaches some action. */
const movable = (a, part) => {
    const at = middle(a.drawn, part);
    return at !== undefined && Drag.reach(a.target.specAt(a.state, a.drawn, part, at), a.target).length > 0;
};
/** The parts the keys walk, in the scene's order: nodes and groups before edges, no decoration (as the board's). */
const partsOf = (scene) => {
    const all = Array.filter([...Drag.mainMarks(scene)], ([, m]) => m.role !== "decoration");
    return [
        ...Array.map(Array.filter(all, ([, m]) => m.role !== "edge"), ([p]) => p),
        ...Array.map(Array.filter(all, ([, m]) => m.role === "edge"), ([p]) => p)
    ];
};
/**
 * With nothing in hand, the keys walk the parts that move, as `Hover`: Tab, ArrowDown and ArrowRight to the next,
 * Shift+Tab, ArrowUp and ArrowLeft to the one before, Home to the first, End to the last; no wrap at either end.
 */
const walk = (a, key, shift) => Effect.gen(function* () {
    const parts = partsOf(a.drawn);
    const now = yield* SubscriptionRef.get(a.shown.interaction);
    const current = now._tag === "Hover" ? now.part : undefined;
    const from = Option.getOrElse(Array.findFirstIndex(parts, (p) => p === current), () => -1);
    const back = key === "ArrowUp" || key === "ArrowLeft" || key === "End" || (key === "Tab" && shift);
    const step = back ? -1 : 1;
    let i = from >= 0 && key !== "Home" && key !== "End" ? from + step : back ? parts.length - 1 : 0;
    for (let p = parts[i]; p !== undefined && !movable(a, p); p = parts[i])
        i += step;
    const next = parts[i];
    if (next === undefined || next === current)
        return;
    a.pointers.mouse = undefined;
    yield* interact(a.shown, { _tag: "Hover", part: next });
    yield* say(a, selected(labelOf(a.drawn, next), false, true), "selection");
});
/** The keys' press on `part`: at a line's `end` they take it by (as a press in its zone does), else its middle. */
const keyPress = (a, part, end) => Effect.gen(function* () {
    const scene = yield* SubscriptionRef.get(a.shown.scene);
    const at = end === undefined ? middle(scene, part) : Drag.grabPoint(scene, part, { _tag: "End", end });
    if (at === undefined)
        return;
    yield* press(a, part, Drag.sample(toView(a.view, at), 0, yield* Clock.currentTimeMillis), { end });
});
/**
 * Space or Enter with nothing in hand: the hovered part picked up at its middle on screen, held by the keys; with
 * Shift, a line at its end `from`, as a press within that end's zone takes it (D7).
 */
const pickUp = (a, shift) => Effect.flatMap(SubscriptionRef.get(a.shown.interaction), (now) => now._tag !== "Hover"
    ? Effect.void
    : keyPress(a, now.part, shift && a.target.hasEnds?.(now.part, a.state) === true ? "from" : undefined));
/**
 * Shift with Space or Enter, a line held by an end the keys took: let go unsaid, and taken by its other end (D7), the
 * interaction going straight from the one hold to the other; idle where the other end can't be taken.
 */
const switched = (a, h, by) => Effect.ensuring(Effect.andThen(end(a, h, "switch"), keyPress(a, h.part, by === "from" ? "to" : "from")), Effect.suspend(() => (a.held === undefined ? interact(a.shown, IDLE) : Effect.void)));
/** An arrow with a drag in hand: the drag's nearest target that way (`Session.towards`), one frame after its last. */
const nudge = (h, direction, big) => Option.match(h.session.towards(h.last.at, direction, big), {
    onNone: () => Effect.void,
    onSome: (to) => moved(h, Drag.sample(to, h.last.seq + 1, h.last.t + 16))
});
/**
 * The camera after a camera input, a new zoom said in whole percent; with a drag in hand the camera holds still (the
 * drag keeps its press's camera). The hover is read again under the mouse's last point (`Pointers.mouse`): the mouse
 * stays where it is on the screen as the scene moves under it, so the hover is the part now under it. A wheel's point
 * is the mouse's; a pinch's and a key are not. With no mouse, the hover stays as it is: a touch never hovers.
 */
const zoom = (a, input) => {
    if (input._tag === "Wheel")
        Pointers.wheel(a.pointers, input.at);
    if (a.held !== undefined)
        return Effect.void;
    const next = cameraAfter(a.view, input, { width: a.drawn.width, height: a.drawn.height }, a.cameraOptions);
    if (next === a.view)
        return Effect.void;
    const [was, now] = [percentOf(a.view.zoom), percentOf(next.zoom)];
    a.view = next;
    const mouse = a.pointers.mouse;
    return Effect.gen(function* () {
        yield* SubscriptionRef.set(a.shown.camera, next);
        if (mouse !== undefined)
            yield* hover(a, mouse.at);
        if (now !== was)
            yield* say(a, zoomed(now), "zoom");
    });
};
const keyed = (a, input) => {
    const h = a.held;
    if (isZoomKey(input.key))
        return zoom(a, { _tag: "Key", key: input.key });
    if (input.key === "Escape")
        return h === undefined ? interact(a.shown, IDLE) : end(a, h, "cancel");
    if (input.key === "Space" || input.key === "Enter") {
        if (h === undefined)
            return pickUp(a, input.shift === true);
        return input.shift === true && h.end !== undefined ? switched(a, h, h.end) : end(a, h, "drop");
    }
    const direction = DIRS[input.key];
    // With a drag in hand the arrows move it; Tab, Home and End do nothing.
    if (h !== undefined)
        return direction === undefined ? Effect.void : nudge(h, direction, input.shift === true);
    return walk(a, input.key, input.shift === true);
};
/**
 * A pointer's input, its pointer followed first (`Pointers.track`): a press holds the part under it, the drag's own
 * pointer moves it and lets it go. With nothing in hand, only the mouse hovers: its move hovers the part under it, and
 * its cancel none; another pointer's, a touch's, changes no hover.
 */
const pointed = (a, input) => {
    const h = a.held;
    const own = h !== undefined && h.pointer === input.pointer;
    const mouse = Pointers.track(a.pointers, input) && h === undefined;
    switch (input._tag) {
        case "Down":
            return h === undefined
                ? Effect.flatMap(partAt(a, input.sample.at), (part) => part === undefined ? Effect.void : press(a, part, input.sample, { pointer: input.pointer }))
                : Effect.void;
        case "Move":
            return mouse ? hover(a, input.sample.at) : own ? moved(h, input.sample) : Effect.void;
        case "Up":
            return own ? end(a, h, "drop") : Effect.void;
        case "Cancel":
            return mouse ? hover(a, undefined) : own ? end(a, h, "cancel") : Effect.void;
    }
};
/** One input: every tool stepped with it, in the order given, then the stage's own handling. */
const handle = (a, input) => {
    a.tools = Array.map(a.tools, (t) => t.step(input));
    switch (input._tag) {
        case "Key":
            return keyed(a, input);
        case "Wheel":
        case "Pinch":
            return zoom(a, input);
        default:
            return pointed(a, input);
    }
};
/** A new state, drawn and shown; a drag in hand is rebased onto it, regenerating, and ends where the rebase aborts. */
const setState = (a, next) => Effect.gen(function* () {
    const h = a.held;
    if (h === undefined)
        return yield* draw(a, next);
    const scene = yield* Effect.option(a.target.render(next, a.drawn));
    if (Option.isNone(scene))
        return false;
    a.state = next;
    a.drawn = scene.value;
    yield* SubscriptionRef.set(a.shown.state, next);
    // The drag's next preview shows the new state; an abort (its part gone from the new drawing) ends it here.
    const rebased = yield* h.session.rebase(next, scene.value, REGENERATE);
    if (rebased.decision._tag !== "Abort")
        return true;
    a.held = undefined;
    yield* Scope.close(h.scope, Exit.void);
    yield* show(a.shown, scene.value);
    yield* interact(a.shown, IDLE);
    yield* freeScreen(a.films);
    yield* say(a, ended(h.label, false), "drag");
    return true;
});
/** Work done for a caller, answered once done: a defect reaches the caller, an interrupt answers as done. */
const reply = (work, done) => Effect.onExit(work, (exit) => Deferred.done(done, Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause) ? Exit.void : Exit.asVoid(exit)));
const turn = (a, message) => {
    switch (message._tag) {
        case "Preview":
            return previewed(a, message.held, message.preview);
        case "Input":
            // Suspended: the tools are the page's code, so one that throws fails this input, told to its caller, not the actor.
            return reply(Effect.suspend(() => handle(a, message.input)), message.done);
        case "SetState":
            return reply(setState(a, message.state), message.done);
    }
};
/** The actor: each message in turn; a defect in one ends that one, not the actor. */
const run = (a) => Effect.forever(Effect.flatMap(Queue.take(a.mailbox), (message) => Effect.exit(turn(a, message))));
/** The mailbox closed with the stage: what waits in it is answered as done, then it is shut. Synchronous, so no offer slips between. */
const close = (mailbox) => Effect.sync(() => {
    for (let m = Queue.takeUnsafe(mailbox); m !== undefined; m = Queue.takeUnsafe(mailbox)) {
        if (Exit.isSuccess(m) && m.value._tag !== "Preview")
            Deferred.doneUnsafe(m.value.done, Exit.void);
    }
    Queue.shutdownUnsafe(mailbox);
});
/** A message for the actor, answered once handled; nothing to wait for once the stage is closed. */
const ask = (mailbox, make) => Effect.gen(function* () {
    const done = yield* Deferred.make();
    if (!(yield* Queue.offer(mailbox, make(done))))
        return;
    yield* Deferred.await(done);
});
/** The motion services the stage was made with, given to a clip it plays: the frame clock, presets and preferences. */
const motionOf = /*#__PURE__*/ Effect.gen(function* () {
    const clock = yield* FrameClock;
    const presets = yield* Motion.Presets;
    const preferences = yield* Effect.serviceOption(Preferences.Preferences);
    return (effect) => {
        const pinned = effect.pipe(Effect.provideService(FrameClock, clock), Effect.provideService(Motion.Presets, presets));
        return Option.match(preferences, {
            onNone: () => pinned,
            onSome: (p) => Effect.provideService(pinned, Preferences.Preferences, p)
        });
    };
});
/**
 * A clip played on the stage's frames, in a player of its own, until it settles. The player's frames are shown as they
 * come, each whole; once it settles, its last frame (the player keeps it) is shown if it was not already. A pause is
 * the barrier that lets the settling update publish its frame first.
 */
const play = (shown, clip) => Effect.scoped(Effect.gen(function* () {
    const player = yield* Player.make(clip);
    let last;
    const forwarding = yield* Stream.runForEach(player.frames, (scene) => {
        last = scene;
        return Effect.uninterruptible(show(shown, scene));
    }).pipe(Effect.forkScoped);
    yield* player.awaitSettled;
    yield* player.pause;
    yield* Fiber.interrupt(forwarding);
    const final = yield* Stream.runHead(player.frames);
    if (Option.isSome(final) && final.value !== last)
        yield* show(shown, final.value);
}));
/** A clip started in a fiber of the stage's films; none while a drag holds the screen. */
const started = (shown, films, motion, clip) => films.lock.withPermits(1)(Effect.suspend(() => (films.held ? Effect.undefined : FiberSet.run(films.plays, motion(play(shown, clip))))));
/**
 * A clip played as `play` plays it, in a fiber of the stage's films, which a press ends: the caller's `play` completes
 * then, as it does once the clip settles. Begun while a drag holds the screen, it shows nothing and completes at once.
 * A caller interrupted ends its clip too, and a defect in the clip reaches it.
 */
const played = (shown, films, motion) => (clip) => Effect.uninterruptibleMask((restore) => Effect.flatMap(started(shown, films, motion, clip), (fiber) => fiber === undefined ? Effect.void : Effect.onInterrupt(restore(Effect.flatMap(Fiber.await(fiber), (exit) => Exit.isSuccess(exit) || Cause.hasInterruptsOnly(exit.cause) ? Effect.void : Effect.failCause(exit.cause))), () => Fiber.interrupt(fiber))));
const json = (stage) => ({
    _id: "Stage",
    state: SubscriptionRef.getUnsafe(stage.state),
    camera: SubscriptionRef.getUnsafe(stage.camera),
    interaction: SubscriptionRef.getUnsafe(stage.interaction)._tag
});
class StageImpl extends Pipeable.Class {
    [TypeId] = TypeId;
    state;
    scene;
    camera;
    interaction;
    frames;
    input;
    setState;
    play;
    constructor(shown, mailbox, play) {
        super();
        this.state = shown.state;
        this.scene = shown.scene;
        this.camera = shown.camera;
        this.interaction = shown.interaction;
        this.frames = Stream.fromPubSub(shown.frames);
        this.input = (input) => ask(mailbox, (done) => ({ _tag: "Input", input, done }));
        this.setState = (state) => ask(mailbox, (done) => ({ _tag: "SetState", state, done }));
        this.play = play;
    }
    toJSON() {
        return json(this);
    }
    toString() {
        return Inspectable.toStringUnknown(json(this));
    }
    [Inspectable.NodeInspectSymbol]() {
        return json(this);
    }
}
/** A stage for `options.state`, drawn from `options.scene` (an empty 0 × 0 scene unless given); its actor runs in the scope. */
export const make = (options) => Effect.gen(function* () {
    const scope = yield* Effect.scope;
    const first = yield* options.target.render(options.state, options.scene ?? Scene.empty(0, 0));
    const shown = {
        state: yield* SubscriptionRef.make(options.state),
        scene: yield* SubscriptionRef.make(first),
        camera: yield* SubscriptionRef.make(Camera.identity),
        interaction: yield* SubscriptionRef.make(IDLE),
        frames: yield* PubSub.unbounded()
    };
    const mailbox = yield* Queue.unbounded();
    const films = { plays: yield* FiberSet.make(), lock: yield* Semaphore.make(1), held: false };
    const actor = {
        target: options.target,
        cameraOptions: options.camera,
        shown,
        scope,
        mailbox,
        films,
        state: options.state,
        drawn: first,
        view: Camera.identity,
        tools: Array.map(options.tools ?? [], (t) => t.start()),
        held: undefined,
        pointers: Pointers.make(),
        voice: yield* Effect.serviceOption(A11y.Announcer)
    };
    // Added before the actor is forked, so it runs after the actor is stopped.
    yield* Scope.addFinalizer(scope, Effect.andThen(close(mailbox), PubSub.shutdown(shown.frames)));
    yield* Effect.forkIn(run(actor), scope);
    return new StageImpl(shown, mailbox, played(shown, films, yield* motionOf));
});
