import * as Effect from "effect/Effect";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { copied, isDark } from "../copy.js";
/**
 * Copy as an image: Control or Command with C on the board puts its picture on the clipboard as the PNG `png` makes,
 * such as `Png.write` with the page's `Rasterizer` and `Text.Fonts` provided, at the screen's scale and in the board's
 * scheme; the live region says whether it was copied. A page that never copies loads no rasterizer.
 * @stability experimental
 */
export const copy = (png) => ({
    id: "copy",
    chord: (key, adapter, scheme) => key !== "c" ? undefined : Effect.suspend(() => {
        const options = {
            scale: globalThis.devicePixelRatio || 2,
            scheme: isDark(scheme) ? "dark" : "light",
            look: SubscriptionRef.getUnsafe(adapter.state).look
        };
        return copied(() => png(adapter.onScreen(), options));
    })
});
