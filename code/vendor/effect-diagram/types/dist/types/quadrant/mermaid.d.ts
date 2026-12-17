import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { QuadrantChart } from "./model.js";
/** The quadrant chart grammar. */
export declare const grammar: Grammar.Grammar<QuadrantChart>;
/** `quadrantChart` text in and out. */
export declare const mermaid: Mermaid.Codec<QuadrantChart>;
