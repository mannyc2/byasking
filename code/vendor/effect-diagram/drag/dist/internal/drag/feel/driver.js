import * as Units from "@effect-diagram/scene/Units";
/** A feel's numbers out of their units. */
export const feelOf = (config) => ({
    admitPx: Units.value(config.admitPx),
    stickinessPx: Units.value(config.stickinessPx),
    farPx: Units.value(config.farPx),
    jitterPx: Units.value(config.jitterPx),
    admitMs: Units.value(config.admitMs)
});
