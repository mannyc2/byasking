/**
 * Info, part 2 of 4: the drawing, Schema-free: the title, then the library's name and version under it in `text2`.
 * It has no parts, so the draw says each look rule for it `unhonored`.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Info } from "./model.js";
/** The version of this library, written here so a drawing reads no file; a test holds it to package.json. */
export declare const VERSION = "0.1.0-beta.2";
export declare const describe: (model: Info) => string;
export declare const drawing: Diagram.Drawing<Info>;
/** One form: two lines of words, which wrap in a narrow room. */
export declare const forms: ReadonlyArray<Fit.Form<Info>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Info>;
