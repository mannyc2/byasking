import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { UiAtom } from "effect/ui";
import { memo } from "../memo.js";
/** A view adapter, as the view's props declare it: any value with the adapter's state and dispatch. */
export const isViewed = (u) => Predicate.hasProperty(u, "state") && Predicate.hasProperty(u, "dispatch") && Predicate.hasProperty(u, "changes");
/** The props field of a board's view adapter, never serialized. */
export const ViewedSchema = /*#__PURE__*/ Schema.declare(isViewed, { expected: "Board.ViewAdapter" });
const seenOf = (adapter) => ({
    state: adapter.state.value,
    onScreen: adapter.onScreen(),
    shown: adapter.shown()
});
// Benign memo (PAT-19): a pure function of its key, so a copy or a proxy of the key only misses the cache and reads
// the same board through its own member. `UiAtom.family` asks the same Atom for the same argument.
const atoms = /*#__PURE__*/ new WeakMap();
/** The member for an adapter: read now, and again at every change while a reader reads it. */
const atomOf = (adapter) => memo(atoms, adapter, () => Atom.readable((get) => {
    get.addFinalizer(Effect.runCallback(Stream.runForEach(adapter.changes, () => Effect.sync(() => get.setSelf(seenOf(adapter))))));
    return seenOf(adapter);
}));
const isSeen = (u) => Predicate.hasProperty(u, "state") && Predicate.hasProperty(u, "onScreen");
/**
 * The board as its view and plugins read it: `reads: { board: { provider: Seen, select: (_, props) => props.adapter } }`.
 * Its readers take an `AtomRegistry` from their services (`provided`).
 * @stability experimental
 */
export const Seen = /*#__PURE__*/ UiAtom.family(atomOf, {
    name: "effect-diagram/BoardView/board",
    schema: /*#__PURE__*/ Schema.declare(isSeen, { expected: "the board as seen" })
});
