/**
 * A chart's colours by contrast job: a series' colour (`colourOf`), the order of slices' colours (`SLICES`), and per
 * look (`paints`) series colours that pass 3:1 on the canvas as lines, light fills outlined, and label colours that
 * pass 4.5:1 on their fill in both schemes.
 */
import * as Color from "@effect-diagram/scene/Color";
import * as Look from "@effect-diagram/scene/Look";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
/** A CSS colour the drawing can paint, or undefined. */
export const cssColor = (c) => c !== undefined && Option.isSome(Color.rgba(c)) ? c : undefined;
/**
 * A series' colour, which every mark of it takes (a line, its wash and dots, its legend swatch, a sankey's bands): a
 * look rule's (a bar's fill, a line's stroke, else the other), else the model's own, else the look's (`fallback`).
 */
export const colourOf = (kind, st, own, fallback = "accent") => (kind === "bar" ? st.fill ?? st.stroke : st.stroke ?? st.fill) ?? cssColor(own) ?? fallback;
/** Series colours in order: the accent, the strong neutral, then Okabe-Ito hues apart from the accent's blue. */
// dprint-ignore: a list of tokens
const SERIES = ["accent", "strong", "categorical.5", "categorical.2", "categorical.6", "categorical.0", "categorical.1", "categorical.3"];
/** Slice colours: the Okabe-Ito order, blue first. */
// dprint-ignore: a list of tokens
export const SLICES = ["categorical.4", "categorical.0", "categorical.2", "categorical.5", "categorical.6", "categorical.1", "categorical.3", "categorical.7"];
const DASHES = [undefined, [6, 3], [2, 3], [8, 3, 2, 3]];
// Benign memo (PAT-19): a pure function of its key, so a copy or a proxy of the key only misses the cache.
const RATIOS = /*#__PURE__*/ new WeakMap();
// Benign memo (PAT-19): a pure function of its key, so a copy or a proxy of the key only misses the cache.
const INKS = /*#__PURE__*/ new WeakMap();
/** A look's memo of one kind, made on its first use. */
const memoOf = (memos, look, make) => {
    const known = memos.get(look);
    if (known !== undefined)
        return known;
    const made = make();
    memos.set(look, made);
    return made;
};
const CAT_TOKEN = /^categorical\.(?:0|[1-9]\d*)$/;
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const lcm = (a, b) => (a === 0 || b === 0 ? 0 : (a / gcd(a, b)) * b);
/** A look's paints. Ratios and label colours are worked out once per look, which is a value, and kept. */
export const paints = (look) => {
    const cache = memoOf(RATIOS, look, () => new Map());
    const inks = memoOf(INKS, look, () => new Map());
    const schemes = Look.schemesOf(look);
    const catPeriod = Array.reduce(Array.filter(Array.map(schemes, ([, p]) => p.categorical.length), (n) => n > 0), 0, (acc, n) => (acc === 0 ? n : lcm(acc, n)));
    /** Fold cyclic `categorical.<N>` indices modulo the schemes' LCM so caches stay bounded on singleton looks. */
    const canonical = (c) => {
        if (catPeriod <= 0 || !CAT_TOKEN.test(c))
            return c;
        const n = globalThis.Number(String.slice(c, 12));
        return globalThis.Number.isFinite(n) ? `categorical.${n % catPeriod}` : c;
    };
    const css = (c, p) => Option.getOrElse(Option.orElse(Look.colorOf(p, c), () => Look.colorOf(look.light, c)), () => c);
    /** A token of the look's own: a colour it names (`accent`, `categorical.3`), not an author's CSS. */
    const own = (c) => Option.isSome(Look.colorOf(look.light, c));
    const worst = (a, b) => {
        const ka = canonical(a);
        const kb = canonical(b);
        const kept = own(ka) && own(kb);
        const row = kept ? cache.get(ka) : undefined;
        const known = row?.get(kb);
        if (known !== undefined)
            return known;
        let low = { ratio: Infinity, scheme: "light" };
        for (const [scheme, p] of schemes) {
            const r = Option.getOrUndefined(Color.ratio(css(ka, p), css(kb, p)));
            if (r !== undefined && r < low.ratio)
                low = { ratio: r, scheme };
        }
        if (kept) {
            if (row === undefined)
                cache.set(ka, new Map([[kb, low]]));
            else
                row.set(kb, low);
        }
        return low;
    };
    const ratio = (a, b) => worst(a, b).ratio;
    const strong = (t) => ratio(t, "canvas") >= 3;
    return {
        worst,
        ratio,
        series: (kinds) => {
            // One sequence for bars and lines, so no two series share a colour; a line skips colours under 3:1. Once every
            // colour is taken the sequence starts again, and lines then take a dash so they stay apart.
            const used = new Set();
            let round = 0;
            return Array.map(kinds, (k) => {
                const free = (t) => !used.has(t) && (k === "bar" || strong(t));
                if (!Array.some(SERIES, free)) {
                    used.clear();
                    round++;
                }
                const colour = Option.getOrElse(Array.findFirst(SERIES, free), () => "accent");
                used.add(colour);
                const dash = k === "line" ? DASHES[round % DASHES.length] : undefined;
                return dash === undefined ? { colour } : { colour, dash };
            });
        },
        outline: (fill) => ratio(fill, "canvas") < 3 ? { fill, stroke: "edge", strokeWidth: look.metrics.stroke.border } : { fill },
        onFill: (fill) => {
            const kf = canonical(fill);
            const known = inks.get(kf);
            if (known !== undefined)
                return known;
            const token = Array.findFirst(["textOnAccent", "text"], (c) => ratio(c, kf) >= 4.5);
            const reads = (p) => (c) => Option.exists(Color.ratio(css(c, p), css(kf, p)), Number.isGreaterThanOrEqualTo(4.5));
            const [light = "#000000", dark = light] = Array.map(schemes, ([, p]) => css(Option.getOrElse(Array.findFirst(["text", "textOnAccent", "#000000", "#ffffff"], reads(p)), () => "#000000"), p));
            const ink = Option.match(token, {
                onNone: () => [`ink-${String.replace(light + dark, /\W/g, "")}`, { light, dark }],
                onSome: (t) => [t]
            });
            if (own(kf))
                inks.set(kf, ink);
            return ink;
        }
    };
};
