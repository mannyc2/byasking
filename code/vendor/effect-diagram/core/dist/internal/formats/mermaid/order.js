/**
 * Shared order-family Mermaid helpers extracted from `kit/Order.ts` (no `Track`/`Look`/`Scene` imports).
 */
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as Struct from "effect/Struct";
import { plainFront } from "./meta.js";
import { brs, cleaner, dashSlug, lossy } from "./text.js";
/**
 * An order type's front matter: title and description, `config`, and the layout settings, less a direction the header
 * line can say (`header` lists those).
 */
export const orderFront = (m, header, config) => {
    const { direction, ...rest } = m.layout ?? {};
    const layout = direction !== undefined && header.includes(direction) ? rest : (m.layout ?? {});
    return plainFront(m, { ...(config ? { config } : {}), layout: Struct.keys(layout).length === 0 ? undefined : layout });
};
/**
 * A `section …` line: a new section, its id slugged from its name (`-2`, `-3`… when taken), and the one the items after
 * it are in (`inSection`).
 */
export const section = () => ({
    pattern: "section {name:Rest}",
    read: (s, v, cx) => {
        const name = brs(Grammar.text(v, "name"));
        const base = dashSlug(name, "section");
        let id = base;
        for (let n = 2; Array.some(s.sections ?? [], (x) => x.id === id); n++)
            id = `${base}-${n}`;
        cx.state["section"] = id;
        return { ...s, sections: [...(s.sections ?? []), { id, name }] };
    }
});
/** The section the line being read is in, as an item's `section` field; none before the first `section` line. */
export const inSection = (cx) => typeof cx.state["section"] === "string" ? { section: cx.state["section"] } : {};
/**
 * Writes items under `section` lines, each section's line before its first item and empty sections at the end. An item
 * outside sections after one inside is reported `lossy`: it reads back in that section.
 */
export const writeSectioned = (items, sections, w, writeItem, report) => {
    const said = new Set();
    const clean = cleaner(report);
    const head = (id) => {
        const name = Option.match(Array.findFirst(sections, (s) => s.id === id), {
            onNone: () => id,
            onSome: (s) => s.name
        });
        w.line(`section ${clean(name, /:/g, "colon")}`);
    };
    let at;
    for (const it of items) {
        if (it.section !== at && it.section !== undefined)
            head(it.section);
        else if (it.section !== at)
            lossy({ report }, `${it.name} is read back in section ${at}`);
        if (it.section !== undefined)
            said.add(it.section);
        at = it.section ?? at;
        w.line(writeItem(it));
    }
    for (const s of sections)
        if (!said.has(s.id))
            head(s.id);
};
