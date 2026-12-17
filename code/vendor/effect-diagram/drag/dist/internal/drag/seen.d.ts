import * as Scene from "@effect-diagram/scene/Scene";
/**
 * How far one sees `b` move from `a`, in screen px at `zoom`, as spec 04's law 2 counts a mark's move: the most any
 * mark's box (as drawn, through every map) moves, or its opacity changes, or where `paint` says so its fill's or its
 * stroke's colour (`paintMove` of a step, `stepped`: OKLab with `lightness`, premultiplied by how much of it shows,
 * either palette), a whole fade or a whole change (black to white) counted as `diag` px; a mark one lacks as faded out.
 */
export declare const seenMove: (a: Scene.Scene, b: Scene.Scene, zoom: number, diag: number, paint: boolean) => number;
/** How far one sees each mark move from `a` to `b`, by id (`seenMove`, the most): one a scene lacks faded out. */
export declare const seenMoves: (a: Scene.Scene, b: Scene.Scene, zoom: number, diag: number, paint: boolean) => ReadonlyMap<string, number>;
/**
 * How fast a fade from `a` to `b` moves what one sees at its fastest, in screen px a whole fade at `zoom`: `seenMove`
 * with paint, each colour as the fade moves it at its fastest (`paced`), so a lightness near white, where the toe is
 * steepest, moves up to 1.165 times what a step from one to the other counts. What a landing's fade spreads.
 */
export declare const fadePace: (a: Scene.Scene, b: Scene.Scene, zoom: number, diag: number) => number;
/**
 * How far one sees a mark move from one render to another, in screen px at `zoom`, as the feel laws read two listed
 * renders (feel/rate.ts): its box as drawn, or any point of its outline where both draw it alike (`outlineMove`), or
 * its opacity, a whole fade counted as `diag` px; a mark one lacks as faded out. Its paint is not read. What a blend's
 * members move a mark by, read for how far the pointer explains a landing (view.ts `leverageOf`).
 */
export declare const rendersMove: (a: Scene.Scene, b: Scene.Scene, zoom: number, diag: number) => number;
/**
 * Whether nothing one sees changes from `a` to `b` at `zoom` (screen px a scene px): no mark's box (as drawn, through
 * every map, cut to its clip), corner or path point moves half a screen px; none says other words or draws another
 * icon or picture; none's paint moves half a screen px (`paintMove`), a token read through each palette; and none
 * fades by half a screen px, a whole change or fade counted as `diag` (the press's scene's diagonal, screen px), a mark
 * one lacks faded out. The effects the scenes define are the same.
 */
export declare const unseen: (a: Scene.Scene, b: Scene.Scene, zoom: number, diag: number) => boolean;
