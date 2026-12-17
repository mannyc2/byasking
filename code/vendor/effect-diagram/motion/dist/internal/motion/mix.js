/**
 * How one state becomes another, as `Mix` shares it with its implementation: a state's numbers read off its Schema
 * (`Mixer`), and a join, the Effect that gives the state a share of the way between two keys. `Mix` re-exports them.
 */
import * as Springs from "@effect-diagram/morph/Spring";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Number from "effect/Number";
import * as Optic from "effect/Optic";
import * as Schema from "effect/Schema";
import * as SchemaAST from "effect/SchemaAST";
import * as Struct from "effect/Struct";
import { curveOf, lerp } from "./curve.js";
import { ms } from "./step.js";
// ── mix ──────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Joins, derived from a state's Schema: every number blends along the way (an angle the short way round), and
 * anything that isn't convex (an integer, a literal, a string, an optional field) steps at the middle, so a blended
 * state always decodes. A spring and an arc are joins that carry a velocity; `struct` and `focus` join part of a state
 * its own way. A join may say how long it takes from one state to another (an arc its time in the air, a spring its time
 * to settle, `paced` its distance over a speed) and name moments inside it (an arc's top). The public `Mix` re-exports
 * these.
 */
/** The annotation that says how a number blends: `angle` (degrees, the short way round) or `step`. */
export const BLEND = "effect-diagram/Mix/blend";
const STEP = { _tag: "Step" };
/** Whether a check keeps a number whole: `isInt` and the checks made from it. */
const isWhole = (check) => {
    if (check._tag === "FilterGroup")
        return Array.some(check.checks, isWhole);
    const representation = check.annotations?.["representation"];
    return typeof representation === "object" && representation !== null && "id" in representation &&
        representation.id === "effect/schema/isInt";
};
const nodeOf = (ast) => {
    const asked = SchemaAST.resolveAt(BLEND)(ast);
    if (asked === "step")
        return STEP;
    if (SchemaAST.isNumber(ast)) {
        return ast.checks !== undefined && Array.some(ast.checks, isWhole)
            ? STEP
            : { _tag: "Number", blend: asked === "angle" ? "angle" : "lerp" };
    }
    if (SchemaAST.isObjects(ast) && ast.indexSignatures.length === 0) {
        return {
            _tag: "Struct",
            fields: Array.map(ast.propertySignatures, (p) => [p.name, SchemaAST.isOptional(p.type) ? STEP : nodeOf(p.type)])
        };
    }
    return STEP;
};
/** The short way round from `a` to `b`, in degrees. */
const turn = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;
const field = (value, key) => typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
const mixNode = (node, a, b, t) => {
    if (t <= 0)
        return a;
    if (t >= 1)
        return b;
    switch (node._tag) {
        case "Step":
            return t < 0.5 ? a : b;
        case "Number":
            return typeof a === "number" && typeof b === "number"
                ? node.blend === "angle" ? turn(a, b, t) : lerp(a, b, t)
                : t < 0.5
                    ? a
                    : b;
        case "Struct": {
            if (typeof a !== "object" || a === null || typeof b !== "object" || b === null)
                return t < 0.5 ? a : b;
            // The keys of the side it is nearer: an optional key that side lacks stays absent, never written `undefined`.
            const near = t < 0.5 ? a : b;
            const out = { ...near };
            for (const [key, inner] of node.fields) {
                if (key in near)
                    out[key] = mixNode(inner, field(a, key), field(b, key), t);
            }
            return out;
        }
    }
};
const pathsOf = (node, at, out) => {
    if (node._tag === "Number")
        out.push([at, node.blend]);
    if (node._tag === "Struct") {
        for (const [key, inner] of node.fields)
            pathsOf(inner, [...at, key], out);
    }
    return out;
};
const readAt = (state, path) => {
    let value = state;
    for (const key of path)
        value = field(value, key);
    return typeof value === "number" ? value : 0;
};
/** The plan of a node, its numbers counted from `next.at` in `pathsOf`'s order: none for a node that holds none. */
const planOf = (node, next) => {
    if (node._tag === "Number")
        return { _tag: "Number", at: next.at++ };
    if (node._tag !== "Struct")
        return undefined;
    const fields = Array.flatMap(node.fields, ([key, inner]) => {
        const plan = planOf(inner, next);
        return plan === undefined ? [] : [[key, plan]];
    });
    return fields.length === 0 ? undefined : { _tag: "Struct", fields };
};
/**
 * A state with every number of the plan written, each struct copied once: a number that isn't given is `fallback`'s,
 * and a part of the state that isn't an object is left as it is.
 */
const writeAll = (plan, state, numbers, fallback) => {
    if (plan._tag === "Number")
        return numbers[plan.at] ?? fallback(plan.at);
    if (typeof state !== "object" || state === null)
        return state;
    const out = { ...state };
    for (const [key, inner] of plan.fields)
        out[key] = writeAll(inner, field(state, key), numbers, fallback);
    return out;
};
/**
 * A state's numbers and its blend, read off its Schema's type once. A blend is checked by the Schema's guard, and a
 * step at the middle stands in for one that isn't a state, so `mix` only gives states.
 */
export const fromSchema = (schema) => {
    const node = nodeOf(SchemaAST.toType(schema.ast));
    const found = pathsOf(node, [], []);
    const paths = Array.map(found, ([path]) => path);
    const plan = planOf(node, { at: 0 });
    const is = Schema.is(schema);
    return {
        paths,
        blends: Array.map(found, ([, blend]) => blend),
        is,
        read: (state) => Array.map(paths, (path) => readAt(state, path)),
        write: (state, numbers) => {
            const out = plan === undefined ? state : writeAll(plan, state, numbers, (at) => readAt(state, paths[at] ?? []));
            // oxlint-disable-next-line typescript/consistent-type-assertions -- the state's own tree with its numbers replaced: the shape a velocity has, which needn't pass the state's checks
            return out;
        },
        mix: (from, to, share) => {
            const out = mixNode(node, from, to, share);
            return is(out) ? out : share < 0.5 ? from : to;
        }
    };
};
/** A length that gives no further, of `ms` milliseconds: none for a time that isn't one. */
const exactly = (ms) => {
    const d = Duration.millis(globalThis.Number.isFinite(ms) ? Math.max(0, ms) : 0);
    return { natural: d, min: d, max: d };
};
/**
 * The length of a join made of parts that each say how long they take: the slowest decides, and none gives below the
 * least the slowest to give allows.
 */
const longest = (lengths) => Array.reduce(Array.tailNonEmpty(lengths), Array.headNonEmpty(lengths), (a, b) => ({
    natural: Duration.max(a.natural, b.natural),
    min: Duration.max(a.min, b.min),
    max: Duration.max(a.max, b.max)
}));
/** A join's timing, read on a part of the state its own: through `get`. */
export const timingOf = (join, get) => {
    const { length, moments } = join;
    return {
        length: length === undefined ? undefined : (from, to) => length(get(from), get(to)),
        moments: moments === undefined ? undefined : (from, to, fitted) => moments(get(from), get(to), fitted)
    };
};
/** The timing of a join made of parts: the longest length any says, and every moment each names. */
const combined = (parts) => {
    const lengths = Array.flatMap(parts, (p) => (p.length === undefined ? [] : [p.length]));
    const moments = Array.flatMap(parts, (p) => (p.moments === undefined ? [] : [p.moments]));
    return {
        length: Array.match(lengths, {
            onEmpty: () => undefined,
            onNonEmpty: (all) => (from, to) => longest(Array.map(all, (f) => f(from, to)))
        }),
        moments: Array.isReadonlyArrayNonEmpty(moments)
            ? (from, to, fitted) => Array.flatMap(moments, (f) => f(from, to, fitted))
            : undefined
    };
};
/** A state whose every number is 0: no velocity. */
export const still = (mixer, state) => mixer.write(state, Array.map(mixer.paths, () => 0));
/**
 * The velocity, a second, of a state that was `a` `dt` ms before it is `b` (a backward difference), in the state's
 * shape: what a join carries on and what a live replan keeps.
 */
export const velocity = (mixer, a, b, dt) => {
    const x = mixer.read(a);
    return mixer.write(b, Array.map(mixer.read(b), (v, i) => ((v - (x[i] ?? v)) / dt) * 1000));
};
/** The Schema's own join: its mix, eased by `curve` (`ease-in-out` unless given). It carries nothing. */
export const join = (mixer, curve) => {
    const ease = curveOf(curve, 1000);
    return { at: (from, to, p) => Effect.succeed(mixer.mix(from, to, ease(p.share))), carries: false };
};
/** The smoothstep `3x² − 2x³`: 0 and flat at 0, 1 and flat at 1. */
const smoothstep = (x) => x * x * (3 - 2 * x);
/** The most a spring is said to take to settle: one with little or no damping rings on for longer than any move. */
const MOST_SETTLE = 10;
/**
 * How long, in seconds, a spring of natural frequency `w` (rad/s) and damping ratio `z` takes from rest `d` away to come
 * within `within` of its key and stay: under its envelope when it rings, and else where its fall from rest, which never
 * overshoots, crosses it.
 */
const settles = (d, within, w, z) => {
    if (!(d > within) || !(w > 0))
        return 0;
    if (z > 0 && z < 1)
        return Math.min(MOST_SETTLE, Math.log(d / (within * Math.sqrt(1 - z * z))) / (z * w));
    if (!(z >= 1))
        return MOST_SETTLE;
    const config = { frequency: w / (2 * Math.PI), damping: z };
    const from = Springs.channel({ key: "settle", unit: "px", config, value: [d], target: [0] });
    const away = (t) => Math.abs(Springs.step(from, t * 1000).value[0] ?? 0);
    if (away(MOST_SETTLE) > within)
        return MOST_SETTLE;
    // The fall from rest only shrinks, so halving finds where it crosses.
    const found = Array.reduce(Array.range(1, 60), { lo: 0, hi: MOST_SETTLE }, ({ hi, lo }) => {
        const mid = (lo + hi) / 2;
        return away(mid) > within ? { lo: mid, hi } : { lo, hi: mid };
    });
    return found.hi;
};
export function spring(mixer, options) {
    const w = 2 * Math.PI * (options?.frequency ?? 3);
    const z = options?.damping ?? 0.5;
    const within = options?.within;
    return {
        carries: options?.carries ?? true,
        at: (from, to, p) => {
            if (p.share <= 0)
                return Effect.succeed(from);
            if (p.share >= 1)
                return Effect.succeed(to);
            const ms = Duration.toMillis(p.length);
            const a = mixer.read(from);
            const b = mixer.read(to);
            const v = mixer.read(p.velocity);
            const target = Array.map(a, (x0, i) => b[i] ?? x0);
            const start = Springs.channel({
                key: "mix",
                unit: "px",
                config: { frequency: w / (2 * Math.PI), damping: z },
                value: a,
                velocity: Array.map(a, (_, i) => v[i] ?? 0),
                target
            });
            // What is left at the end is taken out along a smoothstep, flat at both ends: the start keeps its velocity.
            const end = Springs.step(start, ms);
            const now = Springs.step(start, p.share * ms);
            const h = smoothstep(p.share);
            const numbers = Array.map(a, (x0, i) => {
                const goal = target[i] ?? x0;
                const rest = (end.value[i] ?? 0) - (target[i] ?? x0);
                const x = (now.value[i] ?? 0) - h * rest;
                return globalThis.Number.isFinite(x) ? x : lerp(x0, goal, p.share);
            });
            const sprung = mixer.write(mixer.mix(from, to, p.share), numbers);
            return Effect.succeed(mixer.is(sprung) ? sprung : mixer.mix(from, to, p.share));
        },
        length: within === undefined ? undefined : (from, to) => {
            const a = mixer.read(from);
            const b = mixer.read(to);
            const d = Math.hypot(...Array.map(a, (x, i) => x - (b[i] ?? x)));
            return exactly(1000 * settles(d, within, w, z));
        }
    };
}
/** The time in the air, in seconds, of a flight under `gravity` from `a` to `b` whose top clears the higher end by `clear`. */
const airtime = (a, b, gravity, clear) => {
    const top = Math.min(a.y, b.y) - Math.max(0, clear);
    return (Math.sqrt(2 * (a.y - top)) + Math.sqrt(2 * (b.y - top))) / Math.sqrt(gravity);
};
/**
 * Where the top of a flight from `a` to `b` in `seconds` under `gravity` is, as a share of its time: below 0 for a
 * flight that is part of a fall already under way, past 1 for one that lands on its way up.
 */
const topShare = (a, b, gravity, seconds) => {
    const k = seconds * Math.sqrt(gravity / 2);
    const up = (k + (a.y - b.y) / k) / 2;
    return (up * Math.sqrt(2 / gravity)) / seconds;
};
export function arc(given) {
    const gravity = typeof given === "number" ? given : given.gravity;
    const flight = {
        carries: false,
        at: (from, to, p) => {
            if (p.share <= 0)
                return Effect.succeed(from);
            if (p.share >= 1)
                return Effect.succeed(to);
            const seconds = Duration.toMillis(p.length) / 1000;
            const x = lerp(from.x, to.x, p.share);
            const k = seconds * Math.sqrt(gravity / 2);
            const drop = from.y - to.y;
            if (!(k > 0))
                return Effect.succeed({ x, y: lerp(from.y, to.y, p.share) });
            // The top is at `up` times the time a unit fall takes: below zero, behind the start, a fall already under way.
            const up = (k + drop / k) / 2;
            const top = from.y - up * up;
            const t = p.share * seconds - up * Math.sqrt(2 / gravity);
            return Effect.succeed({ x, y: top + (gravity / 2) * t * t });
        }
    };
    if (typeof given === "number")
        return flight;
    return {
        ...flight,
        length: (from, to) => {
            const natural = airtime(from, to, gravity, given.clear);
            const least = airtime(from, to, gravity, 0);
            if (!(globalThis.Number.isFinite(natural) && globalThis.Number.isFinite(least)))
                return exactly(0);
            return { ...exactly(1000 * natural), min: Duration.millis(1000 * Math.min(least, natural)) };
        },
        moments: (from, to, length) => {
            const seconds = Duration.toMillis(length) / 1000;
            const share = topShare(from, to, gravity, seconds);
            // A top within a microsecond of an end is that end, as far as a float can tell: a fall from rest has none.
            const inside = share * seconds > 1e-6 && (1 - share) * seconds > 1e-6;
            return inside ? [{ name: "apex", share }] : [];
        }
    };
}
const millisOf = (input, otherwise) => input === undefined ? otherwise : ms(input);
/**
 * A join that takes longer the farther it goes: `base`, and a second more for every `speed` of distance, held between
 * `least` and `most`, as the camera and the page's scroll pace their own moves. It moves as `join` does.
 */
export const paced = (join, options) => {
    const base = millisOf(options.base, 0);
    const least = millisOf(options.least, 0);
    const most = millisOf(options.most, Infinity);
    return {
        ...join,
        length: (from, to) => {
            const ms = base + (1000 * Math.abs(options.distance(from, to))) / options.speed;
            return exactly(Number.clamp(ms, { minimum: least, maximum: most }));
        }
    };
};
/** The velocity a part of a state came in with, as the part's own. */
const part = (p, get) => ({
    share: p.share,
    length: p.length,
    velocity: get(p.velocity)
});
/** `base`, with the part of the state an Optic lens reaches joined by `inner`: as long as the longer of the two says. */
export const focus = (base, lens, inner) => ({
    carries: base.carries || inner.carries,
    at: Effect.fnUntraced(function* (from, to, p) {
        const whole = yield* base.at(from, to, p);
        return lens.replace(yield* inner.at(lens.get(from), lens.get(to), part(p, lens.get)), whole);
    }),
    ...combined([base, timingOf(inner, lens.get)])
});
/** `base`, with each field given here joined its own way: as long as the longest of them says. */
export const struct = (base, fields) => {
    const keys = Array.filter(Struct.keys(fields), (key) => fields[key] !== undefined);
    const one = (key, whole, from, to, p) => {
        const j = fields[key];
        const lens = Optic.id().key(key);
        return j === undefined
            ? Effect.succeed(whole)
            : Effect.map(j.at(from[key], to[key], part(p, lens.get)), (value) => lens.replace(value, whole));
    };
    const timings = Array.flatMap(keys, (key) => {
        const j = fields[key];
        return j === undefined ? [] : [timingOf(j, (s) => s[key])];
    });
    return {
        carries: base.carries || Array.some(keys, (key) => fields[key]?.carries === true),
        at: (from, to, p) => Effect.flatMap(base.at(from, to, p), (whole) => Effect.reduce(keys, () => whole, (acc, key) => one(key, acc, from, to, p))),
        ...combined([base, ...timings])
    };
};
