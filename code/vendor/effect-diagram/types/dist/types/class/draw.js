import { namesOf, says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Part from "@effect-diagram/doc/Part";
import * as Array from "effect/Array";
import * as String from "effect/String";
const DIAMOND = "M0 0.5L0.5 0.2L1 0.5L0.5 0.8Z";
/** The ends a class diagram draws besides the look's arrow. */
const markers = {
    triangle: Kit.TRIANGLE,
    diamond: { path: DIAMOND, size: 13, filled: false },
    "filled-diamond": { path: DIAMOND, size: 13, filled: true }
};
/** `List~int~` as `List<int>`: a `~` before a name opens, any other closes. */
const generic = (s) => String.replace(String.replace(s, /~(?=[\p{L}\p{N}_])/gu, "<"), /~/g, ">");
/** Alt text: the title, the counts, and the first classes. */
export const describe = (model) => says({
    title: model.title,
    kind: "class diagram",
    counts: [[model.classes.length, "class", "classes"], [model.relations.length, "relation", "relations"]],
    items: namesOf(model.classes)
});
export const drawing = (model, context) => {
    const problems = [];
    const ids = new Set(Array.map(model.classes, (c) => c.id));
    const spaces = new Set(Array.map(model.namespaces ?? [], (n) => n.id));
    const group = (g) => (g !== undefined && spaces.has(g) ? `namespaces/${g}` : undefined);
    const nodes = Array.map(model.classes, (c) => {
        const part = { key: `classes/${c.id}`, id: c.id, element: c, group: group(c.namespace), link: c.link };
        const name = c.label ?? c.id;
        if (c.kind === "lollipop")
            return { ...part, label: name, shape: "sm-circ" };
        const members = Array.map(c.members ?? [], (m) => [generic(m)]);
        const label = Array.join([
            ...Array.map(c.annotations ?? [], (a) => `«${a}»`),
            generic(c.generic === undefined ? name : `${name}~${c.generic}~`)
        ], "\n");
        return {
            ...part,
            label,
            shape: "box",
            sections: [
                Array.filter(members, ([m]) => !String.includes(m, "(")),
                Array.filter(members, ([m]) => String.includes(m, "("))
            ]
        };
    });
    const keys = Part.keysOf(model.relations, { key: "relations", ends: ["from", "to"] });
    const edges = Array.flatMap(model.relations, (r, i) => {
        const id = keys[i] ?? "";
        if (!ids.has(r.from) || !ids.has(r.to)) {
            return Kit.missingEnd(problems, "relations", id, !ids.has(r.from), "relation", "class");
        }
        return [{
                key: `relations/${id}`,
                id,
                element: r,
                from: `classes/${r.from}`,
                to: `classes/${r.to}`,
                line: r.line === "dashed" ? "dotted" : "solid",
                head: r.head ?? "none",
                tail: r.tail ?? "none",
                fromLabel: r.fromLabel,
                toLabel: r.toLabel,
                label: r.label
            }];
    });
    Kit.addNotes(model.notes, nodes, edges, (id) => (ids.has(id) ? `classes/${id}` : undefined));
    return Kit.draw({
        type: "class",
        title: model.title,
        description: model.description ?? describe(model),
        nodes,
        edges,
        groups: Array.map(model.namespaces ?? [], (g) => ({
            key: `namespaces/${g.id}`,
            id: g.id,
            element: g,
            label: g.label ?? g.id,
            parent: group(g.parent)
        })),
        markers,
        problems
    }, context);
};
export const forms = Kit.forms;
export const engines = Kit.engines;
/** An interface's lollipop is an open ring, under the look's rules. */
const styles = (model) => Array.flatMap(model.classes, (c) => (c.kind === "lollipop" ? [[`classes/${c.id}`, { fill: "surface" }]] : []));
export const drawable = {
    name: "class",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS,
    styles
};
