import * as Effect from "effect/Effect";
import * as EventLog from "effect/eventlog/EventLog";
import type * as Order from "effect/Order";
import type * as Scope from "effect/Scope";
import type { Board } from "../board/boardTypes.js";
import * as Hlc from "../board/hlc.js";
import { type DiagramEvent } from "./events.js";
/**
 * How a sync replays: the order it replays a document's events in, as the replica `own` sees them, and whether it
 * asks the page's `accept` of each. The library's are time order (`byTime`) and yes; the law's mutants plant others.
 */
export interface Seams {
    readonly order: (own: string) => Order.Order<DiagramEvent>;
    readonly accepts: boolean;
}
/** The library's sync: time order, `accept` asked. */
export declare const SEAMS: Seams;
/** How far ahead of the board's wall clock another replica's time may be and still move its clock: one minute. */
export declare const MAX_SKEW_MS = 60000;
/**
 * The highest counter another replica's time may carry and still move the board's clock: a 16-bit logical counter cap
 * well below `MAX_SAFE_INTEGER`, so subsequent local ticks within the same millisecond or skew window never approach
 * 2^53.
 */
export declare const MAX_LOGICAL = 65535;
/** Whether another replica's time may move the board's clock at wall time `now` (`MAX_SKEW_MS`, `MAX_LOGICAL`). */
export declare const trusted: (hlc: Hlc.Hlc, now: number) => boolean;
/**
 * A board kept in step with its document in the event log, as long as the scope: bound, its held entries written,
 * caught up once before it returns, then stepped each time the log takes one of the document's events. A defect for
 * a board made with no store, a second sync of one board at once, a replica id another board's sync took, and a board
 * that starts from another model or look than the document's other boards (`Hubs.bind`). As the scope closes, the
 * board's commits not yet at its store are written first (`written`), then the replica is let go.
 */
export declare const make: (seams: Seams) => <M>(board: Board<M>, options: {
    readonly documentId: string;
}) => Effect.Effect<void, never, Scope.Scope | EventLog.EventLog>;
/** The library's sync (`EventLog.sync`): `make` at the library's seams; only the law's mutants plant others. */
export declare const sync: <M>(board: Board<M>, options: {
    readonly documentId: string;
}) => Effect.Effect<void, never, Scope.Scope | EventLog.EventLog>;
