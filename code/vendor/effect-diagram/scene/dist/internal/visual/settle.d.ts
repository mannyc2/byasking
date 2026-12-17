import { type Env, type Laid } from "./laid.js";
import * as N from "./node.js";
import type { BoxConstraints, Relation } from "./visualTypes.js";
type Relay = (node: N.Node, c: BoxConstraints) => Laid;
/**
 * Settles a scope's relations: resolves their refs, registers their claims, orders them, and runs them in rounds,
 * the scope's containers placed again after each, until nothing moves; then draws the surrounds' frames.
 */
export declare const settle: (scope: Laid, relations: ReadonlyArray<Relation>, env: Env, relay: Relay) => void;
export {};
