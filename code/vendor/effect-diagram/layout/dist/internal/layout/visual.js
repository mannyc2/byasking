/**
 * Layouts inside a `Visual` tree, through its public seam (`Visual.customLayout`, PAT-19): a graph placed by a layout
 * engine (`visualGraph`) and items on tracks (`visualTrack`), each child measured by the visual compiler first.
 */
import * as Solver from "@effect-diagram/scene/Solver";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as Tracks from "../../Track.js";
import { layered } from "./compose.js";
import { solverOf } from "./solver.js";
/** A label's child id, beside its edge's. */
const labelId = (edge) => `${edge}~label`;
/** A port's child: a point bound to `node.port`, so `Visual.ref("a.out")` is the port as an anchor. */
const portId = (node, port) => `${node}.${port}`;
/**
 * A graph laid out inside a visual: the nodes and labels measured, the engine run on their sizes, each child put at
 * its box and each edge drawn along its route. The visual's box is the placement's frame (`Solver.Placed.frame`),
 * moved to start at 0, 0, so what an engine keeps past the top or left edge (a box pinned there) is inside it.
 */
export const visualGraph = (options) => {
    const labels = Array.flatMap(options.edges, (e) => e.label === undefined
        ? []
        : [{
                id: labelId(e.id),
                edge: e.id,
                visual: typeof e.label === "string" ? Visual.text(e.label, { size: "label" }) : e.label
            }]);
    const ports = Array.flatMap(options.nodes, (n) => Array.map(n.ports ?? [], (q) => ({
        node: n.id,
        port: q.id,
        id: portId(n.id, q.id),
        visual: Visual.bind(Visual.empty, Visual.ref(portId(n.id, q.id)))
    })));
    const own = options.engine === undefined ? Option.none() : Option.some(solverOf([options.engine]));
    // The engine named, else the solver in context (read where the visual is prepared), else `layered`.
    const solver = Option.match(own, {
        onSome: Effect.succeed,
        onNone: () => Effect.map(Effect.serviceOption(Solver.Solver), Option.getOrElse(() => solverOf([layered])))
    });
    return Visual.customLayout({
        key: `layout/visualGraph/${options.key}`,
        version: options.version,
        mode: "async",
        children: Array.map([...options.nodes, ...labels, ...ports], (c) => ({ id: c.id, visual: c.visual })),
        solve: (measured) => {
            const size = (id) => measured.get(id) ?? { width: 0, height: 0 };
            const request = {
                kind: (options.engine ?? layered).name,
                direction: options.direction ?? "TB",
                nodes: Array.map(options.nodes, (n) => ({ id: n.id, ...size(n.id), ...(n.ports ? { ports: n.ports } : {}) })),
                edges: Array.map(options.edges, (e) => ({
                    id: e.id,
                    from: e.from,
                    to: e.to,
                    ...(e.label === undefined ? {} : { labelSize: size(labelId(e.id)) }),
                    ...(e.fromPort === undefined ? {} : { fromPort: e.fromPort }),
                    ...(e.toPort === undefined ? {} : { toPort: e.toPort })
                })),
                ...(options.rules === undefined ? {} : { rules: options.rules })
            };
            return Effect.map(Effect.flatMap(solver, (s) => s.solve(request)), (placed) => {
                const dx = -Math.min(0, placed.frame?.x ?? 0);
                const dy = -Math.min(0, placed.frame?.y ?? 0);
                const moved = (p) => ({ x: p.x + dx, y: p.y + dy });
                const positions = new Map(Array.map(Record.values(placed.nodes), (n) => [n.id, moved(n.box)]));
                for (const { id, node, port } of ports) {
                    const at = placed.nodes[node]?.ports?.[port];
                    if (at !== undefined)
                        positions.set(id, moved(at));
                }
                Array.forEach(labels, ({ edge: edgeId, id }) => {
                    const edge = placed.edges[edgeId];
                    const centre = Option.getOrUndefined(Option.orElse(Option.fromNullishOr(edge?.labelAt), () => Array.get(edge?.points ?? [], Math.floor((edge?.points.length ?? 0) / 2))));
                    if (centre !== undefined) {
                        positions.set(id, moved({ x: centre.x - size(id).width / 2, y: centre.y - size(id).height / 2 }));
                    }
                });
                return {
                    size: { width: placed.size.width + dx, height: placed.size.height + dy },
                    positions,
                    routes: new Map(Array.map(Record.values(placed.edges), (e) => [e.id, Array.map(e.points, moved)]))
                };
            });
        }
    });
};
/** Items laid out on named tracks inside a visual (`Track.solve` on the measured sizes): synchronous. */
export const visualTrack = (options) => Visual.customLayout({
    key: `layout/visualTrack/${options.key}`,
    version: options.version,
    mode: "sync",
    children: Array.map(options.items, (it) => ({ id: it.id, visual: it.visual })),
    solve: (measured) => {
        const solved = Tracks.solve(options.tracks, Array.map(options.items, (it) => ({ id: it.id, x: it.x, y: it.y, ...(measured.get(it.id) ?? { width: 0, height: 0 }) })), options.rules ?? []);
        return {
            size: { width: solved.width, height: solved.height },
            positions: new Map(Array.map([...solved.boxes], ([id, b]) => [id, { x: b.x, y: b.y }]))
        };
    }
});
