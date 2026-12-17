/**
 * A scene is what every type draws to and the only input to SVG, PNG, the board, motion, hit-testing and drag. It
 * is a flat list of marks with ids, roles, part keys and data rows, so writers and gestures treat all 33 types
 * alike. It records everything that shaped it: the look, the engine, the form, the width, and what fitting
 * changed or gave up. Scenes are plain immutable data; queries are plain functions with lazy per-scene indexes.
 *
 * Things that move together are a group: a mark names its group, a group its parent, and a group, like a mark, may
 * be posed (moved, scaled, turned or skewed about a spot of its box) and fade as one. The camera moves the world: a
 * root group takes it in full, in part (`parallax`) or not at all (`space: "viewport"`). Marks keep their own
 * geometry; queries read each where it is drawn (`worldTransform`), and writers draw each run of a group as one
 * element (`nested`).
 *
 * A picture is an `Image` mark: an address (`safeImageHref` says which load), a fit, a focus and round corners.
 * Writers draw a picture they cannot load as a dashed placeholder; `Assets` resolves `asset:` ids and embeds bytes.
 *
 * Hit-testing is code (`hit`, through the packed R-tree `index` builds once per scene), never invisible bands in the SVG.
 *
 * Geometry for whatever moves over a drawing: placements (`Camera.Placement`, `Camera.toSpace`) map a drawing into a
 * page and back, a page the library does not draw arrives as boxes and becomes a scene, outlines are measured by arc
 * length and trimmed, and marks deform after layout without a new layout.
 *
 * @since 1.0.0
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Arr from "effect/Array";
import * as Combiner from "effect/Combiner";
import { dual } from "effect/Function";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as Hits from "./internal/scene/hit.js";
import * as Images from "./internal/scene/image.js";
import * as Lints from "./internal/scene/lint.js";
import * as Manifests from "./internal/scene/manifest.js";
import * as Outlines from "./internal/scene/outline.js";
import * as Places from "./internal/scene/place.js";
import * as Plain from "./internal/scene/scene.js";
import { TypeId } from "./internal/scene/sceneTypes.js";
import { codec } from "./internal/scene/schema.js";
import * as Space from "./internal/scene/space.js";
import * as Spatial from "./internal/scene/spatial.js";
import * as Traces from "./internal/scene/trace.js";
/**
 * The scene's Schema: scenes cross RPC, hydration and the board's props through it. Decoding brands the scene
 * (`TypeId`); encoding leaves the brand out, so the JSON is as it was.
 */
const SceneSchema = /*#__PURE__*/ codec();
export { 
/**
 * The scene's Schema: scenes cross RPC, hydration and the board's props through it. Decoding brands the scene
 * (`TypeId`); encoding leaves the brand out, so the JSON is as it was.
 */
SceneSchema as Schema };
export { 
/** A scene's brand: an own string key every scene carries, so a spread keeps it. `isScene` checks it. */
TypeId };
/**
 * Whether a value is a scene: it carries the scene brand. Total: any value may be asked, and a plain object with
 * marks but no brand is not a scene.
 */
export const isScene = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/**
 * Two sets of defs as one, for `effect/Combiner`'s folds: each family (`fills`, `effects`) merged by name, the
 * second's def of a name replacing the first's, the others of both kept, and a family neither has left out. It is
 * associative, and `{}` changes nothing on either side. `place` puts a host's defs over its guest's this way, and
 * `Look.merge` a later look's over an earlier's; `repaint` keeps the same order, the look's over the scene's own.
 */
export const CombinerDefs = /*#__PURE__*/ Combiner.make(Places.combineDefs);
/**
 * A scene with some of its fields changed: what `f` returns replaces those fields, and the brand stays. The way to
 * derive a scene outside this module, in place of a spread that says nothing of what it keeps.
 */
export const modify = /*#__PURE__*/ dual(2, (self, f) => ({ ...self, ...f(self), [TypeId]: TypeId }));
/**
 * A point. Points, boxes and sizes are plain records, so `Equal.equals` and `Hash.hash` compare them by their fields: a
 * point made here and a `{ x, y }` written out are equal, as a cache keyed by geometry needs. (A value that carried
 * its own `Equal` would never equal a plain one, in Effect 4.)
 */
export const point = (x, y) => ({ x, y });
/** A box at `(x, y)`, `width` wide and `height` high: a plain record, compared by its fields (see `point`). */
export const box = (x, y, width, height) => ({ x, y, width, height });
/** A size `width` by `height`: a plain record, compared by its fields (see `point`). */
export const size = (width, height) => ({ width, height });
/**
 * The topmost mark of a part under a point (decorations are skipped): a shape within `slop` px (default 4), a line
 * within `slop + 2` px of its drawn curve, never its control polygon (cubics cut into chords within half a pixel,
 * by Wang's bound). A point a clip hides, the mark's own or a group's it sits in, is as far as the clip's edge.
 * Only the marks the scene's R-tree (`index`) finds near the point are measured. None when no part is under the point.
 */
export const hit = /*#__PURE__*/ dual((args) => isScene(args[0]), (scene, at, slop) => Option.fromUndefinedOr(Hits.hit(scene, at, slop)));
/** The marks within `radius` of a point, nearest first, each with its `distance` from the point (R-CHAR-05). */
export const near = /*#__PURE__*/ dual(3, Hits.near);
const idAt = (scene, i) => Option.map(Option.fromUndefinedOr(scene.marks[i]), (m) => m.id);
const idsAt = (scene, indices) => Arr.getSomes(Arr.map(indices, (i) => idAt(scene, i)));
/**
 * The scene's packed R-tree (Sort-Tile-Recursive) over its marks' boxes where they are drawn, every group, pose and the
 * camera applied: built on first use and kept for the scene. A mark whose box is not a number is in none of its
 * answers. `hit` and `near` ask it which marks to measure.
 */
export const index = (self) => ({
    search: (box) => idsAt(self, Spatial.searchIndices(self, box)),
    kNearest: (point, k, keep) => idsAt(self, Spatial.nearestIndices(self, point, k, keep === undefined ? undefined : (i) => Option.exists(idAt(self, i), keep)))
});
/**
 * Where a ray from inside a mark, along `direction`, meets its outline where it is drawn (its transform and pose
 * applied): the outermost crossing, unless `options.hit` asks for the first, from the centre of the mark's own box
 * unless `options.origin` says otherwise. Exact on each cubic, and worked in the mark's own space, so a mark moved,
 * turned or scaled traces the same point moved, turned or scaled. With `stroke: "outer"` it stops past the stroke's
 * outer edge, and `setback` stops that much farther. With no crossing, where the ray leaves the outline's box. A mark
 * its map flattens (a scale of 0 on one axis or on both, so the map cannot be undone) is traced where it is drawn, as
 * a line or a point, as a mark with no area is: a ray along the line leaves it at its end, and any other ray from the
 * mark where it starts. None when the direction is 0 or not a number, the mark's map is not a number, its outline has
 * no box, or the ray misses that box; never a point that is not a number.
 */
export const trace = /*#__PURE__*/ dual((args) => isMark(args[0]), Traces.trace);
/** The distance from a point to a mark's outline; 0 inside a closed shape, and at least its clip's (R-CHAR-05). */
export const distance = /*#__PURE__*/ dual(2, Outlines.distance);
/** The mark with an id; none when the scene has no mark of that id. */
export const find = /*#__PURE__*/ dual(2, (scene, id) => Option.fromUndefinedOr(Plain.find(scene, id)));
/** The marks that draw one part (`part`) or show it (`parts`). */
export const ofPart = /*#__PURE__*/ dual(2, Plain.ofPart);
/**
 * Where a line attaches to a mark, on a side or toward a point: where the ray from the centre of its box toward the
 * point first crosses its outline as drawn (the centre when none does).
 */
export const anchor = /*#__PURE__*/ dual(2, Outlines.anchor);
/** The tags a mark may have, one per kind of mark. */
const MARK_TAGS = /*#__PURE__*/ new Set(["Rect", "Ellipse", "Path", "Text", "Icon", "Image"]);
/**
 * Whether a value is a mark: an object with a mark's tag (`Rect`, `Ellipse`, `Path`, `Text`, `Icon`, `Image`) and a
 * string id. Total: any value may be asked.
 */
export const isMark = (u) => Predicate.hasProperty(u, "_tag") && Predicate.isString(u._tag) && MARK_TAGS.has(u._tag) &&
    Predicate.hasProperty(u, "id") && Predicate.isString(u.id);
/**
 * Any mark as an outline in its own space (its transform and pose not applied), each contour cut to at least
 * `segments` cubic segments, for morphing; rectangles keep their round corners. A path keeps its contours and fill
 * rule; any other mark is one closed contour.
 */
export const outline = /*#__PURE__*/ dual((args) => isMark(args[0]), Outlines.outline);
/**
 * A point along an outline by arc length (R-CHAR-08): at a distance in px or a share of the length, with the unit
 * tangent and its angle in degrees, so equal steps move at even speed. "30% along the edge from A to B" (R-CHAR-02)
 * is `pointAt(outline(edge), { share: 0.3 })`. The contours are walked one after the other, as listed. The
 * arc-length table is built once per contour.
 */
export const pointAt = /*#__PURE__*/ dual(2, Outlines.pointAt);
/** An outline's length in px, by arc length (R-CHAR-08): its contours' lengths added. */
export const length = Outlines.length;
/**
 * The stretch of an outline between two shares of its length, a contour per piece: an edge drawn 60%, a line
 * unrolling (R-CHAR-08). A contour wholly inside the stretch stays closed if it was.
 */
export const trim = /*#__PURE__*/ dual(3, Outlines.trim);
/**
 * An outline of one contour through points, straight between each two: a path to send a mark along, open unless
 * `closed` (then a straight segment goes back to the first point).
 */
export const polyline = Outlines.polyline;
/**
 * An outline of the given contours, each a flat list of cubic points (`x0, y0`, then three points a segment), its
 * inside by `fillRule` ("nonzero", as SVG, unless given): a ring is an outer contour with an inner one turning the
 * other way (or any inner one under "evenodd"), and a glyph's holes are the same.
 */
export const cubicOutline = Outlines.cubicOutline;
/**
 * A page's boxes as a scene (R-CHAR-04), in viewport or document coordinates: each box a `Rect` whose id and part
 * are the box's id, labelled by its name or text. `hit`, `near`, `anchor`, `surfaces`, `frame` and `parts` work on
 * it as on any drawing.
 */
export const fromPage = Plain.fromPage;
/**
 * Every addressable part with its key, role, label and box, in reading order and the same for the same model
 * (R-CHAR-07): what a language model picks from instead of inventing coordinates, on a drawing or a page.
 */
export const parts = Plain.parts;
/**
 * The box around some marks plus padding, as drawn: what a camera frames or a note points at. Each id names a mark, a
 * part, or a group (all it holds); with no ids, every mark. None (all zero, then padded) when nothing is named.
 */
export const boundsOf = /*#__PURE__*/ dual((args) => isScene(args[0]), Plain.boundsOf);
/** Top edges of boxes and shapes, left to right: surfaces a character can stand on. */
export const surfaces = Plain.surfaces;
/**
 * Marks deformed after layout (R-CHAR-12), by mark id or part key, labels included; nothing is laid out again. A mark
 * in a group is deformed in its group's space.
 */
export const deform = /*#__PURE__*/ dual(3, Plain.deform);
/**
 * The same scene in a look whose change only paints (`Look.affects` is "paint": the defs). No layout or drawing runs,
 * so what a type chose by the palette as it drew (a tint of an author's colour, a rim by contrast) is kept as it
 * was: a new palette is a redraw. The look is the one the scene was drawn in, the model's own `look` field and the
 * type's refinements on it (`Look.forType(Look.merge(look, model.look), type)`). Swatches the look does not name are
 * kept as they were. The scene's `defs` become the
 * gradients, patterns and effects its marks and groups name, the look's over the scene's own, and their colours
 * join the palette.
 */
export const repaint = /*#__PURE__*/ dual(2, Plain.repaint);
/**
 * Checks any scene, whatever drew it, as it is drawn (every group, pose and the camera applied): duplicate ids,
 * groups that loop or that marks name but the scene lacks, see-through groups drawn in more than one run, non-finite
 * numbers, marks outside the scene (those the camera moves may leave it), text over text or over lines, text under
 * `minText` (11 px) as drawn, text outside `safeArea` when given one, press targets under 24 px, and text contrast
 * against what it sits on.
 */
export const lint = /*#__PURE__*/ dual((args) => isScene(args[0]), Lints.lint);
/**
 * Words (4.5:1) and lines and borders (3:1) made to read on authors' colours (WCAG 1.4.3, 1.4.11), measured where the
 * marks are drawn: the scene with the colours chosen put back on its marks as authored, and a problem for each mark
 * that reads on none. Every draw runs it last. Plain.
 */
export const legible = /*#__PURE__*/ dual(2, Lints.legible);
/** Text over text, lines or another part's shape: the one check of `lint` that every draw reports. Plain. */
export const overlaps = Lints.overlapsOf;
/** The box of what marks draw, each mark's cut by its clip; none (all zero) for no marks. */
export const bounds = Outlines.bounds;
/** A scene `width` by `height` that draws nothing: type "empty", no marks, in the standard look. */
export const empty = Plain.empty;
/** The scene with marks drawn over it, after its own. */
export const overlay = /*#__PURE__*/ dual(2, Plain.overlay);
/** The scene moved by `by`: its points, the marks in no group, and each outermost group (its marks move with it). */
export const translate = /*#__PURE__*/ dual(2, Plain.translate);
/**
 * A mark's whole map as drawn: its transform, then its pose, then each of its groups' from the innermost out, then
 * the camera, as much of it as the mark's root group takes. The identity for a mark nothing places.
 */
export const worldTransform = /*#__PURE__*/ dual(2, (scene, mark) => Space.worldMatrix(scene, mark) ?? [1, 0, 0, 1, 0, 0]);
/**
 * What every frame of these scenes needs before the first is drawn (`Manifest`): the faces their text names, each
 * picture's address at the most CSS px any of them draws its box at (through every map, the camera's zoom included),
 * and each grain's size and seed. Each scene is read once; one given again in a row is read once. A timeline gives
 * this as its `manifest`, so a film reads no frame twice; `dynamic` (false unless given) says frames may name more.
 */
export const manifestOf = Manifests.manifestOf;
/**
 * The box of what a group holds in its parent's space: its own map applied (transform and pose), its parents' and the
 * camera's not. None (all zero) for a group the scene lacks or one that holds nothing.
 */
export const groupBounds = /*#__PURE__*/ dual(2, Space.groupBounds);
/** A mark's opacity as drawn: its own times each of its groups'. */
export const effectiveOpacity = /*#__PURE__*/ dual(2, Space.opacityOf);
/** Where a point of the drawing (the world) shows on the screen: through the camera. */
export const project = /*#__PURE__*/ dual(2, Space.project);
/**
 * The point of the drawing (the world) that shows at a point of the screen: `project` undone. None when the camera
 * flattens the drawing to a line or a point, as no one point shows there.
 */
export const unproject = /*#__PURE__*/ dual(2, Space.unproject);
/**
 * Marks added as one group that moves, turns, scales and fades as one: each takes the group's id and they follow
 * the scene's marks, so a writer draws them in one element. A group of the same id is replaced.
 */
export const group = /*#__PURE__*/ dual(3, Space.group);
/**
 * The scene as writers draw it: its marks in order, each consecutive run of a group (or a layer) in one node with
 * the group's map and opacity, the runs in the camera's world inside its node, and a posed mark with its own map.
 */
export const nested = Space.nested;
/**
 * An image's address if a writer may load it: http(s), a relative path (not `//`), an `asset:` id for an `Assets`
 * service, or base64 PNG, JPEG, WebP, GIF or AVIF data. Never SVG data (it can carry script), another scheme, a bare
 * fragment (`#…`), or an address with whitespace, controls, quotes, angle brackets or backslashes: for those, none.
 * Plain.
 */
export const safeImageHref = (href) => Option.fromUndefinedOr(Images.safeImageHref(href));
/**
 * Where an image's picture sits in its box, as CSS's `object-fit` and `object-position` put it: the rectangle it is
 * drawn in, how it keeps its shape there (SVG's `preserveAspectRatio`), and the box it is cut to, with the image's
 * round corners. Exact when the image knows its picture's own size (`natural`); else the focus goes to the nearest
 * third and a `cover` crops itself. Plain.
 */
export const placeImage = Images.placeImage;
/** A mark moved by `by`: through its transform when it has one, else its geometry. */
export const move = /*#__PURE__*/ dual(2, (mark, by) => Outlines.move(mark, by.x, by.y));
/**
 * A scene placed inside another as a group of its own: its marks and groups take the placement's id as a prefix and
 * hang from one root group with the placement's map, and its named points come along, mapped. A scene placed before
 * under the same id is replaced. A character drawn into a film's frame; a prop at its holder's hand.
 * @stability unstable
 */
export const place = /*#__PURE__*/ dual(3, Places.place);
/**
 * Where a drawing's origin goes so that its named point `by` (its origin unless named, or one it lacks) lands at `at`,
 * turned and scaled about that point: a prop by its grip at its holder's hand. `matrixOf` makes it a map for `place`.
 * @stability unstable
 */
export const placementOf = /*#__PURE__*/ dual(2, Places.placementOf);
/**
 * A placement as a map, for `place` and a group's transform: scaled, turned about the origin, then moved.
 * @stability unstable
 */
export const matrixOf = Places.matrixOf;
/**
 * The floor under a point: of the surfaces whose span covers its `x` (a scene's `surfaces`, or a stage's), the nearest
 * whose height there is at or below `y − slop` (1 px unless given), with that height as `y`. Where a shadow falls and a
 * landing stands.
 * @stability unstable
 */
export const surfaceUnder = /*#__PURE__*/ dual((args) => Arr.isArray(args[0]), Places.surfaceUnder);
/**
 * The box around everything a scene draws, as drawn: each mark through its groups and its pose, and the camera.
 * None (all zero) when it draws nothing. Where an actor is, for a camera to frame.
 * @stability unstable
 */
export const extent = (scene) => Outlines.bounds(Space.placed(scene).marks);
/** The scene with only the marks `keep` passes. */
export const filter = /*#__PURE__*/ dual(2, Plain.filter);
