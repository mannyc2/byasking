/**
 * Texts under one key whose words or face differ, cross-faded: each kind of text, blended on its own, is laid in the
 * box the key's texts mix to, so the box moves through the mix as any mark's does and the words cross-fade in it. A
 * blend draws a text so with copies, each under a name no mark has (`id~1`, …); a copy is a text of its own when the
 * blend is blended again, so it fades where it was drawn, as any mark one state lacks does. Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
type Mark = Scene.Mark;
/** A mark one state holds under a key: the mark, the state's weight and the state's place among the states. */
export type Held = readonly [mark: Mark, weight: number, state: number];
/** Whether the held marks cross-fade: every one a text, and some two not one text (`sameText`). */
export declare const crossfades: (present: ReadonlyArray<Held>) => boolean;
/** The held texts in kinds, each kind the texts that are one text, in the order each kind first appears. */
export declare const kindsOf: (present: ReadonlyArray<Held>) => ReadonlyArray<ReadonlyArray<Held>>;
/** The weighted mean of the held texts' boxes, never under 0 wide or tall (as a curve past an end shrinks a box). */
export declare const mixedBox: (present: ReadonlyArray<Held>) => Scene.Box;
/**
 * `t` laid in `box`: its lines stretched across the box's width (each in proportion to its own), its size filling the
 * box's height (its line height kept as a share of its size), moved onto it, all as Scene measures a text's box. A
 * text of no lines is given an empty one, so it has a box to be laid in. Scene measures a text across by its widths
 * and anchor alone and down from its first baseline in proportion to its size, so its box at size 1 gives its box at
 * any: one measure lays it.
 */
export declare const laidIn: (t: Scene.Text, box: Scene.Box) => Scene.Text;
/** A copy of a text drawn under another name: drawn, but not pressed, matched, read or followed as what it draws. */
export declare const asCopy: (t: Scene.Text, id: string) => Scene.Text;
/** `t` under `id` as the text its key draws: what `main` draws, matches by, reads as and opens, and no copy's. */
export declare const asMain: (t: Scene.Text, id: string, main: Mark) => Scene.Text;
export {};
