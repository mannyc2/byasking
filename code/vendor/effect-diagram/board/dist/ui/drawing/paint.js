/**
 * A scene's paint as the views write it: each colour inline through its CSS variable (both schemes through
 * `light-dark()` for `auto` and `attribute`), and the gradients, patterns, filters and clips the view defines once in
 * its `<defs>`, each id a hash of what it draws with its colours resolved.
 */
import * as Digest from "@effect-diagram/doc/Digest";
import * as Svg from "@effect-diagram/render/Svg";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
/**
 * A token through its variable, the scheme's safe colour the fallback; `auto`/`attribute` use `light-dark()`.
 * @stability experimental
 */
export const colour = (p, token, s) => {
    const light = Svg.safeCssValue(s.light) ? s.light : undefined;
    const rawDark = s.dark ?? s.light;
    const dark = Svg.safeCssValue(rawDark) ? rawDark : light;
    const fallback = p.scheme === "light"
        ? light
        : p.scheme === "dark"
            ? dark
            : light !== undefined && dark !== undefined
                ? `light-dark(${light},${dark})`
                : light ?? dark;
    return fallback === undefined ? `var(${Svg.cssVariable(token)})` : `var(${Svg.cssVariable(token)},${fallback})`;
};
/**
 * A token's swatch in the view's palette; none for a name the palette lacks.
 * @stability experimental
 */
export const paletteOf = (p, k) => k !== undefined && Record.has(p.palette, k) ? p.palette[k] : undefined;
const safePaint = (v, allowNone = false) => v !== undefined && ((allowNone && v === "none") || Svg.safeCssValue(v)) ? v : undefined;
/**
 * A fill as painted: a token inline through its swatch, else an attribute, the `url()` of a gradient or a pattern it
 * names (a name the defs hold shadows a token) or a safe literal.
 */
const fillPaint = (p, f) => {
    const named = f === undefined ? undefined : p.fills?.get(f);
    if (named !== undefined)
        return { swatch: undefined, attr: named };
    const swatch = paletteOf(p, f);
    return { swatch, attr: swatch ? undefined : safePaint(f, true) };
};
/**
 * A mark's paint: tokens inline, safe literals as attributes, matching `Svg.ts` validation (#17).
 * @stability experimental
 */
export const paintOf = (p, m, fill, fade) => {
    const { cap, dash, dashOffset, fill: mf, opacity: mo = 1, stroke: ms, strokeWidth = 1 } = m.paint ?? {};
    const f = mf ?? fill;
    const s = ms === "none" ? undefined : ms;
    const { swatch: fs, attr: fillAttr } = fillPaint(p, f);
    const ss = paletteOf(p, s);
    const safeStroke = safePaint(s);
    const css = Array.join([...(fs && f ? [`fill:${colour(p, f, fs)}`] : []), ...(ss && s ? [`stroke:${colour(p, s, ss)}`] : [])], ";");
    const opacity = mo * fade;
    return {
        style: css || undefined,
        fill: fillAttr,
        stroke: ss ? undefined : safeStroke,
        "stroke-width": (ss ?? safeStroke) !== undefined ? Svg.num(strokeWidth) : undefined,
        "stroke-dasharray": dash === undefined || dash.length === 0 ? undefined : Array.join(Array.map(dash, Svg.num), " "),
        "stroke-dashoffset": dashOffset === undefined ? undefined : Svg.num(dashOffset),
        "stroke-linecap": cap,
        opacity: opacity === 1 ? undefined : Svg.num(opacity),
        transform: m.transform && matrix(m.transform)
    };
};
export const matrix = (t) => `matrix(${Array.join(Array.map(t, Svg.num), " ")})`;
/** Whether `defs` holds a gradient or a pattern by the name `value`. */
const namesFill = (defs, value) => defs?.fills !== undefined && Record.has(defs.fills, value);
/** A definition's colour inline, as a mark's: a token through its variable, a safe literal as it is. */
const colourStyle = (p, c) => {
    if (c.value === "none")
        return `${c.property}:none`;
    // A tile painted with a gradient or a pattern could name its own: it takes no paint.
    if ((c.property === "fill" || c.property === "stroke") && namesFill(p.defs, c.value))
        return undefined;
    const s = paletteOf(p, c.value);
    const v = s === undefined ? safePaint(c.value) : colour(p, c.value, s);
    return v === undefined ? undefined : `${c.property}:${v}`;
};
/**
 * A definition the view writes once in its `<defs>`: its id. Ids on a page are shared by every view on it, so each
 * is a hash of what it draws, its colours resolved: two views share one only where it draws the same.
 * @stability experimental
 */
export const defineIn = (p, n) => {
    const id = `ed-fx-${Digest.ofLong(Svg.writeNode(n, (c) => {
        const style = colourStyle(p, c);
        return style === undefined ? "" : ` style="${style}"`;
    }))}`;
    p.defined?.set(id, n);
    return id;
};
/**
 * A scene's paints: its palette in a scheme, and each gradient and pattern defined, by the name a fill gives it.
 * @stability experimental
 */
export const paintsOf = (scene, scheme) => {
    const p = { palette: scene.palette, scheme, defs: scene.defs, defined: new Map() };
    const fills = scene.defs?.fills;
    if (fills === undefined)
        return p;
    return {
        ...p,
        fills: new Map(Array.map(Record.toEntries(fills), ([name, def]) => [name, `url(#${defineIn(p, Svg.fillNode(def))})`]))
    };
};
/**
 * A definition as an element, its colours inline.
 * @stability experimental
 */
export const defElement = (h, p, n, id) => h.el(n.tag).attrs({ ...n.attrs, ...n.refs, id, style: n.colour === undefined ? undefined : colourStyle(p, n.colour) })
    .children(Array.map(n.children ?? [], (c) => defElement(h, p, c)));
/**
 * What is drawn, inside its filter and its blend when it takes either.
 * @stability experimental
 */
export const wrapIn = (h, p, inner, filter, blend) => filter === undefined && (blend === undefined || blend === "normal") ? undefined : h.g.attrs({
    filter: filter === undefined ? undefined : `url(#${defineIn(p, filter)})`,
    style: blend === undefined || blend === "normal" ? undefined : `mix-blend-mode:${blend}`
}).children(inner);
/**
 * A mark cut to its clip, with its effects and blend, as `Svg.ts` draws it: the clip inside its map, the effects and
 * the blend outside it; none when it takes none of them. `el` is the mark, drawn without its map when it is cut.
 * @stability experimental
 */
export const styledOf = (h, p, m, el) => {
    const clipped = m.clip === undefined ? undefined : h.g.attrs({
        transform: m.transform && matrix(m.transform),
        "clip-path": `url(#${defineIn(p, Svg.clipNode(m.clip))})`
    }).children(el);
    return wrapIn(h, p, clipped ?? el, Option.getOrUndefined(Svg.markFilter(m, p.defs)), m.paint?.blend) ?? clipped;
};
