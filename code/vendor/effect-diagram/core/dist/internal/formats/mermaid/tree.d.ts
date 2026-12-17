/**
 * Shared indent-stack Mermaid helpers for tree grammars (`treemap`, `treeview`, `ishikawa`, `mindmap`).
 */
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Grammar from "@effect-diagram/grammar/Grammar";
/** A tree grammar's state while it reads an indented outline: its items so far and the ones still open. */
export interface TreeState<T> {
    /** The title read so far. */
    title?: string | undefined;
    /** The description read so far. */
    description?: string | undefined;
    /** The first item's indent: levels count from it. */
    base?: number | undefined;
    /** Whether the header line was read (`onceHeader`). */
    headed?: boolean | undefined;
    /** The items read, in order. */
    readonly items: Array<T>;
    /** Each item's span, by its index. */
    readonly spans: Array<Problem.Span>;
    /** The items still open, outermost first, with their levels: a deeper line's parent is the last. */
    readonly open: Array<{
        readonly id: string;
        readonly level: number;
    }>;
    /** The ids taken. */
    readonly ids: Set<string>;
}
/** A tree state with nothing read. */
export declare const initTree: <T>() => TreeState<T>;
/**
 * An item at `level`: closes the open items at that level or deeper, takes a unique id from `raw` (`uniqueId`), and
 * returns it with its parent's, the last item still open. `open` leaves it open for deeper lines.
 */
export declare const pushTree: <T>(s: TreeState<T>, level: number, raw: string, open?: boolean) => readonly [string, string | undefined];
/** A header that may come once: a second fails the line as `<words[0]> is the header, not <what>`. */
export declare const onceHeader: <S extends {
    headed?: boolean | undefined;
}>(words: ReadonlyArray<string>, what: string) => Grammar.Pattern<S>;
/** Reports `lossy` when the id `orig` reads back as another (`readBack`), at its pointer in `coll`. */
export declare const checkId: (readBack: string, orig: string, coll: string, report: Grammar.Report) => void;
/**
 * Walks a parent-map tree from its roots, depth first (`kidsOf`): `each` gets an item, a call that walks its children,
 * whether it has any, and a unique-id maker for what it writes.
 */
export declare const writeTree: <T extends {
    readonly id: string;
    readonly parent?: string | undefined;
}>(items: ReadonlyArray<T>, each: (item: T, walkKids: () => void, hasKids: boolean, next: (raw: string) => string) => void) => void;
