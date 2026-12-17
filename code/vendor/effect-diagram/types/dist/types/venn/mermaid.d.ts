import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Venn } from "./model.js";
/** The venn grammar. */
export declare const grammar: Grammar.Grammar<Venn>;
/** `venn-beta` text in and out. */
export declare const mermaid: Mermaid.Codec<Venn>;
