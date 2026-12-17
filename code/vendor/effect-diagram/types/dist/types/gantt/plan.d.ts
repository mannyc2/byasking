import * as Problem from "@effect-diagram/doc/Problem";
import type { Gantt } from "./model.js";
/** A task's start and end, and where its bar ends when excluded days pushed the end out. */
export type Planned = Readonly<Record<"start" | "end" | "shownEnd", number | undefined>>;
export type Plan = {
    readonly keys: ReadonlyArray<string>;
    readonly tasks: ReadonlyArray<Planned>;
} & {
    readonly today: number;
    readonly template: string;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
export declare const plan: (model: Gantt) => Plan;
export declare const TICK_INTERVAL: RegExp;
/** The type's lint: the plan's problems, then a chart with no tasks, a task with no name, an end before its start. */
export declare const lint: (model: Gantt) => ReadonlyArray<Problem.Problem>;
