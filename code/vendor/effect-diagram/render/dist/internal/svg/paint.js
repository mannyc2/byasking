/**
 * Colours and definitions as one drawing writes them: each colour a class that reads the palette's custom properties
 * (or, with literal colours, its value), each gradient, pattern, filter, clip and noise tile written once in the
 * drawing's `<defs>` under the hash of what it draws. Ids carry a placeholder for the drawing's prefix (`PREFIX`),
 * which the writer fills in once the drawing's hash is known.
 */
import * as Digest from "@effect-diagram/doc/Digest";
import * as Record from "effect/Record";
import * as String from "effect/String";
import { fillNode, fillOf, TILE, writeNode } from "./defs.js";
import { loadAsIs } from "./describe.js";
import { cssVariable, ident, safeCssValue, xmlAttr } from "./escape.js";
/** Stands for the id prefix until the drawing's hash is known; control characters never reach the output. */
export const PREFIX = "\u0001";
/** Stands for the id prefix as a class name takes it, with no `.`, in the class a gradient's or pattern's fill takes. */
export const CLASS = "\u0002";
/** A colour's class, made: a token's names its variable; a literal's is named by a hash of its rule. */
const classFor = (w, property, short, value) => {
    const token = Record.has(w.palette, value);
    const rule = `{${property}:${token ? `var(${cssVariable(value)})` : value}}`;
    const name = token || safeCssValue(value) ? `ed-${short}${token ? `-${ident(value)}` : Digest.of(rule)}` : "";
    if (name !== "")
        w.rules.set(name, rule);
    return name;
};
/** A colour as a class, each found once. */
export const paintClass = (w, property, value) => {
    if (value === undefined || value === "none")
        return "";
    const known = w[property].get(value);
    if (known !== undefined)
        return known;
    const name = classFor(w, property, property === "fill" ? "f" : "s", value);
    w[property].set(value, name);
    return name;
};
/** A colour's value: a token's in the drawing's scheme, a CSS colour as it is; `""` when it is not a safe value. */
const literalOf = (w, value) => {
    const token = Record.has(w.palette, value) ? w.palette[value] : undefined;
    const c = token === undefined ? value : w.dark && token.dark !== undefined ? token.dark : token.light;
    return safeCssValue(c) ? c : "";
};
/** A colour as its value, each found once (a fill naming a gradient or a pattern, its `url()`); `""` for none. */
export const paintValue = (w, property, value) => {
    if (value === undefined || value === "none")
        return "";
    const known = w[property].get(value);
    if (known !== undefined)
        return known;
    const v = literalOf(w, value);
    w[property].set(value, v);
    return v;
};
/** A definition's colour as an attribute: a tile's fill or line as a mark's, a stop's or a flood's its own class. */
const colourAttr = (w, fx, c) => {
    if (c.value === "none")
        return ` ${c.property}="none"`;
    if (w.literal) {
        const fills = c.property === "fill" || c.property === "stroke";
        // A tile painted with a gradient or a pattern could name its own: it takes no paint.
        const v = !fills
            ? literalOf(w, c.value)
            : fillOf(w.defs, c.value) === undefined
                ? paintValue(w, c.property, c.value)
                : "";
        return v === "" ? "" : ` ${c.property}="${v}"`;
    }
    let name = "";
    if (c.property === "fill" || c.property === "stroke") {
        // A tile painted with a gradient or a pattern could name its own: it takes no paint.
        if (fillOf(w.defs, c.value) === undefined)
            name = paintClass(w, c.property, c.value);
    }
    else {
        const key = `${c.property}\n${c.value}`;
        name = fx.colours.get(key) ?? classFor(w, c.property, c.property === "stop-color" ? "sc" : "fc", c.value);
        fx.colours.set(key, name);
    }
    return name === "" ? "" : ` class="${name}"`;
};
export const newFx = () => ({ ids: new Map(), taken: new Set(), out: [], colours: new Map() });
/** A definition written once in the drawing's `<defs>`: the hash its id takes, of what it is. */
export const define = (w, n) => {
    const fx = (w.fx ??= newFx());
    const body = writeNode(n, (c) => colourAttr(w, fx, c));
    const known = fx.ids.get(body);
    if (known !== undefined)
        return known;
    let h = Digest.of(body);
    let seed = 0;
    while (fx.taken.has(h))
        h = Digest.of(body, ++seed);
    fx.taken.add(h);
    fx.ids.set(body, h);
    fx.out.push(`<${n.tag} id="${PREFIX}:fx-${h}"${String.slice(body, n.tag.length + 1)}`);
    return h;
};
/** What `define` wrote, as `filter`, `clip-path` or `fill` names it: written as it is, as `attr` would drop the prefix. */
export const url = (h) => `url(#${PREFIX}:fx-${h})`;
/**
 * Each gradient and pattern as the class a fill naming it takes (with literal colours, the `url()` itself), so a
 * mark's paint finds it as it finds a colour.
 */
export const defineFills = (w) => {
    const fills = w.defs?.fills;
    if (fills === undefined)
        return;
    for (const [name, def] of Record.toEntries(fills)) {
        const h = define(w, fillNode(def));
        if (w.literal) {
            w.fill.set(name, url(h));
            continue;
        }
        const cls = `ed-fx-${CLASS}${h}`;
        w.rules.set(cls, `{fill:${url(h)}}`);
        w.fill.set(name, cls);
    }
};
/**
 * Grain's tiles, each defined once in the drawing's `<defs>` as the image a filter repeats (`#id`), from the
 * addresses `tile` gives; none, and the noise computed, where it gives none or a refused one.
 */
export const tilesOf = (tile, add) => {
    const made = new Map();
    return (size, seed) => {
        const key = `${size} ${seed}`;
        let ref = made.get(key);
        if (ref === undefined) {
            const given = tile(size, seed);
            const n = made.size;
            const href = given === undefined ? undefined : loadAsIs(given);
            ref = href === undefined ? "" : `#${PREFIX}:noise-${n}`;
            if (href !== undefined) {
                add(`<image id="${PREFIX}:noise-${n}" href="${xmlAttr(href)}" width="${TILE}" height="${TILE}"/>`);
            }
            made.set(key, ref);
        }
        return ref === "" ? undefined : ref;
    };
};
