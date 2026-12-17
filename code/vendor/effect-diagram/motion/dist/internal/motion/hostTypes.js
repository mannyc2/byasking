/**
 * What a film needs a page to do, as services a host provides as layers (DESIGN-3 §15). No browser code: a recorded
 * page, a board, the docs site, a browser driven from outside and a test are each a set of layers over these. The
 * public `Host` re-exports them.
 */
import * as Context from "effect/Context";
import * as Schema from "effect/Schema";
/** A host could not show, perform or capture: which, and why. */
export class HostError extends /*#__PURE__*/ Schema.TaggedError()("HostError", {
    operation: /*#__PURE__*/ Schema.Literals([
        "show",
        "perform",
        "move",
        "hold",
        "step",
        "release",
        "capture",
        "changes"
    ]),
    reason: Schema.String
}) {
}
/** Shows a frame: the picture over the page, the page's scroll, and the poses of its elements. */
export class Screen extends /*#__PURE__*/ Context.Service()("effect-diagram/Host/Screen") {
}
/**
 * Performs a contact as the page's own input: a hover, a press with its clicks, a grip, a release, typing, a scroll.
 * While something is held, `move` takes the held point once a frame, so the page answers a drag as it would a person.
 */
export class Input extends /*#__PURE__*/ Context.Service()("effect-diagram/Host/Input") {
}
/** Holds the page's own time (its timers, animations and clock), steps it to a time, and lets it go. */
export class PageClock extends /*#__PURE__*/ Context.Service()("effect-diagram/Host/PageClock") {
}
/** Gives the page as shown, as an image's bytes. */
export class Capture extends /*#__PURE__*/ Context.Service()("effect-diagram/Host/Capture") {
}
/** Says when a change to a part next shows on screen: the page's time then. */
export class Changes extends /*#__PURE__*/ Context.Service()("effect-diagram/Host/Changes") {
}
