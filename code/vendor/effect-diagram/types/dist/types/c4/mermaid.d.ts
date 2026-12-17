import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { C4Diagram as Model } from "./model.js";
/** The C4 grammar. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
