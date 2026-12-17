import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Option from "effect/Option";
import * as Clock from "./internal/drag/clock.js";
import * as Engine from "./internal/drag/engine.js";
import * as Memory from "./internal/drag/memory.js";
import * as Nodes from "./internal/drag/nodes.js";
export { Unreachable } from "./internal/drag/clock.js";
export { SpecTypeId, tolerance } from "./internal/drag/dragTypes.js";
export { Feel, layerCobyla, layerFeel, layerLevenbergMarquardt, VarySolver } from "./internal/drag/services.js";
const node = (spec) => Nodes.nodeOf(spec);
const written = (action, words) => ({ action, key: words?.key, label: words?.label });
/** Whether a value is a drag spec: it carries the spec brand (`SpecTypeId`). Total: any value may be asked. */
export const isSpec = Nodes.isSpec;
// ── Targets ───────────────────────────────────────────────────────────────────
/**
 * A target whose actions are its states, from how a state draws and which spec a press drags: `apply` takes the next
 * state as it is unless given. `render` may answer a scene outright or an Effect.
 */
export const target = (options) => ({
    apply: options.apply ?? ((_, next) => Option.some(next)),
    render: (s, from) => {
        const r = options.render(s, from);
        return Effect.isEffect(r) ? r : Effect.succeed(r);
    },
    specAt: options.specAt,
    keyOf: options.keyOf,
    labelOf: options.labelOf
});
// ── Constructors ──────────────────────────────────────────────────────────────
/** One next state, the action being the state itself: `fixed` where a drag's actions are its states. */
export const state = (next, options) => fixed(next, options);
/**
 * One action: its target is where the grabbed point sits when the state it makes is drawn; `guess`, where it is
 * expected till then.
 */
export const fixed = (action, options) => Nodes.make({ _tag: "Fixed", state: written(action, options), guess: options?.guess });
/**
 * A continuous family of actions, one for each value of some numbers: the numbers that put the grabbed point where the
 * pointer holds it (under it, less the press's offset from it), within `constraints` (each met where it is at most
 * `tolerance`), by the `VarySolver` on `guess`, corrected by the last landed render; with no `guess`, on the slope read
 * off landed renders, each number first nudged by its step. With no constraint the target's `apply` stands in: a
 * solution it refuses keeps the numbers before it. Its match id is its own, never its numbers. A drop lands nothing
 * where its numbers are drawn back where nothing one sees differs from the start's scene (no box, corner or path point
 * half a screen px off, no other words, no opacity or colour moved half a px as spec 04's `still` counts it): a solver
 * comes back only as near as it converges, and a drag out and back is no edit.
 */
export const vary = (options) => {
    const { action, constraints } = options;
    return Nodes.make({
        _tag: "Vary",
        id: "",
        params: options.params,
        state: (q) => ({ action: action(q) }),
        constraint: constraints === undefined || constraints.length === 0
            ? undefined
            : (q) => Array.map(constraints, (c) => c(q)),
        guess: options.guess,
        step: options.step,
        scale: options.scale
    });
};
/**
 * One action, over a part (`zone`): the box round every mark that draws or shows it, as the action's state draws it, or
 * as the scene on screen does (`start`). Its gap is 0 while the grabbed point, where the pointer holds it, is inside
 * the box, and past the box the distance to where the state draws the grabbed point, as a `fixed` action's there is.
 * Of two zones that both hold the pointer, the smaller takes it; and an action whose state draws the grabbed point
 * within the stickiness of where the pointer holds it takes it from a zone that holds it by its box.
 */
export const dropTarget = (zone, action, options) => Nodes.make({ _tag: "DropTarget", zone, state: written(action, options), in: options?.in ?? "state" });
/**
 * The spec whose target is nearest; the one shown keeps winning until another is `stickiness` screen px nearer (the
 * feel's `stickinessPx` unless given), and outright while it is within `lockPast` screen px of the pointer (0: never).
 */
export const closest = (specs, options) => Nodes.make({
    _tag: "Closest",
    nodes: Array.map(specs, node),
    stickiness: options?.stickiness,
    lockPast: options?.lockPast
});
/**
 * A blend of states. Inside the hull of their targets, the barycentric weights of the grabbed point (where the pointer
 * holds it) in the Delaunay triangle it falls in (two states: along their segment), so the blend equals each state
 * exactly at its target; outside, the point projected onto the hull, so at most two states weigh. A `vary` among them
 * is solved for it first and weighs at its solution's point. `sharpness` (2) is the inverse-distance power used where a
 * zone is among them. With a `join` the states are mixed by it and that state drawn, and a drop lands on it; else the
 * states' marks are mixed (`Morph.blend`) and a drop lands on the heaviest. Where that is drawn back where nothing one
 * sees differs from the start's scene, a drop lands nothing, as a `vary`'s. Its match id is its own, never its weights.
 */
export const between = (specs, options) => Nodes.make({
    _tag: "Between",
    id: "",
    nodes: Array.map(specs, node),
    sharpness: options?.sharpness ?? 2,
    join: options?.join
});
/** When the drag reaches `action` it goes on from there: the start becomes its state and the spec `follow(state)`. */
export const switchToStateAndFollow = (action, follow, options) => Nodes.make({ _tag: "Switch", state: written(action, options), follow: (s) => node(follow(s)) });
/**
 * An operator of one's own: it picks one of `specs` by what it sees on each move (`CustomView`: the pointer, each
 * child's distance in screen px, the child shown), or none. Checked under the same feel laws as the built-in ones.
 */
export const custom = (operator) => Nodes.make({ _tag: "Custom", name: operator.name, nodes: Array.map(operator.specs, node), choose: operator.choose });
// ── Combinators and modifiers ─────────────────────────────────────────────────
/**
 * `background` while the pointer is far from the spec's nearest target: on past `gapOut` screen px, off again inside
 * `gapIn` (hysteresis, so a pointer on the boundary never chatters). A gap left out is the feel's in effect at the
 * press: `gapOut` its `farPx`, `gapIn` that less its `stickinessPx` (48 and 40 by default), so `{}` follows a host's
 * `layerFeel`.
 */
export const whenFar = /*#__PURE__*/ dual(3, (self, background, options) => Nodes.make({
    _tag: "WhenFar",
    node: node(self),
    background: node(background),
    gapIn: options.gapIn,
    gapOut: options.gapOut
}));
/**
 * Each `fixed` action the drag reaches becomes the start (`switchToStateAndFollow` on each), with the target's spec
 * there; the actions so far are composed by `Target.chain` (absent, the later stands), and a return to a start the
 * drag went through is that start again.
 */
export const withChaining = (self) => Nodes.make({ _tag: "Chaining", node: node(self) });
/** The grabbed part drawn at the pointer over the state behind it, so it never leaves the pointer. */
export const withFloating = (self) => Nodes.make({ _tag: "Floating", node: node(self) });
/**
 * A floating part whose grabbed point, where the pointer holds it, comes within `radiusPx` screen px of the winning
 * state's target snaps to its place in that state.
 */
export const withSnapRadius = /*#__PURE__*/ dual(2, (self, radiusPx) => {
    const s = node(self);
    return Nodes.make(s._tag === "Floating" ? { ...s, snap: radiusPx } : { _tag: "Floating", node: s, snap: radiusPx });
});
/** Maps the action a drop lands on (one more edit: a label, a tidy-up); still checked when it lands. */
export const onDrop = /*#__PURE__*/ dual(2, (self, f) => Nodes.make({ _tag: "OnDrop", node: node(self), f: (w, s) => ({ action: f(w.action, s) }) }));
/** Maps the state a drop makes, from the state the drag started on, where a drag's actions are its states. */
export const onDropModel = /*#__PURE__*/ dual(2, (self, f) => onDrop(self, f));
/** Maps what the drag shows (a highlighted target, a measuring line), never what a drop does. */
export const during = /*#__PURE__*/ dual(2, (self, f) => Nodes.make({ _tag: "During", node: node(self), f }));
const transition = (which) => dual(2, (self, options) => Nodes.make({ _tag: "Transition", node: node(self), which, options }));
/** How the drop plays (`Transition.between`'s options); the states are unchanged. */
export const withDropTransition = /*#__PURE__*/ transition("drop");
/** How each change of state plays while the drag lasts (`Transition.between`'s options); the states are unchanged. */
export const withBranchTransition = /*#__PURE__*/ transition("branch");
// ── Sessions ──────────────────────────────────────────────────────────────────
/**
 * Starts a drag of `part`, pressed at the sample, on the target's spec for that press (or `spec`, built already). The
 * first preview shows the start; the renders run behind the pointer, nearest first, until every state is drawn or the
 * drag ends. Asks for nothing but a scope and what the target's renders ask for; nothing at the start can fail.
 */
export const start = /*#__PURE__*/ dual(2, (target, options) => Engine.start(target, options));
// ── Inspection ────────────────────────────────────────────────────────────────
/**
 * Every action a spec reaches, each key once (by `target.keyOf` where given, else each state's own key or place), in
 * the order the keyboard offers them; a `vary` offers its numbers nudged a step each way. Plain.
 */
export const reach = (spec, target) => {
    const keys = target ?? {};
    return Array.map(Nodes.reach(Nodes.resolve(node(spec), keys), keys), (c) => c.action);
};
/** The transitions a spec asks for: the first `withDropTransition` and `withBranchTransition` its tree names. Plain. */
export const transitions = (spec) => Nodes.transitions(node(spec));
/**
 * Every part's main mark on a scene, in the scene's order: the mark named as the part, else its first node or series
 * mark, where it is drawn, as `Scene.hit` sees it. What a drag grabs, and where it reads each state's target. Plain.
 */
export const mainMarks = Memory.mainMarks;
// ── On a clock (not frozen by C2: DESIGN-3's characters) ──────────────────────
/**
 * Where a press at `at` falls on the part keyed `part`: a line's nearer end where `ends` (the target grabs it by its
 * ends), unless `body` (it has a body a press moves, `Target.hasBody`) and the press is past both ends' zones (12 CSS
 * px of each, half the board's least target, read at the scene's fit); else that point of its main mark's box, 0 to 1
 * across and down. Plain.
 *
 * @stability unstable
 */
export const grabOf = (scene, part, at, ends, body) => Memory.grabOf(scene, part, at, ends === true, body === true);
/**
 * The point a grab sits at on the part keyed `part` as `scene` draws it: an end of a line, or the point of its main
 * mark's box; undefined where the scene draws no such part. Plain.
 *
 * @stability unstable
 */
export const grabPoint = (scene, part, grab) => Memory.grabIn(scene, part, grab);
/**
 * Every action a part's drags reach wherever a board grabs it: a line at each end, any other part at its centre; each
 * key once, in the keyboard's order, as a drop there lands it (`onDrop`'s maps applied). What an agent and the
 * keyboard are offered. Plain.
 *
 * @stability unstable
 */
export const actionsOf = Clock.actionsOf;
/**
 * A `vary`'s numbers solved so its grabbed point lands on `at`, within its constraints, by the `VarySolver` in
 * context, run from the vary's own numbers until they stop moving. Fails with `Unreachable` when the point comes no
 * nearer than `tolerance` px (0.5), when the spec is no vary, when its numbers start outside its constraints, or when
 * it has no `guess`.
 *
 * @stability unstable
 */
export const solve = /*#__PURE__*/ dual((args) => isSpec(args[0]), Clock.solve);
/**
 * Where the press at `at` sits once a drag of `part` lands on `action`: its state drawn from `scene` (one that gives
 * back the start is `scene` itself, as the drag reads it), the grabbed point read in it as the engine reads every
 * state's target, and the press as far from that as it was from the grabbed point at the press. The engine reads the
 * grabbed point there, the pointer less that offset, so a drag let go there lands `action` and draws the part where the
 * drop puts it (a `vary`'s solve puts its grabbed point there too). Fails with `Unreachable` where the target refuses
 * the action, or its state draws no such part.
 *
 * @stability unstable
 */
export const targetOf = Clock.targetOf;
/**
 * A drag of `part` along `path`, pressed at its first point: one preview per point, each read once every render
 * behind it has landed, so a path gives the same previews whatever order its renders land in. The drag ends with the
 * stream; the last preview's `choice` is what a drop there lands on.
 *
 * @stability unstable
 */
export const play = Clock.play;
/**
 * A pointer sample at `at`, `seq` and `t` ms in: what `Session.move` takes.
 *
 * @stability unstable
 */
export const sample = (at, seq, t) => ({ at, seq, t });
