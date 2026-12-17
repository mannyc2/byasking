import * as Schema from "effect/Schema";
import type * as Scene from "./sceneTypes.js";
/** How what is drawn mixes with what is under it. */
export declare const BlendMode: Schema.Codec<Scene.BlendMode>;
/** A gradient or a pattern a fill names. */
export declare const FillDef: Schema.Codec<Scene.FillDef>;
/** A shadow, a sticker's outline, a glow, a blur or grain. */
export declare const EffectDef: Schema.Codec<Scene.EffectDef>;
/** Paints and effects by name. */
export declare const Defs: Schema.Codec<Scene.Defs>;
/** The effects a mark, a group or a look's rule names: one, or several in order. */
export declare const EffectNames: Schema.Codec<string | ReadonlyArray<string>>;
/** The scene Schema, built on first use. Numbers may be non-finite (`lint` reports them); `given` may be absent. */
export declare const codec: () => Schema.Codec<Scene.Scene, unknown>;
