import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Kanban } from "./model.js";
export declare const grammar: Grammar.Grammar<Kanban>;
export declare const mermaid: Mermaid.Codec<Kanban>;
