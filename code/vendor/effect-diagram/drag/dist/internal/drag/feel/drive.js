import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Option from "effect/Option";
import * as Gate from "./gate.js";
import { cameraAt, hyp, toScene, toScreen } from "./space.js";
/** Fails the law run. */
export const fail = (message, counterexample) => Effect.fail({ _tag: "LawFailure", message, counterexample });
/** Fails the law run unless `ok`. */
export const check = (ok, message, counterexample) => ok ? Effect.void : fail(message, counterexample?.());
/** How many turns of the scheduler a law gives the engine to answer: far more than two frames of work. */
export const BUDGET = 4000;
/** `n` turns of the scheduler. */
export const turns = (n) => Effect.gen(function* () {
    for (let i = 0; i < n; i++)
        yield* Effect.yieldNow;
});
/** Asks `poll` once a turn until it answers, at most `budget` times. */
export const within = (poll, budget = BUDGET) => Effect.gen(function* () {
    for (let i = 0; i < budget; i++) {
        const found = yield* poll;
        if (Option.isSome(found))
            return found;
        yield* Effect.yieldNow;
    }
    return Option.none();
});
/** An effect's value if it ends within the budget's turns; none if it does not. */
export const bounded = (self, budget = BUDGET) => Effect.raceFirst(Effect.asSome(self), Effect.as(turns(budget), Option.none()));
/** The first sample's time: any will do, so long as time runs on from it. */
export const T0 = 1000;
/** The press sample's `seq`. */
export const SEQ0 = 1;
/** A frame at 120 Hz and at 60 Hz, in ms. */
export const HZ120 = 1000 / 120;
export const HZ60 = 1000 / 60;
/** How the start preview differs from drag-semantics §1 (pointerSeq the press's, epoch 0, nothing shown), if it does. */
const startFault = (p, press) => {
    if (p.pointerSeq !== SEQ0)
        return Option.some(`the start preview answers sample ${p.pointerSeq}, not the press`);
    if (p.epoch !== 0)
        return Option.some(`the start preview is in epoch ${p.epoch}`);
    if (p.matchId !== "")
        return Option.some(`the start preview shows ${p.matchId}`);
    if (Option.isSome(p.choice) || Option.isSome(p.shown))
        return Option.some("the start preview has a choice");
    if (hyp(p.pointer, press) > 1e-6 * Math.max(1, Math.abs(press.x), Math.abs(press.y))) {
        return Option.some("the start preview's pointer is not the press taken through the camera");
    }
    return Option.none();
};
/** Presses the part through a gate (holding renders unless `opened`) and checks the start preview. */
export const begin = (ctx, options = {}) => Effect.gen(function* () {
    const gate = Gate.make(ctx.target, options.opened ?? false);
    const sample = { at: toScreen(ctx.zoom, ctx.press), t: T0, seq: SEQ0 };
    const session = yield* ctx.driver.start(gate.target, {
        state: options.state ?? ctx.state,
        scene: options.scene ?? ctx.scene,
        part: ctx.part,
        pointer: sample,
        camera: cameraAt(ctx.zoom),
        spec: ctx.spec
    });
    const first = yield* bounded(session.latest);
    if (Option.isNone(first))
        return yield* fail("the session never published its start preview");
    const fault = startFault(first.value, toScene(ctx.zoom, sample.at));
    if (Option.isSome(fault))
        return yield* fail(fault.value, { preview: summary(first.value) });
    const run = { session, gate, seen: [], sample, last: first.value };
    run.seen.push({ preview: first.value, sample, why: "start" });
    return run;
});
/** Reads the newest preview and keeps it if it is new. */
export const glance = (run, why) => Effect.map(run.session.latest, (p) => {
    if (p !== run.last) {
        run.last = p;
        run.seen.push({ preview: p, sample: run.sample, why });
    }
    return p;
});
/** Sends a sample at a screen point at time `t`, and waits for the preview that answers it. */
export const moveAt = (run, at, t, coalesced) => Effect.gen(function* () {
    const sample = {
        at,
        t,
        seq: run.sample.seq + 1,
        ...(coalesced === undefined ? {} : { coalesced })
    };
    run.sample = sample;
    yield* run.session.move(sample);
    const answered = yield* within(Effect.map(run.session.latest, (p) => (p.pointerSeq >= sample.seq ? Option.some(p) : Option.none())));
    if (Option.isNone(answered)) {
        return yield* fail(`no preview answered sample ${sample.seq}`, { at, last: summary(run.last) });
    }
    run.last = answered.value;
    run.seen.push({ preview: answered.value, sample, why: "move" });
    return answered.value;
});
/** Sends a sample `dt` ms after the last, at a screen point, and waits for the preview that answers it. */
export const move = (run, at, dt) => moveAt(run, at, run.sample.t + dt);
/** Sends samples at each point in turn, `dt` ms apart. */
export const walk = (run, points, dt) => Effect.forEach(points, (p) => move(run, p, dt), { concurrency: 1, discard: true });
/** Sends `n` samples where the pointer is, `dt` ms apart. */
export const rest = (run, n, dt) => Effect.gen(function* () {
    for (let i = 0; i < n; i++)
        yield* move(run, run.sample.at, dt);
});
/** How long a render the gate let through may take to end, in turns. */
const LANDING = 400;
/** Lets one held render through (the one `pick` chooses), waits for it to end, and keeps what the drag shows then. */
export const land = (run, pick) => Effect.gen(function* () {
    const job = run.gate.release(pick);
    if (job === undefined)
        return false;
    yield* within(Effect.sync(() => (Gate.over(job.status) ? Option.some(true) : Option.none())), LANDING);
    yield* turns(20);
    yield* glance(run, "landing");
    return true;
});
/** Lets the first held render `which` picks through, as `land` does; false, and none let through, where it picks none. */
export const landWhere = (run, which) => Effect.suspend(() => Option.match(Array.findFirstIndex(run.gate.waiting(), which), {
    onNone: () => Effect.succeed(false),
    onSome: (i) => land(run, () => i)
}));
/** Lets every render through, now and later, and waits for the drag to settle (`awaitSettled`). */
export const settle = (run) => Effect.gen(function* () {
    run.gate.open();
    const settled = yield* bounded(run.session.awaitSettled);
    if (Option.isNone(settled))
        return yield* fail("awaitSettled did not return with every render let through");
    yield* glance(run, "landing");
});
/**
 * Lets every render through, waits for the drag to settle, and keeps the settled preview: the one a law may compare
 * with what the drag shows, since an unsettled preview's scene need not stand for it yet (drag-semantics §5).
 */
export const settledPreview = (run) => Effect.gen(function* () {
    yield* settle(run);
    const found = yield* within(Effect.map(run.session.latest, (p) => (p.settled ? Option.some(p) : Option.none())));
    if (Option.isNone(found)) {
        return yield* fail("no preview is settled once awaitSettled has returned", { last: summary(run.last) });
    }
    if (found.value !== run.last) {
        run.last = found.value;
        run.seen.push({ preview: found.value, sample: run.sample, why: "landing" });
    }
    return found.value;
});
/** Sends samples at each point in turn, `dt` ms apart, letting the drag settle after each. */
export const walkSettled = (run, points, dt) => Effect.forEach(points, (p) => Effect.andThen(move(run, p, dt), settledPreview(run)), {
    concurrency: 1,
    discard: true
});
/** Runs a command on the session within the budget, then keeps what the drag shows. */
export const command = (run, name, self) => Effect.gen(function* () {
    const done = yield* bounded(self);
    if (Option.isNone(done))
        return yield* fail(`${name} did not return`);
    yield* glance(run, "command");
    return done.value;
});
/** A preview's stamps and choice, for a counterexample. */
export const summary = (p) => ({
    pointerSeq: p.pointerSeq,
    epoch: p.epoch,
    matchId: p.matchId,
    choice: p.choice,
    continuous: p.continuous,
    pointer: p.pointer
});
/** Whether two options hold equal values (`Equal.equals`). */
export const sameOption = (a, b) => Option.match(a, {
    onNone: () => Option.isNone(b),
    onSome: (x) => Option.match(b, { onNone: () => false, onSome: (y) => Equal.equals(x, y) })
});
