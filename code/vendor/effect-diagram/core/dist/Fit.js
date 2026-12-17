/**
 * Responsiveness: a drawing adapts to the width it is given rather than shrinking. Each type lists forms, widest
 * first, and every family ends in a rail.
 *
 * The ladder, per form in order: wrap labels to the room (the drawing does, given the width), tighten spacing one
 * density step, then scale down, never below `minText` (12 px by default, never below 11). Plain code: a restatement
 * is applied without Schema, its tokens naming elements by `id` or by index.
 *
 * @since 1.0.0
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import * as Patch from "@effect-diagram/doc/Patch";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as String from "effect/String";
import * as Struct from "effect/Struct";
import { cuts } from "./internal/run/cuts.js";
/** The smallest text drawn, before scaling; 0 when there is none. */
const smallest = (scene) => {
    let small;
    for (const m of scene.marks) {
        if (m._tag === "Text" && Array.some(m.lines, (l) => l !== ""))
            small = Math.min(small ?? m.font.size, m.font.size);
    }
    return small ?? 0;
};
/** One density step tighter than the engines' defaults. */
const TIGHT = { node: 16, rank: 24 };
const tighterOf = (ws) => ws === undefined
    ? TIGHT
    : { node: Math.min(ws.node ?? TIGHT.node, TIGHT.node), rank: Math.min(ws.rank ?? TIGHT.rank, TIGHT.rank) };
/** An authored key that keeps the drawing from fitting, with the fix that removes it. */
const tooNarrow = (key) => Problem.removable("too-narrow", `/layout/${key}`, `${key} keeps the drawing from fitting`);
/** A strict RFC 6901 array index token: `0`, or digits with no leading zero. */
const INDEX = /^(?:0|[1-9]\d*)$/;
/** A form's restatement, applied to a copy without pulling `effect/JsonPatch` into draw-only pages. */
const restated = (model, patch) => {
    const root = structuredClone(model);
    const slot = (at, t) => {
        if (!Array.isArray(at))
            return t;
        return Option.match(Array.findFirstIndex(at, (e) => Predicate.isObject(e) && e["id"] === t), {
            onNone: () => (t === "-" || INDEX.test(t) ? t : "-1"),
            onSome: (hit) => `${hit}`
        });
    };
    for (const op of patch) {
        const path = Option.getOrUndefined(Part.tokens(op.path));
        if (path === undefined || path.length === 0)
            continue;
        const last = path.pop() ?? "";
        let at = root;
        for (const t of path)
            at = Predicate.isObjectOrArray(at) ? Reflect.get(at, slot(at, t)) : undefined;
        if (!Predicate.isObjectOrArray(at))
            continue;
        const key = slot(at, last);
        const values = "value" in op ? [op.value] : [];
        if (Array.isArray(at)) {
            if (key !== "-1")
                at.splice(key === "-" ? at.length : Number(key), op.op === "add" ? 0 : 1, ...values);
        }
        else if (values.length > 0)
            Reflect.set(at, key, values[0]);
        else
            Reflect.deleteProperty(at, key);
    }
    return root;
};
/**
 * Runs the ladder over a type's forms. `draw` lays out one attempt with the merged settings, and the last scene when
 * that attempt drew it; fitting chains the attempts as one resumable run, so the runtime can cancel it between slices.
 */
export const run = (draw, forms, model, authored, options) => Kernel.map(runWith((m, settings, width, previous) => Kernel.map(draw(m, settings, width, previous), (scene) => ({ scene, from: undefined })), forms, model, authored, options), (shot) => shot.scene);
/** The room fitting fits to: none when absent, NaN or infinite, else at least 0. */
const roomOf = (width) => width === undefined || Number.isNaN(width) || width === Infinity ? undefined : Math.max(0, width);
/** The text floor: `minText` when finite, else 12, and never below 11. */
const floorOf = (minText) => Math.max(11, minText !== undefined && Number.isFinite(minText) ? minText : 12);
/** A rung's name in `Scene.Fit.tried`: the form's, with ` (tight)` and ` (turned)` as it is. */
const rungName = (rung) => rung.form.name + (rung.tight ? " (tight)" : "") + (rung.turn ? " (turned)" : "");
/**
 * The rungs in the order tried: each form as it is, then tighter (unless it is loose already), in the form order; then
 * the same again turned, for the forms whose direction differs from the author's.
 */
const rungsOf = (order, turns, loose) => Array.flatMap([false, true], (turn) => Array.flatMap(order, (form, index) => turn && !turns(form)
    ? []
    : Array.map([false, ...(loose(form) ? [] : [true])], (tight) => ({ form, index, tight, turn }))));
/**
 * The rules a form draws with (a `Pin` for another form left out), and the remap that moves each kept rule's index
 * in a problem's path back to its place among all the rules.
 */
const formRules = (rules, formName) => {
    const kept = [];
    const origIndex = [];
    Array.forEach(rules, (r, i) => {
        if (r._tag !== "Pin" || !r.form || r.form === formName) {
            kept.push(r);
            origIndex.push(i);
        }
    });
    const shifted = Array.some(origIndex, (orig, j) => orig !== j);
    const remapPath = (p) => 
    // pattern-exception: PAT-04 — a moved rule's index in a problem's path (no Effect form: String.replace takes no replacer function)
    // oxlint-disable-next-line effecttsgo/prefer-effect-string
    p.replace(/^\/layout\/rules\/(\d+)(?=\/|$)/, (m, i) => {
        const orig = origIndex[Number(i)];
        return orig === undefined ? m : `/layout/rules/${orig}`;
    });
    const remap = (ps) => shifted
        ? Array.map(ps, (p) => ({
            ...p,
            at: remapPath(p.at),
            ...(p.related && { related: Array.map(p.related, remapPath) }),
            ...(p.fix && { fix: Array.map(p.fix, (op) => ({ ...op, path: remapPath(op.path) })) })
        }))
        : ps;
    return { kept, remap };
};
/**
 * The settings an attempt draws with: the author's, with each key the form wants and the author left out (or, turned,
 * the direction) added, each a change; the rules for the form; and tighter spacing on a tight rung. Says the keys the
 * form wanted otherwise than the author set them (`blocked`): an authored key that keeps the drawing from fitting.
 */
const settingsFor = (authored, wanted, formName, tight, turn) => {
    const settings = { ...authored };
    const changes = [];
    const blocked = [];
    for (const key of Struct.keys(wanted)) {
        const value = wanted[key];
        const mine = authored[key];
        if (key === "rules" || value === undefined)
            continue;
        if (mine === undefined || (turn && key === "direction")) {
            settings[key] = value;
            changes.push({ op: mine === undefined ? "add" : "replace", path: `/layout/${key}`, value: Patch.toJson(value) });
        }
        else if (!Patch.same(mine, value))
            blocked.push(key);
    }
    const { kept, remap } = formRules([...(authored.rules ?? []), ...(wanted.rules ?? [])], formName);
    settings["rules"] = kept;
    if (tight) {
        const spacing = tighterOf(wanted.spacing);
        settings["spacing"] = spacing;
        const i = Option.getOrElse(Array.findFirstIndex(changes, (c) => c.path === "/layout/spacing"), () => changes.length);
        changes[i] = { op: "add", path: "/layout/spacing", value: spacing };
    }
    return { settings, changes, remap, blocked };
};
/**
 * The last drawing, when the attempt drew it: its form, and the changes it made up to the attempt's own (and no
 * further layout change after them).
 */
const previousFor = (options, rung, changes) => {
    const prev = options.previous;
    const was = prev?.scene;
    const same = was?.fit.form === rung.form.name && Patch.same(changes, was.fit.changes.slice(0, changes.length)) &&
        !Option.exists(Array.get(was.fit.changes, changes.length), (c) => String.startsWith(c.path, "/layout/"));
    return same ? prev : undefined;
};
/**
 * The need an attempt is passed by for, before it is laid out: on an unturned rung before the turned ones, a form
 * whose `needs` is wider than the room, and that is not the form's last rung or could not scale to the room above the
 * text floor.
 */
const skipped = (ladder, at, next, lastRung) => {
    const { minText, options, width } = ladder;
    if (width === undefined || at.rung.turn || next?.turn !== false || !options.context)
        return undefined;
    const need = at.rung.form.needs?.(at.drawn, options.context(at.settings, width, at.previous));
    const least = need && need.smallestText > 0 ? minText / need.smallestText : 0;
    return need && need.width > width + 0.5 && (!lastRung || width === 0 || width / need.width < least)
        ? need
        : undefined;
};
/** The fitted shot: the attempt's scene at `scale`, its fit recorded, and the problems of its form change and `lost`. */
const fitted = (ladder, at, { from, scene }, scale, lost) => {
    const { rung } = at;
    const message = `drawn in the ${at.name} form to fit ${ladder.width} px`;
    const changed = [...(rung.index > 0 || rung.turn ? [{ op: "form", path: "/layout" }] : []), ...(at.patch ?? [])];
    const moved = Array.map(changed, (op) => {
        const code = op.op === "remove" ? "omitted" : "form-changed";
        return Problem.make(code, op.path, message, { expected: rung.form.name });
    });
    const record = { form: rung.form.name, tried: ladder.tried, given: ladder.width, needed: scene.width, scale };
    const fit = { ...record, smallestText: smallest(scene) * scale, changes: [...at.changes, ...scene.fit.changes] };
    return Kernel.done({
        scene: {
            ...scene,
            layout: at.remap(scene.layout),
            fit: { ...fit, problems: [...moved, ...lost, ...at.remap(scene.fit.problems)] }
        },
        from
    });
};
/**
 * Attempt `k` of the ladder: passed by when its need cannot fit, else drawn (or its shot reused) and kept when it fits
 * or, on its form's last rung, scales to the room above the text floor; else the next attempt, and past the last, the
 * last unturned attempt scrolled at the floor.
 */
const attempt = (ladder, k) => {
    const { asWritten, blocked, draw, minText, model, tried, width } = ladder;
    const rung = ladder.rungs[k] ?? { form: { name: "as-is" }, index: 0, tight: false, turn: false };
    const wanted = settingsFor(ladder.authored, ladder.wants(rung.form), rung.form.name, rung.tight, rung.turn);
    for (const key of wanted.blocked)
        blocked.add(key);
    const { changes, settings } = wanted;
    const previous = previousFor(ladder.options, rung, changes);
    const patch = width === undefined ? undefined : rung.form.restate?.(model, width);
    if (patch)
        changes.push(...patch);
    const at = {
        rung,
        name: rungName(rung),
        settings,
        changes,
        remap: wanted.remap,
        patch,
        drawn: patch?.length ? restated(model, patch) : model,
        previous
    };
    const next = ladder.rungs[k + 1];
    const lastRung = next?.index !== rung.index || next.turn !== rung.turn;
    const need = skipped(ladder, at, next, lastRung);
    if (need) {
        tried.push({ form: at.name, needed: need.width, smallestText: need.smallestText });
        return attempt(ladder, k + 1);
    }
    const as = [settings, patch, previous];
    return Kernel.flatMap(Option.match(Array.findFirst(ladder.drawnAs, (d) => Patch.same(d.as, as)), {
        onNone: () => draw(at.drawn, settings, width, previous),
        onSome: (d) => Kernel.done(d.shot)
    }), (shot) => {
        const { scene } = shot;
        ladder.drawnAs.push({ as, shot });
        const small = smallest(scene);
        tried.push({ form: at.name, needed: scene.width, smallestText: small });
        const floor = small > 0 ? minText / small : 0;
        const fits = width === undefined || (width > 0 ? scene.width <= width + 0.5 : scene.width <= 0);
        const scale = fits ? 1 : scene.width > 0 ? width / scene.width : 1;
        if (fits || (lastRung && scale > 0 && scale >= floor))
            return fitted(ladder, at, shot, scale, []);
        const least = small > 0 ? Math.min(1, floor) : 1;
        const needs = Math.ceil(scene.width * least);
        const expected = { room: width, needs, overflow: needs - width };
        const message = `needs ${expected.overflow} px more than its ${width}; it scrolls`;
        const scrolls = () => fitted(ladder, at, shot, least, [
            Problem.make("scrolls", "", message, { expected }),
            ...(small > 0 ? [Problem.make("text-floor", "", `text at the ${minText} px floor`)] : []),
            ...Array.map(asWritten ? ["forms"] : Array.filter([...blocked], (b) => b !== "direction"), tooNarrow)
        ]);
        if (!rung.turn)
            ladder.last = scrolls;
        return next === undefined ? (ladder.last ?? scrolls)() : attempt(ladder, k + 1);
    });
};
/**
 * `run` for a drawing that draws its scene from something it keeps (`Shot`): the fitted scene with what its attempt
 * drew it from, so a pipeline finishing a visual type's drawing has the visual's preparation in hand.
 */
export const runWith = (draw, forms, model, authored, options) => {
    const width = roomOf(options.width);
    const named = authored.forms ?? [];
    const asWritten = named.includes("as-written");
    const listed = forms.length > 0 ? forms : [{ name: "as-is" }];
    // The author's forms in their order, then the rest in the type's (unsigned, indexOf's -1 comes last).
    const rank = (f) => named.indexOf(f.name) >>> 0;
    const order = asWritten
        ? [{ name: "as-written" }]
        : Array.sortWith(listed, rank, Order.Number);
    const cache = new Map();
    const wants = (f) => {
        const cached = cache.get(f);
        if (cached)
            return cached;
        const made = f.settings?.(model, width ?? 0) ?? {};
        cache.set(f, made);
        return made;
    };
    const turns = (f) => !asWritten && authored.direction !== undefined && (wants(f).direction ?? authored.direction) !== authored.direction;
    const loose = (f) => {
        if (f.tight === false || authored.spacing !== undefined)
            return true;
        const ws = wants(f).spacing;
        return ws !== undefined && Patch.same(ws, tighterOf(ws));
    };
    return attempt({
        draw,
        model,
        options,
        authored,
        width,
        minText: floorOf(options.minText),
        asWritten,
        rungs: rungsOf(order, turns, loose),
        wants,
        tried: [],
        blocked: new Set(),
        drawnAs: [],
        last: undefined
    }, 0);
};
/**
 * The widths in `[min, max]` where the chosen form changes, found by bisection: a static page writes one drawing
 * per range and switches with container queries (`Svg.responsive`).
 */
export const boundaries = (draw, forms, model, authored, range) => {
    const max = Kernel.limits().maxUnits;
    const formAt = (w) => Option.match(Kernel.drain(run(draw, forms, model, authored, { width: w }), max), {
        onNone: () => "",
        onSome: (scene) => scene.fit.form
    });
    const out = [];
    for (const c of cuts(formAt, range)) {
        if (c.form !== "" && out.at(-1)?.form !== c.form)
            out.push(c);
    }
    return out;
};
