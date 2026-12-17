import * as Option from "effect/Option";
import type * as Reducer from "effect/Reducer";
import type * as Schema from "effect/Schema";
/** The annotation that makes a number of a pose add to the rest's (a lean) instead of replacing it. */
export declare const ADDITIVE = "effect-diagram/Pose/additive";
/** A partial state: each field set or not. */
export type Pose<S> = {
    readonly [K in keyof S]: Option.Option<S[K]>;
};
/** Every field of a state, set: what the rest is as a pose. */
export declare const of: <S extends object>(state: S) => Pose<S>;
/** The pose that sets nothing: the reducer's identity. */
export declare const empty: <S extends object>(rest: S) => Pose<S>;
/** A pose setting the fields given, over a state's fields. */
export declare const make: <S extends object>(rest: S, fields: Partial<S>) => Pose<S>;
/** The reducer a struct's Schema gives its poses: the last set field wins, a field annotated additive adds. */
export declare const reducer: <Fields extends Schema.Struct.Fields>(schema: Schema.Struct<Fields>) => Reducer.Reducer<{ readonly [K in keyof Fields]: Option.Option<Fields[K]["Type"]>; }>;
/** The rest with the poses laid over it in order: each set field of a later pose wins, an additive one adds. */
export declare const resolve: <S extends object>(reducer: Reducer.Reducer<Pose<S>>, rest: S, poses: Iterable<Pose<S>>) => S;
