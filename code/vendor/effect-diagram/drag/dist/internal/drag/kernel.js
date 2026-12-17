/** A frame, ms. */
export const FRAME_MS = 1000 / 60;
/** The longest a drag goes without a render landing, ms, while renders cost less. */
export const PROGRESS_MS = 100;
/** The drag every caller gets. */
export const defaultKernel = {
    admission: (moved, admit) => Math.min(moved, admit / 3),
    hysteresis: true,
    pointerSeq: (sample) => sample.seq,
    varyId: (id) => id,
    matched: (sample) => [...(sample.coalesced ?? []), { at: sample.at, t: sample.t }],
    drawFrom: (_press, epoch) => epoch,
    regrab: true,
    writeStatus: (before, after) => before !== after,
    reflow: true,
    interrupts: (elapsed, cost, sinceLanding) => elapsed < cost / 2 && cost - elapsed >= FRAME_MS && sinceLanding + cost <= PROGRESS_MS,
    fadeIn: true
};
