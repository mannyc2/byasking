import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import { type Wardley as Model } from "./model.js";
/** The Wardley grammar: its statements a line each, a pipeline a block, the grid in front matter. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
