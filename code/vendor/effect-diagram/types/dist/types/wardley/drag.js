import { endMoved } from "@effect-diagram/core/kit/Draw";
import * as Part from "@effect-diagram/doc/Part";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import { LINKS } from "./draw.js";
/** A link's end moved onto its other end, or a part's onto its own pipeline: the map draws no line for either. */
export const placeless = (model, part, choice) => Option.exists(endMoved(part, choice, "links", "nodes"), ({ end, id }) => Option.exists(Option.flatMap(Array.findFirstIndex(Part.keysOf(model.links, LINKS), (key) => key === part.id), (i) => Array.get(model.links, i)), (link) => {
    const [a, b] = end === "from" ? [id, link.to] : [link.from, id];
    return a === b || Array.some(model.nodes, (n) => n.id === a && n.pipeline === b);
}));
