import type * as Text from "./textTypes.js";
/** The bundled default face (the Geist subset), at 400, 500 and 600. Unknown: 1 em for wide/emoji, Arabic ~0.4 em, marks 0, else "n". */
export declare const builtin: Text.Table;
/** Balanced lines at `maxWidth`: as few as greedy gives, then the narrowest width that keeps that count. */
export declare const wrap: (run: Text.Run, width: (text: string) => number) => ReadonlyArray<string>;
/** A `Measure` over tables by family; unknown families measure with the default face's widths. */
export declare const fromTables: (tables: ReadonlyMap<string, Text.Table>) => Text.Measure;
export declare const measure: Text.Measure;
/** A `Measure` by a browser canvas, for fonts the page loaded without a file; the default face's widths without one. */
export declare const canvas: () => Text.Measure;
