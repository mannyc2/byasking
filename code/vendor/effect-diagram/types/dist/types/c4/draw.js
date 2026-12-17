import { namesOf, says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Cells from "@effect-diagram/core/kit/Grid";
import * as Part from "@effect-diagram/doc/Part";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Array from "effect/Array";
import * as String from "effect/String";
const RELATIONS = { key: "relations", ends: ["from", "to"] };
const NAMES = { system: "software system" };
// dprint-ignore: a table of tones by kind, an external element grey
const TONE = {
    person: { fill: "accent", stroke: "accent", color: "textOnAccent" },
    system: { fill: "accent", stroke: "accent", color: "textOnAccent" },
    container: { fill: "accentTint", stroke: "accentLine", color: "text" },
    component: { fill: "surface", stroke: "accentLine", color: "text" },
    external: { fill: "muted", stroke: "strong", color: "text" }
};
/** A card's words: its kind in guillemets, its name, its technology in brackets, and its description. */
const said = (e) => {
    const kind = `${e.external === true ? "external " : ""}${NAMES[e.kind] ?? e.kind}${e.variant ? ` ${e.variant}` : ""}`;
    const tech = e.technology === undefined || e.technology === "" ? [] : [`[${e.technology}]`];
    return Array.join([`«${kind}»`, e.label ?? e.id, ...tech, ...(e.description ? [e.description] : [])], "\n");
};
/** Alt text: the level, the counts, and the first elements. */
export const describe = (model) => says({
    title: model.title,
    kind: `C4 ${model.level ?? "context"} diagram`,
    counts: [
        [model.elements.length, "element", "elements"],
        [model.boundaries?.length ?? 0, "boundary", "boundaries"],
        [model.relations.length, "relation", "relations"]
    ],
    items: namesOf(model.elements)
});
export const drawing = (model, context) => {
    const problems = [];
    const bounds = model.boundaries ?? [];
    const known = new Set(Array.map(bounds, (b) => b.id));
    const frame = (id) => (id !== undefined && known.has(id) ? `boundaries/${id}` : "");
    const kids = new Map();
    const add = (grid, it) => void (kids.get(grid) ?? kids.set(grid, []).get(grid))?.push(it);
    const at = new Map();
    const groups = Array.map(bounds, (b) => {
        const key = `boundaries/${b.id}`;
        const parent = frame(b.boundary);
        add(`${parent}#b`, Cells.item(key, true, false));
        at.set(b.id, key);
        const label = `${b.label ?? b.id}${b.technology ? `\n[${b.technology}]` : ""}`;
        return { key, id: b.id, element: b, label, parent: parent || undefined };
    });
    const keys = Part.keysOf(model.elements, { key: "elements", id: "id" });
    const nodes = Array.map(model.elements, (e, i) => {
        const key = `elements/${keys[i] ?? ""}`;
        const group = frame(e.boundary);
        add(`${group}#e`, Cells.item(key, false, true));
        at.set(e.id, key);
        const shape = e.variant === "database" ? "cylinder" : e.variant === "queue" ? "h-cyl" : "round";
        return { key, id: e.id, element: e, label: said(e), shape, group: group || undefined, link: e.link };
    });
    // Each frame a column of two grids: its elements' rows, then its boundaries'.
    const columns = new Map();
    for (const f of ["", ...Array.map(groups, (g) => g.key)]) {
        kids.set(f, Array.map(Array.filter(["#e", "#b"], (r) => kids.has(f + r)), (r) => Cells.item(f + r, true, false)));
        columns.set(f, 1);
        columns.set(`${f}#e`, Math.min(model.elementsInRow ?? 4, kids.get(`${f}#e`)?.length ?? 1));
        columns.set(`${f}#b`, Math.min(model.boundariesInRow ?? 2, kids.get(`${f}#b`)?.length ?? 1));
    }
    const relKeys = Part.keysOf(model.relations, RELATIONS);
    const edges = Array.flatMap(model.relations, (r, i) => {
        const key = `relations/${relKeys[i] ?? ""}`;
        const [a, b] = r.way === "back" ? [r.to, r.from] : [r.from, r.to];
        const from = at.get(a);
        const to = at.get(b);
        if (from === undefined || to === undefined) {
            return (Kit.omit(problems, `/${key}`, `the relation's end ${from === undefined ? a : b} is no element or boundary`),
                []);
        }
        const label = r.technology ? String.trim(`${r.label ?? ""} [${r.technology}]`) : r.label;
        const tail = r.way === "both" ? "arrow" : "none";
        return [{ key, id: relKeys[i] ?? "", element: r, from, to, label, line: "solid", head: "arrow", tail }];
    });
    const description = model.description ?? describe(model);
    const spec = { type: "c4", title: model.title, description, nodes, edges, groups, problems };
    // Room between the cards for a line and its words, as wide as the widest words and as tall as the tallest.
    return Kit.draw(spec, context, (p) => {
        const words = Array.map(p.edges, (e) => e.text ?? { width: 0, height: 0 });
        const room = [
            Math.max(48, ...Array.map(words, (t) => t.width + 24)),
            Math.max(56, ...Array.map(words, (t) => t.height + 32))
        ];
        return Cells.arrange(kids, columns, false, p, room, "fit");
    });
};
const COLUMN = () => [
    { op: "add", path: "/elementsInRow", value: 1 },
    { op: "add", path: "/boundariesInRow", value: 1 }
];
export const forms = [
    { name: "rows", settings: () => ({ engine: "manual" }) },
    { name: "column", settings: () => ({ engine: "manual" }), restate: COLUMN },
    { name: "notes", settings: () => ({ engine: "manual", edgeLabels: "notes" }), restate: COLUMN }
];
/** The manual engine first (each element in its row), then layered and grid. */
export const engines = [Layout.manual, Layout.layered, Layout.grid];
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export const drawable = {
    name: "c4",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS,
    // Each element in its kind's tone, under the look's rules.
    styles: (model) => {
        const keys = Part.keysOf(model.elements, { key: "elements", id: "id" });
        return Array.flatMap(model.elements, (e, i) => {
            const tone = TONE[e.external === true ? "external" : e.kind];
            return tone === undefined ? [] : [[`elements/${keys[i]}`, tone]];
        });
    }
};
