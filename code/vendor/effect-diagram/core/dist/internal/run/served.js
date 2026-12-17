/** `Diagram.Types` and `Diagram.register`: the types a host serves. */
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
/**
 * Whether a served entry is a Mermaid codec, which carries its type and reads its text, rather than the type alone:
 * `Array.filter(yield* Types, isCodec)` is what `Mermaid.read` takes.
 *
 * @stability unstable
 */
export const isCodec = (t) => "diagram" in t;
/**
 * The type a served entry is: the entry itself, or the type its Mermaid codec carries.
 *
 * @stability unstable
 */
export const typeOf = (t) => (isCodec(t) ? t.diagram : t);
/**
 * The types a host serves (agents, the CLI, Mermaid detection): each a type, or its Mermaid codec, which carries the
 * type and reads its text. Nothing registers on import.
 */
export class Types extends /*#__PURE__*/ Context.Reference("effect-diagram/Diagram/Types", { defaultValue: () => [] }) {
}
/**
 * Serves `types` to everything inside, merged over the outer `Types`: an outer type of the same name gives way to the
 * one given here. Serving never chooses.
 */
export const register = (types) => Layer.effect(Types, Effect.map(Types, (outer) => {
    const names = new Set(Array.map(types, (t) => typeOf(t).name));
    return [...Array.filter(outer, (t) => !names.has(typeOf(t).name)), ...types];
}));
/** `register` by its first name. */
export const types = register;
