/**
 * The layout rules a chart honours (`rules`): those it does not, and an engine it has none of, said once; targets as
 * part keys; numbers held to a sane range. Then the last `Size` on a target, a `Gap`'s length, and `Nudge` offsets
 * applied to the marks they name.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Targets from "./rules.js";
/**
 * A chart's rules: the tags it does not honour (`unhonored`) and an engine it has none of (`unknown-engine`; its own
 * `layouts`, which its forms name, are not) said once; targets as part keys; numbers held to a sane range and said
 * as `unmet` when they were not (a Size of 10⁹ px).
 */
export const rules = (settings, parts, type, honors, layouts = []) => {
    const problems = [];
    const all = settings.rules ?? [];
    const named = Array.map(parts, (p) => [p.collection, p.key, p.element, Part.key({ collection: p.collection, id: p.key })]);
    const targets = (t) => Targets.targetsOf(t, named, type);
    if (settings.engine !== undefined && !layouts.includes(settings.engine)) {
        problems.push(Problem.removable("unknown-engine", "/layout/engine", `a ${type} has its own layout, not ${settings.engine}`));
    }
    Array.forEach(all, (r, i) => {
        if (honors.includes(r._tag))
            return;
        problems.push(Problem.removable("unhonored", Layout.ruleAt(i), `a ${type} does not honour ${r._tag}; it honours ${Array.join(honors, ", ")}`));
    });
    const unmet = (r, why, index = all.indexOf(r)) => {
        const at = Layout.ruleAt(Math.max(0, index));
        if (!Array.some(problems, (p) => p.code === "unmet" && p.at === at)) {
            problems.push(Problem.removable("unmet", at, `${r._tag} not met: ${why}`));
        }
    };
    // A rule it honours that names no part, nor a name the chart knows (its own, `plot`, `legend`, `title`), does nothing.
    const known = (t) => [type, "plot", "legend", "title"].includes(t) || Array.some(named, (p) => t === p[3]);
    Array.forEach(all, (r, i) => {
        const names = r._tag === "Pin"
            ? [r.part]
            : r._tag === "Gap"
                ? [r.from, r.to]
                : r._tag === "Group"
                    ? [r.group]
                    : r._tag === "Port"
                        ? r.lines
                        : r.targets;
        if (honors.includes(r._tag) && !Array.some(targets(names), known))
            unmet(r, "it names no part", i);
    });
    return {
        problems,
        unmet,
        targets,
        of: (tag) => Array.filter(all, (r) => r._tag === tag),
        hold: (r, v, [lo, hi]) => {
            const h = Number.clamp(v, { minimum: lo, maximum: hi });
            if (h !== v)
                unmet(r, `${v} is held to ${h}`);
            return h;
        }
    };
};
/** Finds the last `Size` rule targeting `target`, reporting any rule matching none of `allow` as unmet. */
export const sizeRule = (r, target, why, allow = (k) => k === target) => {
    const all = r.of("Size");
    for (const rule of all)
        if (!Array.some(r.targets(rule.targets), allow))
            r.unmet(rule, why);
    return Option.getOrUndefined(Array.findLast(all, (rule) => r.targets(rule.targets).includes(target)));
};
/** Reads a `Gap` rule between `from` and `to`, clamped to `[0, max]`, else `fallback`. */
export const gapOf = (r, from, to, fallback, max) => {
    return Option.match(Array.findFirst(r.of("Gap"), (q) => q.from === from && q.to === to), {
        onNone: () => fallback,
        onSome: (rule) => r.hold(rule, rule.min, [0, max])
    });
};
/** Resolves `Nudge` rules into a `key -> [dx, dy]` px offset map (clamped to ±50 em). */
export const nudges = (r, em) => {
    const moved = new Map();
    for (const rule of r.of("Nudge")) {
        const by = [r.hold(rule, rule.dx ?? 0, [-50, 50]) * em, r.hold(rule, rule.dy ?? 0, [-50, 50]) * em];
        for (const k of r.targets(rule.targets))
            moved.set(k, by);
    }
    return moved;
};
/** Shifts marks whose `part` (or `id` when `includeId`), or any `parts` entry, appears in `moved`. */
export const applyNudges = (marks, moved, includeId = false) => moved.size === 0 ? [...marks] : Array.map(marks, (k) => {
    const key = includeId ? k.part ?? k.id : k.part;
    const by = Option.orElse(Option.fromNullishOr(key === undefined ? undefined : moved.get(key)), () => Array.findFirst(k.parts ?? [], (q) => Option.fromNullishOr(moved.get(q))));
    return Option.match(by, { onNone: () => k, onSome: ([x, y]) => Scene.move(k, { x, y }) });
});
