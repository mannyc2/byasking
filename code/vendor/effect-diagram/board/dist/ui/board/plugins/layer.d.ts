import type * as Scene from "@effect-diagram/scene/Scene";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Seen } from "../seen.js";
/** Whether a part of this role is a box: neither a line nor the scene's furniture. */
export declare const isBoxed: (role: Scene.Role) => boolean;
/**
 * The viewBox of the scene on screen: what a drawing over the board stands in, and what a minimap draws whole.
 * @stability experimental
 */
export declare const sceneViewBox: (seen: Seen) => string;
/**
 * A drawing over the board's: the board's box and viewBox (the scene on screen's), its children in the scene's space
 * under the board's camera, hidden from readers and taking no pointer.
 * @stability experimental
 */
export declare const overScene: <Msg>(h: Html.H<Msg>, seen: Seen, name: string, children: ReadonlyArray<View.Content<Msg>>) => Html.SvgElement<Msg, never, SVGSVGElement, "svg">;
