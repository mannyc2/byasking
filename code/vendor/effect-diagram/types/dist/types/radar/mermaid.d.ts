import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Radar } from "./model.js";
/** The radar grammar. */
export declare const grammar: Grammar.Grammar<Radar>;
/** `radar-beta` text in and out. */
export declare const mermaid: Mermaid.Codec<Radar>;
