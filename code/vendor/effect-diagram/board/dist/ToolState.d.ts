/**
 * A tool as a hierarchical statechart (tldraw's StateNode, Zag's machines): states nested in states, one path of them
 * active, each input offered to the deepest active state first. A state answers with a transition: `Stay` (handled
 * when it gives a new context, else passed up to its parent), `Enter` (another state, by id, and down its `initial`
 * children: the one nearest the state answering, in its own subtree first, then in each ancestor's), or `Exit` (back
 * to its parent's initial child). Pure: the same chart, context and inputs walk the same
 * path, so a page can test a tool with no stage, and a board keeps its own phases as one (`pointer`).
 *
 * `tool(root, context)` makes the `Tool` a stage or a board runs beside its own input (`Stage.Options.tools`,
 * `Board.Options.tools`), the context's type closed over. Salvaged from `v2/p4-board`, its API kept (contract C4's
 * `Stage.Tool`).
 *
 * @since 1.0.0
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import type { Input, Tool } from "./Stage.js";
export type { 
/** A tool's chart once started, its context hidden: the active path, and the chart after one more input. */
Running, 
/** A page's tool, the chart and its first context, the context's type closed over (`tool`). */
Tool } from "./Stage.js";
/** What a tool hears: a stage's or a board's input (`Stage.Input`). */
export type BoardInput = Input;
/** A state's answer to an input. */
export type ToolTransition<Ctx> = {
    readonly _tag: "Stay";
    readonly context?: Ctx | undefined;
} | {
    readonly _tag: "Enter";
    readonly stateId: string;
    readonly context?: Ctx | undefined;
} | {
    readonly _tag: "Exit";
};
/** A state of a tool, and the states inside it: `initial` names the child entered with it (the first, when unnamed). */
export interface ToolState<Ctx> {
    readonly id: string;
    readonly initial?: string | undefined;
    readonly children?: ReadonlyArray<ToolState<Ctx>> | undefined;
    readonly on: (input: BoardInput, context: Ctx) => ToolTransition<Ctx>;
}
/** A running tool: the path of active states, root first, and the context they share. */
export interface Active<Ctx> {
    readonly path: ReadonlyArray<string>;
    readonly context: Ctx;
}
/** A state's answer that keeps it, with a new context when one is given (`Stay` with none passes the input up). */
export declare const stay: <Ctx = never>(context?: Ctx) => ToolTransition<Ctx>;
/** A state's answer that moves to the state `stateId`, with a new context when one is given. */
export declare const enter: <Ctx = never>(stateId: string, context?: Ctx) => ToolTransition<Ctx>;
/** A state's answer that leaves it for its parent's initial child. */
export declare const exit: ToolTransition<never>;
/** A tool at rest: the root and its initial children, down to a leaf. */
export declare const start: <Ctx>(root: ToolState<Ctx>, context: Ctx) => Active<Ctx>;
/**
 * A tool after an input: the deepest active state answers first, and a `Stay` with no context passes the input to
 * its parent. An `Enter` to a state the chart lacks, like an input no state takes, leaves the tool as it was.
 */
export declare const step: <Ctx>(root: ToolState<Ctx>, active: Active<Ctx>, input: BoardInput) => Active<Ctx>;
/** A tool after the inputs, in order. */
export declare const run: <Ctx>(root: ToolState<Ctx>, active: Active<Ctx>, inputs: Iterable<BoardInput>) => Active<Ctx>;
/** Whether the state `id` is on the tool's active path. */
export declare const isIn: <Ctx>(active: Active<Ctx>, id: string) => boolean;
/** A tool for a stage or a board (`Stage.Options.tools`, `Board.Options.tools`): the chart, from `context`. */
export declare const tool: <Ctx>(root: ToolState<Ctx>, context: Ctx) => Tool;
/** What the board's pointer chart keeps: the pointer pressed, and where it pressed, in the view's px. */
export interface PointerContext {
    readonly pointer: number | undefined;
    readonly from?: Scene.Point | undefined;
}
/**
 * The board's own pointer phases as a chart: `idle`, then `pointing` on a press (the press that ends a pinch too),
 * `dragging` once the press's pointer has left its point by the board's 3 px slop, `pinching` on a pinch, and back to
 * `idle` on the press's release or cancel, Escape, or (a pointer pressed) Enter or Space, which drop its drag. On a
 * press that holds a part, the board drags exactly when the chart is in `dragging` (`InteractionLaws.oneDragOneUndoLaw`
 * and `escapeNoHistoryLaw` check it); the chart reads no scene, so a press on nothing is no press of the board's, and
 * a drag the keys pick up is the keyboard's.
 */
export declare const pointer: ToolState<PointerContext>;
/** The board's pointer chart at rest. */
export declare const pointerIdle: Active<PointerContext>;
