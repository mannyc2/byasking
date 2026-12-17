import { LayoutError } from "../../Solver.js";
import { type Laid, type Slot } from "./laid.js";
import type * as N from "./node.js";
import type { BoxAnchor, BoxConstraints } from "./visualTypes.js";
/** Fails Stage 1: thrown inside it, caught where it is run and given back as the Effect's or Result's failure. */
export declare const fail: (reason: LayoutError["reason"], node: string, dimensions: ReadonlyArray<string>, owners: ReadonlyArray<string>, detail?: string) => never;
/** The slot a dimension writes: left, centerX and right are all the node's x place. */
export declare const slotOf: (dimension: string) => Slot;
/** What to call a node in a diagnostic: its id, else its first name, else its path. */
export declare const nameOf: (l: Laid) => string;
/** An owner claims one dimension of a node; a second owner of the same slot fails with `Overconstrained`. */
export declare const claim: (l: Laid, owner: string, dimension: string) => void;
/** A container's label in diagnostics: its kind, and its id or first name when it has one. */
export declare const ownerLabel: (tag: string, l: Laid) => string;
/** The children a container lays out (its main content), in order. */
export declare const mains: (l: Laid) => ReadonlyArray<Laid>;
/** A row's or a column's claims on its children. */
export declare const claimStack: (l: Laid, node: N.StackNode) => void;
/** A grid's claims on its cells. */
export declare const claimGrid: (l: Laid, node: N.GridNode) => void;
/** Shares of a box a named spot is at. */
export declare const SPOT: Readonly<Record<BoxAnchor, readonly [number, number]>>;
/** A z-stack's claims on its children. */
export declare const claimZ: (l: Laid, node: N.ZStackNode) => void;
/** The unit vector of a direction (right when it has no length). */
export declare const unit: (d: {
    readonly x: number;
    readonly y: number;
}) => readonly [number, number];
/** A box's envelope about its centre along a unit direction: how far it reaches that way. */
export declare const reach: (w: number, h: number, ux: number, uy: number) => number;
/** A container placed again from its children's sizes. */
export declare const arrange: (l: Laid, relay: (node: N.Node, c: BoxConstraints) => Laid) => void;
