/**
 * The author's layout rules, for a type that places its parts itself: a rule's targets as the names the drawing gives
 * its parts (`targetsOf`, `named`), `Nudge` where moving keeps meaning, and every other rule `unhonored`. The draw
 * says a look rule's (`internal/look/style.ts`).
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Scene from "@effect-diagram/scene/Scene";
import type { DrawEnv } from "../run/diagramTypes.js";
/** A part as a layout rule names it: its collection, its key, its element, and its name in the drawing (`tasks/a`). */
export type Named = readonly [collection: string, key: string, element: unknown, name: string];
/**
 * What an id names: the parts it names in the first collection where it names one, by key, `collection/key` or name
 * (a section drawn in runs is each run), else itself, a name the drawing may have of its own (`plot`).
 */
export declare const named: (id: string, parts: ReadonlyArray<Named>) => Array<string>;
/** A layout rule's targets as names in the drawing, once each: what each id names, or each part a selector picks. */
export declare const targetsOf: (targets: ReadonlyArray<string> | Part.Select, parts: ReadonlyArray<Named>, type: string) => Array<string>;
/** Every rule `unhonored`, for a type whose placement is its meaning (`why`): none is dropped silently. */
export declare const honorsNone: (type: string, rules?: ReadonlyArray<Layout.Rule>, why?: string) => Array<Problem.Problem>;
interface Drawn {
    readonly marks: ReadonlyArray<Scene.Mark>;
    readonly points: Readonly<Record<string, Scene.Point>>;
}
/** `Nudge` after placement for self-placed types; every other rule `unhonored`, unmoved nudges `unmet`. */
export declare const nudge: (type: string, context: DrawEnv, drawn: Drawn, options: {
    readonly parts: ReadonlyArray<Named>;
    readonly ends?: ((mark: Scene.Mark) => readonly [string, string] | undefined) | undefined;
    readonly fixed?: ((mark: Scene.Mark) => boolean) | undefined;
}) => Drawn & {
    readonly problems: ReadonlyArray<Problem.Problem>;
};
export {};
