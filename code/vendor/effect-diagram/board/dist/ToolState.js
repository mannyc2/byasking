import * as Array from "effect/Array";
import * as Option from "effect/Option";
import { past } from "./internal/board/space.js";
/** A state's answer that keeps it, with a new context when one is given (`Stay` with none passes the input up). */
export const stay = (context) => context === undefined ? { _tag: "Stay" } : { _tag: "Stay", context };
/** A state's answer that moves to the state `stateId`, with a new context when one is given. */
export const enter = (stateId, context) => context === undefined ? { _tag: "Enter", stateId } : { _tag: "Enter", stateId, context };
/** A state's answer that leaves it for its parent's initial child. */
export const exit = { _tag: "Exit" };
/** The path from `root` down to the state `id`, root first: none when the chart has no such state. */
const pathTo = (root, id) => {
    if (root.id === id)
        return Option.some([root]);
    for (const child of root.children ?? []) {
        const found = pathTo(child, id);
        if (Option.isSome(found))
            return Option.some([root, ...found.value]);
    }
    return Option.none();
};
/**
 * The path to the state `id` nearest the active state at `depth`: in that state's own subtree, else in its parent's,
 * and so out to the root's, so each tool's own `idle` is the one its states enter (tldraw's transitions go to a
 * sibling). None when the chart has no such state.
 */
const nearest = (states, depth, id) => {
    for (let d = depth; d >= 0; d--) {
        const from = states[d];
        const found = from === undefined ? Option.none() : pathTo(from, id);
        if (Option.isSome(found))
            return Option.some([...states.slice(0, d), ...found.value]);
    }
    return Option.none();
};
/** A path, extended down its last state's `initial` children to a leaf. */
const settle = (path) => {
    const out = [...path];
    for (let last = out.at(-1); last?.children !== undefined && last.children.length > 0; last = out.at(-1)) {
        const children = last.children;
        const named = last.initial;
        const next = named === undefined
            ? children[0]
            : Option.getOrElse(Array.findFirst(children, (c) => c.id === named), () => children[0]);
        if (next === undefined)
            break;
        out.push(next);
    }
    return out;
};
/** The states a path of ids names, root first: as far as the chart has them. */
const statesOf = (root, path) => {
    const out = [];
    let level = [root];
    for (const id of path) {
        const found = Array.findFirst(level, (s) => s.id === id);
        if (Option.isNone(found))
            break;
        out.push(found.value);
        level = found.value.children ?? [];
    }
    return out;
};
/** A tool at rest: the root and its initial children, down to a leaf. */
export const start = (root, context) => ({
    path: Array.map(settle([root]), (s) => s.id),
    context
});
/**
 * A tool after an input: the deepest active state answers first, and a `Stay` with no context passes the input to
 * its parent. An `Enter` to a state the chart lacks, like an input no state takes, leaves the tool as it was.
 */
export const step = (root, active, input) => {
    const states = statesOf(root, active.path);
    for (let depth = states.length - 1; depth >= 0; depth--) {
        const state = states[depth];
        if (state === undefined)
            continue;
        const answer = state.on(input, active.context);
        switch (answer._tag) {
            case "Stay":
                if (answer.context === undefined)
                    continue;
                return { path: active.path, context: answer.context };
            case "Enter": {
                const target = nearest(states, depth, answer.stateId);
                if (Option.isNone(target))
                    return active;
                return { path: Array.map(settle(target.value), (s) => s.id), context: answer.context ?? active.context };
            }
            case "Exit":
                return {
                    path: Array.map(settle(depth === 0 ? [root] : states.slice(0, depth)), (s) => s.id),
                    context: active.context
                };
        }
    }
    return active;
};
/** A tool after the inputs, in order. */
export const run = (root, active, inputs) => Array.reduce(Array.fromIterable(inputs), active, (now, input) => step(root, now, input));
/** Whether the state `id` is on the tool's active path. */
export const isIn = (active, id) => Array.contains(active.path, id);
const running = (root, active) => ({
    id: root.id,
    path: active.path,
    step: (input) => running(root, step(root, active, input))
});
/** A tool for a stage or a board (`Stage.Options.tools`, `Board.Options.tools`): the chart, from `context`. */
export const tool = (root, context) => ({
    id: root.id,
    start: () => running(root, start(root, context))
});
/** The chart let go: no pointer pressed. */
const RELEASED = { pointer: undefined };
const pointerOf = (input) => input._tag === "Down" || input._tag === "Move" || input._tag === "Up" || input._tag === "Cancel"
    ? input.pointer
    : undefined;
/** A press: `pointing`, its pointer and its point kept. */
const pressed = (input) => enter("pointing", { pointer: input.pointer, from: input.sample.at });
/** Whether a key lets go of what the pointer holds: Escape cancels it; Enter and Space drop it, as the board does. */
const letsGo = (input, ctx) => input._tag === "Key" &&
    (input.key === "Escape" || (ctx.pointer !== undefined && (input.key === "Enter" || input.key === "Space")));
/**
 * The board's own pointer phases as a chart: `idle`, then `pointing` on a press (the press that ends a pinch too),
 * `dragging` once the press's pointer has left its point by the board's 3 px slop, `pinching` on a pinch, and back to
 * `idle` on the press's release or cancel, Escape, or (a pointer pressed) Enter or Space, which drop its drag. On a
 * press that holds a part, the board drags exactly when the chart is in `dragging` (`InteractionLaws.oneDragOneUndoLaw`
 * and `escapeNoHistoryLaw` check it); the chart reads no scene, so a press on nothing is no press of the board's, and
 * a drag the keys pick up is the keyboard's.
 */
export const pointer = {
    id: "pointer",
    initial: "idle",
    children: [
        {
            id: "idle",
            on: (input) => input._tag === "Down" ? pressed(input) : input._tag === "Pinch" ? enter("pinching") : stay()
        },
        {
            id: "pointing",
            on: (input, ctx) => input._tag === "Move" && input.pointer === ctx.pointer && ctx.from !== undefined &&
                past(input.sample.at, ctx.from)
                ? enter("dragging")
                : stay()
        },
        { id: "dragging", on: () => stay() },
        {
            id: "pinching",
            on: (input) => input._tag === "Pinch" ? stay() : input._tag === "Down" ? pressed(input) : enter("idle", RELEASED)
        }
    ],
    on: (input, ctx) => ((input._tag === "Up" || input._tag === "Cancel") && pointerOf(input) === ctx.pointer) || letsGo(input, ctx)
        ? enter("idle", RELEASED)
        : stay()
};
/** The board's pointer chart at rest. */
export const pointerIdle = /*#__PURE__*/ start(pointer, RELEASED);
