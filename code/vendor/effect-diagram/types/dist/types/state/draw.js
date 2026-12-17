import { namesOf, says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Part from "@effect-diagram/doc/Part";
import * as Array from "effect/Array";
/** A choice is a rhombus, whatever the look draws `diamond` as. */
const shapes = { choice: { path: "M0.5 0L1 0.5L0.5 1L0 0.5Z" } };
const SHAPES = { start: "sm-circ", end: "fr-circ", choice: "choice", fork: "fork" };
/** Alt text: the title, the counts, and the first states. */
export const describe = (model) => says({
    title: model.title,
    kind: "state diagram",
    counts: [[model.states.length, "state", "states"], [model.transitions.length, "transition", "transitions"]],
    items: namesOf(Array.filter(model.states, (s) => s.kind === undefined))
});
const heldOf = (model, ids = new Set(Array.map(model.states, (s) => s.id))) => new Set(Array.flatMap(model.states, (s) => (s.parent !== undefined && ids.has(s.parent) ? [s.parent] : [])));
export const drawing = (model, context) => {
    const problems = [];
    const ids = new Set(Array.map(model.states, (s) => s.id));
    const held = heldOf(model, ids);
    const group = (p) => (p !== undefined && held.has(p) ? `states/${p}` : undefined);
    const nodes = [];
    const groups = [];
    for (const s of model.states) {
        const part = { key: `states/${s.id}`, id: s.id, element: s };
        if (held.has(s.id)) {
            groups.push({ ...part, label: s.kind === "region" ? undefined : s.label ?? s.id, parent: group(s.parent) });
            continue;
        }
        const kind = s.kind === "join" ? "fork" : s.kind;
        nodes.push({
            ...part,
            group: group(s.parent),
            link: s.link,
            label: kind === undefined || kind === "region" ? s.label ?? s.id : "",
            shape: SHAPES[kind ?? ""] ?? "round",
            ...(s.details !== undefined && kind === undefined && { sections: [Array.map(s.details, (d) => [d])] })
        });
    }
    const keys = Part.keysOf(model.transitions, { key: "transitions", ends: ["from", "to"] });
    const edges = Array.flatMap(model.transitions, (t, i) => {
        const id = keys[i] ?? "";
        if (!ids.has(t.from) || !ids.has(t.to)) {
            return Kit.missingEnd(problems, "transitions", id, !ids.has(t.from), "transition", "state");
        }
        return [{
                key: `transitions/${id}`,
                id,
                element: t,
                from: `states/${t.from}`,
                to: `states/${t.to}`,
                label: t.label,
                line: "solid",
                head: "arrow",
                tail: "none"
            }];
    });
    Kit.addNotes(model.notes, nodes, edges, (id) => (ids.has(id) ? `states/${id}` : undefined), group);
    const description = model.description ?? describe(model);
    // In the narrow forms (notes below), tighter side padding lets a three-state rank fit 390 px at scale 1.
    const narrow = context.settings.edgeLabels === "notes" ? 10 * context.look.metrics.font.size : undefined;
    return Kit.draw({ type: "state", title: model.title, description, nodes, edges, groups, shapes, problems, narrow }, context);
};
export const forms = Kit.forms;
export const engines = Kit.engines;
/** A fork and a join are filled bars, under the look's rules. */
const styles = (model) => {
    const held = heldOf(model);
    return Array.flatMap(model.states, (s) => !held.has(s.id) && (s.kind === "fork" || s.kind === "join") ? [[`states/${s.id}`, BAR]] : []);
};
const BAR = { fill: "strong", stroke: "strong" };
export const drawable = {
    name: "state",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS,
    styles
};
