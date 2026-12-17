import * as Drag from "@effect-diagram/drag/Drag";
import * as Film from "@effect-diagram/motion/Film";
import * as Look from "@effect-diagram/scene/Look";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Exit from "effect/Exit";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { boardKey } from "./host.js";
import { pressedAt } from "./input.js";
import { drawOf, liveOf, middle, pressed } from "./live.js";
import { lasts, moverOf } from "./move.js";
import { changeOf, keep } from "./play.js";
import { apply } from "./rebase.js";
import { past } from "./space.js";
/** Whether a change still plays at a time. */
const playing = (s, t) => s.change !== undefined && t - s.change.start < s.change.duration;
/** The scene shown at a time: a change's frame then, or the scene it rests on. */
const sceneAt = (s, t) => playing(s, t) ? s.change.frame(t - s.change.start, s.scene) : Effect.succeed(s.scene);
/** The state on screen at a time: the one a character's move draws then, else the one `shown` says (`move.ts`). */
const stateAt = (s, t, shown) => playing(s, t) && s.change.state !== undefined ? s.change.state(t - s.change.start) : Effect.succeed(shown);
/**
 * The film's inputs that reach a board, frame by frame, as its pointer: what the film sends a host on each frame
 * (`Film.inputsOn`), the part held since an earlier frame carried to its holder's point (a move), then each contact
 * due, a grip pressing the board's part, a drop letting it go, a press doing both.
 */
const pointersOf = (film, options) => {
    const own = (part) => boardKey(options, part);
    const pointer = (frame, _tag, at, key) => ({
        frame,
        _tag,
        at,
        key
    });
    /** The board's pointer for a contact due on frame `i`: a grip presses it, a drop lets it go, a press does both. */
    const contact = (i, cue) => {
        const { fact, point } = cue;
        if (fact._tag !== "Held" && fact._tag !== "Dropped" && fact._tag !== "Pressed")
            return [];
        return Option.match(own(fact.part), {
            onNone: () => [],
            onSome: (key) => fact._tag === "Held"
                ? [pointer(i, "Down", point, key)]
                : fact._tag === "Dropped"
                    ? [pointer(i, "Up", point, key)]
                    : Array.flatten(Array.makeBy(fact.clicks ?? 1, () => [pointer(i, "Down", point, key), pointer(i, "Up", point, key)]))
        });
    };
    const onFrame = (i) => Effect.map(Film.inputsOn(film, i), (due) => [
        ...Option.match(due.move, { onNone: () => [], onSome: (at) => [pointer(i, "Move", at, "")] }),
        ...Array.flatMap(due.cues, (cue) => contact(i, cue))
    ]);
    return Effect.map(Effect.forEach(Array.range(0, Film.length(film) - 1), onFrame, { concurrency: 1 }), Array.flatten);
};
/** A drop landed as the board lands an edit: checked, past the page's `accept`, and drawn; none where it isn't. */
const landing = (live, s, patch) => Effect.gen(function* () {
    const next = apply(live.diagram, s, "model", patch);
    if ("error" in next)
        return Option.none();
    const accept = live.accept;
    if (accept !== undefined &&
        (yield* accept({ target: "model", patch, by: "user", next: next.model }))._tag === "Reject") {
        return Option.none();
    }
    const drawn = yield* drawOf(live, next.model, s.look, s.width, s.scene, true);
    return Option.some({ model: next.model, scene: drawn.scene });
});
/** A press: the part under it held, when the board drags it from there; none where it presses nothing that drags. */
const pressOf = (live, s, p) => {
    const at = p.at ?? middle(s.scene, p.key);
    const part = at === undefined ? undefined : pressedAt(s.scene, at);
    if (at === undefined || part === undefined)
        return undefined;
    const found = pressed(live, s, part, at);
    return found === undefined ? undefined : { part, from: at, spec: found.spec, dragged: undefined };
};
/**
 * A change to `to` from what is on screen at `t`, as the board plays a plain type's (`play.ts`): two drawings mixed,
 * the held part kept where the end draws it, or with no motion a cut.
 */
const plainTo = (r, to, motion, part, follows, t) => Effect.map(sceneAt(r.showing, t), (from) => {
    if (!r.animate)
        return { scene: to, change: undefined };
    const transition = changeOf(r.reduced, from, to, motion);
    return {
        scene: to,
        change: {
            start: t,
            duration: transition.durationMs,
            follows,
            frame: (dt, end) => Effect.succeed(keep(transition.sample(dt), end, part)),
            state: undefined
        }
    };
});
/**
 * A change of a character's state as its move, as the board plays it (`move.ts`): from the state on screen at `t` to
 * the one it goes to, each frame the character drawn in the state the move is in, then the scene it ends on. Where
 * there is nothing to move (the same state, a move of no length or of none that ends) or no move to be had, `plain`
 * plays instead.
 */
const moveTo = (live, r, mover, going, plain, t) => Effect.gen(function* () {
    const from = yield* stateAt(r.showing, t, going.shown);
    if (from === undefined || Equal.equals(from, going.to))
        return yield* plain;
    const planned = yield* Effect.exit(Effect.provideContext(mover.move(from, going.to), live.services));
    if (Exit.isFailure(planned) || !lasts(planned.value.duration))
        return yield* plain;
    const played = planned.value;
    const change = {
        start: t,
        duration: Duration.toMillis(played.duration),
        follows: going.follows,
        frame: (dt) => Effect.provideContext(Effect.flatMap(played.at(dt), mover.render), live.services),
        state: (dt) => Effect.provideContext(played.at(dt), live.services)
    };
    return { scene: going.last, change };
});
/** The key of what a drop on a preview lands, if anything. */
const dropKey = (preview) => Option.getOrUndefined(Option.map(preview.choice, (choice) => choice.key));
/**
 * Whether a drag's preview switches from the state the preview before shows: for a character, to another of the
 * spec's states, or from one that moved with the pointer (`move.ts`); for a plain type, to another drop.
 */
const switches = (character, before, frame) => character ? before.continuous || before.matchId !== frame.matchId : dropKey(before) !== dropKey(frame);
/** A switch to the state a frame shows, as the board plays it: a character's as its move, else `plain`. */
const switchTo = (live, r, mover, [before, frame], plain, t) => {
    const to = mover?.shownIn(frame);
    return mover === undefined || to === undefined
        ? plain
        : moveTo(live, r, mover, { shown: mover.shownIn(before), to, last: frame.scene, follows: true }, plain, t);
};
/**
 * A frame of the held part's drag, shown as the board shows one (`input.ts`): a switch plays from what is on screen,
 * a character's as its move; a character's state that moves with the pointer shows at once, cutting any change that
 * plays; any other frame shows once no change plays, or is the newest end of one that plays within the drag.
 */
const showDrag = (live, r, h, [before, frame], t) => Effect.gen(function* () {
    const was = r.showing;
    const mover = h.dragged?.mover;
    const plain = plainTo(r, frame.scene, { duration: 120, ...Drag.transitions(h.spec).branch }, h.part, true, t);
    if (mover !== undefined && frame.continuous)
        r.showing = { scene: frame.scene, change: undefined };
    else if (before !== undefined && switches(mover !== undefined, before, frame)) {
        r.showing = yield* switchTo(live, r, mover, [before, frame], plain, t);
    }
    else if (!playing(was, t))
        r.showing = { scene: frame.scene, change: undefined };
    else if (was.change.follows)
        r.showing = { ...was, scene: frame.scene };
    // Else a drop's change plays on to its end, and the frame is not shown, as on the live board.
});
/**
 * A move of the held part to `at` at time `t`, `after` the pointers from it on: past the slop, its drag starts, pressed
 * where the grip was, along this move and every one after it until the release; each move shows the drag's next frame.
 */
const carry = (live, r, h, at, after, t) => Effect.gen(function* () {
    if (h.dragged === undefined && past(at, h.from)) {
        const moves = Array.takeWhile(after, (q) => q._tag === "Move");
        const path = [h.from, ...Array.flatMap(moves, (q) => (q.at === undefined ? [] : [q.at]))];
        const frames = yield* Drag.play(live.target, r.s.model, r.s.scene, h.part, path, { spec: h.spec }).pipe(Stream.runCollect, Effect.provideService(Look.Current, r.s.look), Effect.provideContext(live.services));
        const start = frames[0];
        if (start === undefined)
            return;
        h.dragged = { frames, mover: moverOf(live, live.target, r.s.model, r.s.scene), next: 1, shown: start };
        yield* showDrag(live, r, h, [undefined, start], t);
    }
    const d = h.dragged;
    const frame = d?.frames[d.next];
    if (d === undefined || frame === undefined)
        return;
    yield* showDrag(live, r, h, [d.shown, frame], t);
    d.next += 1;
    d.shown = frame;
});
/**
 * A release: the drop lands what the drag shows, as the board drops it, and plays from what is on screen to the
 * board's state, the one landed or, where none lands, the one it had: a character's as its move (`input.ts`).
 */
const release = (live, r, h, t) => Effect.gen(function* () {
    const d = h.dragged;
    if (d === undefined)
        return;
    const choice = d.shown.choice;
    const landed = yield* Option.match(choice, {
        onNone: () => Effect.succeed(Option.none()),
        onSome: (c) => landing(live, r.s, c.patch)
    });
    if (Option.isSome(landed))
        r.s = { ...r.s, model: landed.value.model, scene: landed.value.scene };
    const plain = plainTo(r, r.s.scene, Drag.transitions(h.spec).drop, undefined, false, t);
    const going = { shown: d.mover?.shownIn(d.shown), to: r.s.model, last: r.s.scene, follows: false };
    r.showing = yield* d.mover === undefined ? plain : moveTo(live, r, d.mover, going, plain, t);
});
/** The board's frames, one for each of the film's: the board's pointer replayed from the board as it stands. */
const replay = (live, first, pointers, film) => Effect.gen(function* () {
    const r = {
        s: first,
        showing: { scene: first.scene, change: undefined },
        held: undefined,
        reduced: live.reduced(),
        animate: live.options.animate !== false
    };
    const shown = [];
    let k = 0;
    for (let i = 0; i < Film.length(film); i++) {
        // A frame's inputs reach the board at the time of the frame before, as `Film.record` sends them.
        const t = Duration.toMillis(Film.timeOf(film.rate, Math.max(0, i - 1)));
        for (let p = pointers[k]; p !== undefined && p.frame === i; p = pointers[++k]) {
            const h = r.held;
            if (p._tag === "Down")
                r.held = h ?? pressOf(live, r.s, p);
            else if (h !== undefined && p._tag === "Move" && p.at !== undefined) {
                yield* carry(live, r, h, p.at, Array.drop(pointers, k), t);
            }
            else if (h !== undefined && p._tag === "Up") {
                r.held = undefined;
                yield* release(live, r, h, t);
            }
        }
        shown.push(r.showing);
    }
    return shown;
});
/** A board as one of a film's cast, answering the inputs of the lines acting on it. */
export const cast = (board, acting, options) => Effect.gen(function* () {
    const first = yield* SubscriptionRef.get(board.state);
    const film = Film.make({ cast: acting, width: first.scene.width, height: first.scene.height, rate: options?.rate });
    // The board as it stands now, its frames worked out the first time one is asked for.
    const live = liveOf(board);
    const shows = yield* Effect.flatMap(SubscriptionRef.get(live.ref), (from) => Effect.cached(Effect.flatMap(pointersOf(film, options), (pointers) => replay(live, from, pointers, film))));
    const made = {
        name: options?.name ?? "board",
        rate: film.rate,
        duration: film.duration,
        moments: [],
        contacts: [],
        spans: [],
        scene: (time) => Effect.flatMap(shows, (all) => {
            const i = Number.clamp(Film.indexAt(film.rate, time), { minimum: 0, maximum: all.length - 1 });
            return sceneAt(all[i] ?? { scene: first.scene, change: undefined }, time);
        }),
        point: () => Effect.succeedNone
    };
    return made;
});
