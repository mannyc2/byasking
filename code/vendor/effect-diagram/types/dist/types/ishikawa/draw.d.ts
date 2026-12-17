/**
 * Ishikawa, part 2 of 4: the drawing, Schema-free. Forms, widest first:
 * - `fish`: the effect at the head, the spine running to it, the categories on slanted bones alternating above and
 *   below in pairs, each cause on a twig off its parent's bone, the twigs turning at each level (Pele's fish).
 * - `list`: an indented outline on the tree engine, the effect first and each cause under the one it explains.
 *
 * A model that names an engine (`layout.engine`) is drawn as the list on that engine. In the fish, `Nudge` moves a
 * cause with its words, its bone bending from where it leaves its parent's, and every other rule is `unhonored`; the
 * look's rules paint a cause's box, words and bone.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { Ishikawa } from "./model.js";
/** Alt text: the effect, the counts, and the categories. */
export declare const describe: (model: Ishikawa) => string;
export declare const drawing: Diagram.Drawing<Ishikawa>;
export declare const forms: ReadonlyArray<Fit.Form<Ishikawa>>;
/** The tree engine for the list (the default), then layered and manual, for a model that names one. */
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<Ishikawa>;
