import * as Array from "effect/Array";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Number from "effect/Number";
/** Whether a render is over: drawn, failed or interrupted. */
export const over = (status) => status === "done" || status === "failed" || status === "interrupted";
/** A gate on `target`'s renders, open or holding from the start. */
export const make = (target, opened) => {
    const jobs = [];
    let isOpen = opened;
    const let_ = (job) => {
        Deferred.doneUnsafe(job.go, Effect.void);
    };
    const render = (state, from) => Effect.suspend(() => {
        const job = { id: jobs.length, state, from, status: "waiting", go: Deferred.makeUnsafe() };
        jobs.push(job);
        if (isOpen)
            let_(job);
        return Deferred.await(job.go).pipe(Effect.andThen(Effect.sync(() => (job.status = "running"))), Effect.andThen(target.render(state, from)), Effect.onExit((exit) => Effect.sync(() => {
            job.status = Exit.isSuccess(exit) ? "done" : Exit.hasInterrupts(exit) ? "interrupted" : "failed";
        })));
    });
    const waiting = () => Array.filter(jobs, (job) => job.status === "waiting" && !Deferred.isDoneUnsafe(job.go));
    return {
        target: { ...target, render },
        jobs,
        open: () => {
            isOpen = true;
            for (const job of jobs)
                let_(job);
        },
        hold: () => {
            isOpen = false;
        },
        release: (pick) => {
            const held = waiting();
            const job = held[Number.clamp(pick(held.length), { minimum: 0, maximum: held.length - 1 })];
            if (job !== undefined)
                let_(job);
            return job;
        },
        waiting,
        live: () => Array.filter(jobs, (job) => !over(job.status))
    };
};
