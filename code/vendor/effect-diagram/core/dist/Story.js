import { dual } from "effect/Function";
import * as Stories from "./internal/run/story.js";
import * as Specs from "./internal/run/storySpec.js";
export { EntrySpec, SpecSchema } from "./internal/run/storySpec.js";
export { TypeId } from "./internal/run/storyTypes.js";
/** A story's rest between entries unless it is given one: 600 ms. */
export const HOLD = Stories.HOLD;
/** Whether a value is a story: it carries the story brand (`TypeId`). Total: any value may be asked. */
export const isStory = Stories.isStory;
const first = (args) => Stories.isStory(args[0]);
/** A story of `diagram` starting from `base`, the entry every scenario inherits from (its id `base` unless given). */
export const make = Stories.make;
/** A fresh board of the story's type, inheriting nothing (D2's layer). */
export const layer = /*#__PURE__*/ dual(first, Stories.layer);
/**
 * A variant of the base, inheriting from it only (D2's scenario): `override` is a patch or a function of the base's
 * model. A patch that does not apply leaves the base's model, and the entry says why (`Entry.problems`).
 */
export const scenario = /*#__PURE__*/ dual(first, Stories.scenario);
/**
 * The next beat, inheriting from the step before it, the first from the base (D2's step): `change` is a patch or a
 * function of that step's model. A patch that does not apply leaves that model, and the entry says why.
 */
export const step = /*#__PURE__*/ dual(first, Stories.step);
/**
 * The next beat as a change of one part (`optic`, as `diagram.at` gives one) of the model the step before it holds;
 * a part the optic does not find leaves the model as it was.
 */
export const stepAt = /*#__PURE__*/ dual(first, Stories.stepAt);
/** An entry by its id. */
export const entry = /*#__PURE__*/ dual(2, Stories.entry);
/**
 * Every entry drawn in order, in the look around the draw under each entry's own override: a scenario's and a step's
 * drawing start from the drawing of the entry it inherits from.
 */
export const drawAll = /*#__PURE__*/ dual(first, Stories.drawAll);
/**
 * Every entry drawn and played in order on one `Motion.Timeline` (a label at each entry's id, its scene moving in by
 * its transition, then its rest), with what adding, drawing and the timeline's audit found.
 */
export const compile = /*#__PURE__*/ dual(first, Stories.compile);
/** The story as data (`SpecSchema`): the base's model, a layer's model, a scenario's and a step's patch. */
export const toSpec = Specs.toSpec;
/**
 * A story from its data: the base's and every layer's model checked through the diagram (the first that fails fails
 * it), each scenario's and step's patch applied as `scenario` and `step` apply one.
 */
export const fromSpec = /*#__PURE__*/ dual(2, Specs.fromSpec);
