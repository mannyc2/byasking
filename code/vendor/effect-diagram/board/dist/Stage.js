import * as Predicate from "effect/Predicate";
import * as Internal from "./internal/stage/stage.js";
import { TypeId } from "./internal/stage/stageTypes.js";
export { TypeId } from "./internal/stage/stageTypes.js";
/** Whether a value is a stage: it carries the stage's brand. Total: any value may be asked. */
export const isStage = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/**
 * A stage for `options.state`, drawn from `options.scene` (`Scene.empty(0, 0)` unless given), living as long as the
 * scope. Its error is the target's, from the first render; its `R` the target's and a scope, tracked exactly. The drag
 * solver (`Drag.VarySolver`), the motion preferences and the page's `A11y.Announcer` are read optionally, from where
 * the stage is made.
 */
export const make = Internal.make;
