import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { BlockDiagram as Model } from "./model.js";
/** The block grammar (`header` precedence over `blocks` handles `block` on line 1 cleanly). */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
