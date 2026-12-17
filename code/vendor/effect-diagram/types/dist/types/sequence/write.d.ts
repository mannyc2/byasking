import type * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Sequence as Model, Step } from "./model.js";
type Kinded<T extends string> = Extract<Step, {
    readonly type: T;
}>;
type Message = Kinded<"message">;
type Arrow = Pick<Message, "line" | "head" | "side" | "ends">;
export declare const ARROWS: ReadonlyArray<readonly [string, Arrow]>;
export declare const writeFront: (m: Model) => Readonly<Record<string, unknown>>;
/** The sequence text, `sequenceDiagram` first; what Mermaid cannot hold is said (`lossy`). */
export declare const write: (m: Model, w: Grammar.Writer, report: Grammar.Report) => void;
export {};
