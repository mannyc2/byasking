/**
 * Where a board keeps its commits (`Board.Persistence`): each change to the model or the look, with its time on the
 * replica's hybrid logical clock, appended as it lands; and every entry kept, in clock order, then each new one as it
 * comes. The board reads the service optionally (PAT-03); `layerMemory` keeps the entries in memory, and M3's event
 * log keeps them in an Effect `EventLog`.
 *
 * The memory store subscribes before it reads: its append and a reader's subscribe-and-read are each one transaction,
 * so an entry appended while a reader starts is either among the kept ones the reader reads or in its subscription,
 * never both and never neither. `v2/p4-board`'s store read the kept entries first and subscribed only once they were
 * told, and lost every entry appended in between.
 */
import type * as Patch from "@effect-diagram/doc/Patch";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import type { Author } from "./boardTypes.js";
import * as Hlc from "./hlc.js";
/** One kept edit: its clock time, its patch, whether it changed the model or the look, and who made it. */
export interface Entry {
    readonly hlc: Hlc.Hlc;
    readonly patch: Patch.Patch;
    readonly target: "model" | "look";
    /** Who made the edit (`Change.by`); absent, the user. */
    readonly by?: Author | undefined;
}
declare const Persistence_base: Context.ServiceClass<Persistence, "~effect-diagram/board/Persistence", {
    readonly append: (entry: Entry) => Effect.Effect<void>;
    /**
     * Every entry kept, in clock order, then each one appended later: none lost and none told twice, an entry appended
     * while the kept ones are read included (the store subscribes before it reads).
     */
    readonly entries: Stream.Stream<Entry>;
}>;
/** Where a board keeps its commits, when the host provides one (read optionally, PAT-03). */
export declare class Persistence extends /*#__PURE__*/ Persistence_base {
}
/**
 * A store in memory: every entry kept, in clock order, then each one appended after the reader subscribed. The
 * subscription and the read are one transaction, and so is each append, so no append falls between them. What
 * `layerMemory` provides, and what the event log's store keeps (`EventLog.layer`).
 */
export declare const makeMemory: Effect.Effect<Persistence["Service"]>;
/** A store in memory (`makeMemory`). */
export declare const layerMemory: Layer.Layer<Persistence>;
export {};
