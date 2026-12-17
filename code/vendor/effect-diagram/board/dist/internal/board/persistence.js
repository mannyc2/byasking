import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as TxPubSub from "effect/TxPubSub";
import * as TxQueue from "effect/TxQueue";
import * as TxRef from "effect/TxRef";
import * as Hlc from "./hlc.js";
/** Where a board keeps its commits, when the host provides one (read optionally, PAT-03). */
export class Persistence extends /*#__PURE__*/ Context.Service()("~effect-diagram/board/Persistence") {
}
/** Entries in clock order (`Hlc.Order`). */
const byClock = (entries) => Array.sort(entries, (a, b) => Hlc.Order(a.hlc, b.hlc));
/**
 * A store in memory: every entry kept, in clock order, then each one appended after the reader subscribed. The
 * subscription and the read are one transaction, and so is each append, so no append falls between them. What
 * `layerMemory` provides, and what the event log's store keeps (`EventLog.layer`).
 */
export const makeMemory = /*#__PURE__*/ Effect.gen(function* () {
    const kept = yield* TxRef.make([]);
    const fresh = yield* TxPubSub.unbounded();
    const reading = Effect.acquireRelease(Effect.tx(Effect.gen(function* () {
        const queue = yield* TxPubSub.acquireSubscriber(fresh);
        return { queue, all: yield* TxRef.get(kept) };
    })), ({ queue }) => Effect.tx(TxPubSub.releaseSubscriber(fresh, queue)));
    return Persistence.of({
        append: (entry) => Effect.tx(Effect.andThen(TxRef.update(kept, (all) => [...all, entry]), Effect.asVoid(TxPubSub.publish(fresh, entry)))),
        entries: Stream.unwrap(Effect.map(reading, ({ all, queue }) => Stream.concat(Stream.fromIterable(byClock(all)), Stream.fromEffectRepeat(TxQueue.take(queue)))))
    });
});
/** A store in memory (`makeMemory`). */
export const layerMemory = /*#__PURE__*/ Layer.effect(Persistence, makeMemory);
