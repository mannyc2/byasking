import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { XyChart } from "./model.js";
/** The XY chart grammar. */
export declare const grammar: Grammar.Grammar<XyChart>;
/** `xychart` and `xychart-beta` text in and out. */
export declare const mermaid: Mermaid.Codec<XyChart>;
