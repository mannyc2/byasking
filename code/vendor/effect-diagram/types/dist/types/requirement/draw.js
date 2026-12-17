import { namesOf, says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Part from "@effect-diagram/doc/Part";
import * as Array from "effect/Array";
import * as String from "effect/String";
// dprint-ignore: a table
const KINDS = {
    requirement: "Requirement", functional: "Functional Requirement", interface: "Interface Requirement",
    performance: "Performance Requirement", physical: "Physical Requirement", "design-constraint": "Design Constraint"
};
/** A ring with a cross through it, at the end of a `contains` line at its container. */
const markers = {
    "circle-plus": {
        path: "M0.06 0.5C0.06 0.26 0.26 0.06 0.5 0.06C0.74 0.06 0.94 0.26 0.94 0.5C0.94 0.74 0.74 0.94 0.5 0.94" +
            "C0.26 0.94 0.06 0.74 0.06 0.5ZM0.5 0.06L0.5 0.94L0.5 0.5L0.06 0.5L0.94 0.5",
        size: 18,
        filled: false
    }
};
/** A compartment's row, when it has a value: `Risk` and `High`. */
const row = (name, value, cap = false) => value === undefined || value === "" ? [] : [[name, cap ? String.capitalize(value) : value]];
/** Alt text: the title, the counts, and the first requirements. */
export const describe = (model) => says({
    title: model.title,
    kind: "requirement diagram",
    counts: [
        [model.requirements.length, "requirement", "requirements"],
        [model.elements?.length ?? 0, "element", "elements"],
        [model.relations.length, "relation", "relations"]
    ],
    items: namesOf(model.requirements)
});
export const drawing = (model, context) => {
    const problems = [];
    const reqs = new Set(Array.map(model.requirements, (r) => r.id));
    const els = new Set(Array.map(model.elements ?? [], (e) => e.id));
    const end = (id) => (reqs.has(id) ? `requirements/${id}` : els.has(id) ? `elements/${id}` : undefined);
    const box = (key, id, element, kind, name, rows) => ({
        key,
        id,
        element,
        label: `«${kind}»\n${name}`,
        shape: "box",
        sections: rows.length === 0 ? undefined : [rows]
    });
    const nodes = [
        ...Array.map(model.requirements, (r) => box(`requirements/${r.id}`, r.id, r, KINDS[r.kind ?? "requirement"], r.label ?? r.id, [
            ...row("ID", r.number),
            ...row("Text", r.text),
            ...row("Risk", r.risk, true),
            ...row("Verification", r.verification, true)
        ])),
        ...Array.map(model.elements ?? [], (e) => box(`elements/${e.id}`, e.id, e, "Element", e.label ?? e.id, [
            ...row("Type", e.type),
            ...row("Doc Ref", e.reference)
        ]))
    ];
    const keys = Part.keysOf(model.relations, { key: "relations", ends: ["from", "to"] });
    const edges = Array.flatMap(model.relations, (r, i) => {
        const id = keys[i] ?? "";
        const from = end(r.from);
        const to = end(r.to);
        if (from === undefined || to === undefined) {
            return Kit.missingEnd(problems, "relations", id, from === undefined, "relation", "part");
        }
        const contains = r.type === "contains";
        return [{
                key: `relations/${id}`,
                id,
                element: r,
                from,
                to,
                line: contains ? "solid" : "dotted",
                head: contains ? "none" : "arrow",
                tail: contains ? "circle-plus" : "none",
                label: `«${r.type}»`
            }];
    });
    const description = model.description ?? describe(model);
    return Kit.draw({ type: "requirement", title: model.title, description, nodes, edges, groups: [], markers, problems }, context);
};
/** The graph kit's forms: tall, wide, narrow and stacked. */
export const forms = Kit.forms;
export const engines = Kit.engines;
export const drawable = {
    name: "requirement",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS
};
