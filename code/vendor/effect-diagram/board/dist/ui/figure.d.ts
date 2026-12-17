import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
/** The forms a figure moves between, each from a width up: what `Diagram.responsive` draws, or one drawing from 0. */
export type Forms = ReadonlyArray<{
    readonly from: number;
    readonly scene: Scene.Scene;
}>;
/** How a figure is shown. */
export interface FigureOptions {
    readonly scheme?: Look.Scheme | undefined;
    /** Re-forms as cuts or cross-fades (R-CHAR-36). Default: the platform's reduced-motion preference. */
    readonly reduced?: boolean | undefined;
    /**
     * The figure's key among its parent's figures: two figures in one view each need one, and a new key starts the
     * figure over. None by default.
     */
    readonly key?: string | undefined;
}
/**
 * A static diagram that re-forms (and animates) when its box resizes, from the forms the host drew
 * (`Diagram.responsive`'s, each as `{ from, scene }`; one drawing from 0 for a figure of one form): the view draws
 * none and runs no Effect, so a draw that waits (a face to load, a solver elsewhere) stays in the host's own Effect.
 * @stability experimental
 */
export declare const Figure: <Msg>(h: Html.H<Msg>, forms: Forms, options?: FigureOptions) => View.Content<Msg>;
