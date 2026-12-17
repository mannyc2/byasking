import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import type * as Mermaid from "../../Mermaid.js";
import type { Any } from "./diagramTypes.js";
/** The Mermaid codec of a type of any model: it carries its type (`diagram`) and reads the type's Mermaid text. */
export type AnyCodec = Mermaid.Codec<any>;
/** One of the types a host serves (`Types`): a type, or its Mermaid codec. */
export type Served = Any | AnyCodec;
/**
 * Whether a served entry is a Mermaid codec, which carries its type and reads its text, rather than the type alone:
 * `Array.filter(yield* Types, isCodec)` is what `Mermaid.read` takes.
 *
 * @stability unstable
 */
export declare const isCodec: (t: Served) => t is AnyCodec;
/**
 * The type a served entry is: the entry itself, or the type its Mermaid codec carries.
 *
 * @stability unstable
 */
export declare const typeOf: (t: Served) => Any;
declare const Types_base: Context.Reference<readonly Served[]>;
/**
 * The types a host serves (agents, the CLI, Mermaid detection): each a type, or its Mermaid codec, which carries the
 * type and reads its text. Nothing registers on import.
 */
export declare class Types extends /*#__PURE__*/ Types_base {
}
/**
 * Serves `types` to everything inside, merged over the outer `Types`: an outer type of the same name gives way to the
 * one given here. Serving never chooses.
 */
export declare const register: (types: ReadonlyArray<Served>) => Layer.Layer<never>;
/** `register` by its first name. */
export declare const types: (types: ReadonlyArray<Served>) => Layer.Layer<never>;
export {};
