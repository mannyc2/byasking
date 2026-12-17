import { namesOf, says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Part from "@effect-diagram/doc/Part";
import * as Array from "effect/Array";
import * as String from "effect/String";
// dprint-ignore: a table
const SHAPES = {
    task: "round", tool: "subroutine", input: "parallelogram", decision: "diamond", refdoc: "lin-doc", action: "hexagon",
    connector: "cylinder"
};
const LINES = { sequence: ["solid", "arrow"], reference: ["dotted", "none"], failure: ["solid", "cross"] };
/** Alt text: the title, the counts, and the flows. */
export const describe = (model) => {
    const flows = namesOf(model.flows ?? []);
    return says({
        title: model.title,
        kind: "agent flow",
        counts: [[model.steps.length, "step", "steps"], [model.lines.length, "line", "lines"]],
        within: flows.length === 0 ? undefined : [flows.length, "flow", "flows"],
        items: flows.length === 0 ? namesOf(model.steps) : flows
    });
};
export const drawing = (model, context) => {
    const flows = new Map(Array.map(model.flows ?? [], (f) => [f.id, f]));
    const steps = new Map(Array.map(model.steps, (s) => [s.id, s]));
    const key = (id) => (id !== undefined && flows.has(id) ? `flows/${id}` : undefined);
    // The outermost collapsed flow among a flow and those round it.
    const hidden = (id) => {
        let out;
        for (let f = flows.get(id ?? ""), n = 0; f !== undefined && n < flows.size; f = flows.get(f.parent ?? ""), n++) {
            if (f.collapsed === true)
                out = f.id;
        }
        return out;
    };
    const problems = [];
    const omit = (at, why) => Kit.omit(problems, at, why);
    const held = new Map();
    const nodes = Array.flatMap(model.steps, (s) => {
        const box = hidden(s.flow);
        if (box === undefined) {
            const shape = SHAPES[s.kind ?? "task"];
            return [{ key: `steps/${s.id}`, id: s.id, element: s, label: s.label ?? s.id, shape, group: key(s.flow) }];
        }
        held.set(box, (held.get(box) ?? 0) + 1);
        omit(`/steps/${s.id}`, `${s.id} is inside the collapsed flow ${box}; it is not drawn`);
        return [];
    });
    const groups = [];
    for (const f of flows.values()) {
        const box = hidden(f.parent);
        const n = held.get(f.id) ?? 0;
        const part = { key: `flows/${f.id}`, id: f.id, element: f, label: f.label ?? f.id };
        if (box !== undefined)
            omit(`/flows/${f.id}`, `${f.id} is inside the collapsed flow ${box}; it is not drawn`);
        else if (f.collapsed !== true)
            groups.push({ ...part, parent: key(f.parent) });
        else
            nodes.push({ ...part, shape: "box", group: key(f.parent), sections: [[[`${n} step${n === 1 ? "" : "s"}`]]] });
    }
    // A line's end: its step or flow, or the collapsed flow that hides it.
    const end = (id) => {
        const box = hidden(steps.has(id) ? steps.get(id)?.flow : id);
        return box !== undefined ? `flows/${box}` : steps.has(id) ? `steps/${id}` : key(id);
    };
    const keys = Part.keysOf(model.lines, { key: "lines", ends: ["from", "to"] });
    const edges = Array.flatMap(model.lines, (l, i) => {
        const from = end(l.from);
        const to = end(l.to);
        const k = keys[i] ?? "";
        if (from === undefined || to === undefined)
            omit(`/lines/${k}`, `the line ${k} names no part; it is not drawn`);
        else if (from === to && String.startsWith(from, "flows/")) {
            omit(`/lines/${k}`, `the line ${k} is inside ${String.slice(from, 6)}`);
        }
        else {
            const [line, head] = LINES[l.kind ?? "sequence"];
            return [{ key: `lines/${k}`, id: k, element: l, from, to, label: l.label, line, head, tail: "none" }];
        }
        return [];
    });
    const description = model.description ?? describe(model);
    return Kit.draw({ type: "agentflow", title: model.title, description, nodes, edges, groups, problems }, context);
};
export const forms = Kit.forms;
export const engines = Kit.engines;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export const drawable = {
    name: "agentflow",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS
};
