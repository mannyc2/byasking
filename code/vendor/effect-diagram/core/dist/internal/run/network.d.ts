/**
 * `Diagram.network`: any model drawn from its catalog alone, with the graph kit, for a type with no drawing of its own.
 * A part of an edge collection whose ends are refs (`end: "from"` and `"to"`) is a line between the parts they name;
 * every other part is a box with its label (the collection's `label` field, else its id), and a part whose `parent`
 * ref names another sits inside it, which becomes a group with its label as the caption. The kit lays it out by the
 * type's engine (the first, unless the settings name another; layered when it has none) and paints it in the look. A
 * line whose end names no part, and a parent that names none or holds the part itself, are reported `omitted`.
 */
import type * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Diagram from "./diagramTypes.js";
export declare const draw: (catalog: Part.Catalog, model: unknown, context: Diagram.DrawEnv, description: string) => Kernel.Run<Scene.Scene>;
