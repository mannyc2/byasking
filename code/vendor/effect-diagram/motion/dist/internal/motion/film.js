/**
 * The film loop, written once over a host's services (DESIGN-3 §15): a frame is every line drawn at its time, placed
 * in the page's space and scrolled with it, under the camera. `perform` plays a film on a host in real time on the
 * `Clock`; `record` holds the page's time and, for each frame, shows it, performs the contacts due on it, steps the
 * page's time to the frame's and captures the result. Because the order is the library's, a contact lands on its own
 * frame on every host, and so does what the page does with it. The rules are the film's to give: a frame's time, the
 * frame that first shows a time and the one showing it once it has come (`timeOf`, `indexOf`, `indexAt`), and the
 * input due on a frame (`inputsOn`), so a cast that answers the film's input itself reads them rather than copies them.
 *
 * Off a host, a film plays as a timeline does (DESIGN-3 §16): `framesOf` gives its own frames as scenes, paced on the
 * `Clock` or pulled, and `playOf` seeks it at any stream of times (`Motion.frames`, `Motion.play`). A timeline or a
 * transition is cast beside the lines, its camera folded into its groups so the film draws it as it draws itself.
 */
import * as Morph from "@effect-diagram/morph/Morph";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Pipeable from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import * as Rational from "effect/Rational";
import * as Stream from "effect/Stream";
import * as String from "effect/String";
import { fpsOf, runsOf } from "./audit.js";
import { TypeId } from "./filmTypes.js";
import { frameAt, frameAtOrAfter, frameCount, frameMillis, frameNanos, onNanos } from "./frames.js";
import { Capture, Input, PageClock, Screen } from "./hostTypes.js";
import { Frame as FrameNumber } from "./scriptTypes.js";
import { copyId } from "./step.js";
import { matrix } from "./view.js";
const IDENTITY = [1, 0, 0, 1, 0, 0];
class FilmImpl extends Pipeable.Class {
    [TypeId] = TypeId;
    rate;
    width;
    height;
    duration;
    cast;
    scroll;
    camera;
    cues;
    constructor(fields) {
        super();
        this.rate = fields.rate;
        this.width = fields.width;
        this.height = fields.height;
        this.duration = fields.duration;
        this.cast = fields.cast;
        this.scroll = fields.scroll;
        this.camera = fields.camera;
        this.cues = fields.cues;
    }
}
/** How much of a scene's camera a root group takes: none in the viewport, else its parallax (1 when it gives none). */
const weightOf = (g) => (g.space === "viewport" ? 0 : g.parallax ?? 1);
/** The group that holds a root group's share of a folded camera. */
const lensOf = (weight) => copyId("", weight === 1 ? "camera" : `camera-${weight}`);
/**
 * A scene with its camera folded into its groups, for a host that keeps only its own camera (`Scene.place`): each root
 * group that takes the camera hangs from a group holding its share of it, and the marks in no group from one holding
 * all of it, so the scene is drawn as its camera framed it.
 */
const unframed = (scene) => {
    const { camera, ...rest } = scene;
    if (camera === undefined)
        return scene;
    const groups = scene.groups ?? [];
    const taking = (g) => g.parent === undefined && weightOf(g) > 0;
    const loose = Array.some(scene.marks, (m) => m.group === undefined) ? [1] : [];
    const weights = Array.dedupe([...loose, ...Array.map(Array.filter(groups, taking), weightOf)]);
    return {
        ...rest,
        groups: [
            ...Array.map(weights, (w) => ({ id: lensOf(w), transform: Morph.blendTransforms([IDENTITY, camera], [1 - w, w]) })),
            ...Array.map(groups, (g) => (taking(g) ? { ...g, parent: lensOf(weightOf(g)) } : g))
        ],
        marks: Array.map(scene.marks, (m) => (m.group === undefined ? { ...m, group: lensOf(1) } : m))
    };
};
/** Whether a film's cast is made of a line rather than a timeline or a transition: a line's length is a `Duration`. */
const isLine = (u) => !("durationMs" in u) && Duration.isDuration(u.duration);
export function castOf(source, name, options) {
    const fixed = options?.fixed === true ? { fixed: true } : {};
    if (isLine(source)) {
        return {
            name,
            rate: source.rate,
            duration: source.duration,
            moments: source.moments,
            contacts: source.contacts,
            spans: source.spans,
            ...fixed,
            scene: source.scene,
            point: source.point
        };
    }
    const end = source.durationMs;
    return {
        name,
        duration: Duration.millis(Number.isFinite(end) && end > 0 ? end : 0),
        moments: [],
        contacts: [],
        spans: [],
        ...fixed,
        scene: (time) => Effect.sync(() => unframed(source.sample(time))),
        point: () => Effect.succeedNone
    };
}
/**
 * A film: lines drawn together, the first underneath, each in the page's space, riding its scroll. It lasts until
 * every line's last move ends, and through the frame of every contact.
 */
export const make = (options) => {
    const cast = options.cast;
    const rate = options.rate ?? Option.getOrUndefined(Array.findFirst(cast, (c) => c.rate !== undefined))?.rate ??
        Rational.makeUnsafe(60n, 1n);
    const scroll = options.scroll;
    const camera = options.camera;
    const cues = Array.sort(Array.flatMap(cast, (c) => Array.map(c.contacts, (contact) => ({ ...contact, line: c.name }))), (a, b) => (a.frame < b.frame ? -1 : a.frame > b.frame ? 1 : 0));
    // The film lasts until every line's last move ends (the cast's, the scroll's and a camera line's), and through the
    // frame each contact is due on: a contact between two frames at a line's very end is due on the frame after it.
    const ends = [
        ...Array.map(cast, (c) => Duration.toMillis(c.duration)),
        scroll === undefined ? 0 : Duration.toMillis(scroll.duration),
        camera === undefined || typeof camera === "function" ? 0 : Duration.toMillis(camera.duration),
        ...Array.map(cues, (c) => frameMillis(rate, c.frame))
    ];
    return new FilmImpl({
        rate,
        width: options.width,
        height: options.height,
        duration: Duration.millis(Math.max(0, ...ends)),
        cast,
        scroll: Option.fromNullishOr(scroll).pipe(Option.map((line) => (time) => line.at(time))),
        camera: Option.fromNullishOr(camera).pipe(Option.map((lens) => {
            if (typeof lens === "function")
                return (time) => lens(time);
            const frame = { width: options.width, height: options.height };
            return (time, scroll) => Effect.map(lens.at(time), (view) => matrix(view, scroll, frame));
        })),
        cues
    });
};
/** The contacts due on a frame. */
const cuesOn = (film, index) => Array.filter(film.cues, (c) => c.frame === index);
/** Draws one time: every line at it, placed in the page's space, scrolled, under the camera. */
export const frame = /*#__PURE__*/ Effect.fn("effect-diagram/Film/frame")(function* (film, time) {
    const t = Duration.toMillis(Duration.fromInputUnsafe(time));
    return yield* frameAtTime(film, frameAt(film.rate, t), t);
});
/** The film's picture at a time and the page's scroll then: every line at it, placed, scrolled, under the camera. */
const drawn = /*#__PURE__*/ Effect.fnUntraced(function* (film, t) {
    const scroll = yield* Option.match(film.scroll, { onNone: () => Effect.succeed(0), onSome: (at) => at(t) });
    const camera = yield* Option.match(film.camera, {
        onNone: () => Effect.succeed(IDENTITY),
        onSome: (at) => at(t, scroll)
    });
    let scene = Scene.empty(film.width, film.height);
    for (const member of film.cast) {
        const transform = member.fixed === true ? IDENTITY : [1, 0, 0, 1, 0, -scroll];
        scene = Scene.place(scene, yield* member.scene(t), { id: member.name, transform });
    }
    const picture = { ...scene, camera };
    return { scene: picture, scroll };
});
const frameAtTime = /*#__PURE__*/ Effect.fnUntraced(function* (film, index, t) {
    const { scene, scroll } = yield* drawn(film, t);
    const shown = { index, time: Duration.millis(t), scene, scroll, poses: [], cues: cuesOn(film, index) };
    return shown;
});
/** The film's picture at a time, as its frame then shows it: a seek, the same whenever and in whatever order. */
export const sceneAt = (film, t) => Effect.map(drawn(film, t), (d) => d.scene);
/** Whether a value is a film: it carries the film brand. Total: any value may be asked. */
export const isFilm = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/** The rate a film is played at: `fps` as the nearest ratio when it is a rate, else the film's own. */
const playRate = (film, fps) => fps === undefined
    ? film.rate
    : Predicate.isNumber(fps)
        ? Number.isFinite(fps) && fps > 0
            ? Option.getOrElse(Rational.fromNumber(Math.max(1, fps)), () => film.rate)
            : film.rate
        : Number.isInteger(fps[0]) && Number.isInteger(fps[1]) && fps[0] > 0 && fps[1] > 0
            ? Rational.makeUnsafe(BigInt(fps[0]), BigInt(fps[1]))
            : film.rate;
/**
 * A film's frames as scenes, as `Film.record` takes them (frame `i` at `i / rate`, up to the one showing its end): each
 * a seek, due at its time on the `Clock` to the whole ms (as `perform` shows it), or as fast as it is pulled.
 */
export const framesOf = (film, options) => {
    const rate = playRate(film, options?.fps);
    const indexes = Stream.range(0, frameCount(rate, Duration.toMillis(film.duration)) - 1);
    const draw = (i) => sceneAt(film, frameMillis(rate, i));
    if (options?.paced === false)
        return Stream.mapEffect(indexes, draw, { concurrency: 1 });
    const pace = (start) => (i) => Effect.flatMap(Clock.currentTimeMillis, (now) => Effect.andThen(Effect.sleep(Duration.millis(Math.max(0, start + Math.round(frameMillis(rate, i)) - now))), draw(i)));
    return Stream.unwrap(Effect.map(Clock.currentTimeMillis, (start) => Stream.mapEffect(indexes, pace(start), { concurrency: 1 })));
};
/** A film driven by any stream of times in ms: each a seek, in the order the times come. */
export const playOf = (film, times) => Stream.mapEffect(times, (t) => sceneAt(film, t), { concurrency: 1 });
/** The frame at index `i`, at its exact time. */
const frameOf = (film, i) => frameAtTime(film, i, frameMillis(film.rate, i));
/**
 * The time of a frame, kept to the nanosecond: frame `index` at `rate` is at `index / rate` s, worked out from the
 * rate's integers, as a film times every frame it shows.
 */
export const timeOf = (rate, index) => Duration.nanos(frameNanos(rate, index));
/**
 * The frame that first shows a time (a number is ms): the first at or after it, at `rate`. A moment or a contact at
 * that time is on it, as the planner puts them, and a film sends a contact on it.
 */
export const indexOf = (rate, time) => FrameNumber.make(frameAtOrAfter(rate, Duration.toMillis(time)));
/**
 * The frame showing a time once it has come (a number is ms): the last at or before it, at `rate`; the frame a seek
 * of it draws.
 */
export const indexAt = (rate, time) => FrameNumber.make(frameAt(rate, Duration.toMillis(time)));
/** The point a held part is carried by on a frame: the holder's named point, else where it was gripped. */
const heldPoint = (film, held, t) => {
    const member = Array.findFirst(film.cast, (c) => c.name === held.line);
    if (Option.isNone(member) || held.with === undefined)
        return Effect.succeed(held.point);
    return Effect.map(member.value.point(t, held.with), (p) => Option.getOrElse(p, () => held.point));
};
/** What is held as a frame begins: the last grip or release on an earlier frame, if it was a grip. */
const holdingOn = (film, index) => Option.filter(Array.findLast(film.cues, (c) => c.frame < index && (c.fact._tag === "Held" || c.fact._tag === "Dropped")), (c) => c.fact._tag === "Held");
/** The input due on a frame: where the held part is carried, then the frame's contacts. */
const dueOn = /*#__PURE__*/ Effect.fnUntraced(function* (film, index) {
    const move = yield* Option.match(holdingOn(film, index), {
        onNone: () => Effect.succeedNone,
        onSome: (held) => Effect.map(heldPoint(film, held, frameMillis(film.rate, index)), Option.fromNullishOr)
    });
    const due = { move, cues: cuesOn(film, index) };
    return due;
});
/**
 * The input a film sends on a frame, as `perform` and `record` send it to a host that takes input: the part held since
 * an earlier frame carried to its holder's named point (else where it was gripped), then each contact due on the
 * frame, in order. A cast that answers the film's input itself, as a page would, reads it here.
 */
export const inputsOn = /*#__PURE__*/ Effect.fn("effect-diagram/Film/inputsOn")(function* (film, index) {
    return yield* dueOn(film, index);
});
/** Sends a frame's input to a host that takes it: the held part's move first, then each contact due, in order. */
const sendInput = /*#__PURE__*/ Effect.fnUntraced(function* (film, index, input) {
    if (Option.isNone(input))
        return;
    const due = yield* dueOn(film, index);
    if (Option.isSome(due.move))
        yield* input.value.move(due.move.value);
    yield* Effect.forEach(due.cues, (cue) => input.value.perform(cue), { concurrency: 1, discard: true });
});
/** How many frames a film has: every frame up to and including the one showing its end. */
export const length = (film) => frameCount(film.rate, Duration.toMillis(film.duration));
/**
 * Plays a film on a host in real time, paced on the `Clock`: each frame shown when it is due, and the contacts due on
 * it performed, if the host takes input.
 */
export const perform = /*#__PURE__*/ Effect.fn("effect-diagram/Film/perform")(function* (film) {
    const screen = yield* Screen;
    const input = yield* Effect.serviceOption(Input);
    const start = yield* Clock.currentTimeMillis;
    const n = length(film);
    for (let i = 0; i < n; i++) {
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.sleep(Duration.millis(Math.max(0, start + Math.round(frameMillis(film.rate, i)) - now)));
        const shown = yield* frameOf(film, i);
        yield* screen.show(shown);
        yield* sendInput(film, i, input);
    }
});
/**
 * Records a film from a host: holds the page's own time, and for each frame shows it, performs the contacts due on
 * it, steps the page's time to the frame's and captures the page as shown. A contact is sent before the step, as a
 * frame shows what happened since the one before it: the page answers it over the step, so what it does with a
 * press (a tab lit, a result shown) is on the press's own frame as far as the page's own time allows, not the next.
 * The page's time is let go when the stream ends.
 */
export const record = (film) => Stream.unwrap(Effect.gen(function* () {
    const screen = yield* Screen;
    const clock = yield* PageClock;
    const capture = yield* Capture;
    const input = yield* Effect.serviceOption(Input);
    yield* clock.hold;
    const one = (i) => Effect.gen(function* () {
        const shown = yield* frameOf(film, i);
        yield* screen.show(shown);
        yield* sendInput(film, i, input);
        yield* clock.step(shown.time);
        const image = yield* capture.capture(shown);
        return { frame: shown, image };
    }).pipe(Effect.withSpan("effect-diagram/Film/record/frame", { attributes: { frame: i } }));
    return Stream.range(0, length(film) - 1).pipe(Stream.mapEffect(one, { concurrency: 1 }), Stream.ensuring(Effect.ignore(clock.release)));
}));
// ── filmAudit ────────────────────────────────────────────────────────────────────────────────────────
/**
 * A film checked as it plays (DESIGN-3 §16), with the checks a timeline's audit makes: frames taken ten times a second
 * (or at `fps`), on every line's moments and contacts and at both ends of each of its moves, and the last; each drawn
 * as the film shows it, and the text a viewer sees there checked for being too small to read or outside the safe area
 * (the whole frame unless given). A film's lines are drawn on a page larger than its frame, so text wholly out of the
 * frame, or not drawn at all, shows nothing to read and is not checked: text the frame cuts is. Each problem is at its
 * line (`/cast/<i>`, then the part) and says the frames it shows on.
 */
/**
 * The frames to look at, in order, each once: the frame showing every `1 / fps` s (every frame, at the film's rate or
 * more), the first showing each moment, contact and end of a move of every line, and the last.
 */
const looksOf = (film, fps) => {
    const millis = Duration.toMillis(film.duration);
    const end = Number.isFinite(millis) && millis > 0 ? millis : 0;
    const last = frameCount(film.rate, end) - 1;
    // A tick's time is kept to the ns, as a frame's is: 32 / 30 s is a hair before frame 32's time as a float.
    const ticks = fps >= Rational.toNumberUnsafe(film.rate)
        ? Array.makeBy(last + 1, (i) => i)
        : Array.makeBy(Math.floor((end * fps) / 1000) + 1, (k) => frameAt(film.rate, onNanos((k * 1000) / fps)));
    const keys = Array.flatMap(film.cast, (c) => [
        ...Array.map(c.moments, (m) => m.time),
        ...Array.map(c.contacts, (contact) => contact.time),
        ...Array.flatMap(c.spans, (s) => [s.start, s.end])
    ]);
    const keyed = Array.map(keys, (t) => Math.min(last, frameAtOrAfter(film.rate, Duration.toMillis(t))));
    return Array.dedupe(Array.sort([...ticks, ...keyed, last], Order.Number));
};
/** Whether some of a box is inside the frame. */
const meets = (b, width, height) => b.x < width && b.y < height && b.x + b.width > 0 && b.y + b.height > 0;
/** The text a viewer sees in a frame's picture: drawn at some opacity, and some of it inside the frame. */
const seenText = (film, scene) => new Set(Array.filter(scene.marks, (m) => m._tag === "Text" && Scene.effectiveOpacity(scene, m) > 0 &&
    meets(Scene.extent({ ...scene, marks: [m] }), film.width, film.height)));
/** Whether a mark of a film's picture is a line's: placed under the line's name, as `Scene.place` puts it. */
const ofLine = (name) => (m) => m.group !== undefined && (m.group === name || String.startsWith(m.group, `${name}/`));
/** What a frame shows: the text a viewer sees of each line, linted, each problem at its line. */
const looked = (film, scene, lint) => {
    const seen = seenText(film, scene);
    return Array.flatMap(film.cast, (c, i) => {
        const mine = ofLine(c.name);
        const kept = Scene.filter(scene, (m) => seen.has(m) && mine(m));
        return kept.marks.length === 0 ? [] : Array.map(Scene.lint(kept, lint), (p) => ({ ...p, at: `/cast/${i}${p.at}` }));
    });
};
/** Earliest first. */
const byStart = /*#__PURE__*/ Order.mapInput(Order.Number, (f) => f.start);
/** A time in seconds, to the ms. */
const seconds = (ms) => `${Math.round(ms) / 1000}`;
/** A run of frames as a finding: from the first frame's time to the last's, the frames said after the problem. */
const foundOver = (film) => (run) => {
    const start = frameMillis(film.rate, run.first);
    const end = frameMillis(film.rate, run.last);
    const on = run.first === run.last
        ? `on frame ${run.first} (${seconds(start)} s)`
        : `on frames ${run.first} to ${run.last} (${seconds(start)} to ${seconds(end)} s)`;
    return { start, end, problem: { ...run.problem, message: `${run.problem.message}, ${on}` } };
};
/**
 * A film's problems with the frames they show on: text a viewer sees under `minText` as drawn, or outside the safe
 * area; in order of when they start.
 */
export const auditFilm = /*#__PURE__*/ Effect.fn("effect-diagram/Motion/audit")(function* (film, options) {
    const frame = { x: 0, y: 0, width: film.width, height: film.height };
    const lint = { minText: options?.minText, safeArea: options?.safeArea ?? frame };
    const samples = yield* Effect.forEach(looksOf(film, fpsOf(options?.fps)), (i) => Effect.map(sceneAt(film, frameMillis(film.rate, i)), (scene) => ({ at: i, problems: looked(film, scene, lint) })), { concurrency: 1 });
    return Array.sort(Array.map(runsOf(samples), foundOver(film)), byStart);
});
