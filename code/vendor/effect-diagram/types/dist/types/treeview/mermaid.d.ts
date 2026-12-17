import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type { TreeView as Model } from "./model.js";
/** The tree view grammar: `treeView-beta`, an entry a line indented under its directory or drawn with box lines. */
export declare const grammar: Grammar.Grammar<Model>;
export declare const mermaid: Mermaid.Codec<Model>;
