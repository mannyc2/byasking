/**
 * What a film needs a page to do, as services a host provides as layers (DESIGN-3 §15). No browser code: a recorded
 * page, a board, the docs site, a browser driven from outside and a test are each a set of layers over these. The
 * public `Host` re-exports them.
 */
import * as Context from "effect/Context";
import type * as Duration from "effect/Duration";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Frame } from "./filmTypes.js";
import type { Part, Point } from "./pageTypes.js";
import type { Contact } from "./scriptTypes.js";
declare const HostError_base: Schema.Class<HostError, Schema.TaggedStruct<"HostError", {
    readonly operation: Schema.Literals<readonly ["show", "perform", "move", "hold", "step", "release", "capture", "changes"]>;
    readonly reason: Schema.String;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/motion/HostError": unique symbol;
}>;
/** A host could not show, perform or capture: which, and why. */
export declare class HostError extends /*#__PURE__*/ HostError_base {
}
declare const Screen_base: Context.ServiceClass<Screen, "effect-diagram/Host/Screen", {
    readonly show: (frame: Frame) => Effect.Effect<void, HostError>;
}>;
/** Shows a frame: the picture over the page, the page's scroll, and the poses of its elements. */
export declare class Screen extends /*#__PURE__*/ Screen_base {
}
declare const Input_base: Context.ServiceClass<Input, "effect-diagram/Host/Input", {
    readonly perform: (contact: Contact) => Effect.Effect<void, HostError>;
    readonly move: (point: Point) => Effect.Effect<void, HostError>;
}>;
/**
 * Performs a contact as the page's own input: a hover, a press with its clicks, a grip, a release, typing, a scroll.
 * While something is held, `move` takes the held point once a frame, so the page answers a drag as it would a person.
 */
export declare class Input extends /*#__PURE__*/ Input_base {
}
declare const PageClock_base: Context.ServiceClass<PageClock, "effect-diagram/Host/PageClock", {
    readonly hold: Effect.Effect<void, HostError>;
    readonly step: (to: Duration.Duration) => Effect.Effect<void, HostError>;
    readonly release: Effect.Effect<void, HostError>;
}>;
/** Holds the page's own time (its timers, animations and clock), steps it to a time, and lets it go. */
export declare class PageClock extends /*#__PURE__*/ PageClock_base {
}
declare const Capture_base: Context.ServiceClass<Capture, "effect-diagram/Host/Capture", {
    readonly capture: (frame: Frame) => Effect.Effect<Uint8Array, HostError>;
}>;
/** Gives the page as shown, as an image's bytes. */
export declare class Capture extends /*#__PURE__*/ Capture_base {
}
declare const Changes_base: Context.ServiceClass<Changes, "effect-diagram/Host/Changes", {
    readonly next: (part: Part) => Effect.Effect<Duration.Duration, HostError>;
}>;
/** Says when a change to a part next shows on screen: the page's time then. */
export declare class Changes extends /*#__PURE__*/ Changes_base {
}
/** What a host offers besides its screen, as `Agent.capabilities` lists a server's. */
export interface Offers {
    readonly input: boolean;
    readonly pageClock: boolean;
    readonly capture: boolean;
    readonly changes: boolean;
}
export {};
