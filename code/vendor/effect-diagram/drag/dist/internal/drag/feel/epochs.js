import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as String from "effect/String";
import { drawn } from "./context.js";
import { move, settledPreview } from "./drive.js";
import { heldKey } from "./space.js";
/**
 * Sends samples at each point in turn, `dt` ms apart, letting the drag settle after each (`walkSettled`), and keeps
 * the spec each epoch goes on with, read once it settles there.
 */
export const walkKeeping = (run, points, dt) => Effect.gen(function* () {
    const specs = new Map();
    for (const p of points) {
        yield* move(run, p, dt);
        const settled = yield* settledPreview(run);
        if (!specs.has(settled.epoch))
            specs.set(settled.epoch, yield* run.session.spec);
    }
    const kept = specs;
    return kept;
});
/** A start's path with `key` after it. */
const join = (path, key) => (path === "" ? key : `${path}>${key}`);
/** Whether a `matchId` names the start at `path` (not the press's), or a state shown from it. */
const names = (id, path) => id === path || String.startsWith(`${path}>`)(id);
/** Whether a `matchId` is of the start at `path`: named by it, or the press's, which adds no key. */
const under = (id, path) => path === "" || names(id, path);
/** What `spec` reaches, as a preview names it from a start reached by `before`. */
const listedOf = (ctx, spec, before) => {
    const own = ctx.driver.reach(spec, ctx.target);
    const chain = ctx.target.chain;
    return chain === undefined || Option.isNone(before) ? own : Array.map(own, (a) => chain(before.value, a));
};
/** The state `from`'s spec reaches whose key `id` names next, the longest where two would: none where none is. */
const nextKey = (ctx, from, id) => {
    const keyOf = ctx.target.keyOf;
    let best;
    if (keyOf === undefined)
        return best;
    for (const action of ctx.driver.reach(from.spec, ctx.target)) {
        const path = join(from.path, keyOf(action));
        if (names(id, path) && path.length > (best?.path.length ?? -1))
            best = { action, path };
    }
    return best;
};
/** The start passed through that `id` names, the deepest from `from` up: the press's at last. */
const wentBack = (from, id) => {
    let at = from;
    while (!under(id, at.path) && Option.isSome(at.up))
        at = at.up.value;
    return at;
};
/** The state `next` names, reached from `from` by its action: chained after `from`'s where the target chains. */
const switchedTo = (ctx, from, next, state) => {
    const chain = ctx.target.chain;
    const before = Option.match(from.before, {
        onNone: () => next.action,
        onSome: (b) => (chain === undefined ? next.action : chain(b, next.action))
    });
    return { path: next.path, state, before: Option.some(before), up: Option.some(from) };
};
/** A start passed through, gone back to: its own path, state and action, the stack popped to it. */
const goneBackTo = (back) => ({
    path: back.path,
    state: back.state,
    before: back.before,
    up: back.up
});
/**
 * The start epoch `e` goes on from, after `from`'s: the state `from`'s spec reaches that its `matchId` names next,
 * applied to `from`'s state; else the start passed through that it names, gone back to. Either drawn from `from`'s
 * scene, as the engine draws the state it switches to.
 */
const nextStart = (ctx, from, e, id, spec) => Effect.gen(function* () {
    if (ctx.target.keyOf === undefined)
        return Result.fail(`its start is not known: the target keys no state`);
    const to = Option.match(Option.fromUndefinedOr(nextKey(ctx, from, id)), {
        onNone: () => Option.some(goneBackTo(wentBack(from, id))),
        onSome: (next) => Option.map(ctx.target.apply(from.state, next.action), (state) => switchedTo(ctx, from, next, state))
    });
    if (Option.isNone(to)) {
        return Result.fail(`its start is not known: the target refuses the state epoch ${e} goes on from`);
    }
    const scene = yield* drawn(ctx.target, to.value.state, from.scene);
    return Option.match(scene, {
        onNone: () => Result.fail(`its start is not known: the state epoch ${e} goes on from fails to render`),
        onSome: (onScreen) => Result.succeed({ ...to.value, scene: onScreen, spec, listed: listedOf(ctx, spec, to.value.before) })
    });
});
/** Each epoch's `matchId`: its first continuous preview's, which names a combinator after its start, else its first. */
const idsOf = (seen) => {
    const out = new Map();
    const continuous = new Set();
    for (const s of seen) {
        const p = s.preview;
        if (continuous.has(p.epoch) || (out.has(p.epoch) && !p.continuous))
            continue;
        out.set(p.epoch, p.matchId);
        if (p.continuous)
            continuous.add(p.epoch);
    }
    return out;
};
/** Each epoch's start, from the press's on: what a law reads off `seen`, the previews of a walk that kept `specs`. */
export const startsOf = (ctx, seen, specs) => Effect.gen(function* () {
    const press = {
        path: "",
        state: ctx.state,
        scene: ctx.scene,
        before: Option.none(),
        listed: Array.map(ctx.listed, (l) => l.action),
        spec: ctx.spec,
        up: Option.none()
    };
    const out = new Map([[0, Result.succeed(press)]]);
    const ids = idsOf(seen);
    const last = Array.reduce([...ids.keys()], 0, (m, e) => Math.max(m, e));
    for (let e = 1; e <= last; e++) {
        const from = out.get(e - 1);
        const id = ids.get(e);
        const spec = specs.get(e);
        if (from === undefined || Result.isFailure(from)) {
            out.set(e, from ?? Result.fail(`its start is not known: the drag went through epoch ${e - 1} unseen`));
        }
        else if (id === undefined || spec === undefined) {
            out.set(e, Result.fail(`its start is not known: the drag went through epoch ${e} unseen`));
        }
        else
            out.set(e, yield* nextStart(ctx, from.success, e, id, spec));
    }
    return out;
});
/**
 * The state `shown` makes from `start` (from the press's where the target chains, whose previews say their state from
 * the press), drawn by the target from the start's scene, with the key the held part goes by there (`heldKey`); or why
 * it cannot be drawn so.
 */
export const shownFrom = (ctx, start, shown) => Effect.gen(function* () {
    const from = ctx.target.chain === undefined ? start.state : ctx.state;
    const next = ctx.target.apply(from, shown);
    if (Option.isNone(next))
        return Result.fail("the target refuses it there");
    const scene = yield* drawn(ctx.target, next.value, start.scene);
    const key = heldKey(ctx.target, ctx.part, ctx.grab, Option.some(shown), from);
    return Option.match(scene, {
        onNone: () => Result.fail("its render fails there"),
        onSome: (onScreen) => Result.succeed({ state: next.value, scene: onScreen, key })
    });
});
