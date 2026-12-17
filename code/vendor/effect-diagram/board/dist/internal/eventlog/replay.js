/**
 * A document's events replayed, as every replica replays them (spec 07 §2.3): from the newest snapshot, else the
 * document the board was made with, each patch after it in time order applied and asked of the page's `accept` again,
 * so an edit the page refuses once it comes after another replica's is skipped on every replica alike. And a
 * document's events compacted (`compact`): the newest snapshot and every event after it, in time order, which a log
 * replays as they come (`EventLog.groupCompaction` keeps the order it is written in).
 */
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { apply } from "../board/rebase.js";
import { authorOf, byTime, SnapshotBody } from "./events.js";
/** Whether an event is a snapshot. */
const isSnapshot = (event) => event._tag === "SnapshotCompacted";
/**
 * A document's events compacted: the newest snapshot and every event after it, in time order (`byTime`); every event,
 * in time order, where there is no snapshot. What a log keeps of a document when it compacts it.
 */
export const compact = (events) => {
    const inOrder = Array.sort(events, byTime);
    return Option.match(Array.findLastIndex(inOrder, isSnapshot), {
        onNone: () => inOrder,
        onSome: (newest) => Array.drop(inOrder, newest)
    });
};
const decodeBody = /*#__PURE__*/ Schema.decodeUnknownOption(SnapshotBody);
/** What a snapshot holds, as the board's document: none where it does not decode as one of the board's type. */
const restored = (live, event) => event._tag === "SnapshotCompacted"
    ? Option.flatMap(decodeBody(event.payload.snapshot), (body) => Option.map(Schema.decodeUnknownOption(live.diagram.schema)(body.model), (model) => ({ model, look: body.look })))
    : Option.none();
/** Where a replay starts: past the newest snapshot that decodes, from what it holds; else from the board's first. */
const startOf = (live, events) => Option.getOrElse(Array.findLast(events, (event, i) => Option.map(restored(live, event), (on) => ({ on, from: i + 1 }))), () => ({ on: live.made, from: 0 }));
/**
 * What a document's events leave, replayed in `order`: from where they start (`startOf`), each patch applied to what
 * the ones before it left and, where `accepts`, asked of the page's `accept` as its author's (`by`; absent, the user's); one that does not apply or
 * that the page refuses is skipped. The look counts as the log's (`restyled`) once a snapshot or a look's patch says
 * anything of it; else it is the host's, whose live theme the replay leaves alone.
 */
export const replay = (live, events, order, accepts) => Effect.gen(function* () {
    const inOrder = Array.sort(events, order);
    const start = startOf(live, inOrder);
    let now = start.on;
    for (const event of Array.drop(inOrder, start.from)) {
        if (event._tag === "SnapshotCompacted")
            continue;
        const target = event._tag === "ModelPatched" ? "model" : "look";
        const by = authorOf(event.payload.by);
        const patch = event.payload.patch;
        const applied = apply(live.diagram, now, target, patch);
        if ("error" in applied)
            continue;
        const change = target === "model"
            ? { target, patch, by, next: applied.model }
            : { target, patch, by, next: applied.look };
        const answer = accepts && live.accept !== undefined ? yield* live.accept(change) : undefined;
        if (answer?._tag === "Reject")
            continue;
        now = { model: applied.model, look: applied.look };
    }
    const restyled = start.from > 0 || Array.some(inOrder, (event) => event._tag === "LookPatched");
    return { ...now, restyled };
});
