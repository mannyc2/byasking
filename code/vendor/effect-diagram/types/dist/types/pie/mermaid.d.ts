import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Pie } from "./model.js";
/** The pie grammar. */
export declare const grammar: Grammar.Grammar<Pie>;
/** `pie` text in and out. */
export declare const mermaid: Mermaid.Codec<Pie>;
