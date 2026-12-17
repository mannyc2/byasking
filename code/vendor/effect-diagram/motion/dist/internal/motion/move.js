/**
 * Moves as values: key states one after another, each with the length of the join into it and how far that length
 * may give, a name where a fact may pin it, and the join that blends into it. A move of part of a state is lifted into
 * the whole through an Optic lens, and a layer's move runs alongside the body's. The public `Move` re-exports these.
 */
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
import { timingOf } from "./mix.js";
class MoveImpl extends Pipeable.Class {
    from;
    keys;
    layers;
    constructor(from, keys, layers) {
        super();
        this.from = from;
        this.keys = keys;
        this.layers = layers;
    }
}
/** A join's length: `natural`, giving down to `min` and up to `max`, each `natural` unless given. */
export const length = (natural, bounds) => {
    const n = Duration.fromInputUnsafe(natural);
    const min = bounds?.min === undefined ? n : Duration.min(n, Duration.fromInputUnsafe(bounds.min));
    const max = bounds?.max === undefined ? n : Duration.max(n, Duration.fromInputUnsafe(bounds.max));
    return { natural: n, min, max };
};
const isLength = (u) => typeof u === "object" && u !== null && "natural" in u && "min" in u && "max" in u;
/** No length yet: none, until a move asks the key's join. */
const pending = () => ({ ...length(0), unsized: true });
/** A key state of a move. */
export const key = (state, options) => ({
    state,
    name: Option.fromNullishOr(options?.name),
    length: options?.length === undefined
        ? pending()
        : isLength(options.length)
            ? options.length
            : length(options.length),
    join: Option.fromNullishOr(options?.join),
    point: Option.fromNullishOr(options?.point),
    freeze: Math.max(0, Math.round(options?.freeze ?? 0))
});
/**
 * Keys from a state, each that gave no length given its join's for the way from the key before it, when its join says
 * how long it takes.
 */
const sized = (from, keys) => Array.mapAccum(keys, from, (before, k) => {
    const timed = Option.flatMap(k.join, (j) => Option.fromNullishOr(j.length));
    return [
        k.state,
        k.length.unsized === true && Option.isSome(timed) ? { ...k, length: timed.value(before, k.state) } : k
    ];
})[1];
/** A move from a state through its keys, the last the state it goes to. */
export const make = (from, keys) => new MoveImpl(from, sized(from, keys), []);
/** A move that goes nowhere: one key, the state itself, at no length. */
export const still = (state) => make(state, [key(state)]);
/** Whether a move goes nowhere: every key at no length, with no hit-stop. */
export const isStill = (move) => Array.every(move.keys, (k) => Duration.isZero(k.length.natural) && k.freeze === 0);
/** Where a move's body ends: its last key, without its layers. */
export const bodyEnd = (move) => Array.lastNonEmpty(move.keys).state;
/** The state a move ends on: its body's last key, with each layer's last part laid over it. */
export const end = (move) => Array.reduce(move.layers, bodyEnd(move), (state, layer) => layer.focus.take(Array.lastNonEmpty(layer.keys).state, state));
/** One move, then another from where it ends. */
export const andThen = /*#__PURE__*/ dual(2, (self, that) => new MoveImpl(self.from, Array.appendAll(self.keys, that.keys), [...self.layers, ...that.layers]));
/** A move with a layer's move running alongside it, on the layer's own track. */
export const alongside = /*#__PURE__*/ dual(2, (self, layer) => new MoveImpl(self.from, self.keys, [...self.layers, { ...layer, keys: sized(self.from, layer.keys) }]));
/** A move whose key named `name` holds the line's time for `frames` frames once reached: a hit-stop. */
export const freeze = /*#__PURE__*/ dual(3, (self, name, frames) => new MoveImpl(self.from, Array.map(self.keys, (k) => (Option.contains(k.name, name) ? { ...k, freeze: Math.max(0, Math.round(frames)) } : k)), self.layers));
/** A join of a part lifted into the whole: the rest of the state comes from the key it joins into. */
const lifted = (inner, lens) => ({
    ...timingOf(inner, lens.get),
    carries: inner.carries,
    at: (from, to, p) => Effect.map(inner.at(lens.get(from), lens.get(to), { share: p.share, length: p.length, velocity: lens.get(p.velocity) }), (a) => lens.replace(a, to))
});
/** A move of part of a state, lifted into the whole through an Optic lens, the rest of the state `base`'s. */
export const focus = /*#__PURE__*/ dual(3, (self, lens, base) => new MoveImpl(lens.replace(self.from, base), Array.map(self.keys, (k) => ({
    ...k,
    state: lens.replace(k.state, base),
    join: Option.map(k.join, (j) => lifted(j, lens))
})), []));
/** A track of part of a state, reached by an Optic lens, named for Problems. */
export const track = (lens, name) => ({
    name,
    take: (from, into) => lens.replace(lens.get(from), into)
});
/** A layer's move: keys of the whole state, of which only the track's part is taken. */
export const layer = (focus, keys) => ({
    focus,
    keys
});
/** The natural length of a move's keys up to and including `upTo`, hit-stops counted, in ms. */
export const naturalUpTo = (move, upTo, frame) => Array.reduce(Array.take(move.keys, upTo + 1), 0, (sum, k, i) => sum + Duration.toMillis(k.length.natural) + (i < upTo ? k.freeze * frame : 0));
