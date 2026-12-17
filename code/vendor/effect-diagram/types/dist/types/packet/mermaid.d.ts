import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Packet as Model } from "./model.js";
/** The packet grammar: the header, then a field a line from bit 0. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
