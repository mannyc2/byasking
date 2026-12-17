import * as Scene from "@effect-diagram/scene/Scene";
/** A mark's channels as numbers: x, y, opacity, rotation, scale, and its fill's L, a and b (when it has a colour). */
export type Channels = ReadonlyArray<number>;
/** Each mark's velocity per second at `b`, from the scene `h` ms before (`a`); marks still or not in both left out. */
export declare const velocities: (a: Scene.Scene, b: Scene.Scene, h: number) => ReadonlyMap<string, Channels>;
/** The impulse's share at `t` ms after the cut, in seconds of velocity: `t · e^(−ωt)`, ω from the settle time. */
export declare const impulse: (t: number, settleMs: number) => number;
/** Velocities as drawn, by mark id, each taken into its mark's own space in `scene` (a mark in no group as it is). */
export declare const ownVelocities: (scene: Scene.Scene, velocity: ReadonlyMap<string, Channels>) => ReadonlyMap<string, Channels>;
/** A scene with each mark's carried velocity laid over it at `t` ms after the cut. */
export declare const carried: (scene: Scene.Scene, velocity: ReadonlyMap<string, Channels>, t: number, settleMs: number) => Scene.Scene;
