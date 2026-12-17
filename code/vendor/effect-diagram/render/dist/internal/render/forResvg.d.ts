/**
 * A scene made ready for resvg before it is written for a rasterizer (`forResvg`): the marks no frame shows taken out,
 * then the lines that keep their width drawn so that resvg keeps them. `Png` and `Frames` write each scene through it.
 *
 * Marks no frame shows: resvg 2.6 (WASM and native alike) panics on a layer that lies wholly off its canvas above or
 * to the left (a mark or group drawn at an opacity under 1: its box cut to the canvas is none, and it unwraps that):
 * WASM throws `unreachable`, and the native module aborts the process. A camera that zooms in leaves fading marks
 * there (a morph's entering marks, beside the one it frames), so:
 *
 * - a mark drawn at no opacity is dropped wherever it is;
 * - a mark at an opacity under 1, with no effect of its own, is dropped when its box, as drawn, misses the canvas;
 * - a group at an opacity under 1, with no effect, loses its marks when every one of them misses the canvas.
 *
 * Each such mark draws nothing, so the frame is the same without it.
 *
 * Strokes that keep their width (`Paint.strokeScaling: "fixed"`), which resvg would draw through every map they sit
 * in (it reads no `vector-effect`; the SVG writer marks them `non-scaling-stroke` for browsers), are drawn so that
 * the line is `strokeWidth` px of the drawing however it is mapped:
 * - under a map that only moves, turns and scales evenly, its width (and dashes) divided by that scale, its shape kept;
 * - under one that stretches or skews it, its shape baked: the outline mapped into the drawing's space and drawn as a
 *   path whose own transform undoes its groups' and the camera's maps, so nothing maps its line at all.
 *
 * Text, icons and pictures are left as they are, and so is a mark cut by a clip, under a map that cannot be undone, or
 * shrunk to nothing (drawn as nothing, its line has no width to divide). Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
/** The scene as a rasterizer is handed it: what no frame shows dropped, then its fixed lines drawn for resvg. */
export declare const forResvg: (scene: Scene.Scene) => Scene.Scene;
