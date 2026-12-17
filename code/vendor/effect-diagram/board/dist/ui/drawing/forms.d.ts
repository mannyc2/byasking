import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { type Options } from "./marks.js";
/**
 * The style that darkens a drawing under a dark `data-theme`, on an ancestor or on the drawing or board itself, for
 * the `attribute` scheme: it sets the variable the drawing's and the board's own `color-scheme` reads
 * (`ATTRIBUTE_SCHEME`), which an inline `color-scheme` would outrank.
 * @stability experimental
 */
export declare const attrThemeStyle: <Msg>(h: Html.H<Msg>, scheme: Look.Scheme | undefined) => View.ContainerBuilder<Msg, never, Record<string, unknown>, unknown, string> | undefined;
/**
 * A scene as an `svg` element with title, description and a viewBox. Under the `attribute` scheme the drawing brings
 * the views' rule for a dark `data-theme` (`attrThemeStyle`), so a page that shows it alone darkens it too: the rule
 * and the `svg` sit in a `span` that draws no box of its own (`display:contents`), since a `<style>` inside the `svg`
 * fails Effect UI's hydration in happy-dom (s1 F7).
 * @stability experimental
 */
export declare const DiagramView: <Msg>(h: Html.H<Msg>, scene: Scene.Scene, options?: {
    readonly label?: string | undefined;
    readonly scheme?: Look.Scheme | undefined;
    readonly state?: ReadonlyMap<string, string> | undefined;
}) => View.Content<Msg>;
/**
 * The forms, each shown by a container query on the box's width; the first from no width at all.
 * @stability experimental
 */
export declare const forms: <Msg>(h: Html.H<Msg>, drawings: ReadonlyArray<{
    readonly from: number;
    readonly scene: Scene.Scene;
}>, o: Options) => (View.ContainerBuilder<Msg, never, Record<string, unknown>, unknown, string> | Html.Element<Msg, never, Html.Events, HTMLDivElement, "div">)[];
/**
 * Every form of a drawing, switched by container queries: responsive with no client script.
 * @stability experimental
 */
export declare const Responsive: <Msg>(h: Html.H<Msg>, drawings: ReadonlyArray<{
    readonly from: number;
    readonly scene: Scene.Scene;
}>, options?: {
    readonly label?: string | undefined;
    readonly scheme?: Look.Scheme | undefined;
}) => View.Content<Msg>;
