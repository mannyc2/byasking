/**
 * Tree view, part 1 of 4: the model Schema. Files and directories as a flat list of entries, each naming the
 * directory it sits in, so every entry is a part with an id, selectors, patches and drags. An entry with no parent
 * is at the top; entries keep their order in the list.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
export declare const Entry: Schema.Struct<{
    id: Schema.String;
    /** The name as written, without a closing slash; absent, the id. */
    name: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
    /** Absent, a file. A directory is written with a closing slash and drawn bold. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["file", "directory"]>>;
    /** An icon name (`logos:react`); kept and written back, not drawn. */
    icon: Schema.optionalKey<Schema.String>;
    /** Class names for look rules; `highlight` tints the entry and draws its lines in the accent. */
    class: Schema.optionalKey<Schema.String>;
    /** Words drawn after the names, muted. */
    note: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    entries: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name as written, without a closing slash; absent, the id. */
        name: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
        /** Absent, a file. A directory is written with a closing slash and drawn bold. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["file", "directory"]>>;
        /** An icon name (`logos:react`); kept and written back, not drawn. */
        icon: Schema.optionalKey<Schema.String>;
        /** Class names for look rules; `highlight` tints the entry and draws its lines in the accent. */
        class: Schema.optionalKey<Schema.String>;
        /** Words drawn after the names, muted. */
        note: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface TreeView extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<TreeView, unknown>;
export {};
