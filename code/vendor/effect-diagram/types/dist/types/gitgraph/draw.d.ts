/**
 * GitGraph, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Lanes and times are tracks: one line per branch and one per commit (per distance from the root with
 * `parallelCommits`), solved by `Track.solve` with the author's rules as written (targets named by branch and
 * commit ids or selectors), so `Order` sorts lanes, `Gap` and `Size` widen them and `Nudge` moves them; the rest
 * come back `unhonored`. A commit is a dot on its lane with its label and tags beside it as items, so lanes and
 * times sit as far apart as their words need.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): lanes across and time to the right, branch names at the left, labels under the dots
 *   and tags over them, as Mermaid draws it.
 * - `narrow` (`direction: TB`, or `BT` newest first), gitGraph's rail: lanes down and a row per commit, each row's
 *   branch names (at each branch's tip), tags and label in a column at the right, as `git log --graph` prints it.
 *
 * A dot takes its lane's categorical colour: a merge is a ring, a reversal a ring crossed, a highlight a square.
 * Lines run behind in the edge colour; labels sit on halos, so lines stop short of their words.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { GitGraph } from "./model.js";
export declare const drawing: Diagram.Drawing<GitGraph>;
/** Alt text: the title, the counts, the branches, the merges. */
export declare const describe: (model: GitGraph) => string;
/** Wide, then the rail; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<GitGraph>>;
/** None: gitGraph lays out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members, the lint with them: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<GitGraph>;
