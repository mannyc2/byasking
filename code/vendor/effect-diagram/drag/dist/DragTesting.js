/**
 * The black-box feel laws (contract C2, `packages/effect-diagram/test/contracts/dragTesting.ts`; specs/04 §4.1): every
 * law read from a session's previews alone, so any engine and any `VarySolver` is checked alike (PAT-20). `feel` runs
 * them on the drag every caller gets (`Drag.start`); the suite itself takes the engine as a value, so a planted mutant
 * is checked the same way.
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as String from "effect/String";
import * as Drag from "./Drag.js";
import { feelWith } from "./internal/drag/feel/suite.js";
import * as Nodes from "./internal/drag/nodes.js";
/**
 * Whether the match `matchId` of `spec` floats: its own id (after the starts a switch went through) names a `vary` or
 * a `between` the spec holds under `withFloating`, as the engine names its nodes (`Nodes.resolve`), whose part it
 * draws on the pointer over the state behind it.
 */
const floats = (spec, matchId) => {
    const own = Array.lastNonEmpty(String.split(matchId, ">"));
    const under = (n, floating) => {
        switch (n._tag) {
            case "Vary":
                return n.id === own ? Option.some(floating) : Option.none();
            case "Between":
                return n.id === own ? Option.some(floating) : among(n.nodes, floating);
            case "Closest":
            case "Custom":
                return among(n.nodes, floating);
            case "WhenFar":
                return Option.orElse(under(n.node, floating), () => under(n.background, floating));
            case "Floating":
                return under(n.node, true);
            case "OnDrop":
            case "During":
            case "Chaining":
            case "Transition":
                return under(n.node, floating);
            case "Fixed":
            case "DropTarget":
            case "Switch":
                return Option.none();
        }
    };
    const among = (nodes, floating) => Array.findFirst(nodes, (c) => under(c, floating));
    return Option.getOrElse(under(Nodes.resolve(Nodes.nodeOf(spec), {}), false), () => false);
};
/** The drag every caller gets, as the suite drives it. */
const engine = {
    start: (target, options) => Drag.start(target, options),
    reach: Drag.reach,
    mainMarks: Drag.mainMarks,
    grabOf: Drag.grabOf,
    grabPoint: Drag.grabPoint,
    floats,
    feel: Drag.Feel
};
/**
 * Every law (or `laws`) over every draggable part of every case, at zoom 0.5, 1 and 2 (or `zoomLevels`), read from the
 * previews alone, against the `VarySolver` in context (Levenberg-Marquardt where none is given), seeded alike on every
 * run. A law that checked nothing is not ok. Its error is `never`: a failing render refuses its state, as in
 * `Drag.start`, and a law it starves fails as unchecked.
 *
 * @since 1.0.0
 */
export const feel = (target, cases, options) => feelWith(engine)(target, cases, options);
