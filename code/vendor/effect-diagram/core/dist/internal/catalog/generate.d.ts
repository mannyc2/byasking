/**
 * The catalog's drags as specs (s1's generator, on the new drag's algebra): every state is a `fixed` with a guess read
 * from the scene on screen in one pass, or a `vary`. A part gets one spec per gesture it has, and `all`, the default.
 * Also what the target reads off the catalog for a drag's ends: whether a part is grabbed by its ends, and which part
 * is held once an end has moved. Moved from v1's drag (B7). Plain.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import type * as Layout from "@effect-diagram/layout/Layout";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { Form } from "../run/diagramTypes.js";
import type { Choice, Generated, Join, Placeless } from "./catalogTypes.js";
/** A press at the middle of a part's main mark: what `generate` reads with no press. */
export declare const CENTER: Drag.Grab;
/** The part where it is: no edit. */
export declare const STAY: Choice;
/**
 * The engines a move's drawing may be laid out by. The fit draws the first of the type's forms that fits the room
 * (`Fit.run`), and which form a model fits is known only once it is laid out, so a move from the scene may come out in
 * any of them: each lays out with the engine the author names, else its own, else the type's first (what `Layout.pick`
 * falls back on). The author's settings are the model's with `layer` over them, the settings a host lays every state
 * out with (`DrawOptions.layout`: later settings win). Where the author draws the model as written, the author's
 * settings alone are drawn. The scene's own engine is among them.
 */
export declare const drawnBy: <M>(forms: ReadonlyArray<Form<M>>, engines: ReadonlyArray<Layout.Engine>, model: M, scene: Scene.Scene, layer?: Layout.Settings) => ReadonlyArray<string>;
/**
 * The catalog's drags for a press on `part`, grabbed at `grab`: one spec per gesture it has, `all` the default. `stay`
 * is guessed where the press grabbed the part on the scene pressed, its exact target, so the start's own state is known
 * from the press: a board's first move, matched before any render lands, finds it as it finds every other state. A
 * line's end is judged by every form the fit may draw a move in (`forms`, `drawnBy`), under the host's `layer`. A move
 * into a parent or of a line's end that the type's drawing gives the part no place in (`placeless`) is left out.
 */
export declare const generate: <M>(catalog: Part.Catalog, engines: ReadonlyArray<Layout.Engine>, forms: ReadonlyArray<Form<M>>, join: Join<M> | undefined, model: M, scene: Scene.Scene, part: Part.Ref, grab: Drag.Grab, layer?: Layout.Settings, placeless?: Placeless<M>) => Generated<M>;
/**
 * Whether a part has ends a drag can move (a line's `from` and `to`): its collection's parts may, and it is not known
 * by its place. A part keyed by its place has no id and not both ends (`Part.keysOf`): in a collection that holds
 * lines and other steps, as a sequence's does, an else or a note is a step, pressed by its body.
 */
export declare const hasEnds: (catalog: Part.Catalog, part: Part.Ref) => boolean;
/**
 * Whether the part has ends in `model`, what a press on it is read by: its collection's parts may (`hasEnds`), and its
 * element holds its collection's end fields. A key says nothing of ends where a collection holds lines and other parts
 * with ids alike: in a sequence's steps a message with an id is a line, an else or a note with one is not.
 */
export declare const endsIn: (catalog: Part.Catalog, part: Part.Ref, model: unknown) => boolean;
/**
 * Whether a line in `model` has a body a press moves (D7): it has ends there (`endsIn`), and its collection gives its
 * parts places, kept in order or held by a part of their own (a sequence's steps, by their block), and holds another
 * part. A flowchart's lines keep no order and nothing holds them: a press anywhere on one takes an end.
 */
export declare const bodyIn: (catalog: Part.Catalog, part: Part.Ref, model: unknown) => boolean;
/**
 * The held part's key once `choice` is drawn from `state`, the model it applies to: the key the drawing gives the
 * held element (`Part.keysOf`) once the choice's whole patch lands, each operation in turn as the patch applies it,
 * so two moves chained as one (a switch's, from the start) and an operation on another part first are read as they
 * land. A part known by its place takes the key of its new place (an order move puts `cards/#1` first: `cards/#0`); a
 * line keyed by its ends takes `from->to` once an end moves, or `from->to#n` where it is the nth line to join those
 * ends with no id of its own, a repeat counted among the lines before it (as an order move past another such line
 * swaps their `#n`); a part with an id keeps it. Where the patch writes the part's whole list, or takes the part out
 * and puts nothing back, or names an element its list does not hold, it keeps its key.
 */
export declare const heldAfter: (catalog: Part.Catalog, part: string, choice: Choice, state: unknown) => string;
