import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Sankey } from "./model.js";
/** The sankey grammar. */
export declare const grammar: Grammar.Grammar<Sankey>;
/** `sankey` text in and out. */
export declare const mermaid: Mermaid.Codec<Sankey>;
