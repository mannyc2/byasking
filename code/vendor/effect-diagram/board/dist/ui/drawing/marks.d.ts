import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type { Html } from "effect/ui/html";
export declare const titleOf: (scene: Scene.Scene, label?: string) => string;
/** How the live board marks a part: faded by a pin, draggable, or in a presenter state. */
export interface Marking {
    readonly fade: (part: string | undefined) => number;
    readonly grab: (part: string | undefined) => boolean;
    readonly held: string | undefined;
}
/** A drawing over the board marked as nothing a pointer or a keyboard reaches: a film's picture, a build's frame. */
export declare const UNMARKED: Marking;
/**
 * The custom property the views' rule for a dark `data-theme` sets (`attrThemeStyle`), named outside the palette's
 * (`--ed-` and a token), so no token sets it.
 * @stability experimental
 */
export declare const SCHEME_VARIABLE = "--ed_scheme";
/**
 * The `attribute` scheme's `color-scheme`, inline on each drawing and on a board's box: light, unless the views' rule
 * for a dark `data-theme` sets `SCHEME_VARIABLE`. Written as `light`, it outranked that rule, so a page that set
 * `data-theme="dark"` kept a light drawing.
 * @stability experimental
 */
export declare const ATTRIBUTE_SCHEME = "var(--ed_scheme,light)";
export interface Options {
    readonly label?: string | undefined;
    readonly scheme?: Look.Scheme | undefined;
    /** A presenter state per mark id, as `data-state`. */
    readonly state?: ReadonlyMap<string, string> | undefined;
    /** `<desc>` with the description; the live and responsive views write it as HTML beside the drawing instead. */
    readonly desc?: boolean | undefined;
    /** Width 100% up to the natural width (responsive and live views); a scene that scrolls keeps it as the least. */
    readonly fill?: boolean | undefined;
    /** The live board: its marking, the selection's ring and its camera's map of the scene into the view (none at home). */
    readonly live?: {
        readonly marking: Marking;
        readonly ring: ReadonlyArray<string>;
        readonly transform: string | undefined;
    } | undefined;
    /** No `color-scheme` of its own: the drawing takes its box's (a plugin's drawing over a board, in `auto`'s colours). */
    readonly inherit?: boolean | undefined;
    /** The live board's state per part (`selected`, `dragging`), on every mark of the part. */
    readonly parts?: ReadonlyMap<string, string> | undefined;
    /**
     * Nothing cuts what leaves the frame (`overflow:visible`): the live board's, while the pointer can carry a held part
     * past the scene's edge.
     */
    readonly uncut?: boolean | undefined;
}
/**
 * A scene as an `svg` element: its title, description, defs, canvas and marks, in its viewBox.
 * @stability experimental
 */
export declare const svgOf: <Msg>(h: Html.H<Msg>, scene: Scene.Scene, o: Options) => Html.SvgElement<Msg, never, SVGSVGElement, "svg">;
