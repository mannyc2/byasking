import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import * as SubscriptionRef from "effect/SubscriptionRef";
/** How loud an announcement is: `polite` waits for the reader's pause, `assertive` interrupts. */
export type Level = "polite" | "assertive";
/** How to say something: its level (`polite`), and its key, which throttles announcements that share it. */
export interface AnnounceOptions {
    readonly level?: Level | undefined;
    readonly key?: string | undefined;
}
/** One thing said: its words, level, key and when, in ms on the `Clock`. */
export interface Announcement {
    readonly message: string;
    readonly level: Level;
    readonly key: string;
    readonly at: number;
}
/** The ms a key waits between two announcements. */
export declare const WINDOW_MS = 250;
declare const Announcer_base: Context.ServiceClass<Announcer, "~effect-diagram/board/A11y/Announcer", {
    readonly announce: (message: string, options?: AnnounceOptions) => Effect.Effect<void>;
}>;
/** Says things aloud for a reader (`announce`), throttled per key. */
export declare class Announcer extends /*#__PURE__*/ Announcer_base {
}
/**
 * An announcer that hands each announcement to `say` (a live region's setter, a log), throttled per key: the first of
 * a key is said at once, then the key waits `WINDOW_MS`; what arrives meanwhile replaces what is waiting, and the
 * latest is said when the window ends. The waits run in `scope`.
 */
export declare const make: (say: (announcement: Announcement) => Effect.Effect<void>) => Effect.Effect<Announcer["Service"], never, Scope.Scope>;
/** An announcer that writes the latest announcement to `ref`: what a page's live region shows. */
export declare const layerRef: (ref: SubscriptionRef.SubscriptionRef<Announcement | undefined>) => Layer.Layer<Announcer>;
declare const AnnouncementLog_base: Context.ServiceClass<AnnouncementLog, "~effect-diagram/board/A11y/AnnouncementLog", {
    readonly said: Effect.Effect<ReadonlyArray<Announcement>>;
}>;
/** A test's recorder of announcements: everything said, in order, with the same throttle a page's has. */
export declare class AnnouncementLog extends /*#__PURE__*/ AnnouncementLog_base {
}
/** An announcer that keeps everything it says (`AnnouncementLog`), throttled as a page's is. */
export declare const layerRecorder: Layer.Layer<Announcer | AnnouncementLog>;
/** Says `message` through the announcer in context, if there is one; nothing otherwise. */
export declare const announce: (message: string, options?: AnnounceOptions) => Effect.Effect<void>;
export {};
