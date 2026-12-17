import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import { type Sequence as Model } from "./model.js";
/** The sequence grammar. Writing reports what Mermaid cannot hold (`lossy`). */
export declare const grammar: Grammar.Grammar<Model>;
/** `sequenceDiagram` text in and out. */
export declare const mermaid: Mermaid.Codec<Model>;
