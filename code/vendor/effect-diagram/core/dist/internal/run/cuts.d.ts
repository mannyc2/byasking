/**
 * The widths where a drawing's form changes, by bisection: `Fit.boundaries`', and `Diagram.responsive`'s, which keeps
 * the scene it fitted at each width so a range's drawing is the one that found it.
 */
/**
 * The widths in `[min, max]` where `formAt` changes, each with the form from there: the first at `min`, then each
 * change, to within `step` px (8 by default), asking `formAt` once a width. A form that comes and goes inside one step
 * is not seen. Returns `[]` for non-finite bounds or `min > max`.
 */
export declare const cuts: (formAt: (width: number) => string, range: {
    readonly min: number;
    readonly max: number;
    readonly step?: number | undefined;
}) => Array<{
    readonly from: number;
    readonly form: string;
}>;
