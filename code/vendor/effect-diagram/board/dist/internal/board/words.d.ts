/**
 * What a board and a stage say aloud (`A11y.Announcer`, spec 04 §3.3): a part's name, and the words for a part
 * selected, pinned or let go, picked up (a line by an end, D7), the place its drag shows (its move's own label), its
 * drop landed or put back, and a zoom. The board's view made these from the state it read till M2
 * (`ui/board/words.ts`), so a page with no view heard none of them.
 */
import * as Scene from "@effect-diagram/scene/Scene";
/** How Space takes a part the keys reached. */
export declare const PICKED = "Space picks it up.";
/** The part's words: its label; else a line's, from one end's words to the other's; else its id. */
export declare const labelOf: (scene: Scene.Scene, part: string) => string;
/**
 * A part the keys or a press reached: pinned where presses pin, else selected, and how Space takes it where it moves.
 */
export declare const selected: (label: string, pin: boolean, moves: boolean) => string;
/** A pinned part let go. */
export declare const unpinned: (label: string) => string;
/**
 * A part held: by its body, how the keys carry it; by a line's end, which end, where the keys carry it, and how
 * Shift+Space takes the other end in its place (D7).
 */
export declare const holding: (label: string, end?: "from" | "to") => string;
/** A drag's end: dropped where it landed, put back where it landed nothing. */
export declare const ended: (label: string, landed: boolean) => string;
/** A zoom, in percent. */
export declare const zoomed: (percent: number) => string;
/** A camera's zoom in whole percent, as a zoom is said. */
export declare const percentOf: (zoom: number) => number;
