import * as Array from "effect/Array";
import * as Clock from "effect/Clock";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as PubSub from "effect/PubSub";
import * as Record from "effect/Record";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as SynchronizedRef from "effect/SynchronizedRef";
import { FrameClock } from "./FrameClock.js";
import * as Carry from "./internal/motion/carry.js";
import * as Clips from "./internal/motion/clip.js";
import * as Compiled from "./internal/motion/compile.js";
import { Presets } from "./internal/motion/presets.js";
import { ms, protoOf } from "./internal/motion/step.js";
import * as Timelines from "./internal/motion/timeline.js";
import { Preferences } from "./Preferences.js";
export const TypeId = "~effect-diagram/motion/Player";
const modelOf = (spec, m) => {
    const timeline = Compiled.compile(spec);
    return { ...m, spec, timeline, clips: Compiled.clipsOf(timeline) };
};
const stateOf = (m) => ({
    status: m.status,
    timeMs: m.timeMs,
    durationMs: m.timeline.durationMs,
    rate: m.rate
});
/** Every clip and label at or before `t` (strictly before, for a seek) not yet told, told, as events. */
const reached = (m, t, strict) => {
    const told = new Set(m.told);
    const out = [];
    const due = (at) => (strict ? at < t : at <= t);
    for (const c of m.clips) {
        if (told.has(c.id) || !due(c.start))
            continue;
        told.add(c.id);
        if (!strict)
            out.push({ _tag: "Started", clipId: c.id, timeMs: c.start });
    }
    for (const [label, at] of m.timeline.labels) {
        if (told.has(`label:${label}`) || !due(at))
            continue;
        told.add(`label:${label}`);
        if (!strict)
            out.push({ _tag: "LabelReached", label, timeMs: at });
    }
    return [told, out.sort((a, b) => a.timeMs - b.timeMs)];
};
const atEnd = (m, t) => (m.rate >= 0 ? t >= m.timeline.durationMs : t <= 0);
/** One frame's worth of play to clock time `now`. */
const advance = (m, now) => {
    if (m.status !== "playing")
        return [m, [], false];
    const dt = m.last === undefined ? 0 : Math.max(0, now - m.last);
    const t = Number.clamp(m.timeMs + dt * m.rate, { minimum: 0, maximum: m.timeline.durationMs });
    const [told, events] = reached(m, t, false);
    const done = atEnd(m, t);
    const next = { ...m, timeMs: t, last: now, told, status: done ? "settled" : "playing" };
    return [next, done ? [...events, { _tag: "Settled", timeMs: t }] : events, true];
};
const json = (p) => ({
    _id: "Player",
    state: p.state.value
});
const PlayerProto = /*#__PURE__*/ protoOf(json, { [TypeId]: TypeId });
/** Whether a value is a player. */
export const isPlayer = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
const specFor = (u, options) => u === undefined
    ? { entries: [], options }
    : Clips.isClip(u)
        ? { entries: [{ clip: u, position: undefined }], options }
        : Compiled.sourceWith(Compiled.sourceOf(u), options);
/**
 * A player for `initial` (nothing unless given), in the scope: playing from its start unless `autoplay` is false,
 * every scene in `viewport` when given, with the presets `Motion.register` offers.
 */
export const make = /*#__PURE__*/ Effect.fn("effect-diagram/Player/make")(function* (initial, options) {
    const clock = yield* FrameClock;
    const preferences = yield* Effect.serviceOption(Preferences);
    const { presets } = yield* Presets;
    const extra = {
        ...(Record.isEmptyRecord(presets) ? {} : { presets }),
        ...(options?.viewport === undefined ? {} : { viewport: options.viewport })
    };
    const first = modelOf(specFor(initial, extra), {
        timeMs: 0,
        rate: 1,
        status: options?.autoplay === false ? "idle" : "playing",
        last: undefined,
        told: new Set(),
        carry: undefined
    });
    const frames = yield* PubSub.unbounded({ replay: 1 });
    const events = yield* PubSub.unbounded();
    const state = yield* SubscriptionRef.make(stateOf(first));
    const model = yield* SynchronizedRef.make(first);
    const closed = yield* Deferred.make();
    yield* Effect.addFinalizer(() => Effect.andThen(Deferred.succeed(closed, undefined), Effect.andThen(PubSub.shutdown(frames), PubSub.shutdown(events))));
    const reducedNow = Option.match(preferences, {
        onNone: () => Effect.succeed(false),
        onSome: (p) => SubscriptionRef.get(p.reducedMotion)
    });
    const reducedOf = new WeakMap();
    const draw = (m, reduced) => {
        if (reduced) {
            const known = reducedOf.get(m.timeline);
            const r = known ?? Timelines.reduced(m.timeline);
            if (known === undefined)
                reducedOf.set(m.timeline, r);
            return r.sample(m.timeMs);
        }
        const scene = m.timeline.sample(m.timeMs);
        return m.carry === undefined ? scene : Carry.carried(scene, m.carry.velocity, m.timeMs, m.carry.settleMs);
    };
    const update = (f) => SynchronizedRef.updateEffect(model, (m) => {
        const [next, out, drawn] = f(m);
        return Effect.gen(function* () {
            yield* SubscriptionRef.set(state, stateOf(next));
            if (drawn)
                yield* PubSub.publish(frames, draw(next, yield* reducedNow));
            if (out.length > 0)
                yield* PubSub.publishAll(events, out);
            return next;
        });
    });
    /** As `update`, told the clock's time: a command that starts play counts from now, not from the next tick. */
    const updateNow = (f) => Effect.flatMap(Clock.currentTimeMillis, (now) => update((m) => f(m, now)));
    const started = yield* Clock.currentTimeMillis;
    if (first.status === "playing")
        yield* SynchronizedRef.set(model, { ...first, last: started });
    yield* PubSub.publish(frames, draw(first, yield* reducedNow));
    yield* clock.ticks.pipe(Stream.runForEach((now) => update((m) => advance(m, now))), Effect.forkScoped);
    const fields = {
        state,
        frames: Stream.fromPubSub(frames),
        events: Stream.fromPubSub(events),
        play: updateNow((m, now) => {
            if (m.status === "playing" || m.status === "settled")
                return [m, [], false];
            if (!atEnd(m, m.timeMs))
                return [{ ...m, status: "playing", last: now }, [], false];
            // Nothing left to play: what starts here is told, then that it settled.
            const [told, out] = reached(m, m.timeMs, false);
            return [{ ...m, told, status: "settled" }, [...out, { _tag: "Settled", timeMs: m.timeMs }], false];
        }),
        pause: update((m) => m.status === "playing" ? [{ ...m, status: "paused", last: undefined }, [], false] : [m, [], false]),
        seek: (time) => updateNow((m, now) => {
            const t = Number.clamp(ms(time, "offset"), { minimum: 0, maximum: m.timeline.durationMs });
            const [told] = reached({ ...m, told: new Set() }, t, true);
            const status = m.status === "settled" && !atEnd(m, t) ? "paused" : m.status;
            return [{ ...m, timeMs: t, told, status, last: now }, [], true];
        }),
        setRate: (rate) => update((m) => (globalThis.Number.isFinite(rate) ? [{ ...m, rate }, [], false] : [m, [], false])),
        append: (more) => updateNow((m, now) => {
            // Once settled, what follows starts where the player stands, not back at the last group's tail.
            const position = m.status === "settled"
                ? { _tag: "Absolute", atMs: m.timeMs }
                : undefined;
            const spec = {
                ...m.spec,
                entries: [...m.spec.entries, { clip: Clips.clipOf(more), position }]
            };
            const next = modelOf(spec, m);
            const status = m.status === "settled" ? (atEnd(next, m.timeMs) ? "settled" : "playing") : m.status;
            return [{ ...next, status, last: status === "playing" && m.status !== "playing" ? now : m.last }, [], false];
        }),
        interrupt: (more, o) => Effect.flatMap(reducedNow, (reduced) => updateNow((m, at) => {
            const now = draw(m, reduced);
            const h = 4;
            // What plays next runs at `rate` and is carried over its own time: a velocity per second of the timeline
            // that played at `m.rate` is taken per second of the next one, so the screen sees it go on as fast.
            const rate = m.rate < 0 ? 1 : m.rate;
            const per = Option.getOrElse(Number.divide(m.rate, rate), () => 0);
            // Measured as drawn (through the groups a step made), laid back on each mark in its own space.
            const velocity = Carry.ownVelocities(now, o?.initialVelocity ??
                (m.status === "playing" && m.timeMs >= h && !reduced
                    ? Array.reduce([...Carry.velocities(draw({ ...m, timeMs: m.timeMs - h }, false), now, h)], new Map(), (acc, [id, v]) => acc.set(id, Array.map(v, (x) => x * per)))
                    : new Map()));
            const clip = Clips.clipOf(more);
            const spec = {
                entries: [
                    { clip: Clips.show(now), position: { _tag: "Absolute", atMs: 0 } },
                    { clip, position: undefined }
                ],
                options: m.spec.options
            };
            const next = modelOf(spec, {
                timeMs: 0,
                rate,
                status: "playing",
                last: at,
                told: new Set(),
                carry: velocity.size === 0
                    ? undefined
                    : { velocity, settleMs: Number.clamp(clip.durationMs, { minimum: 150, maximum: 400 }) }
            });
            return [next, [{ _tag: "Interrupted", timeMs: m.timeMs }], true];
        })),
        awaitSettled: Effect.raceFirst(Effect.asVoid(Stream.runHead(Stream.filter(SubscriptionRef.changes(state), (s) => s.status === "settled"))), Deferred.await(closed))
    };
    const player = Object.assign(Object.create(PlayerProto), fields);
    return player;
});
