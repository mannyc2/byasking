import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Ishikawa as Model } from "./model.js";
/** The Ishikawa grammar: the header, the effect, then each cause indented under the one it explains. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
