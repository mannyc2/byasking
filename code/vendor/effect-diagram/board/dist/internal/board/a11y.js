/**
 * What a board or a stage says aloud for a reader of assistive technology: an `Announcer` each tells when a part is
 * selected, picked up, moves to a target, lands or goes home, and when the camera zooms (`words.ts`). A host provides
 * one: a page's live regions (`Layers.browser`), a ref a view shows (`layerRef`), a test's recorder (`layerRecorder`).
 * Given none, a board speaks through its own, `layerRef` over a ref its view's live region shows, and a stage says
 * nothing. Announcements are throttled per key (Zag's live region): a key says at most one thing every 250 ms, the
 * latest of a burst said when its window ends, so a keyboard drag over ten targets says where it is without a queue of
 * stale words. Salvaged from `v2/p4-board`'s `A11y.ts`; public as `A11y` (`../../A11y.ts`).
 */
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as SubscriptionRef from "effect/SubscriptionRef";
/** The ms a key waits between two announcements. */
export const WINDOW_MS = 250;
/** Says things aloud for a reader (`announce`), throttled per key. */
export class Announcer extends /*#__PURE__*/ Context.Service()("~effect-diagram/board/A11y/Announcer") {
}
/**
 * An announcer that hands each announcement to `say` (a live region's setter, a log), throttled per key: the first of
 * a key is said at once, then the key waits `WINDOW_MS`; what arrives meanwhile replaces what is waiting, and the
 * latest is said when the window ends. The waits run in `scope`.
 */
export const make = (say) => Effect.gen(function* () {
    const scope = yield* Effect.scope;
    const windows = yield* Ref.make(new Map());
    const close = (key) => Effect.gen(function* () {
        yield* Effect.sleep(WINDOW_MS);
        const now = yield* Clock.currentTimeMillis;
        const waiting = yield* Ref.modify(windows, (m) => {
            const w = m.get(key);
            const next = new Map(m);
            if (w?.pending === undefined) {
                next.delete(key);
                return [undefined, next];
            }
            next.set(key, { pending: undefined });
            return [w.pending, next];
        });
        if (waiting === undefined)
            return;
        yield* say({ ...waiting, at: now });
        yield* close(key);
    });
    const announce = (message, options) => Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const key = options?.key ?? "board";
        const said = { message, level: options?.level ?? "polite", key, at: now };
        // The key's window opens and its close is forked in one step no interrupt splits, before anything is said: a
        // say interrupted leaves the close to free the key. p4 forked the close once `say` returned, and an
        // interrupted say held the key for good.
        const open = yield* Effect.uninterruptible(Effect.gen(function* () {
            const opened = yield* Ref.modify(windows, (m) => {
                const next = new Map(m);
                next.set(key, { pending: m.has(key) ? said : undefined });
                return [!m.has(key), next];
            });
            if (opened)
                yield* Effect.forkIn(close(key), scope);
            return opened;
        }));
        if (open)
            yield* say(said);
    });
    return { announce };
});
/** An announcer that writes the latest announcement to `ref`: what a page's live region shows. */
export const layerRef = (ref) => Layer.effect(Announcer, Effect.map(make((a) => SubscriptionRef.set(ref, a)), Announcer.of));
/** A test's recorder of announcements: everything said, in order, with the same throttle a page's has. */
export class AnnouncementLog extends /*#__PURE__*/ Context.Service()("~effect-diagram/board/A11y/AnnouncementLog") {
}
/** An announcer that keeps everything it says (`AnnouncementLog`), throttled as a page's is. */
export const layerRecorder = /*#__PURE__*/ Layer.effectContext(
/*#__PURE__*/ Effect.gen(function* () {
    const log = yield* Ref.make([]);
    const announcer = yield* make((a) => Ref.update(log, (all) => [...all, a]));
    return Context.make(Announcer, Announcer.of(announcer)).pipe(Context.add(AnnouncementLog, AnnouncementLog.of({ said: Ref.get(log) })));
}));
/** Says `message` through the announcer in context, if there is one; nothing otherwise. */
export const announce = (message, options) => Effect.flatMap(Effect.serviceOption(Announcer), (o) => Option.match(o, { onNone: () => Effect.void, onSome: (a) => a.announce(message, options) }));
