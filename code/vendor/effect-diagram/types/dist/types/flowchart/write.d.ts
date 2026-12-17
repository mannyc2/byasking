import * as Part from "@effect-diagram/doc/Part";
import type * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Flowchart as Model } from "./model.js";
/** How lines are keyed: a `linkStyle` line names lines by their places in the model, a look rule by these keys. */
export declare const EDGES: Part.Keying;
/**
 * The front matter: the title, a description of more than one line, the lines' curve, and the layout and look rules
 * that no line holds.
 */
export declare const writeFront: (m: Model) => Readonly<Record<string, unknown>>;
/** The flowchart text, `flowchart` and its direction first; what Mermaid cannot hold is said (`lossy`). */
export declare const write: (m: Model, w: Grammar.Writer, report: Grammar.Report) => void;
