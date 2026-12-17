/**
 * Every built-in type, by its folder: the name its entries take (`effect-diagram/types/flowchart`). Each is its
 * Mermaid module, whose codec carries the type (`codec.diagram`) and whose grammar says how a text names it. This
 * module loads all 33, for a host that serves or reads any of them (the command, an agent's server, a playground's
 * full reader); a page that draws one type imports that type's entries instead.
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import * as Array from "effect/Array";
import * as Record from "effect/Record";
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
/** Each type's Mermaid module, by folder, typed by its own model (`byFolder.flowchart.mermaid` reads flowcharts). */
// dprint-ignore: the 33 folders, a few per line
export const byFolder = {
    agentflow, architecture, block, c4, class: classDiagram, cynefin, er, eventmodeling, flowchart, gantt, gitgraph,
    info, ishikawa, journey, kanban, mindmap, packet, pie, quadrant, radar, railroad, requirement, sankey, sequence,
    state, swimlane, timeline, treemap, treeview, usecase, venn, wardley, xychart
};
/** Whether a name is a built-in type's folder. */
export const isFolder = (name) => Record.has(byFolder, name);
/** The folders, in order. */
export const folders = /*#__PURE__*/ Record.keys(byFolder);
/** Every type's codec, in folder order: what `layer` serves and `Mermaid.read` reads with. */
export const all = /*#__PURE__*/ Array.map(folders, (folder) => byFolder[folder].mermaid);
/**
 * Serves every built-in type to everything inside (`Diagram.register(all)`), merged over the outer types: for a host
 * that serves them all, as the command and an agent's server do.
 */
export const layer = /*#__PURE__*/ Diagram.register(all);
