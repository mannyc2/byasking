/**
 * The buffers of a video's raw frames, reused: a drawn frame's buffer is leased to every frame that shows it (a repeat
 * shows the one before's), given back once the last lets go, and handed to the session to draw a later frame into,
 * up to a few at a time. Plain.
 */
import * as Effect from "effect/Effect";
/**
 * Buffers given back by released frames, for the frames still to draw: at most `most`. A buffer a session did not
 * fill is kept for the next frame (`give`); one it took over and filled comes back with the frame. `show` leases each
 * frame its buffer: a drawn one (a raster) its own, a repeat (none) the one before's; `none` is the lease before the
 * first frame.
 */
export const leases = (most) => {
    const free = [];
    const sizes = new Map();
    const give = (data) => {
        if (data.byteLength > 0 && free.length < most)
            free.push(data);
    };
    const letGo = (lease) => {
        lease.holds--;
        if (lease.holds === 0)
            give(lease.data);
    };
    const show = (before, raster) => {
        const lease = raster === undefined ? before : { data: raster.data, holds: 1 };
        if (raster !== undefined) {
            sizes.set(lease, raster);
            sizes.delete(before);
            letGo(before);
        }
        const size = sizes.get(lease) ?? { width: 0, height: 0 };
        lease.holds++;
        let held = true;
        const release = Effect.sync(() => {
            if (!held)
                return;
            held = false;
            letGo(lease);
        });
        return [lease, { data: lease.data, width: size.width, height: size.height, release }];
    };
    const none = { data: new Uint8Array(0), holds: 1 };
    return { take: () => free.pop(), give, show, none };
};
