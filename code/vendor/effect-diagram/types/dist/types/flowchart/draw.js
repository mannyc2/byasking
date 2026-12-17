import { pictured } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Layout from "@effect-diagram/layout/Layout";
import { describe, drawingOf, DRAWS, known, needsOf } from "./drawing.js";
const scene = /*#__PURE__*/ drawingOf("flowchart", known);
/** The drawing, given as a visual (contract C1, D1's pilot): its parts bound to their keys (`pictured`). */
export const drawing = (model, context) => pictured(scene(model, context), context, DRAWS);
/** Each form but the last says what it needs from its measured parts before layout, so one that cannot fit is not laid out. */
const needs = /*#__PURE__*/ needsOf("flowchart", Kit.needs);
export const forms = [
    { name: "wide", settings: () => ({ direction: "LR", edgeLabels: "inline" }), needs },
    { name: "tall", settings: () => ({ direction: "TB", edgeLabels: "inline" }), needs },
    { name: "narrow", settings: () => ({ direction: "TB", edgeLabels: "notes" }), needs },
    { name: "rail", settings: () => ({ engine: "rail", edgeLabels: "inline" }) }
];
/** Layered first (the default), then stress, grid, tree, manual and rail. */
export const engines = [
    Layout.layered,
    Layout.stress,
    Layout.grid,
    Layout.tree,
    Layout.manual,
    Layout.rail
];
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export const drawable = {
    name: "flowchart",
    describe,
    drawing,
    forms,
    engines,
    draws: DRAWS
};
