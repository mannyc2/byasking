import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Announcer from "./announcer.js";
import * as FrameClock from "./frameClock.js";
import * as Motion from "./preferences.js";
/** The window's animation frames: `requestAnimationFrame` again on each, until stopped. */
const framesOf = (window) => ({
    listen: (listener) => {
        let id = 0;
        const tick = (time) => {
            id = window.requestAnimationFrame(tick);
            listener(time);
        };
        id = window.requestAnimationFrame(tick);
        return () => window.cancelAnimationFrame(id);
    }
});
/** The window's media queries: `matchMedia`, and its `change` events. */
const queriesOf = (window) => ({
    matches: (query) => window.matchMedia(query).matches,
    listen: (query, listener) => {
        const list = window.matchMedia(query);
        const changed = (event) => listener(event.matches);
        list.addEventListener("change", changed);
        return () => list.removeEventListener("change", changed);
    }
});
/** The page's frame clock, motion preferences and announcer, on the window the layer is built in. */
export const layer = /*#__PURE__*/ Layer.unwrap(
/*#__PURE__*/ Effect.suspend(() => {
    const window = globalThis.window;
    if (window === undefined)
        return Effect.die("Layers.browser is a page's preset: it needs a window");
    return Effect.succeed(Layer.mergeAll(FrameClock.layerUi(framesOf(window)), Motion.layerUi(queriesOf(window)), Announcer.layerOn(window.document)));
}));
