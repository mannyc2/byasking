/**
 * Poses: partial states, each field an `Option`, laid over the rest by one `Reducer` derived from the state's
 * Schema. A set field wins; a field annotated additive (`Pose.additive`) adds, so a lean leans from where the rest
 * leans. The empty pose is the identity, and poses compose the same however they are grouped.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Poses from "./internal/motion/pose.js";
export type { Pose } from "./internal/motion/pose.js";
/**
 * The annotation for a number a pose adds to the rest's instead of replacing.
 * @stability unstable
 */
export declare const additive: {
    readonly "effect-diagram/Pose/additive": true;
};
/**
 * The pose that sets nothing, shaped like `rest`: the identity.
 * @stability unstable
 */
export declare const empty: <S extends object>(rest: S) => Poses.Pose<S>;
/**
 * A pose setting the fields given, shaped like `rest`, every other field unset.
 * @stability unstable
 */
export declare const make: <S extends object>(rest: S, fields: Partial<S>) => Poses.Pose<S>;
/**
 * Every field of a state, set.
 * @stability unstable
 */
export declare const of: <S extends object>(state: S) => Poses.Pose<S>;
/**
 * The reducer a state's `Schema.Struct` gives its poses: a set field wins, an additive one adds.
 * @stability unstable
 */
export declare const reducer: <Fields extends import("effect/Schema").Struct.Fields>(schema: import("effect/Schema").Struct<Fields>) => import("effect/Reducer").Reducer<{ readonly [K in keyof Fields]: import("effect/Option").Option<Fields[K]["Type"]>; }>;
/**
 * The rest with the poses laid over it in order.
 * @stability unstable
 */
export declare const resolve: <S extends object>(reducer: import("effect/Reducer").Reducer<Poses.Pose<S>>, rest: S, poses: Iterable<Poses.Pose<S>>) => S;
