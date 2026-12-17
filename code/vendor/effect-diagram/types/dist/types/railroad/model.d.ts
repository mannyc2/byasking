/**
 * Railroad, part 1 of 4: the model Schema. A grammar as its rules, each a name and a definition: one tree of
 * terminals, nonterminals and specials joined in sequences and choices, made optional or repeated, whatever notation
 * it was written in (`notation`, the one it is written back in: Mermaid's own constructor calls, EBNF, ABNF or PEG).
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/railroad/ir.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const MAX_DEPTH = 64;
export type Node = {
    readonly type: "terminal";
    readonly value: string;
} | {
    readonly type: "nonterminal";
    readonly name: string;
} | {
    readonly type: "special";
    readonly text: string;
} | {
    readonly type: "sequence";
    readonly elements: ReadonlyArray<Node>;
} | {
    readonly type: "choice";
    readonly alternatives: ReadonlyArray<Node>;
} | {
    readonly type: "optional";
    readonly element: Node;
} | {
    readonly type: "repetition";
    readonly element: Node;
    readonly min: number;
    readonly max?: number;
};
export declare const Node: Schema.Codec<Node>;
export declare const Notation: Schema.Literals<readonly ["railroad", "ebnf", "abnf", "peg"]>;
export declare const Rule: Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
    definition: Schema.Codec<Node, Node, never, never>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    notation: Schema.optionalKey<Schema.Literals<readonly ["railroad", "ebnf", "abnf", "peg"]>>;
    rules: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        name: Schema.String;
        definition: Schema.Codec<Node, Node, never, never>;
    }>>;
}>;
export interface Railroad extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Railroad, unknown>;
export {};
