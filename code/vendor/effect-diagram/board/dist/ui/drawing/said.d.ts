import type * as Scene from "@effect-diagram/scene/Scene";
import type { Html } from "effect/ui/html";
export declare const HIDDEN = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
/**
 * The description as HTML for a screen reader (feature 52), as Markdown writes it (`blocks`): no parser, so a page
 * with a drawing carries none. Hidden from sight.
 * @stability experimental
 */
export declare const said: <Msg>(h: Html.H<Msg>, scene: Scene.Scene) => Html.Element<Msg, never, Html.Events, HTMLDivElement, "div"> | undefined;
