import type * as Look from "./lookTypes.js";
/** Two overrides as one: objects one level deep (skipping explicit `undefined`), rules concatenated. Associative. */
export declare const combine: (a: Look.Override, b: Look.Override) => Look.Override;
/** Overrides merged left to right: objects one level deep, skipping explicit `undefined`, rules concatenated. */
export declare const merge: (look: Look.Look, ...overrides: ReadonlyArray<Look.Override | undefined>) => Look.Look;
/**
 * The look one type draws in: the base, then that type's refinements, holding no type's refinements itself, so its
 * rules are all the type sees.
 */
export declare const forType: (look: Look.Look, type: string) => Look.Look;
/**
 * What work a look change needs: `layout`, `redraw`, `paint` (`Scene.repaint`: the defs, which no drawing reads), or
 * `none`.
 */
export declare const affects: (before: Look.Look, after: Look.Look) => "layout" | "redraw" | "paint" | "none";
/**
 * Rules least specific first, ties in order: the order a style takes them in. None or one is already in order (a
 * preset has none), so every draw that sets no rule skips the sort, twice.
 */
export declare const ordered: (rules: ReadonlyArray<Look.Rule>) => ReadonlyArray<Look.Rule>;
/** The style a part's marks of one role get: every rule that picks them, least specific first, ties in order. */
export declare const styler: (look: Look.Look, type: string) => (collection: string, key: string, element: unknown, role: string) => Look.Style;
