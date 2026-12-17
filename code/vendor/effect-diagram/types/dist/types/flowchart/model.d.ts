/**
 * Flowchart, part 1 of 4: the model Schema. The reference type for every graph-family type (state, class, ER, C4,
 * architecture, block, requirement, mind map share its shape: parts annotated, layout and look in the model).
 *
 * A type is four modules so pages pay only for what they use:
 * - `model.ts` (this): the Schema. Readers, checks and agents load it; drawing does not. A page that draws imports
 *   only its type, `Flowchart`.
 * - `draw.ts`: the plain drawing, forms and engines as `drawable`, with type-only imports of the model, so a page
 *   that draws typed models never loads Schema.
 * - `index.ts`: `Diagram.make`, the model Schema with `drawable` attached.
 * - `mermaid.ts`: the grammar and the Mermaid codec.
 *
 * Mermaid `classDef` and `style` lines become look rules (`look.rules`), `flowchart LR` sets `layout.direction`, a
 * subgraph's `direction` becomes a `Group` rule. With no direction set, forms choose one for the width. The model
 * holds 54 shapes, edges that end at a node or a group, `~~~` lines, tails and lengths.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/**
 * The ten shapes the look draws by name, then Mermaid's short names, then the seven Mermaid draws that are not in
 * its documented table (folder to cloud); the reader maps Mermaid's aliases onto them.
 */
export declare const Shape: Schema.Literals<readonly ["box", "round", "stadium", "diamond", "hexagon", "circle", "cylinder", "parallelogram", "subroutine", "note", "odd", "lean-l", "trap-b", "trap-t", "dbl-circ", "text", "notch-rect", "lin-rect", "sm-circ", "fr-circ", "fork", "hourglass", "brace", "brace-r", "braces", "bolt", "doc", "delay", "h-cyl", "lin-cyl", "curv-trap", "div-rect", "tri", "win-pane", "f-circ", "lin-doc", "notch-pent", "flip-tri", "sl-rect", "docs", "st-rect", "flag", "bow-rect", "cross-circ", "tag-doc", "tag-rect", "datastore", "folder", "bucket", "console", "browser", "person", "bang", "cloud"]>;
export declare const Node: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    shape: Schema.optionalKey<Schema.Literals<readonly ["box", "round", "stadium", "diamond", "hexagon", "circle", "cylinder", "parallelogram", "subroutine", "note", "odd", "lean-l", "trap-b", "trap-t", "dbl-circ", "text", "notch-rect", "lin-rect", "sm-circ", "fr-circ", "fork", "hourglass", "brace", "brace-r", "braces", "bolt", "doc", "delay", "h-cyl", "lin-cyl", "curv-trap", "div-rect", "tri", "win-pane", "f-circ", "lin-doc", "notch-pent", "flip-tri", "sl-rect", "docs", "st-rect", "flag", "bow-rect", "cross-circ", "tag-doc", "tag-rect", "datastore", "folder", "bucket", "console", "browser", "person", "bang", "cloud"]>>;
    group: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
    link: Schema.optionalKey<Schema.String>;
}>;
export declare const Edge: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted", "thick", "invisible"]>>;
    /** The end at `to`; absent is an arrow. */
    head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
    /** The end at `from`; absent is none. */
    tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
    /** The fewest ranks the edge spans (Mermaid's extra dashes); absent is one. */
    length: Schema.optionalKey<Schema.Int>;
    class: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: an edge without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
export declare const Group: Schema.Struct<{
    class: Schema.optionalKey<Schema.String>;
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    nodes: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        shape: Schema.optionalKey<Schema.Literals<readonly ["box", "round", "stadium", "diamond", "hexagon", "circle", "cylinder", "parallelogram", "subroutine", "note", "odd", "lean-l", "trap-b", "trap-t", "dbl-circ", "text", "notch-rect", "lin-rect", "sm-circ", "fr-circ", "fork", "hourglass", "brace", "brace-r", "braces", "bolt", "doc", "delay", "h-cyl", "lin-cyl", "curv-trap", "div-rect", "tri", "win-pane", "f-circ", "lin-doc", "notch-pent", "flip-tri", "sl-rect", "docs", "st-rect", "flag", "bow-rect", "cross-circ", "tag-doc", "tag-rect", "datastore", "folder", "bucket", "console", "browser", "person", "bang", "cloud"]>>;
        group: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
        link: Schema.optionalKey<Schema.String>;
    }>>;
    edges: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted", "thick", "invisible"]>>;
        /** The end at `to`; absent is an arrow. */
        head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
        /** The end at `from`; absent is none. */
        tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
        /** The fewest ranks the edge spans (Mermaid's extra dashes); absent is one. */
        length: Schema.optionalKey<Schema.Int>;
        class: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: an edge without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
    groups: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        class: Schema.optionalKey<Schema.String>;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>>;
}>;
export interface Flowchart extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Flowchart, unknown>;
export {};
