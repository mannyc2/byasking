import { endMoved } from "@effect-diagram/core/kit/Draw";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
/** A line's end moved onto a group no node is in, at any depth: the lanes route it nowhere. */
export const placeless = (model, part, choice) => Option.exists(endMoved(part, choice, "edges", "groups"), ({ id: group }) => {
    const up = new Map(Array.map(model.groups ?? [], (g) => [g.id, g.parent]));
    // The groups are acyclic (the Schema's check), so the walk up ends.
    const within = (g) => g !== undefined && (g === group || within(up.get(g)));
    return !Array.some(model.nodes, (n) => within(n.group));
});
