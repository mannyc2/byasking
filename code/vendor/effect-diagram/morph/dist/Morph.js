/**
 * Scenes blended. `blend` mixes any number of scenes by weight over the union of their keyed marks: every mark any
 * of them holds is drawn, at the opacity of the weights of the states that hold it (so a mark one state lacks fades
 * in or out instead of popping at a crossover), its geometry the weighted mean of theirs, directly. Shapes of
 * different kinds or counts are brought to one outline first, every corner of each kept and their windings matched;
 * an outline with fewer contours grows the missing ones from a point. A text is mixed as its drawn box (its edges,
 * line widths and size) when its words and face are the same; where they differ, each is drawn, laid in the box the
 * two mix to, their opacities crossing: the one drawn most keeps the id, each other is a copy under a name no mark
 * has, `id~1` and on. A blend of a scene that draws copies draws each as a text of its own, fading where it was, so
 * every text's opacity is continuous, a fade begun over a fade included. Transforms blend in polar form (`R(θ)·S`,
 * turns unwrapped about an anchor's), so a half turn stays a turn instead of collapsing; a group is drawn once, its
 * transform and opacity mixed across the states that draw it, so what it places moves as a mark does; colours written
 * out blend in premultiplied OKLab, and palette tokens as their palettes read them, light and dark apart, under a token
 * of the mix the blend's palette carries. A contrast guard can keep a text legible against the fill under it
 * throughout.
 *
 * `between` is the two-scene blend at a share, exactly `blend([a, b], [1 − t, t])`, and the one place OKLCH hue
 * blending is allowed. `blendInto` is `blend` writing its marks into a scene's own mark array, for a hot loop.
 * `Transition` puts a curve and a length on two scenes.
 *
 * @since 1.0.0
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Arr from "effect/Array";
import { blendScene } from "./internal/morph/blend.js";
import { blendMatrices } from "./internal/morph/matrix.js";
const sceneOf = (s) => (Visual.isPreparedVisual(s) ? s.scene : s);
const empty = () => Scene.empty(0, 0);
/**
 * Any number of states blended by weight (scaled to sum to one) over the union of their keyed marks. Every mark's
 * opacity is the sum of the weights of the states that hold it (a text's that differ in words or face, each wording's
 * of the states that hold that); geometry is blended directly; the heaviest state gives the rest. The first state
 * when the weights sum to nothing; an empty scene when there are no states.
 */
export const blend = (states, weights, options) => blendScene(Arr.map(states, sceneOf), weights, options ?? {}) ?? empty();
/** Whether a scene's mark list is an array this module may write into. */
const writable = (marks) => Arr.isArray(marks) && !Object.isFrozen(marks);
/**
 * `blend` for a hot loop: the blended marks are written into `out`'s own mark array (emptied first; a new one when it
 * is frozen), and the blend's scene, which holds that array, is returned. `out` is a buffer the caller owns.
 */
export const blendInto = (out, states, weights, options) => blendScene(states, weights, options ?? {}, writable(out.marks) ? out.marks : []) ?? out;
/** Two states blended at `progress` (past either end too): exactly `blend([from, to], [1 − progress, progress])`. */
export const between = (from, to, progress, options) => blendScene([sceneOf(from), sceneOf(to)], [1 - progress, progress], options ?? {}) ?? empty();
/**
 * Transforms (a scene's camera, a group's or a mark's map) blended by weight in polar form: each turned, scaled and
 * sheared apart, turns unwrapped about the anchor's, each part averaged; the shift in a straight line. A half turn
 * stays a turn of the same area. A map that flips or flattens blends by its entries.
 */
export const blendTransforms = (transforms, weights, options) => blendMatrices(transforms, weights, options);
