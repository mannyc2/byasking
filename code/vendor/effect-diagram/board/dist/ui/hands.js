import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Mount } from "effect/ui";
import { TrackGestures } from "./board/gestures.js";
/**
 * An issued gesture mount's args, read as the mount reads them: a `wheelBehavior` it does not know is none given.
 * @stability unstable
 */
export const argsOf = (args) => {
    const given = typeof args === "object" && args !== null && "wheelBehavior" in args ? args.wheelBehavior : undefined;
    return { wheelBehavior: given === "zoom" || given === "pan" || given === "none" ? given : undefined };
};
/**
 * Whether the test has a DOM whose events a gesture mount hears: happy-dom's, or a browser's.
 * @stability unstable
 */
export const hasDom = () => typeof document !== "undefined" && typeof PointerEvent === "function" && typeof WheelEvent === "function";
/**
 * A pointer's event as Chrome fires it, `button` and `buttons` as given, and the events merged into it where given
 * (`getCoalescedEvents`): a leave does not bubble.
 */
const pointerEvent = (type, pointer, at, button, buttons, coalesced) => new PointerEvent(type, {
    clientX: at.x,
    clientY: at.y,
    pointerId: pointer.id,
    pointerType: pointer.type,
    isPrimary: pointer.primary,
    button,
    buttons,
    bubbles: type !== "pointerleave",
    cancelable: true,
    composed: true,
    ...(coalesced === undefined ? {} : { coalescedEvents: [...coalesced] })
});
/** The mouse: the first pointer, and primary, but in a `click`, which Chrome fires as no primary pointer's. */
const mouse = (type, at, button, buttons, coalesced) => pointerEvent(type, { id: 1, type: "mouse", primary: type !== "click" }, at, button, buttons, coalesced);
/** An event stamped as happening at `t` on the page's clock (`performance.now()`), as a browser stamps it. */
const stamped = (e, t) => Object.defineProperty(e, "timeStamp", { value: t });
/**
 * A move with the main button held as Chrome fires it: stamped now, it lists each point merged into it, stamped
 * `before` ms earlier, and then its own, stamped as it is (`getCoalescedEvents`).
 */
const pressedMove = (at, merged) => {
    const now = performance.now();
    const moved = (to, t) => stamped(mouse("pointermove", to, -1, 1), t);
    const coalesced = [...Array.map(merged, (m) => moved(m.at, now - m.before)), moved(at, now)];
    return stamped(mouse("pointermove", at, -1, 1, coalesced), now);
};
/** Two fingers, as Chrome numbers them after the mouse: the first primary. */
const FINGERS = [
    { id: 2, type: "touch", primary: true },
    { id: 3, type: "touch", primary: false }
];
/** A pinch's fingers start this far apart, one above its point and one below, and spread in this many moves each. */
const PINCH_GAP = 100;
const PINCH_STEPS = 4;
/**
 * The wheel as Chrome fires it, `by` px across and down, with Control or Command held (`key`) or neither, a
 * `MouseEvent` carrying its point and keys: happy-dom's `WheelEvent` is a `UIEvent` that keeps only the deltas, so
 * where the point or a key is missing it is set on it.
 */
const wheelEvent = (at, by, key) => {
    const ctrlKey = key === "Control";
    const metaKey = key === "Command";
    const init = { clientX: at.x, clientY: at.y, deltaX: by.x, deltaY: by.y, deltaMode: 0, ctrlKey, metaKey };
    const e = new WheelEvent("wheel", { ...init, bubbles: true, cancelable: true, composed: true });
    const kept = e.ctrlKey === ctrlKey && e.metaKey === metaKey && e.clientX === at.x && e.clientY === at.y;
    return kept ? e : Object.defineProperties(e, {
        clientX: { value: at.x, configurable: true },
        clientY: { value: at.y, configurable: true },
        ctrlKey: { value: ctrlKey },
        metaKey: { value: metaKey },
        shiftKey: { value: false },
        altKey: { value: false }
    });
};
/**
 * The hands' box, for the scope's life: the view's gesture mount runs on it with the args `args` reads, followed as
 * they change, and what it reports goes to `forward`, on the test's scheduler, which `TestHost.settle` drains.
 * `drawnAt` is the style the view drew its topmost mark at a point with, as a browser hits the drawing there, or
 * `undefined` over nothing: a finger's press is fired at an element in the box so drawn. `viewport` is the view's size
 * now, in view px: the box's on the screen.
 * @stability unstable
 */
export const make = (forward, args, drawnAt, viewport) => Effect.gen(function* () {
    // In the document, as the view's box is, so what is drawn in it has a computed style (`touch-action`).
    const node = yield* Effect.acquireRelease(Effect.sync(() => document.body.appendChild(document.createElement("div"))), (box) => Effect.sync(() => box.remove()));
    const given = yield* SubscriptionRef.make(args());
    yield* Effect.forkScoped(Mount.run(TrackGestures, {
        node,
        args: args(),
        changes: SubscriptionRef.changes(given),
        send: (gesture) => Effect.sync(() => forward(gesture))
    }), { startImmediately: true });
    let mouseAt;
    // How far the page has scrolled: the box as far up and left on the screen, so each event's point shows there.
    let scrolled = { x: 0, y: 0 };
    // The box on the screen: the view's size now, as far up and left as the page has scrolled.
    Object.defineProperty(node, "getBoundingClientRect", {
        value: () => {
            const size = viewport();
            return new DOMRect(-scrolled.x, -scrolled.y, size.width, size.height);
        },
        configurable: true
    });
    // A view point's event at the screen's point: as far up and left as the page scrolled. Chrome cancels a touch the
    // page takes at the page's (0, 0), wherever it has scrolled.
    const onScreen = (e) => {
        if ((scrolled.x === 0 && scrolled.y === 0) || !(e instanceof MouseEvent) || e.type === "pointercancel")
            return;
        Object.defineProperties(e, {
            clientX: { value: e.clientX - scrolled.x, configurable: true },
            clientY: { value: e.clientY - scrolled.y, configurable: true }
        });
        if (e instanceof PointerEvent) {
            for (const c of e.getCoalescedEvents())
                onScreen(c);
        }
    };
    // The capture a press takes shows at the next pointer event; a release with no move between is a click. The mouse
    // holds its press (`holding`) from its press to its release.
    let capturing = false;
    let still = false;
    let holding = false;
    // Whether a view point is on the box, as it is now.
    const onBox = (at) => {
        const size = viewport();
        return at !== undefined && at.x >= 0 && at.x < size.width && at.y >= 0 && at.y < size.height;
    };
    let finger;
    // What a finger lands on: an element in the box, drawn as the view drew what is under it, there for its press.
    const landing = (at) => {
        const under = document.createElement("span");
        const style = drawnAt(at);
        if (style !== undefined)
            under.setAttribute("style", style);
        node.append(under);
        return under;
    };
    const fire = (events) => Effect.andThen(SubscriptionRef.set(given, args()), Effect.sync(() => {
        for (const e of events) {
            onScreen(e instanceof Event ? e : e.press);
            if (e instanceof Event)
                node.dispatchEvent(e);
            else {
                const under = landing(e.landing);
                under.dispatchEvent(e.press);
                under.remove();
            }
        }
    }));
    // Whether the page may take a touch landing at a point for its scroll, as Chrome reads it: nothing drawn there with
    // `touch-action:none`.
    const pageMay = (at) => {
        const under = landing(at);
        const may = getComputedStyle(under).getPropertyValue("touch-action") !== "none";
        under.remove();
        return may;
    };
    // A finger's capture, shown with its first move or its lift.
    const fingerShown = (f, at) => {
        const was = f.captured;
        f.captured = true;
        return was ? [] : [pointerEvent("gotpointercapture", FINGERS[0], at, -1, 1)];
    };
    const to = (at) => {
        const moved = mouseAt === undefined || mouseAt.x !== at.x || mouseAt.y !== at.y;
        const over = !onBox(mouseAt) && onBox(at) ? [mouse("pointerover", at, -1, 0)] : [];
        mouseAt = at;
        return moved ? [...over, mouse("pointermove", at, -1, 0)] : [];
    };
    // What the box hears as the page's scroll moves it under the still mouse, from `was` to `now` of the view: its
    // `pointerout` and `pointerleave` where it has left the mouse, a `pointerover` where it has come under it; nothing
    // while the mouse holds a press, which its capture keeps on the box.
    const crossing = (was, now) => {
        if (holding || onBox(was) === onBox(now))
            return [];
        if (onBox(now))
            return [mouse("pointerover", now, -1, 0)];
        return [mouse("pointerout", now, -1, 0), mouse("pointerleave", now, -1, 0)];
    };
    const shown = (at) => {
        const was = capturing;
        capturing = false;
        return was ? [mouse("gotpointercapture", at, -1, 1)] : [];
    };
    const pressed = (at) => {
        const moved = to(at);
        capturing = true;
        still = true;
        holding = true;
        return [...moved, mouse("pointerdown", at, 0, 1)];
    };
    const released = (at) => {
        mouseAt = at;
        holding = false;
        const click = still ? [mouse("click", at, 0, 0)] : [];
        still = false;
        return [...shown(at), mouse("pointerup", at, 0, 0), mouse("lostpointercapture", at, 0, 0), ...click];
    };
    return {
        press: (at) => fire([...pressed(at), ...released(at)]),
        down: (at) => fire(pressed(at)),
        move: (at, merged = []) => {
            mouseAt = at;
            still = false;
            return fire([...shown(at), pressedMove(at, merged)]);
        },
        up: (at) => fire(released(at)),
        hover: (at) => fire(to(at)),
        wheel: (at, deltaY, key = "Control") => fire([...to(at), wheelEvent(at, { x: 0, y: deltaY }, key)]),
        scroll: (at, by) => fire([...to(at), wheelEvent(at, by, undefined)]),
        pinch: (at, by) => fire(pinched(at, by)),
        touchDown: (at) => Effect.suspend(() => {
            finger = { pageMay: pageMay(at), captured: false, taken: false };
            return fire([{ landing: at, press: pointerEvent("pointerdown", FINGERS[0], at, 0, 1) }]);
        }),
        touchMove: (at) => Effect.suspend(() => {
            const f = finger;
            if (f === undefined || f.taken)
                return Effect.void;
            // The page's scroll takes a touch it may take at its first move: Chrome cancels it at the page's (0, 0).
            f.taken = f.pageMay;
            const taken = f.taken ? lifted(FINGERS[0], { x: 0, y: 0 }, "pointercancel") : [];
            return fire([...fingerShown(f, at), pointerEvent("pointermove", FINGERS[0], at, -1, 1), ...taken]);
        }),
        touchUp: (at) => Effect.suspend(() => {
            const f = finger;
            finger = undefined;
            if (f === undefined || f.taken)
                return Effect.void;
            return fire([...fingerShown(f, at), ...lifted(FINGERS[0], at, "pointerup")]);
        }),
        scrollPage: (by) => Effect.suspend(() => {
            const was = mouseAt;
            const now = was === undefined ? undefined : { x: was.x + by.x, y: was.y + by.y };
            scrolled = { x: scrolled.x + by.x, y: scrolled.y + by.y };
            mouseAt = now;
            return Effect.andThen(fire(was === undefined || now === undefined ? [] : crossing(was, now)), Effect.sync(() => void document.dispatchEvent(new Event("scroll", { bubbles: true }))));
        })
    };
});
/**
 * A finger's end as Chrome fires it: its release (or the page's cancel), the capture lost, and the finger off the
 * screen.
 */
const lifted = (finger, at, end) => Array.map([end, "lostpointercapture", "pointerout", "pointerleave"], (type) => pointerEvent(type, finger, at, 0, 0));
/**
 * Two fingers' events as Chrome fires them for a pinch about a point (`Input.synthesizePinchGesture`): both press, the
 * first above the point and the second below, each at what the view drew where it lands; each move is one finger's,
 * its capture shown at its first; each lift a release that loses the capture and leaves the screen, the second
 * finger's first.
 */
const pinched = (at, by) => {
    const [first, second] = FINGERS;
    const half = (i) => (PINCH_GAP / 2) * (1 + ((by - 1) * i) / PINCH_STEPS);
    const above = (i) => ({ x: at.x, y: at.y - half(i) });
    const below = (i) => ({ x: at.x, y: at.y + half(i) });
    const moved = (finger, to, i) => [
        ...(i === 1 ? [pointerEvent("gotpointercapture", finger, to, -1, 1)] : []),
        pointerEvent("pointermove", finger, to, -1, 1)
    ];
    const steps = Array.flatMap(Array.range(1, PINCH_STEPS), (i) => [
        ...moved(first, above(i), i),
        ...moved(second, below(i), i)
    ]);
    return [
        { landing: above(0), press: pointerEvent("pointerdown", first, above(0), 0, 1) },
        { landing: below(0), press: pointerEvent("pointerdown", second, below(0), 0, 1) },
        ...steps,
        ...lifted(second, below(PINCH_STEPS), "pointerup"),
        ...lifted(first, above(PINCH_STEPS), "pointerup")
    ];
};
