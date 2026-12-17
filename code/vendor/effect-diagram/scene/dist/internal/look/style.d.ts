/**
 * The look's rules, applied once for every type alike. The pipeline makes one `Styles` a draw, from the type's look,
 * its collections and the model: the drawing reads from it what it measures or places (`Look.Shaping`: text size,
 * weight and face, shape, icon, line ends) and `hidden`; after fitting, `paint` sets the rest on every mark by its
 * part and role (fill and stroke, their width and dash, opacity, text colour), the chrome (title, axis, grid, legend)
 * by rules that name its role, and leaves out what a rule hides. `unhonored` says each field a rule sets that the
 * type does not draw. No Schema and no Effect.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Scene from "../scene/sceneTypes.js";
import type * as Look from "./lookTypes.js";
type Styles = Look.Styles;
/** One type's styles, with what `unhonored` asks of its model: whether a rule picks a part, and whether it has any. */
export interface Resolved extends Styles {
    /** Whether a rule picks any part of the model. */
    readonly picks: (rule: Look.Rule) => boolean;
    /** Whether the type keys any collection, so its parts can be picked at all. */
    readonly parted: boolean;
    /** Whether the type styles any part itself. */
    readonly owned: boolean;
}
/**
 * The styles of one type's model: each part's element found by its key (`collection/key`, as `Keys.keysOf` keys
 * it) in the collections the type keys, so `class` and `where` test the part's own fields; under the rules, the
 * type's own style for a part (`Drawable.styles`).
 */
export declare const make: (look: Look.Look, type: string, colls: ReadonlyArray<Part.Keying>, model: unknown, own?: Iterable<readonly [part: string, style: Look.Style]>) => Resolved;
/** A look rule's stroke width, a token or px, against the look's strokes. */
export declare const widthOf: (m: Look.Metrics, w: Look.Style["strokeWidth"]) => number | undefined;
/**
 * Every mark painted from its style, but for the fields the type `draws` itself: text takes `color`, a shape or line
 * its `fill` and `stroke` as drawn, every mark `opacity`. A mark whose style hides it is left out, an unseen one kept
 * as it is, and words on a part whose shape a rule fills read on it (`ink`) unless a rule sets their colour.
 */
export declare const paint: (scene: Scene.Scene, styles: Resolved, look: Look.Look, draws: ReadonlyArray<keyof Look.Style>) => Scene.Scene;
/**
 * Each field a rule sets that the type does not draw, as `unhonored` with a fix where the model's own look holds the
 * rule (`own`, by path): a shaping field the drawing does not read (`draws`), and for a type with no parts, any rule
 * for it. A rule that picks no part says nothing.
 */
export declare const unhonored: (styles: Resolved, type: string, draws: ReadonlyArray<keyof Look.Style>, own: ReadonlyArray<readonly [rule: Look.Rule, at: string]>, scoped?: ReadonlyArray<Look.Rule>, marks?: ReadonlyArray<Scene.Mark>) => Array<Problem.Problem>;
export {};
