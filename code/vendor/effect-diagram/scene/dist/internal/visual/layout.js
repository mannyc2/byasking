/**
 * Stage 1's layout: constraints down, sizes up (as Flutter's `BoxConstraints`), each container placing its children
 * and owning their places, each `withRelations` scope settling its relations once its subtree is laid out. A custom
 * layout whose solve is an Effect is solved outside this pure pass: the pass records what it needs, its driver runs
 * the solves and lays out again with their results (`Solves`).
 */
import * as Array from "effect/Array";
import * as Equal from "effect/Equal";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import { polyline } from "../scene/outline.js";
import { arrange, claim, claimGrid, claimStack, claimZ, fail, ownerLabel } from "./arrange.js";
import * as Cache from "./cache.js";
import { behind, deflate, fit, laid, loosen, qualified, sides } from "./laid.js";
import * as Leaf from "./leaf.js";
import { nodeOf } from "./node.js";
import { settle } from "./settle.js";
const isPoint = (u) => typeof u === "object" && u !== null && !("_tag" in u) && "x" in u && "y" in u;
const whoOf = (node, ctx) => {
    const names = Array.map(node.names, (n) => qualified(ctx.prefix, n));
    return { names, ownId: node.id === undefined ? names[0] : qualified(ctx.prefix, node.id), prefix: ctx.prefix };
};
const container = (node, who, children, c) => {
    const out = laid(node, { ...who, width: 0, height: 0, children, sealed: node._tag === "Local" });
    out.c = c;
    return out;
};
const tagged = (l, role) => {
    l.role = role;
    return l;
};
const stackMax = (o, c) => ({
    minW: 0,
    maxW: o.width ?? c.maxW,
    minH: 0,
    maxH: o.height ?? c.maxH
});
const stack = (node, c, who, ctx) => {
    const within = stackMax(node.options, c);
    let kids = Array.map(node.children, (k) => lay(k, within, ctx));
    if (node.options.align === "stretch") {
        const across = node._tag === "Row";
        const most = Array.reduce(kids, 0, (m, k) => Number.max(m, across ? k.height : k.width));
        const [w, h] = fit(c, across ? 0 : node.options.width ?? most, across ? node.options.height ?? most : 0);
        kids = Array.map(node.children, (k) => lay(k, across ? { ...within, minH: h, maxH: h } : { ...within, minW: w, maxW: w }, ctx));
    }
    const out = container(node, who, kids, c);
    claimStack(out, node);
    return out;
};
const grid = (node, c, who, ctx) => {
    const kids = Array.map(node.children, (k) => lay(k, loosen(c), ctx));
    const out = container(node, who, kids, c);
    claimGrid(out, node);
    return out;
};
const zStack = (node, c, who, ctx) => {
    const out = container(node, who, Array.map(node.children, (k) => lay(k, loosen(c), ctx)), c);
    claimZ(out, node);
    return out;
};
const canvas = (node, c, who, ctx) => container(node, who, Array.map(node.children, (k) => lay(k, loosen(stackMax(node.options, c)), ctx)), c);
const pad = (node, c, who, ctx) => {
    const child = lay(node.child, deflate(c, sides(node.padding)), ctx);
    const out = container(node, who, [child], c);
    claim(child, ownerLabel("pad", out), "left");
    claim(child, ownerLabel("pad", out), "top");
    return out;
};
const backdrop = (node, c, who, ctx) => {
    const host = lay(node.child, c, ctx);
    const [w, h] = fit(c, host.width, host.height);
    const within = behind(c, w, h);
    const back = tagged(lay(node.backdrop, within, ctx), "backdrop");
    back.c = within;
    const out = container(node, who, [back, host], c);
    out.shape = { _tag: "Like", index: 0 };
    const owner = ownerLabel("backdrop", out);
    for (const k of [host, back]) {
        claim(k, owner, "left");
        claim(k, owner, "top");
    }
    return out;
};
const overlay = (node, c, who, ctx) => {
    const host = lay(node.child, c, ctx);
    const tops = Array.map(node.overlays, (k) => tagged(lay(k, loosen(c), ctx), "overlay"));
    return container(node, who, [host, ...tops], c);
};
const scoped = (node, c, who, ctx) => {
    const inner = node._tag === "Qualify" ? { ...ctx, prefix: qualified(ctx.prefix, node.prefix) } : ctx;
    return container(node, who, [lay(node.child, c, inner)], c);
};
const besideOf = (node, c, who, ctx) => {
    const out = container(node, who, [lay(node.self, loosen(c), ctx), lay(node.that, loosen(c), ctx)], c);
    for (const k of out.children) {
        claim(k, ownerLabel("beside", out), "centerX");
        claim(k, ownerLabel("beside", out), "centerY");
    }
    return out;
};
const connector = (node, who, ctx) => {
    const label = node.label === undefined ? [] : [tagged(lay(node.label, loosenAll, ctx), "label")];
    return laid(node, { ...who, width: 0, height: 0, children: label, link: node });
};
const callout = (node, who, ctx) => {
    const content = tagged(lay(node.content, loosenAll, ctx), "content");
    return laid(node, { ...who, width: 0, height: 0, children: [content], link: node });
};
const loosenAll = { minW: 0, maxW: Infinity, minH: 0, maxH: Infinity };
const knownSolve = (ctx, node, measured, c) => Option.getOrUndefined(Array.findFirst(ctx.solves.known, (s) => s.node === node && Equal.equals(s.c, c) &&
    Array.every(Array.fromIterable(measured), ([id, size]) => Equal.equals(s.measured.get(id), size))))?.result;
/** Whether a solve's answer is a layout result. */
export const isResult = (u) => typeof u === "object" && u !== null && "size" in u && "positions" in u && u.positions instanceof Map;
/** A custom layout: its children measured, placed where its solve says, its routes and extra marks under them. */
const custom = (node, c, who, ctx) => {
    const kids = Array.map(node.children, (k) => lay(nodeOf(k.visual), loosen(c), ctx));
    const measured = new Map(Array.map(node.children, (k, i) => [k.id, { width: kids[i]?.width ?? 0, height: kids[i]?.height ?? 0 }]));
    const own = node._mode === "sync" ? node.solve(measured, c) : knownSolve(ctx, node, measured, c);
    if (own === undefined)
        ctx.solves.pending.push({ node, measured, c });
    const result = own === undefined ?
        { size: { width: 0, height: 0 }, positions: new Map() } :
        isResult(own)
            ? own
            : fail("SolverFailed", node.key, [], [`customLayout(${node.key})`], "solve gave no LayoutResult");
    const owner = `customLayout(${node.key})`;
    Array.forEach(node.children, (k, i) => {
        const child = kids[i];
        if (child === undefined)
            return;
        const at = result.positions.get(k.id);
        if (at === undefined && own !== undefined) {
            fail("Unresolved", k.id, ["left", "top"], [owner], `the solve placed no child "${k.id}"`);
        }
        child.x = at?.x ?? 0;
        child.y = at?.y ?? 0;
        claim(child, owner, "left");
        claim(child, owner, "top");
    });
    const paint = { stroke: "edge", strokeWidth: ctx.env.look.metrics.stroke.edge, head: "arrow" };
    const routes = Array.map(Array.fromIterable(result.routes ?? new Map()), ([id, points]) => ({ _tag: "Path", id, role: "edge", outline: polyline(points), paint }));
    const under = laid(node, {
        names: [],
        ownId: undefined,
        prefix: ctx.prefix,
        width: 0,
        height: 0,
        leaf: { _tag: "Marks", marks: [...(result.extraMarks ?? []), ...routes], groups: [], scope: true }
    });
    under.role = "backdrop";
    const out = container(node, who, [under, ...kids], c);
    const [w, h] = fit(c, result.size.width, result.size.height);
    out.width = w;
    out.height = h;
    return out;
};
const relations = (node, c, who, ctx) => {
    const out = container(node, who, [lay(node.child, c, ctx)], c);
    settle(out, node.relations, ctx.env, (n, k) => relay(n, k, ctx));
    return out;
};
const layLeaf = (node, c, who, ctx) => {
    const look = ctx.env.look;
    switch (node._tag) {
        case "Rect":
            return Leaf.rect(node, c, who, look);
        case "Circle":
        case "Ellipse":
            return Leaf.ellipse(node, c, who, look);
        case "Line":
        case "Path":
        case "Polygon":
            return Leaf.path(node, c, who, look);
        case "Text":
            return Leaf.text(node, c, who, ctx.env);
        case "Image":
            return Leaf.image(node, c, who);
        case "Icon":
            return Leaf.icon(node, c, who);
        case "FromScene":
            return Leaf.scene(node, c, who);
        case "Marks":
            return Leaf.marks(node, c, who);
        default:
            return undefined;
    }
};
const layContainer = (node, c, who, ctx) => {
    switch (node._tag) {
        case "Row":
        case "Column":
            return stack(node, c, who, ctx);
        case "Grid":
            return grid(node, c, who, ctx);
        case "ZStack":
            return zStack(node, c, who, ctx);
        case "Canvas":
            return canvas(node, c, who, ctx);
        case "Custom":
            return custom(node, c, who, ctx);
        case "Connect":
            return connector(node, who, ctx);
        case "Callout":
            return callout(node, who, ctx);
        case "Pad":
            return pad(node, c, who, ctx);
        case "Backdrop":
            return backdrop(node, c, who, ctx);
        case "Overlay":
            return overlay(node, c, who, ctx);
        case "Relations":
            return relations(node, c, who, ctx);
        case "Qualify":
        case "Local":
            return scoped(node, c, who, ctx);
        case "Beside":
            return besideOf(node, c, who, ctx);
        default:
            return Leaf.empty(node, c, who);
    }
};
const layNode = (node, c, who, ctx) => layLeaf(node, c, who, ctx) ?? layContainer(node, c, who, ctx);
const relay = (node, c, ctx) => lay(node, c, ctx);
/** A node laid out within constraints: from the cache when it is kept there, else measured and placed. */
export const lay = (node, c, ctx) => {
    const kept = Cache.get(ctx.cache, node, c, ctx.prefix);
    if (kept !== undefined)
        return kept;
    const out = layNode(node, c, whoOf(node, ctx), ctx);
    out.c = c;
    arrange(out, (n, k) => relay(n, k, ctx));
    if (isPoint(node.at)) {
        out.x = node.at.x;
        out.y = node.at.y;
        claim(out, "place", "left");
        claim(out, "place", "top");
    }
    if (ctx.solves.pending.length === 0)
        Cache.put(ctx.cache, node, c, ctx.prefix, out);
    return out;
};
