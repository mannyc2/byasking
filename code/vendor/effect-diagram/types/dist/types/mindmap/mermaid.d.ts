import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { Mindmap as Model } from "./model.js";
/** The mind map grammar: `mindmap`, an idea a line indented under its parent, icons and classes, front matter. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
