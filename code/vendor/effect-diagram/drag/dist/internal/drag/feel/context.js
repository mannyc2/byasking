import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import { atGrip, boxOf, gripIn, heldKey } from "./space.js";
/** `p` moved by `offset`: a grabbed point, where the pointer holds it. */
export const heldFrom = (p, offset) => ({ x: p.x + offset.x, y: p.y + offset.y });
/** Draws a state the law's way: the target's `render`, ungated; none where it refuses. */
export const drawn = (target, state, from) => Effect.map(Effect.exit(target.render(state, from)), (exit) => Exit.isSuccess(exit) ? Option.some(exit.value) : Option.none());
/**
 * A part pressed at a grip (a point of its main mark's box), when its spec reaches anything: the states listed, each
 * applied and drawn by the law. None for a part a press does not drag.
 */
export const press = (base, part, mark, grip) => Effect.gen(function* () {
    const at = atGrip(boxOf(base.scene, mark), grip);
    const grab = base.driver.grabOf(base.scene, part, at, base.target.hasEnds?.(part, base.state) ?? false, base.target.hasBody?.(part, base.state) ?? false);
    const offset = Option.match(gripIn(base.driver, base.scene, part, grab), {
        onNone: () => ({ x: 0, y: 0 }),
        onSome: (g) => ({ x: at.x - g.x, y: at.y - g.y })
    });
    const spec = base.target.specAt(base.state, base.scene, part, at);
    const actions = base.driver.reach(spec, base.target);
    if (actions.length === 0)
        return Option.none();
    const listed = [];
    for (const action of actions) {
        const next = base.target.apply(base.state, action);
        if (Option.isNone(next))
            continue;
        const scene = yield* drawn(base.target, next.value, base.scene);
        if (Option.isNone(scene))
            continue;
        const held = heldKey(base.target, part, grab, Option.some(action), base.state);
        listed.push({
            action,
            state: next.value,
            scene: scene.value,
            anchor: Option.map(gripIn(base.driver, scene.value, held, grab), (g) => heldFrom(g, offset)),
            held
        });
    }
    return Option.some({ ...base, part, grab, press: at, offset, spec, listed, edits: [] });
});
/** Where the pointer finds each listed state, in the scene's space. */
export const anchors = (listed) => {
    const out = [];
    for (const l of listed)
        if (Option.isSome(l.anchor))
            out.push(l.anchor.value);
    return out;
};
