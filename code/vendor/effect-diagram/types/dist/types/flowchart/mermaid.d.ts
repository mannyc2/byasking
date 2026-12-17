import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Flowchart as Model } from "./model.js";
/** The flowchart grammar: `A[Label] --> B`, subgraphs, classDef and style lines, direction, front matter. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
