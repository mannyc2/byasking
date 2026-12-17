/**
 * A hybrid logical clock (Kulkarni et al., 2014): a wall-clock time in ms, a counter for events in the same ms, and
 * the replica that made it. Every commit a board lands takes the next time of its replica's clock (`tick`), and a
 * replica that hears of another's edit moves its clock past it (`receive`), so times only grow and two replicas order
 * every edit the same way (`Order`): by time, then counter, then replica. What `Board.Persistence` orders its entries
 * by, in place of a version number each replica counts on its own. Salvaged from `v2/p4-board`'s `Hlc.ts`.
 */
import * as Order_ from "effect/Order";
/** The time before every edit on a replica: 0 ms, count 0. */
export const zero = (replicaId) => ({ wallMs: 0, logical: 0, replicaId });
/** A wall time a clock can trust: a time that is no number (NaN, an infinity) counts as 0, so it never moves it. */
const finite = (n) => (globalThis.Number.isFinite(n) ? n : 0);
/** Advances `logical` by one without overflowing safe integers: carries into `wallMs + 1` at `MAX_SAFE_INTEGER`. */
const bump = (wallMs, logical, replicaId) => logical < globalThis.Number.MAX_SAFE_INTEGER
    ? { wallMs, logical: logical + 1, replicaId }
    : { wallMs: wallMs + 1, logical: 0, replicaId };
/** The next time on `local`'s clock at wall time `nowMs`: later than `local`, whatever the wall clock says. */
export const tick = (local, nowMs) => {
    const now = finite(nowMs);
    return now > local.wallMs
        ? { wallMs: now, logical: 0, replicaId: local.replicaId }
        : bump(local.wallMs, local.logical, local.replicaId);
};
/** `local`'s clock once it hears of `remote` at wall time `nowMs`: later than both, on `local`'s replica. */
export const receive = (local, remote, nowMs) => {
    const wall = Math.max(local.wallMs, remote.wallMs, finite(nowMs));
    if (wall === local.wallMs && wall === remote.wallMs) {
        return bump(wall, Math.max(local.logical, remote.logical), local.replicaId);
    }
    if (wall === local.wallMs)
        return bump(wall, local.logical, local.replicaId);
    if (wall === remote.wallMs)
        return bump(wall, remote.logical, local.replicaId);
    return { wallMs: wall, logical: 0, replicaId: local.replicaId };
};
/** Times in order: by wall time, then counter, then replica id; two replicas sort the same edits the same way. */
export const Order = /*#__PURE__*/ Order_.combine(
/*#__PURE__*/ Order_.combine(
/*#__PURE__*/ Order_.mapInput(Order_.Number, (h) => h.wallMs), 
/*#__PURE__*/ Order_.mapInput(Order_.Number, (h) => h.logical)), 
/*#__PURE__*/ Order_.mapInput(Order_.String, (h) => h.replicaId));
