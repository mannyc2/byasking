/**
 * What every frame of some scenes needs before the first is drawn: the faces their text names, each picture's address
 * with the most CSS px across and down any of them draws its box at (through every map, the camera's zoom included),
 * and each grain's size and seed. A timeline gives one so a film reads no frame twice; a film reads its frames for one
 * when it is not given.
 */
import type * as Text from "@effect-diagram/text/Text";
import type { Defs, EffectDef, Scene } from "./sceneTypes.js";
/**
 * What every frame needs, known before the first is drawn. `dynamic` says frames may name what it does not (an
 * overlay drawn at a time), so a film reads the frames through first.
 */
export interface Manifest {
    readonly fonts: ReadonlyArray<Text.Font>;
    readonly images: ReadonlyMap<string, Size>;
    readonly grains: ReadonlyArray<readonly [size: number, seed: number]>;
    readonly dynamic: boolean;
}
/** A width and a height (`Scene.Size`). */
interface Size {
    readonly width: number;
    readonly height: number;
}
/** A face's key: its family, weight and style. */
export declare const fontKey: (font: Text.Font) => string;
/** A grain tile's key: its size and seed. */
export declare const grainKey: (size: number, seed: number) => string;
/** The effects `names` names that `defs` defines, in order; lint reports the rest (`unknown-effect`). */
export declare const effectsOf: (defs: Defs | undefined, names: string | ReadonlyArray<string> | undefined) => ReadonlyArray<EffectDef>;
/** What every frame of these scenes needs, each read once (a scene given again in a row is read once). */
export declare const manifestOf: (scenes: Iterable<Scene>, dynamic?: boolean) => Manifest;
export {};
