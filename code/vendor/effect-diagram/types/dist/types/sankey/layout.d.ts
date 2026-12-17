export interface Options {
    readonly width: number;
    readonly height: number;
    readonly nodeWidth: number;
    readonly nodePadding: number;
    /** A label's height: a thin node keeps this much room where every column can afford it. */
    readonly labelHeight: number;
    readonly alignment: "justify" | "left" | "right" | "center";
}
export interface Placed {
    readonly nodes: ReadonlyArray<{
        layer: number;
        value: number;
        x: number;
        y: number;
        height: number;
    }>;
    /** Each band's thickness and the middles of its ends; a band into a loop has no thickness. */
    readonly links: ReadonlyArray<{
        thickness: number;
        sourceY: number;
        targetY: number;
    }>;
    readonly layers: number;
}
export declare const layout: (n: number, input: ReadonlyArray<{
    readonly source: number;
    readonly target: number;
    readonly value: number;
}>, o: Options) => Placed;
