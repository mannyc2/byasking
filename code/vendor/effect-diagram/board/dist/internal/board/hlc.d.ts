/**
 * A hybrid logical clock (Kulkarni et al., 2014): a wall-clock time in ms, a counter for events in the same ms, and
 * the replica that made it. Every commit a board lands takes the next time of its replica's clock (`tick`), and a
 * replica that hears of another's edit moves its clock past it (`receive`), so times only grow and two replicas order
 * every edit the same way (`Order`): by time, then counter, then replica. What `Board.Persistence` orders its entries
 * by, in place of a version number each replica counts on its own. Salvaged from `v2/p4-board`'s `Hlc.ts`.
 */
import * as Order_ from "effect/Order";
/** A time on a replica's hybrid logical clock. */
export interface Hlc {
    /** The wall-clock time it was made at, or the latest heard of, in ms since the epoch. */
    readonly wallMs: number;
    /** Events within the same `wallMs`, counted from 0. */
    readonly logical: number;
    /** The replica whose clock made it: what breaks a tie. */
    readonly replicaId: string;
}
/** The time before every edit on a replica: 0 ms, count 0. */
export declare const zero: (replicaId: string) => Hlc;
/** The next time on `local`'s clock at wall time `nowMs`: later than `local`, whatever the wall clock says. */
export declare const tick: (local: Hlc, nowMs: number) => Hlc;
/** `local`'s clock once it hears of `remote` at wall time `nowMs`: later than both, on `local`'s replica. */
export declare const receive: (local: Hlc, remote: Hlc, nowMs: number) => Hlc;
/** Times in order: by wall time, then counter, then replica id; two replicas sort the same edits the same way. */
export declare const Order: Order_.Order<Hlc>;
