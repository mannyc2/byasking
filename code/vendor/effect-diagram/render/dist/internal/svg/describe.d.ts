/**
 * A mark as the element the writer draws it with, before its paint is written (`describeMark`), and an outline as path
 * data: sink-agnostic, so the SVG writer and a renderer of one's own (the live board's views) draw the same geometry.
 */
import * as Scene from "@effect-diagram/scene/Scene";
/**
 * A mark as the element the writer draws it with, before its paint is written: the element's `tag`, its geometry and
 * type as `attrs` (each number in `num`'s format, an attribute left out where it is undefined), the `paint` it is
 * drawn with, and `fill`, the token it fills with when its paint names none. A text's lines are `spans` (`<tspan>`)
 * and its `family` the face it asks for; an icon draws its `text`. A picture is drawn at `rect`, cut to `clip` when
 * it is cropped or round-cornered (in its own space); a picture the writer cannot load is a `placeholder`, its box
 * round-cornered and drawn in a dashed line. Text in `text` and `spans` is as the scene holds it: a writer escapes it.
 * @stability unstable
 */
export type DescribedMark = {
    readonly tag: "rect" | "ellipse" | "path";
    readonly fill: "none";
    readonly attrs: Record<string, string | undefined>;
    readonly paint: Scene.Paint | undefined;
} | {
    readonly tag: "icon";
    readonly fill: "text2";
    readonly attrs: Record<string, string | undefined>;
    readonly paint: Scene.Paint | undefined;
    readonly text: string;
} | {
    readonly tag: "text";
    readonly fill: "text";
    readonly attrs: Record<string, string | undefined>;
    readonly paint: Scene.Paint | undefined;
    readonly family: string;
    readonly spans: ReadonlyArray<{
        readonly attrs: Record<string, string | undefined>;
        readonly text: string;
    }>;
} | {
    readonly tag: "image";
    readonly fill: undefined;
    readonly attrs: Record<string, string | undefined>;
    /** A picture's opacity alone: it takes no fill or stroke. */
    readonly paint: Scene.Paint | undefined;
    /** The box the picture is cut to, in the image's own space, with its corners; none when it is not cut. */
    readonly clip: Scene.Placed["clip"];
    /** Where the picture is drawn. */
    readonly rect: Scene.Box;
} | {
    /** A picture the writer could not load: its box, round-cornered. */
    readonly tag: "placeholder";
    readonly fill: "none";
    readonly attrs: Record<string, string | undefined>;
    /** A thin dashed line, half seen, in the first quiet ink the palette has. */
    readonly paint: Scene.Paint;
};
/** The address of an image as a writer with no `Assets` loads it: as it is, when that is safe and names no asset. */
export declare const loadAsIs: (href: string) => string | undefined;
/**
 * Sink-agnostic geometry & typography description for one mark, clamping negative dimensions, with the paint it is
 * drawn with (a missing picture's from `palette`). `load` gives an image's address as the writer loads it (`loadAsIs`
 * without `Assets`); with none, the image is a placeholder.
 */
export declare const describeMark: (m: Scene.Mark, palette: Scene.Scene["palette"], load?: (href: string) => string | undefined) => DescribedMark;
/** Path data for an outline: each contour a subpath of its own, closed with `Z` when it closes. */
export declare const pathData: (o: Scene.Outline) => string;
