import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Capture, Input, PageClock, Screen } from "./hostTypes.js";
import type { Point } from "./pageTypes.js";
import type { Contact } from "./scriptTypes.js";
/** One thing a fake host was asked. */
export type Call = {
    readonly _tag: "Hold";
} | {
    readonly _tag: "Step";
    readonly time: number;
} | {
    readonly _tag: "Show";
    readonly frame: number;
    readonly time: number;
    readonly scroll: number;
} | {
    readonly _tag: "Perform";
    readonly contact: Contact;
} | {
    readonly _tag: "Move";
    readonly point: Point;
} | {
    readonly _tag: "Capture";
    readonly frame: number;
} | {
    readonly _tag: "Release";
};
/** Which services a fake host offers besides its screen. */
export interface FakeOptions {
    readonly input?: boolean | undefined;
    readonly pageClock?: boolean | undefined;
    readonly capture?: boolean | undefined;
}
/** A fake host: its layer, and what it was asked, in order. */
export interface Recorder {
    readonly layer: Layer.Layer<Screen | Input | PageClock | Capture>;
    readonly calls: Effect.Effect<ReadonlyArray<Call>>;
}
/** A host that records every call: a screen always, and input, a page clock and capture unless told not to. */
export declare const recorder: (options?: FakeOptions) => Effect.Effect<Recorder>;
