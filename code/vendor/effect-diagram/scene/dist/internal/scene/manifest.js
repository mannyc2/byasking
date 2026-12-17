import * as Array from "effect/Array";
import * as Record from "effect/Record";
import { worldMatrix } from "./space.js";
const NONE = [];
/** A face's key: its family, weight and style. */
export const fontKey = (font) => `${font.family}\n${font.weight ?? 400}\n${font.style ?? "normal"}`;
/** A grain tile's key: its size and seed. */
export const grainKey = (size, seed) => `${size} ${seed}`;
/** How much a matrix scales at most: its longer column. */
const stretch = (m) => Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
/** The effects `names` names that `defs` defines, in order; lint reports the rest (`unknown-effect`). */
export const effectsOf = (defs, names) => {
    const own = defs?.effects;
    if (names === undefined || own === undefined)
        return NONE;
    return Array.flatMap(Array.ensure(names), (n) => {
        const d = Record.has(own, n) ? own[n] : undefined;
        return d === undefined ? NONE : [d];
    });
};
/** The grain an effect list names, by size and seed. */
const grainsOf = (needs, scene, names) => {
    for (const e of effectsOf(scene.defs, names)) {
        if (e._tag !== "Grain" || e.amount <= 0)
            continue;
        const size = e.size ?? 1;
        const seed = e.seed ?? 0;
        needs.grains.set(grainKey(size, seed), [size, seed]);
    }
};
/** What a scene needs: its faces, its pictures at the CSS px they are drawn at, and its grain. */
const read = (needs, scene) => {
    for (const m of scene.marks) {
        if (m._tag === "Text")
            needs.fonts.set(fontKey(m.font), m.font);
        if (m.paint?.effect !== undefined)
            grainsOf(needs, scene, m.paint.effect);
        if (m._tag !== "Image")
            continue;
        const s = stretch(worldMatrix(scene, m) ?? [1, 0, 0, 1, 0, 0]) * scene.fit.scale;
        const seen = needs.images.get(m.href);
        needs.images.set(m.href, {
            width: Math.max(Math.abs(m.width) * s, seen?.width ?? 0),
            height: Math.max(Math.abs(m.height) * s, seen?.height ?? 0)
        });
    }
    for (const g of scene.groups ?? [])
        grainsOf(needs, scene, g.effect);
};
/** What every frame of these scenes needs, each read once (a scene given again in a row is read once). */
export const manifestOf = (scenes, dynamic = false) => {
    const needs = { images: new Map(), fonts: new Map(), grains: new Map() };
    let last;
    for (const scene of scenes) {
        if (scene !== last)
            read(needs, scene);
        last = scene;
    }
    return { fonts: [...needs.fonts.values()], images: needs.images, grains: [...needs.grains.values()], dynamic };
};
