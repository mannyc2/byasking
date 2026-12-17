/**
 * Poses: partial states, each field an `Option`, laid over the rest by one `Reducer` made from Effect's own. A set
 * field wins; a field annotated additive adds. The empty pose is the reducer's identity, and `Struct.makeReducer`
 * keeps associativity, so poses compose the same however they are grouped. The public `Pose` re-exports these.
 */
import * as Combiner from "effect/Combiner";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as SchemaAST from "effect/SchemaAST";
import * as Struct from "effect/Struct";
/** The annotation that makes a number of a pose add to the rest's (a lean) instead of replacing it. */
export const ADDITIVE = "effect-diagram/Pose/additive";
const some = /*#__PURE__*/ Struct.lambda((a) => Option.some(a));
const none = /*#__PURE__*/ Struct.lambda(() => Option.none());
/** A number adds to a number; anything else, the later one wins. */
const adds = /*#__PURE__*/ Combiner.make((a, b) => typeof a === "number" && typeof b === "number" ? Number.ReducerSum.combine(a, b) : b);
const reducerOf = /*#__PURE__*/ Struct.lambda((field) => SchemaAST.resolveAt(ADDITIVE)(field.ast) === true
    ? Option.makeReducer(adds)
    : Option.makeReducer(Combiner.last()));
/** Every field of a state, set: what the rest is as a pose. */
export const of = (state) => Struct.map(state, some);
/** The pose that sets nothing: the reducer's identity. */
export const empty = (rest) => Struct.map(rest, none);
/** A pose setting the fields given, over a state's fields. */
export const make = (rest, fields) => ({
    ...Struct.map(rest, none),
    ...Struct.map(fields, some)
});
/** The reducer a struct's Schema gives its poses: the last set field wins, a field annotated additive adds. */
export const reducer = (schema) => Struct.makeReducer(Struct.map(schema.fields, reducerOf));
/** The rest with the poses laid over it in order: each set field of a later pose wins, an additive one adds. */
export const resolve = (reducer, rest, poses) => {
    const laid = reducer.combineAll([of(rest), ...poses]);
    return { ...rest, ...Struct.map(laid, Struct.lambda((o) => Option.getOrUndefined(o))) };
};
