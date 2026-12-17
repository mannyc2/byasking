import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { GitGraph } from "./model.js";
export declare const grammar: Grammar.Grammar<GitGraph>;
export declare const mermaid: Mermaid.Codec<GitGraph>;
