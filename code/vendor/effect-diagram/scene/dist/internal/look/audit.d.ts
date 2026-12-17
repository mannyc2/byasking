/**
 * A look checked: words at 4.5:1 and the lines that identify something at 3:1 on what they stand on (each failing
 * colour with a fix that nudges it until it passes), series colours apart, text over the floor, and the names its rules
 * use. No Schema and no Effect.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Option from "effect/Option";
import type * as Look from "./lookTypes.js";
type Palette = Look.Palette;
/** A palette's colour tokens, which `audit` checks and `derive` settles. */
export type Key = Exclude<keyof Palette, "categorical" | "sequential" | "diverging" | "dash">;
/** The colour pairs `audit` holds to 4.5:1 (words) and 3:1 (lines that identify something), by contrast job (r11). */
export declare const TEXT: ReadonlyArray<readonly [Key, ReadonlyArray<Key>]>;
export declare const LINES: ReadonlyArray<readonly [Key, ReadonlyArray<Key>]>;
/** `fg` moved in OKLCH lightness away from its backgrounds (trying both directions) until it keeps `min` on them. */
export declare const nudge: (fg: string, bgs: ReadonlyArray<string>, min: number) => Option.Option<string>;
/** Text contrast (4.5:1), mark contrast (3:1), series separation, text under the floor, unknown names. */
export declare const audit: (look: Look.Look) => ReadonlyArray<Problem.Problem>;
export {};
