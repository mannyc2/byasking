/** One subpath: its flat cubic points (a start, then six a segment), and whether it closes. */
export interface SubPath {
    readonly points: ReadonlyArray<number>;
    readonly closed: boolean;
}
/**
 * SVG path data as subpaths of flat cubics (see the module's note), kept for the next read of the same data: the
 * subpaths returned are shared, so read them, never change them.
 */
export declare const parsePath: (d: string) => ReadonlyArray<SubPath>;
