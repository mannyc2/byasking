import type * as Mermaid from "@effect-diagram/core/Mermaid";
import type * as Grammar from "@effect-diagram/grammar/Grammar";
import type * as Layer from "effect/Layer";
import * as agentflow from "./types/agentflow/mermaid.js";
import * as architecture from "./types/architecture/mermaid.js";
import * as block from "./types/block/mermaid.js";
import * as c4 from "./types/c4/mermaid.js";
import * as classDiagram from "./types/class/mermaid.js";
import * as cynefin from "./types/cynefin/mermaid.js";
import * as er from "./types/er/mermaid.js";
import * as eventmodeling from "./types/eventmodeling/mermaid.js";
import * as flowchart from "./types/flowchart/mermaid.js";
import * as gantt from "./types/gantt/mermaid.js";
import * as gitgraph from "./types/gitgraph/mermaid.js";
import * as info from "./types/info/mermaid.js";
import * as ishikawa from "./types/ishikawa/mermaid.js";
import * as journey from "./types/journey/mermaid.js";
import * as kanban from "./types/kanban/mermaid.js";
import * as mindmap from "./types/mindmap/mermaid.js";
import * as packet from "./types/packet/mermaid.js";
import * as pie from "./types/pie/mermaid.js";
import * as quadrant from "./types/quadrant/mermaid.js";
import * as radar from "./types/radar/mermaid.js";
import * as railroad from "./types/railroad/mermaid.js";
import * as requirement from "./types/requirement/mermaid.js";
import * as sankey from "./types/sankey/mermaid.js";
import * as sequence from "./types/sequence/mermaid.js";
import * as state from "./types/state/mermaid.js";
import * as swimlane from "./types/swimlane/mermaid.js";
import * as timeline from "./types/timeline/mermaid.js";
import * as treemap from "./types/treemap/mermaid.js";
import * as treeview from "./types/treeview/mermaid.js";
import * as usecase from "./types/usecase/mermaid.js";
import * as venn from "./types/venn/mermaid.js";
import * as wardley from "./types/wardley/mermaid.js";
import * as xychart from "./types/xychart/mermaid.js";
/** A type's Mermaid module (`effect-diagram/types/<folder>/mermaid`). */
export interface Entry {
    /** Its codec, which carries the type itself (`mermaid.diagram`). */
    readonly mermaid: Mermaid.Codec<any>;
    /** Its grammar: the keyword and aliases a text names it by, and whether their case matters. */
    readonly grammar: Grammar.Grammar<any>;
}
/** Each type's Mermaid module, by folder, typed by its own model (`byFolder.flowchart.mermaid` reads flowcharts). */
export declare const byFolder: {
    readonly agentflow: typeof agentflow;
    readonly architecture: typeof architecture;
    readonly block: typeof block;
    readonly c4: typeof c4;
    readonly class: typeof classDiagram;
    readonly cynefin: typeof cynefin;
    readonly er: typeof er;
    readonly eventmodeling: typeof eventmodeling;
    readonly flowchart: typeof flowchart;
    readonly gantt: typeof gantt;
    readonly gitgraph: typeof gitgraph;
    readonly info: typeof info;
    readonly ishikawa: typeof ishikawa;
    readonly journey: typeof journey;
    readonly kanban: typeof kanban;
    readonly mindmap: typeof mindmap;
    readonly packet: typeof packet;
    readonly pie: typeof pie;
    readonly quadrant: typeof quadrant;
    readonly radar: typeof radar;
    readonly railroad: typeof railroad;
    readonly requirement: typeof requirement;
    readonly sankey: typeof sankey;
    readonly sequence: typeof sequence;
    readonly state: typeof state;
    readonly swimlane: typeof swimlane;
    readonly timeline: typeof timeline;
    readonly treemap: typeof treemap;
    readonly treeview: typeof treeview;
    readonly usecase: typeof usecase;
    readonly venn: typeof venn;
    readonly wardley: typeof wardley;
    readonly xychart: typeof xychart;
};
/** A built-in type's folder. */
export type Folder = keyof typeof byFolder;
/** Whether a name is a built-in type's folder. */
export declare const isFolder: (name: string) => name is Folder;
/** The folders, in order. */
export declare const folders: ReadonlyArray<Folder>;
/** Every type's codec, in folder order: what `layer` serves and `Mermaid.read` reads with. */
export declare const all: ReadonlyArray<Entry["mermaid"]>;
/**
 * Serves every built-in type to everything inside (`Diagram.register(all)`), merged over the outer types: for a host
 * that serves them all, as the command and an agent's server do.
 */
export declare const layer: Layer.Layer<never>;
