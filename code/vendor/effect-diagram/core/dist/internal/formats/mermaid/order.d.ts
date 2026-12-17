/**
 * Shared order-family Mermaid helpers extracted from `kit/Order.ts` (no `Track`/`Look`/`Scene` imports).
 */
import * as Grammar from "@effect-diagram/grammar/Grammar";
import type * as Layout from "@effect-diagram/layout/Layout";
import { type Titled } from "./meta.js";
/** A section: its id and the name it shows. */
export type Named = {
    readonly id: string;
    readonly name: string;
};
/**
 * An order type's front matter: title and description, `config`, and the layout settings, less a direction the header
 * line can say (`header` lists those).
 */
export declare const orderFront: (m: Titled & {
    readonly layout?: Layout.Settings | undefined;
}, header: ReadonlyArray<string>, config?: Readonly<Record<string, unknown>>) => Record<string, unknown>;
/**
 * A `section …` line: a new section, its id slugged from its name (`-2`, `-3`… when taken), and the one the items after
 * it are in (`inSection`).
 */
export declare const section: <S extends {
    readonly sections?: ReadonlyArray<Named> | undefined;
}>() => Grammar.Pattern<S>;
/** The section the line being read is in, as an item's `section` field; none before the first `section` line. */
export declare const inSection: <S, B>(cx: Grammar.Context<S, B>) => {
    readonly section?: string;
};
/**
 * Writes items under `section` lines, each section's line before its first item and empty sections at the end. An item
 * outside sections after one inside is reported `lossy`: it reads back in that section.
 */
export declare const writeSectioned: <I extends {
    readonly section?: string | undefined;
    readonly name: string;
}>(items: ReadonlyArray<I>, sections: ReadonlyArray<Named>, w: Grammar.Writer, writeItem: (item: I) => string, report: Grammar.Report) => void;
