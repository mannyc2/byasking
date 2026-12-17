import * as Array from "effect/Array";
import * as Number from "effect/Number";
/** A laid node with nothing in it yet. */
export const laid = (node, fields) => ({
    node,
    role: "main",
    names: fields.names,
    ownId: fields.ownId,
    prefix: fields.prefix,
    x: 0,
    y: 0,
    width: fields.width,
    height: fields.height,
    children: fields.children ?? [],
    leaf: fields.leaf ?? { _tag: "None" },
    shape: fields.shape ?? { _tag: "Box" },
    c: { minW: 0, maxW: Infinity, minH: 0, maxH: Infinity },
    owner: {},
    sealed: fields.sealed ?? false,
    link: fields.link,
    targets: undefined,
    route: undefined,
    key: "",
    id: "",
    parent: undefined,
    drawnAs: undefined
});
/** A deep copy: what the Stage-1 cache keeps and hands out, so later moves never reach a kept subtree. */
export const clone = (l) => ({
    ...l,
    owner: { ...l.owner },
    children: Array.map(l.children, clone),
    parent: undefined
});
/** The same largest sizes, no smallest. */
export const loosen = (c) => ({ minW: 0, maxW: c.maxW, minH: 0, maxH: c.maxH });
/** Exactly this size. */
export const tight = (width, height) => ({
    minW: width,
    maxW: width,
    minH: height,
    maxH: height
});
/** A size kept within the constraints. */
export const fit = (c, width, height) => [
    Number.clamp(width, { minimum: c.minW, maximum: Number.max(c.minW, c.maxW) }),
    Number.clamp(height, { minimum: c.minH, maximum: Number.max(c.minH, c.maxH) })
];
/**
 * What a backdrop is laid out in behind a host `width` × `height`: at least the host's size, and as much more as the
 * backdrop asks for (a rectangle's own width or least height), within what its pair was given.
 */
export const behind = (c, width, height) => ({
    minW: width,
    maxW: Number.max(width, c.maxW),
    minH: height,
    maxH: Number.max(height, c.maxH)
});
/** Whether two sets of constraints are the same. */
export const sameConstraints = (a, b) => a.minW === b.minW && a.maxW === b.maxW && a.minH === b.minH && a.maxH === b.maxH;
/** Padding as four sides. */
export const sides = (p) => {
    if (typeof p === "number")
        return { top: p, right: p, bottom: p, left: p };
    const side = (key) => {
        const v = Reflect.get(p, key);
        return typeof v === "number" ? v : 0;
    };
    if ("x" in p || "y" in p)
        return { top: side("y"), right: side("x"), bottom: side("y"), left: side("x") };
    return { top: side("top"), right: side("right"), bottom: side("bottom"), left: side("left") };
};
/** Constraints with room taken off for padding. */
export const deflate = (c, s) => ({
    minW: Number.max(0, c.minW - s.left - s.right),
    maxW: Number.max(0, c.maxW - s.left - s.right),
    minH: Number.max(0, c.minH - s.top - s.bottom),
    maxH: Number.max(0, c.maxH - s.top - s.bottom)
});
/** A node's box in the frame of its ancestor `frame` (the node's own when it is `frame`'s child, and so on up). */
export const boxIn = (l, frame) => {
    if (l === frame)
        return { x: 0, y: 0, width: l.width, height: l.height };
    let x = l.x;
    let y = l.y;
    for (let p = l.parent; p !== undefined && p !== frame; p = p.parent) {
        x += p.x;
        y += p.y;
    }
    return { x, y, width: l.width, height: l.height };
};
/** Every node of a subtree, the root first. */
export const walk = (l, visit) => {
    visit(l);
    for (const c of l.children)
        walk(c, visit);
};
/** Links each child to its parent, all the way down. */
export const link = (l) => {
    for (const c of l.children) {
        c.parent = l;
        link(c);
    }
};
/** Whether `a` is `b` or one of its ancestors. */
export const holds = (a, b) => {
    for (let p = b; p !== undefined; p = p.parent)
        if (p === a)
            return true;
    return false;
};
/** A name under a qualify prefix. */
export const qualified = (prefix, name) => prefix === "" ? name : `${prefix}.${name}`;
/**
 * The box everything below a node takes in its frame, at any depth: every node's box but a link's and what it holds
 * (drawn in Stage 2). Infinite (from `Infinity` to `-Infinity`) when there is nothing.
 */
export const reach = (l) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const visit = (n, dx, dy) => {
        for (const c of n.children) {
            if (c.link !== undefined)
                continue;
            const x = dx + c.x;
            const y = dy + c.y;
            x0 = Number.min(x0, x);
            y0 = Number.min(y0, y);
            x1 = Number.max(x1, x + c.width);
            y1 = Number.max(y1, y + c.height);
            visit(c, x, y);
        }
    };
    visit(l, 0, 0);
    return { x0, y0, x1, y1 };
};
/** The bounds of the children that take room (not links), from the node's origin: what a free container's size is. */
export const extent = (l) => {
    let w = 0;
    let h = 0;
    for (const c of l.children) {
        if (c.link !== undefined || c.role === "label" || c.role === "content")
            continue;
        w = Number.max(w, c.x + c.width);
        h = Number.max(h, c.y + c.height);
    }
    return [w, h];
};
