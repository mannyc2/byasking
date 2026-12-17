import * as Array from "effect/Array";
import * as Cache from "effect/Cache";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Hash from "effect/Hash";
import * as HashMap from "effect/HashMap";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
import * as Random from "effect/Random";
import * as Schema from "effect/Schema";
import { frameAtOrAfter } from "./frames.js";
import { ContactFact, Frame } from "./scriptTypes.js";
/** The index of the segment `t` falls in: the last that starts at or before it (the first before any); -1 if none. */
export const findIndex = (segments, t) => {
    let lo = 0;
    let hi = segments.length - 1;
    if (hi < 0)
        return -1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if ((segments[mid]?.start ?? Infinity) <= t)
            lo = mid;
        else
            hi = mid - 1;
    }
    return lo;
};
/** The segment `t` falls in: the last that starts at or before it (the first before any). */
export const find = (segments, t) => segments[findIndex(segments, t)];
/** The seed a segment draws its randomness from: the line's, with the segment's start. */
export const seedOf = (line, start) => Hash.combine(line, Hash.number(Math.round(start * 1000)));
/** A segment's state at `t`. */
export const evaluate = (segment, t, idle, line) => {
    if (segment._tag === "Join") {
        const length = segment.end - segment.start;
        const share = length <= 0 ? 1 : Number.clamp((t - segment.start) / length, { minimum: 0, maximum: 1 });
        return segment.join.at(segment.from, segment.to, {
            share,
            length: Duration.millis(Math.max(0, length)),
            velocity: segment.velocity
        }).pipe(Random.withSeed(seedOf(line, segment.start)));
    }
    if (idle === undefined || segment.rest === undefined)
        return Effect.succeed(segment.state);
    return idle(segment.state, Duration.millis(Math.max(0, t - segment.rest))).pipe(Random.withSeed(seedOf(line, segment.rest)));
};
/** A track's state at `t`, or `fallback` on a track with nothing on it. */
export const at = (segments, t, idle, line, fallback) => {
    const segment = find(segments, t);
    return segment === undefined ? Effect.succeed(fallback) : evaluate(segment, t, idle, line);
};
// ── line ─────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A planned line: the state at any time by replay of the plan (the body's track, each layer's over it, then idle and
 * the ride on a hold), and its moments and contacts, each on the first frame at or after it, with the point the key names and how
 * fast that point arrived.
 */
class LineImpl extends Pipeable.Class {
    name;
    rate;
    duration;
    at;
    draw;
    scene;
    point;
    moments;
    contacts;
    spans;
    problems;
    states;
    keys;
    constructor(fields) {
        super();
        this.name = fields.name;
        this.rate = fields.rate;
        this.duration = fields.duration;
        this.at = fields.at;
        this.draw = fields.draw;
        this.scene = fields.scene;
        this.point = fields.point;
        this.moments = fields.moments;
        this.contacts = fields.contacts;
        this.spans = fields.spans;
        this.problems = fields.problems;
        this.states = fields.states;
        this.keys = fields.keys;
    }
}
/** A line from its fields: one made by another (a camera's, its shake laid over) as a plan's are. */
export const of = (fields) => new LineImpl(fields);
const isContact = /*#__PURE__*/ Schema.is(ContactFact);
/** The state a plan's rows give at `t`: the body, each layer's part over it, then idle and the ride on a hold. */
export const seek = (st, first) => {
    const layers = Array.fromIterable(st.rows.layers);
    return Effect.fnUntraced(function* (t) {
        const segment = find(st.rows.body, t);
        let state = segment === undefined ? first : yield* evaluate(segment, t, undefined, st.line);
        for (const [focus, track] of layers) {
            state = focus.take(yield* at(track, t, undefined, st.line, state), state);
        }
        if (segment?._tag === "Hold" && segment.rest !== undefined) {
            const rest = segment.rest;
            if (st.idle !== undefined) {
                state = yield* st.idle(state, Duration.millis(t - rest)).pipe(Random.withSeed(seedOf(st.line, rest)));
            }
            if (st.ride !== undefined)
                state = yield* st.ride(state, t);
        }
        return state;
    });
};
/** A body's state at `t` with each layer's part laid over it: what a key on the body's track is drawn as. */
const layered = (st) => {
    const layers = Array.fromIterable(st.rows.layers);
    return (state, t) => Effect.reduce(layers, () => state, (s, [focus, track]) => Effect.map(at(track, t, undefined, st.line, s), (part) => focus.take(part, s)));
};
/**
 * A drawn actor's scene at a time: each segment of the body's track drawn once, after the one before it (the state a
 * segment ends on; a hold of the same state keeps the drawing before it), and a change blended between the drawings
 * on either side of it. Its layers and idle move its state, not its drawing.
 */
const drawnScene = /*#__PURE__*/ Effect.fnUntraced(function* (st, drawn) {
    const body = st.rows.body;
    const capacity = Math.max(16, body.length);
    const endOf = (segment) => (segment._tag === "Join" ? segment.to : segment.state);
    const keys = yield* Cache.make({
        capacity,
        requireServicesAt: "lookup",
        lookup: (i) => {
            const segment = body[i];
            const before = body[i - 1];
            if (segment === undefined)
                return Effect.die(new Error(`no segment ${i}`));
            if (before !== undefined && st.same(endOf(before), endOf(segment)))
                return Cache.get(keys, i - 1);
            const previous = i > 0 ? Effect.asSome(Cache.get(keys, i - 1)) : Effect.succeedNone;
            return Effect.flatMap(previous, (p) => drawn.after(endOf(segment), p));
        }
    });
    const blends = yield* Cache.make({
        capacity,
        requireServicesAt: "lookup",
        lookup: (i) => {
            const segment = body[i];
            return Effect.map(Effect.all([Cache.get(keys, i - 1), Cache.get(keys, i)], { concurrency: 1 }), ([from, to]) => drawn.between(from, to, Duration.millis(segment === undefined ? 0 : segment.end - segment.start)));
        }
    });
    return (t) => {
        const i = Math.max(0, findIndex(body, t));
        const segment = body[i];
        return segment?._tag === "Join" && i > 0
            ? Effect.map(Cache.get(blends, i), (at) => at(Duration.millis(Math.max(0, t - segment.start))))
            : Cache.get(keys, i);
    };
});
/** A part's centre, as the page was read. */
const centreOf = (snapshot, part) => Option.map(HashMap.get(snapshot.parts, part), (s) => ({ x: s.box.x + s.box.width / 2, y: s.box.y + s.box.height / 2 }));
/** The part a contact fact touches. */
const partOf = (fact) => (fact._tag === "Scrolled" ? fact.to : fact.part);
/**
 * The fields a fact names its part by, in the order they are read: where a drop goes before what it drops, and the
 * part an arrival is over or beside before the surface it stands on (a word of a long line, not the whole line).
 */
const PART_FIELDS = ["into", "over", "near", "on", "to", "part", "toward"];
/** The part any fact names, by its fields: the shared facts', and an actor's own that name theirs alike. */
const namedPart = (fact) => {
    if (typeof fact !== "object" || fact === null)
        return undefined;
    for (const field of PART_FIELDS) {
        const value = field in fact ? Reflect.get(fact, field) : undefined;
        if (typeof value === "string")
            return value;
    }
    return undefined;
};
/** Builds the line from a finished fold. */
export const make = /*#__PURE__*/ Effect.fnUntraced(function* (st, actor, entries, first) {
    const { rows, rate, frame } = st;
    const at = seek(st, first);
    const points = actor.points;
    const pointAt = (t, name) => points === undefined || name === undefined
        ? Effect.succeedNone
        : Effect.map(Effect.flatMap(at(t), points), HashMap.get(name));
    const dt = Math.min(4, frame / 4);
    const momentOf = (raw) => Effect.gen(function* () {
        const p = yield* pointAt(raw.time, raw.point);
        const q = yield* pointAt(raw.time - dt, raw.point);
        const speed = Option.getOrElse(Option.zipWith(p, q, (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / (dt / 1000)), () => 0);
        const moment = {
            name: raw.name,
            fact: raw.fact,
            ...(raw.id === undefined ? {} : { id: raw.id }),
            time: Duration.millis(raw.time),
            frame: Frame.make(frameAtOrAfter(rate, raw.time)),
            pinned: raw.pinned,
            ...Option.match(p, { onNone: () => ({}), onSome: (point) => ({ point }) }),
            speed
        };
        return moment;
    });
    const moments = yield* Effect.forEach(rows.raws, momentOf, { concurrency: 4 });
    const over = layered(st);
    const keys = yield* Effect.forEach(rows.keys, (k) => Effect.map(over(k.state, Duration.toMillis(k.time)), (state) => ({ ...k, state })), { concurrency: 4 });
    const contacts = [];
    for (let i = 0; i < rows.raws.length; i++) {
        const raw = rows.raws[i];
        const fact = raw === undefined ? undefined : entries[raw.fact]?.fact;
        const moment = moments[i];
        if (raw === undefined || !raw.own || moment === undefined || !isContact(fact))
            continue;
        const point = moment.point === undefined ? centreOf(st.snapshot, partOf(fact)) : Option.some(moment.point);
        contacts.push({
            fact,
            index: raw.fact,
            time: moment.time,
            frame: moment.frame,
            ...Option.match(point, { onNone: () => ({}), onSome: (at) => ({ point: at }) }),
            ...(raw.point === undefined ? {} : { with: raw.point }),
            force: moment.speed
        });
    }
    const drawn = actor.drawn;
    const sceneAt = drawn === undefined
        ? (t) => Effect.flatMap(at(t), actor.draw)
        : yield* drawnScene(st, drawn);
    const finite = (track) => Array.filter(Array.map(track, (s) => s.end), (end) => globalThis.Number.isFinite(end));
    const ends = [...finite(rows.body), ...Array.flatMap(Array.fromIterable(rows.layers.values()), finite)];
    return new LineImpl({
        name: actor.name,
        rate,
        duration: Duration.millis(Math.max(0, ...ends)),
        at: (time) => at(Duration.toMillis(Duration.fromInputUnsafe(time))),
        draw: actor.draw,
        scene: (time) => sceneAt(Duration.toMillis(Duration.fromInputUnsafe(time))),
        point: (time, name) => pointAt(Duration.toMillis(Duration.fromInputUnsafe(time)), name),
        moments,
        contacts,
        spans: Array.map(rows.spans, (s) => {
            const part = namedPart(entries[s.fact]?.fact);
            return {
                fact: s.fact,
                ...(s.id === undefined ? {} : { id: s.id }),
                start: Duration.millis(s.start),
                end: Duration.millis(s.end),
                ...(part === undefined ? {} : { part })
            };
        }),
        problems: rows.problems,
        states: rows.states,
        keys
    });
});
