/**
 * Ishikawa, part 4 of 4: the Mermaid grammar and codec. `ishikawa` or `ishikawa-beta`, then the effect on its own
 * line, then a cause a line, nested by its indent from the first cause.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/ishikawa/parser.ts, db.ts), Copyright (c) 2026 kepano, MIT License;
 * the licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as R from "@effect-diagram/core/kit/Mermaid";
import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as String from "effect/String";
import { Ishikawa } from "./index.js";
const header = /*#__PURE__*/ R.onceHeader(["ishikawa-beta", "ishikawa"], "a cause");
const cause = {
    pattern: "{s:Rest}",
    read: (s, v, cx) => {
        const words = String.trim(globalThis.String(v["s"] ?? ""));
        if (s.effect === undefined)
            return void (s.effect = words);
        const raw = cx.span.column - 1;
        s.base ??= raw;
        const [id, parent] = R.pushTree(s, Math.max(raw - s.base + 1, 1), words);
        const c = { id };
        if (words !== id)
            c.label = words;
        if (parent !== undefined)
            c.parent = parent;
        cx.track("causes", s.items.push(c) - 1);
    }
};
/** The Ishikawa grammar: the header, the effect, then each cause indented under the one it explains. */
export const grammar = /*#__PURE__*/ Grammar.make({
    keyword: "ishikawa",
    aliases: ["ishikawa-beta"],
    init: R.initTree,
    patterns: [header, cause],
    ignoreCase: true,
    finish: (s) => ({ ...(s.effect === undefined ? {} : { effect: s.effect }), causes: s.items }),
    writeFront: R.plainFront,
    write: (m, w, report) => w.block("ishikawa-beta", () => {
        if (m.effect !== undefined)
            w.line(m.effect);
        R.writeTree(m.causes, (c, kids, hasKids, next) => {
            const label = c.label ?? c.id;
            R.checkId(next(label), c.id, "causes", report);
            if (hasKids)
                w.block(label, kids);
            else
                w.line(label);
        });
    })
});
export const mermaid = /*#__PURE__*/ Mermaid.make(Ishikawa, grammar);
