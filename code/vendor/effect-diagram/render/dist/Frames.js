/**
 * The frames of a video: a seekable timeline (a `Motion` timeline or a `Transition` as it is, or anything with a
 * `durationMs` and a `sample`) drawn
 * at a fixed rate through a `Png.Rasterizer` session, each frame raw RGBA (for `ffmpeg -f rawvideo -pix_fmt rgba`)
 * or PNG, in order. Frame `i` is tick `i` at the rate (`Units.Fps`: a whole number, or a ratio such as `[30000, 1001]`),
 * at `i × 1000 × den / num` ms, worked out from the tick each time, so no error builds up; the last is the end
 * itself, as `Motion.frames` plays them. A seekable that counts frames itself (`atFrame`) is asked by tick.
 *
 * Before the first frame, what every frame needs is known once (`Scene.Manifest`), for what the session takes once:
 * - Pictures: each address read once through `Assets`, and scaled down once to the most pixels any frame draws it at,
 *   its camera's zoom included (with a quarter to spare), in halves so that a photograph keeps its detail; the session
 *   holds their bytes, and no frame carries a picture as text.
 * - Faces: each face the text names, inlined once through `Text.Fonts`; those resvg reads (TrueType, OpenType) are
 *   given to the session, and the default face is always there.
 * - Grain: the noise of each grain drawn once, as a seamless tile that the frames repeat. A grain's seed is its
 *   effect's own (`Scene.Defs`), fixed in the drawing's space, never drawn afresh per frame, so a still shot does not
 *   flicker and a frame like the one before stays one to reuse.
 *
 * A seekable that gives its `manifest` is read once per frame, as each frame is drawn, and never before: each tick is
 * asked for at most once. One without is read once through before the first frame, its scenes kept for the drawing
 * (up to 1,024 of them; a longer video reads the rest again).
 *
 * Then each frame's scene is written with literal colours (`Svg.write` with `colorMode: "literal"` and no faces), its
 * lines that keep their width (`strokeScaling: "fixed"`) drawn so that resvg keeps them, on its `background` (the
 * timeline's viewport's backdrop, else the canvas; `"transparent"` gives an alpha channel), and drawn. A frame whose
 * scene, or whose SVG, is the one before's is not drawn again: it carries that frame's bytes, marked `repeat`. The
 * pictures a frame names are read off its marks. With no session, frames are drawn one by one as PNG.
 *
 * Each frame's `release` gives its buffer back once its bytes are written out (an encoder's pipe, a file): raw frames
 * are then drawn into the buffers released frames gave back, up to two per frame the session draws at once, which a
 * session on workers hands over and back without a copy (`Png.layerWasmPool`). A frame not released keeps its
 * buffer, and the next is drawn into a new one. Nothing may read a frame's `data` after its `release`.
 *
 * Layers are drawn once (`reuse`): a top-level group that holds effects or pictures, whose blends fall inside its own
 * effects, is drawn into a picture at the map one frame draws it at, and pasted by each frame that draws it again: in
 * place where it has only moved by whole pixels (the camera moves by whole pixels, so a pan keeps it exact), scaled
 * and turned while it moves, and drawn exactly wherever it rests. A layer off the canvas is not drawn at all.
 *
 * The stream records `frames.render.duration` (ms a drawn frame took), `frames.repeat.count` (frames that repeat the
 * one before) and `frames.buffer.allocated.bytes` (bytes of frames drawn into a new buffer, not one given back) as
 * `effect/Metric`s (`metrics`).
 *
 * @stability unstable
 * @since 1.0.0
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Metric from "effect/Metric";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Stream from "effect/Stream";
import { facesOf, fontKey } from "./internal/render/faces.js";
import { forResvg } from "./internal/render/forResvg.js";
import { drawIn, oneByOne, picturesFor, picturesNamed, tilesFor } from "./internal/render/frameSetup.js";
import * as Layers from "./internal/render/layers.js";
import { leases } from "./internal/render/lease.js";
import { badScale } from "./internal/render/rasterizer.js";
import * as Png from "./Png.js";
import * as Svg from "./Svg.js";
/**
 * Whether a value is something to film: a length in ms (`durationMs`) and the scene at an ms (`sample`). Total: any
 * value may be asked; options never hold a seek.
 */
export const isSeekable = (u) => Predicate.hasProperty(u, "sample") && Predicate.isFunction(u.sample) && Predicate.hasProperty(u, "durationMs") &&
    Predicate.isNumber(u.durationMs);
/** What the stream records as it draws. */
export const metrics = {
    /** How long each drawn frame took, in ms. */
    renderDuration: /*#__PURE__*/ Metric.histogram("frames.render.duration", {
        description: "ms each drawn frame took, from its SVG to its bytes",
        boundaries: /*#__PURE__*/ Metric.exponentialBoundaries({ start: 1, factor: 2, count: 12 })
    }),
    /** Frames that repeat the one before, drawn not again. */
    repeats: /*#__PURE__*/ Metric.counter("frames.repeat.count", {
        description: "frames that carry the frame before's bytes",
        incremental: true
    }),
    /** Bytes of frames drawn into a new buffer rather than one a released frame gave back. */
    allocatedBytes: /*#__PURE__*/ Metric.counter("frames.buffer.allocated.bytes", {
        description: "bytes of frames drawn into a buffer of their own, not one given back",
        incremental: true
    })
};
const DEFAULT_FPS = 30;
/** A rate as given when it is one, else the default (30). */
const rateOf = (fps) => fps === undefined ? DEFAULT_FPS : Option.getOrElse(Units.fpsRatio(fps), () => [DEFAULT_FPS, 1]);
/**
 * The time of every frame: tick `i` (at `Units.frameTime`, worked out from the tick so no error builds up) up to the
 * end, and the end itself last, as `Motion.frames` plays them: `Units.frameCount` frames.
 */
export const times = /*#__PURE__*/ dual((args) => isSeekable(args[0]), (timeline, fps) => {
    const rate = rateOf(fps);
    const duration = Number.isFinite(timeline.durationMs) && timeline.durationMs > 0 ? timeline.durationMs : 0;
    return Array.makeBy(Units.frameCount(duration, rate), (i) => Math.min(Units.frameTime(i, rate), duration));
});
/** How each frame is written: literal colours, no faces (the session holds them), pictures and grain by address. */
const svgOptionsFor = (timeline, options, images, tiles) => ({
    colorMode: "literal",
    font: "none",
    scheme: options?.scheme ?? "light",
    background: options?.background ?? timeline.viewport?.backdrop ?? "canvas",
    images,
    noise: (size, seed) => tiles.get(`${size} ${seed}`),
    idPrefix: "f-"
});
/** How many scenes a seekable with no manifest keeps from its read-through for the drawing. */
const KEPT_SCENES = 1024;
/**
 * The frames of `timeline`, in order, each drawn by the program's rasterizer through one session (several at once
 * when the session draws several), its pictures, faces and grain set up once before the first, and its layers drawn
 * once and pasted (`reuse`).
 */
const open = /*#__PURE__*/ Effect.fn("effect-diagram/Frames/stream")(function* (timeline, options) {
    const r = yield* Png.Rasterizer;
    const scale = options?.scale ?? 1;
    const format = options?.format ?? "rgba";
    const invalid = badScale(scale);
    if (invalid !== undefined)
        return yield* invalid;
    if (r.session === undefined && format === "rgba") {
        return yield* new Png.PngError({ reason: "this rasterizer opens no sessions, so it draws PNG frames only" });
    }
    const rate = rateOf(options?.fps);
    const at = times(timeline, options?.fps);
    // The last frame's tick can fall past the end: it shows the end itself (its overlays still on), as `times` says.
    const evaluate = (i) => timeline.atFrame === undefined || (at[i] ?? 0) < Units.frameTime(i, rate)
        ? timeline.sample(at[i] ?? 0)
        : timeline.atFrame(i, rate);
    // The scenes a seekable with no manifest was read through for, kept for the drawing (up to KEPT_SCENES of them).
    const kept = new Map();
    const given = timeline.manifest?.();
    const manifest = given !== undefined && !given.dynamic ? given : Scene.manifestOf((function* () {
        for (let i = 0; i < at.length; i++) {
            const scene = evaluate(i);
            if (kept.size < KEPT_SCENES)
                kept.set(i, scene);
            yield scene;
        }
    })());
    const needed = new Map();
    for (const f of manifest.fonts)
        needed.set(fontKey(f), f);
    const fonts = yield* facesOf(needed.values());
    const tiles = yield* tilesFor(r, manifest.grains, scale);
    const session = r.session === undefined ? oneByOne(r, scale) : yield* r.session({ scale, format, fonts });
    const picture = drawIn(session, format);
    // The pictures are scaled down through the session, several at once; each drawing is handed those it names.
    const { images, named } = yield* picturesFor(picture, scale, manifest.images, session.concurrency);
    const picturesOf = picturesNamed(named, images);
    // Sprites by address while a frame may still paste them: each drawn once, by the first frame that needs it.
    const sprites = new Map();
    const svgOptions = svgOptionsFor(timeline, options, (href) => named.get(href) ?? (sprites.has(href) ? href : undefined), tiles);
    const reuse = options?.reuse ?? "moving";
    const planner = reuse === "none" ? undefined : Layers.planner({
        scale,
        reuse,
        write: (scene) => Svg.write(scene, { ...svgOptions, background: "transparent" })
    });
    const sprite = (fresh) => picture(fresh.svg, new Map(picturesOf(fresh.hrefs)));
    // Each frame read once, in order and one ahead: a layer rests where the frame beside draws it the same.
    const reads = new Map();
    const readAt = (i) => {
        if (i < 0 || i >= at.length)
            return undefined;
        const known = reads.get(i);
        if (known !== undefined)
            return known;
        const given = kept.get(i) ?? evaluate(i);
        kept.delete(i);
        const baked = forResvg(given);
        const scene = planner === undefined ? baked : Layers.snapped(baked, scale);
        const out = { given, scene, layers: planner === undefined ? [] : planner.read(scene) };
        reads.set(i, out);
        reads.delete(i - 3);
        return out;
    };
    let shown = undefined;
    let svg = undefined;
    const due = (index) => Effect.gen(function* () {
        const time = at[index] ?? 0;
        const now = readAt(index);
        const repeat = { index, time, svg: undefined, pictures: [], sprites: [] };
        if (now === undefined || now.given === shown)
            return repeat;
        shown = now.given;
        const plan = planner?.plan(now.scene, now.layers, readAt(index - 1)?.layers, readAt(index + 1)?.layers);
        for (const f of plan?.fresh ?? [])
            sprites.set(f.address, yield* Effect.cached(sprite(f)));
        for (const a of plan?.dropped ?? [])
            sprites.delete(a);
        const drawnScene = plan?.scene ?? now.scene;
        const text = Svg.write(drawnScene, svgOptions);
        if (text === svg)
            return repeat;
        svg = text;
        const pasted = [];
        for (const a of new Set(plan?.pastes ?? [])) {
            const s = sprites.get(a);
            if (s !== undefined)
                pasted.push([a, s]);
        }
        return { index, time, svg: text, pictures: picturesOf(Layers.hrefsOf(drawnScene)), sprites: pasted };
    });
    // Raw frames are drawn into buffers released frames gave back: two for each frame the session draws at once.
    const buffers = leases(format === "rgba" ? 2 * Math.max(1, session.concurrency) : 0);
    const draw = (d) => {
        if (d.svg === undefined)
            return Effect.succeed({ due: d, raster: undefined });
        const text = d.svg;
        // The sprites it pastes, drawn through the session as many at once as it draws frames.
        return Effect.forEach(d.sprites, ([a, s]) => Effect.map(s, (bytes) => [a, bytes]), { concurrency: session.concurrency }).pipe(Effect.flatMap((pairs) => Effect.gen(function* () {
            const images = new Map([...d.pictures, ...pairs]);
            const target = buffers.take();
            const start = yield* Clock.currentTimeMillis;
            const raster = yield* session.render(text, images.size === 0 ? undefined : images, target);
            yield* Metric.update(metrics.renderDuration, (yield* Clock.currentTimeMillis) - start);
            // A buffer the session did not take over stays this side, for the next frame.
            if (target !== undefined && raster.filled !== true)
                buffers.give(target);
            if (raster.filled !== true)
                yield* Metric.update(metrics.allocatedBytes, raster.data.byteLength);
            return { due: d, raster };
        })));
    };
    // A repeat carries the bytes of the frame before it, which the ordered stream has just passed.
    const still = (before, { due: d, raster }) => {
        const [lease, shown] = buffers.show(before, raster);
        return [lease, [{ index: d.index, timeMs: d.time, ...shown, repeat: raster === undefined }]];
    };
    return Stream.range(0, at.length - 1).pipe(Stream.mapEffect(due), Stream.mapEffect(draw, { concurrency: session.concurrency }), Stream.tap((d) => (d.raster === undefined ? Metric.update(metrics.repeats, 1) : Effect.void)), Stream.mapAccum(() => buffers.none, still));
});
/**
 * The frames of `timeline`, in order, each drawn by the program's rasterizer through one session (several at once
 * when the session draws several), its pictures, faces and grain set up once before the first, and its layers drawn
 * once and pasted (`reuse`). The session closes, and its workers end, when the stream does, however early.
 */
export const stream = /*#__PURE__*/ dual((args) => isSeekable(args[0]), (timeline, options) => Stream.unwrap(open(timeline, options)));
