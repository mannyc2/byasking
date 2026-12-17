import * as Effect from "effect/Effect";
import type * as Order from "effect/Order";
import type { Live } from "../board/live.js";
import type { On } from "../board/positions.js";
import { type DiagramEvent } from "./events.js";
/**
 * A document's events compacted: the newest snapshot and every event after it, in time order (`byTime`); every event,
 * in time order, where there is no snapshot. What a log keeps of a document when it compacts it.
 */
export declare const compact: (events: ReadonlyArray<DiagramEvent>) => ReadonlyArray<DiagramEvent>;
/** What a replay leaves: the model and the look, and whether the log said anything of the look. */
export interface Replayed<M> extends On<M> {
    readonly restyled: boolean;
}
/**
 * What a document's events leave, replayed in `order`: from where they start (`startOf`), each patch applied to what
 * the ones before it left and, where `accepts`, asked of the page's `accept` as its author's (`by`; absent, the user's); one that does not apply or
 * that the page refuses is skipped. The look counts as the log's (`restyled`) once a snapshot or a look's patch says
 * anything of it; else it is the host's, whose live theme the replay leaves alone.
 */
export declare const replay: <M, E>(live: Live<M, E>, events: ReadonlyArray<DiagramEvent>, order: Order.Order<DiagramEvent>, accepts: boolean) => Effect.Effect<Replayed<M>>;
