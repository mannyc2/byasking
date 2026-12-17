/**
 * The CSS a drawing carries: its palette as custom properties per scheme, its faces as `@font-face`, and the
 * container-query rules `responsive` switches drawings with.
 */
import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
type Palette = Scene.Scene["palette"];
export declare const css: (palette: Palette, scheme: Look.Scheme, at?: string, extra?: string) => string;
/** A face's `@font-face`; none for an address outside http(s), safe relative paths, or base64 font data. */
export declare const face: (f: Text.FontFace) => string;
export declare const fontsOf: (scene: Scene.Scene) => Text.Font[];
/** One face per family, style and file, with the weights drawn. */
export declare const facesOf: (fonts: ReadonlyArray<Text.Font>) => Array<Text.FontFace>;
/**
 * Container-query rules for drawings by the width each starts at (`from`), as `responsive` writes them: each
 * drawing once (the last of a width), sorted, with its class from `nameOf` and the rule that shows it alone in its
 * range, in CSS ranges (`width < Xpx`) so no subpixel width falls between two; `css` holds every rule. Plain.
 * @stability unstable
 */
export declare const containerRules: <T extends {
    readonly from: number;
}>(drawings: ReadonlyArray<T>, nameOf: (query: string, index: number, sorted: ReadonlyArray<T>) => string) => {
    entries: {
        item: T;
        name: string;
        rule: string;
    }[];
    css: string;
};
export {};
