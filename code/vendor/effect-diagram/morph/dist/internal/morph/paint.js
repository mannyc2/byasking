/**
 * Paint blended: a colour written out blends with another in premultiplied OKLab (`Color.mixMany`), or along an OKLCH
 * hue arc when a two-way blend asks; a palette token, read through the palettes, blends as its light and its dark
 * colour apart, under a token of the mix (`tokenMix`); and the contrast guard, which keeps a text's colour legible
 * against the fill under it while both blend, in the light palette and the dark. Plain.
 */
import * as Color from "@effect-diagram/scene/Color";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as String from "effect/String";
/** Whether a paint value is a colour to blend: it reads as one and names none of the palettes' tokens. */
export const isLiteral = (v, tokens) => v !== undefined && !tokens(v) && Option.isSome(Color.toOklab(v));
/** Colours blended by weight in `space` (OKLCH only for two); none when one does not read. */
export const mixColors = (colors, weights, space = "oklab") => {
    const a = colors[0];
    const b = colors[1];
    if (a === undefined)
        return Option.none();
    if (colors.length === 2 && b !== undefined && space !== "oklab") {
        const wa = weights[0] ?? 0;
        const wb = weights[1] ?? 0;
        const sum = wa + wb;
        return sum > 0
            ? Color.mix(a, b, wb / sum, { space: "oklch", hue: space === "oklch-longer" ? "longer" : "shorter" })
            : Option.none();
    }
    return Color.mixMany([a, ...colors.slice(1)], weights);
};
/** A text's 32-bit unsigned hash (`h * 31 + code point`, per code point): what a mix's token is named by. */
const hashOf = (text) => {
    let h = 0;
    for (const c of text)
        h = (h * 31 + Option.getOrElse(String.codePointAt(c, 0), () => 0)) >>> 0;
    return h;
};
/** Whether two swatches read alike in the light palette and the dark. */
const sameSwatch = (a, b) => a.light === b.light && (a.dark ?? a.light) === (b.dark ?? b.light);
/**
 * The paints of a blend of `states`, whose palettes merge to `palette`. A written colour's swatch is itself in both
 * palettes. A swatch mixed from tokens goes in `mixes` under a token named by a short hash of its colours
 * (`mix-1x2y3z`), so it travels as any token does, light and dark; a name a palette holds for another is passed over.
 */
export const paintsOf = (states, palette, mixes) => {
    const held = (name) => mixes.get(name) ?? (Record.has(palette, name) ? palette[name] : undefined);
    return {
        isToken: (k) => Array.some(states, (s) => Record.has(s.palette, k)),
        swatchIn: (state, value) => {
            const own = states[state]?.palette ?? {};
            if (Record.has(own, value))
                return own[value];
            return Option.isSome(Color.toOklab(value)) ? { light: value } : undefined;
        },
        swatchOf: (value) => held(value) ?? (Option.isSome(Color.toOklab(value)) ? { light: value } : undefined),
        tokenOf: (swatch) => {
            let name = `mix-${hashOf(`${swatch.light} ${swatch.dark ?? swatch.light}`).toString(36)}`;
            // A name another swatch already holds takes an `x` until it is free or holds this one.
            while (true) {
                const other = held(name);
                if (other === undefined || sameSwatch(other, swatch))
                    break;
                name = `${name}x`;
            }
            mixes.set(name, swatch);
            return name;
        }
    };
};
/**
 * Colours some of which name palette tokens, mixed by weight as each palette reads them: each value's swatch (a
 * token's in the palette of the state that paints with it, a written colour's its own) mixed light and dark apart,
 * under a token of the mix. None where a value reads as neither, or every one reads alike.
 */
export const tokenMix = (values, states, weights, paints, space) => {
    const swatches = [];
    for (const [j, v] of values.entries()) {
        const s = v === undefined ? undefined : paints.swatchIn(states[j] ?? -1, v);
        if (s === undefined)
            return undefined;
        swatches.push(s);
    }
    const first = swatches[0];
    if (first === undefined || Array.every(swatches, (s) => sameSwatch(s, first)))
        return undefined;
    const light = mixColors(Array.map(swatches, (s) => s.light), weights, space);
    const dark = mixColors(Array.map(swatches, (s) => s.dark ?? s.light), weights, space);
    return Option.isSome(light) && Option.isSome(dark)
        ? paints.tokenOf({ light: light.value, dark: dark.value })
        : undefined;
};
/**
 * The fill of the shape a text stands on: the nearest earlier shape whose fill is a written colour or a palette token
 * and whose box holds the text's middle.
 */
export const background = (marks, i, tokens) => {
    const t = marks[i];
    if (t === undefined)
        return undefined;
    const b = Scene.bounds([t]);
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    // The nearest shape below is the first found walking back from the text.
    for (let j = i - 1; j >= 0; j--) {
        const m = marks[j];
        const fill = m?.paint?.fill;
        if (m === undefined || m._tag === "Text" || fill === undefined || !(tokens(fill) || isLiteral(fill, tokens))) {
            continue;
        }
        const c = Scene.bounds([m]);
        const inside = Number.between(x, { minimum: c.x, maximum: c.x + c.width }) &&
            Number.between(y, { minimum: c.y, maximum: c.y + c.height });
        if (inside)
            return fill;
    }
    return undefined;
};
/** The contrast of two colours, 1 when either does not read. */
export const ratio = (a, b) => Option.getOrElse(Color.ratio(a, b), () => 1);
/** The contrast of a text in `colour` at `opacity` on `bg`: its colour as drawn over the fill, against the fill. */
export const seen = (colour, bg, opacity) => ratio(opacity < 1 ? Color.over(colour, bg, Math.max(0, opacity)) : colour, bg);
/** A value as the blend draws state `state`'s: itself, or a token of its swatch where the blend's palette reads it apart. */
export const drawnAs = (paints, state, value) => {
    const own = paints.swatchIn(state, value);
    const read = paints.swatchOf(value);
    return own === undefined || (read !== undefined && sameSwatch(own, read)) ? value : paints.tokenOf(own);
};
/**
 * The floor of a text whose ends stand at contrasts `ends` (none when an end has no written fill under it): `min`,
 * or the lowest end's when that is under it.
 */
export const floorOf = (min, ends) => Array.reduce(ends, min, (f, r) => Math.min(f, r));
const BLACK = "#000000";
const WHITE = "#ffffff";
/**
 * `colour` taken toward black or white (whichever reads better on `bg` at `opacity`) just far enough to stand at `floor` on it,
 * drawn at `opacity`: itself when it does, and the extreme when even that falls short. Continuous in `colour` and `bg`
 * while the same extreme reads better, so a held text darkens or lightens as the fill under it changes.
 */
const legible = (colour, bg, floor, opacity) => {
    if (seen(colour, bg, opacity) >= floor)
        return colour;
    const extreme = seen(BLACK, bg, opacity) >= seen(WHITE, bg, opacity) ? BLACK : WHITE;
    if (seen(extreme, bg, opacity) < floor)
        return extreme;
    let lo = 0;
    let hi = 1;
    let best = extreme;
    // A bisection: each step halves the share toward the extreme that still reads.
    for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        const c = Option.getOrUndefined(Color.mix(colour, extreme, mid));
        if (c !== undefined && seen(c, bg, opacity) >= floor) {
            hi = mid;
            best = c;
        }
        else
            lo = mid;
    }
    return best;
};
/** Names under none of `taken`: `id~1`, `id~2` and on, each the first no mark has and none given before it. */
export const namer = (taken) => (id) => {
    let k = 1;
    while (taken.has(`${id}~${k}`))
        k++;
    const name = `${id}~${k}`;
    taken.add(name);
    return name;
};
/**
 * Texts kept legible: each guarded text whose blended colour, drawn at its opacity, falls under its floor against the
 * fill under it, in the light palette or the dark (a palette token, a mix's too, the fill's as the text's, read as each
 * palette reads it; a value that reads as no colour stands at 1), is taken toward black or white just far enough to stand at the floor, in each palette apart,
 * under a token of the two where they differ (`hold`); or, when it blends between colours that differ, is drawn once
 * in each of them, faded by its weight, each after the first under a name no mark has, `id~1` and on (`crossfade`).
 */
export const guard = (marks, texts, contrast, paints) => {
    if (texts.size === 0)
        return marks;
    let fresh;
    return Array.flatMap(marks, (m, i) => {
        const g = m._tag === "Text" ? texts.get(m.id) : undefined;
        const fill = m.paint?.fill;
        if (g === undefined || fill === undefined)
            return [m];
        const under = background(marks, i, (k) => paints.isToken(k) || paints.swatchOf(k) !== undefined);
        const bg = under === undefined ? undefined : paints.swatchOf(under);
        const swatch = paints.swatchOf(fill) ?? { light: fill };
        const light = swatch.light;
        const dark = swatch.dark ?? swatch.light;
        const op = m.paint?.opacity ?? 1;
        if (bg === undefined)
            return [m];
        const bl = bg.light;
        const bd = bg.dark ?? bg.light;
        if (seen(light, bl, op) >= g.floor.light && seen(dark, bd, op) >= g.floor.dark)
            return [m];
        const distinct = new Set(Array.map(g.colours, ([c]) => c)).size > 1;
        if (contrast.policy === "hold" || !distinct) {
            const l = legible(light, bl, g.floor.light, op);
            const d = legible(dark, bd, g.floor.dark, op);
            return [{ ...m, paint: { ...m.paint, fill: l === d ? l : paints.tokenOf({ light: l, dark: d }) } }];
        }
        const sum = Array.reduce(g.colours, 0, (s, c) => s + c[1]);
        const named = (fresh ??= namer(new Set(Array.map(marks, (n) => n.id))));
        return Array.map(g.colours, ([c, w], k) => ({
            ...m,
            id: k === 0 ? m.id : named(m.id),
            paint: { ...m.paint, fill: c, opacity: sum > 0 ? (op * w) / sum : op }
        }));
    });
};
