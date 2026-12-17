import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as EventLog from "effect/eventlog/EventLog";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as TxPubSub from "effect/TxPubSub";
import * as TxRef from "effect/TxRef";
import { DiagramEvents, eventOf, keyAt, keyOf, schema } from "./events.js";
import { compact } from "./replay.js";
const UNBOUND = { document: undefined, held: [], pulls: 0 };
/** The log's hub. */
export class Hub extends /*#__PURE__*/ Context.Service()("~effect-diagram/board/EventLog/Hub") {
}
/** The handlers of the board's events, each telling the hub what it heard: a local write's, not yet (`write`). */
const register = (registry, hub) => {
    const context = Context.make(Hub, hub);
    for (const event of Record.values(DiagramEvents.events)) {
        registry.registerHandlerUnsafe({
            event: event.tag,
            handler: {
                event,
                context,
                handler: ({ payload }) => Option.match(eventOf(event.tag, payload), {
                    onNone: () => Effect.void,
                    onSome: (heard) => Effect.tx(Effect.flatMap(TxRef.get(hub.writing), (writing) => (writing.has(keyOf(heard)) ? Effect.void : Effect.asVoid(TxPubSub.publish(hub.heard, heard)))))
                })
            }
        });
    }
};
/** The log's compaction of each document's events (`compact`), written in the order it keeps them. */
const compaction = (registry) => EventLog.groupCompaction(DiagramEvents, ({ events, write }) => Effect.forEach(compact(events), (event) => write(event._tag, event.payload), { concurrency: 1, discard: true })).pipe(Layer.provide(Layer.succeed(EventLog.Registry, registry)));
/**
 * The log's hub: the one its handlers carry, else a new one, its handlers and its compaction registered with the log's
 * `Registry` (the look and the registration one synchronous step, so two stores starting at once make one). A defect
 * where the log has no `Registry`, or where another's handlers take the board's events.
 */
export const hubOf = /*#__PURE__*/ Effect.gen(function* () {
    const registry = yield* Effect.serviceOption(EventLog.Registry);
    if (Option.isNone(registry)) {
        return yield* Effect.die("BoardEventLog reads the event log's Registry, which EventLog.layerEventLog provides");
    }
    const fresh = Hub.of({
        heard: yield* TxPubSub.unbounded(),
        replicas: yield* TxRef.make(new Map()),
        starts: yield* TxRef.make(new Map()),
        writing: yield* TxRef.make(new Set())
    });
    const found = yield* Effect.sync(() => {
        const handler = registry.value.handlers.get("ModelPatched");
        if (handler !== undefined) {
            return Option.map(Context.getOption(handler.context, Hub), (hub) => ({ hub, made: false }));
        }
        register(registry.value, fresh);
        return Option.some({ hub: fresh, made: true });
    });
    if (Option.isNone(found)) {
        return yield* Effect.die("another handler takes the board's events (DiagramEvents) on this event log");
    }
    if (found.value.made)
        yield* Layer.build(compaction(registry.value));
    return found.value.hub;
});
/** The replica's record, as the hub has it, or an unbound one. */
export const replicaOf = (all, id) => all.get(id) ?? UNBOUND;
const withReplica = (all, id, f) => new Map(all).set(id, f(replicaOf(all, id)));
/** Where a store sends an entry: the document its replica is bound to; else none, the entry held for the next sync. */
export const route = (hub, entry) => Effect.tx(TxRef.modify(hub.replicas, (all) => {
    const id = entry.hlc.replicaId;
    const document = replicaOf(all, id).document;
    if (document !== undefined)
        return [document, all];
    return [undefined, withReplica(all, id, (r) => ({ ...r, held: [...r.held, entry] }))];
}));
/**
 * What is wrong with binding a board's replica to `document`, if anything: another board took its id (each board on a
 * log needs its own, `Board.Options.replica`), a sync of it already runs, or the document's boards started from
 * another model or look than this one's.
 */
const misuse = (replica, start, id, board) => {
    if (replica.board !== undefined && replica.board !== board) {
        return `replica ${id} is another board's: each board on one event log needs its own replica id`;
    }
    if (replica.document !== undefined) {
        return `board ${id} already syncs document ${replica.document}: one sync at a time`;
    }
    const same = start === undefined ||
        (Equal.equals(start.model, board.made.model) && Equal.equals(start.look, board.made.look));
    return same ? undefined : `board ${id} starts from another model or look than the document's other boards`;
};
/**
 * A replica bound to `document` for a sync of `board`: the entries held for it, taken. A defect where another board
 * took the replica's id, a sync of it already runs, or the document's boards started from another model or look.
 */
export const bind = (hub, id, document, board) => Effect.tx(Effect.gen(function* () {
    const all = yield* TxRef.get(hub.replicas);
    const starts = yield* TxRef.get(hub.starts);
    const replica = replicaOf(all, id);
    const wrong = misuse(replica, starts.get(document), id, board);
    if (wrong !== undefined)
        return yield* Effect.die(wrong);
    yield* TxRef.set(hub.replicas, withReplica(all, id, (r) => ({ ...r, document, held: [], board })));
    if (!starts.has(document))
        yield* TxRef.set(hub.starts, new Map(starts).set(document, board.made));
    return replica.held;
}));
/** A replica let go by its sync: its board's entries held for the next. */
export const unbind = (hub, id) => Effect.tx(TxRef.update(hub.replicas, (all) => withReplica(all, id, (r) => ({ ...r, document: undefined }))));
/** One more pull landed on the replica's board. */
export const pulled = (hub, id) => Effect.tx(TxRef.update(hub.replicas, (all) => withReplica(all, id, (r) => ({ ...r, pulls: r.pulls + 1 }))));
const toggled = (all, key, on) => {
    const next = new Set(all);
    if (on)
        next.add(key);
    else
        next.delete(key);
    return next;
};
/**
 * An entry written to the log as its document's event, at its time; whether the log took it. The syncs hear of it
 * once the journal commits it (B18a: its handler, which runs before the commit, tells them nothing). A log that fails
 * to take it says so in the log (`Effect.logError`) and to the syncs (`WriteRefused`), whose board then takes the
 * edit back: the store's append does not fail.
 */
export const write = (hub, log, document, entry) => {
    const payload = { documentId: document, hlc: entry.hlc, patch: entry.patch, by: entry.by };
    const heard = entry.target === "model"
        ? { _tag: "ModelPatched", payload }
        : { _tag: "LookPatched", payload };
    const key = keyAt(heard._tag, entry.hlc);
    const mark = (on) => Effect.tx(TxRef.update(hub.writing, (all) => toggled(all, key, on)));
    return Effect.acquireUseRelease(mark(true), () => Effect.matchCauseEffect(log.write({ schema, event: heard._tag, payload }), {
        onFailure: (cause) => Effect.as(Effect.andThen(Effect.logError("BoardEventLog: an entry not written", cause), Effect.tx(TxPubSub.publish(hub.heard, { _tag: "WriteRefused", entry }))), false),
        onSuccess: () => Effect.as(Effect.tx(TxPubSub.publish(hub.heard, heard)), true)
    }), () => mark(false));
};
