/**
 * What an event log's boards share (`EventLog.layer`'s stores and `sync`): every event of the board's the log heard,
 * and each replica's document, the entries its board made while no sync ran, and the pulls it landed. One for each
 * log: it rides in the context of the handlers it registers for `DiagramEvents` with the log's `Registry` (a log dies
 * writing an event no handler takes), where every later store and sync on the log finds it. A sync wakes for a local
 * write and a remote's alike: a remote's is told by its handler, a local write's once the journal commits it (`write`),
 * never before, as the log runs a handler before its journal commits and a write that fails there is in no log.
 */
import type * as Look from "@effect-diagram/scene/Look";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as EventLog from "effect/eventlog/EventLog";
import type * as Scope from "effect/Scope";
import * as TxPubSub from "effect/TxPubSub";
import * as TxRef from "effect/TxRef";
import type { Entry } from "../board/persistence.js";
import { type DiagramEvent } from "./events.js";
/** A board's replica, as the log's stores and syncs know it. */
export interface Replica {
    /** The document a sync binds the replica to; none while no sync runs. */
    readonly document: string | undefined;
    /** The entries the replica's board made while no sync ran, oldest first: the next sync writes them. */
    readonly held: ReadonlyArray<Entry>;
    /** The pulls the replica's board landed (`sync`): its commits that offered the store no entry. */
    readonly pulls: number;
    /** The board a sync first bound the replica for: no other board's sync may take its id. */
    readonly board?: Syncer | undefined;
}
/** A board as a sync binds it: what it was made with, where its replay starts. */
export interface Syncer {
    readonly made: {
        readonly model: unknown;
        readonly look: Look.Look;
    };
}
/**
 * What the log's syncs hear: an event of the board's the log took, a local write's or a remote's; or an entry of a
 * replica's the log refused to write (`write`), so its sync stops waiting for it.
 */
export type Heard = DiagramEvent | {
    readonly _tag: "WriteRefused";
    readonly entry: Entry;
};
declare const Hub_base: Context.ServiceClass<Hub, "~effect-diagram/board/EventLog/Hub", {
    /** Every event of the board's the log took, as its handler heard it, and every entry it refused to write. */
    readonly heard: TxPubSub.TxPubSub<Heard>;
    /** Each replica, by its id. */
    readonly replicas: TxRef.TxRef<ReadonlyMap<string, Replica>>;
    /** Each document's start, by its id: the model and look the first board a sync bound to it was made with. */
    readonly starts: TxRef.TxRef<ReadonlyMap<string, Syncer["made"]>>;
    /** The events of local writes on their way to the journal, by key (`keyOf`): their handlers tell no sync of them. */
    readonly writing: TxRef.TxRef<ReadonlySet<string>>;
}>;
/** The log's hub. */
export declare class Hub extends /*#__PURE__*/ Hub_base {
}
/**
 * The log's hub: the one its handlers carry, else a new one, its handlers and its compaction registered with the log's
 * `Registry` (the look and the registration one synchronous step, so two stores starting at once make one). A defect
 * where the log has no `Registry`, or where another's handlers take the board's events.
 */
export declare const hubOf: Effect.Effect<Hub["Service"], never, Scope.Scope>;
/** The replica's record, as the hub has it, or an unbound one. */
export declare const replicaOf: (all: ReadonlyMap<string, Replica>, id: string) => Replica;
/** Where a store sends an entry: the document its replica is bound to; else none, the entry held for the next sync. */
export declare const route: (hub: Hub["Service"], entry: Entry) => Effect.Effect<string | undefined>;
/**
 * A replica bound to `document` for a sync of `board`: the entries held for it, taken. A defect where another board
 * took the replica's id, a sync of it already runs, or the document's boards started from another model or look.
 */
export declare const bind: (hub: Hub["Service"], id: string, document: string, board: Syncer) => Effect.Effect<ReadonlyArray<Entry>>;
/** A replica let go by its sync: its board's entries held for the next. */
export declare const unbind: (hub: Hub["Service"], id: string) => Effect.Effect<void>;
/** One more pull landed on the replica's board. */
export declare const pulled: (hub: Hub["Service"], id: string) => Effect.Effect<void>;
/**
 * An entry written to the log as its document's event, at its time; whether the log took it. The syncs hear of it
 * once the journal commits it (B18a: its handler, which runs before the commit, tells them nothing). A log that fails
 * to take it says so in the log (`Effect.logError`) and to the syncs (`WriteRefused`), whose board then takes the
 * edit back: the store's append does not fail.
 */
export declare const write: (hub: Hub["Service"], log: EventLog.EventLog["Service"], document: string, entry: Entry) => Effect.Effect<boolean>;
export {};
