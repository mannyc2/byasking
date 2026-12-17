import { fontOf } from "@effect-diagram/core/kit/Draw";
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as String from "effect/String";
import { BLOCKS } from "./kinds.js";
export { BLOCKS, STEPS } from "./kinds.js";
/** Whether a step is a block: narrowing on `type` cannot tell, as a branch's and an activation's are unions too. */
export const isBlock = (s) => BLOCKS.has(s.type);
/** Walks steps with an open block stack, popping blocks whose id differs from `s.in` and closing the rest at end. */
export const walkSteps = (steps, keys, open, close, visit) => {
    const pop = () => {
        const f = open.pop();
        if (f !== undefined)
            close(f);
    };
    for (const [i, s] of steps.entries()) {
        while (open.length > 0 && open.at(-1)?.step.id !== s.in)
            pop();
        visit(s, i, `steps/${keys[i]}`);
    }
    while (open.length > 0)
        pop();
};
// Sizes in px, on the look's 4 px grid where they can be (r11's sequence mock). A block's or branch's first row
// (`OPEN`) runs past its tag and label: the frame starts 6 px up, the tag 10 px into it.
export const HEAD_PAD = 16;
export const HEAD_BLOCK = 10;
export const AFTER_HEADS = 22;
export const LABEL_GAP = 7;
export const ROW_GAP = 20;
export const NO_LABEL = 8;
export const START = 16;
export const END = 28;
export const BAR_STEP = 4;
export const BAR_MIN = 14;
export const NOTE_INLINE = 12;
export const NOTE_GAP = 12;
export const NOTE_OVER = 16;
export const FRAME_PAD = 24;
export const FRAME_NEST = 10;
export const FRAME_TOP = 6;
export const CLOSE_H = 14;
export const OPEN = 18;
export const BOX_PAD = 12;
export const INSET = 22;
export const CROSS_DROP = 12;
export const GLYPH = 34;
export const GLYPH_GAP = 4;
export const STACK = 5;
export const CAP = 7;
export const SELF_W = 32;
export const SELF_H = 20;
export const BAR = 10;
export const NOTE_PAD = 8;
export const TAG_H = 20;
export const TAG_PAD = 7;
export const BADGE_H = 20;
export const CENTRAL_R = 4;
/** The type scale as sequence uses it (r11): heads 600, requests 500, replies 400, tags and numbers 12 px. */
export const fontsOf = (m) => ({
    head: fontOf(m, "label", { weight: 600 }),
    request: fontOf(m, "body", { weight: 500 }),
    reply: fontOf(m, "body", { weight: 400 }),
    note: fontOf(m, "body", { weight: 400 }),
    tag: fontOf(m, "caption", { weight: 600 }),
    frame: fontOf(m, "label", { weight: 500 }),
    number: fontOf(m, "caption", { weight: 600 }),
    title: fontOf(m, "title", { weight: 600 }),
    caption: fontOf(m, "caption", { weight: 500 })
});
/**
 * Each message's number (by index) and the autonumber step it comes from. An autonumber step is drawn as the digits
 * it numbers; one that numbers nothing (or turns numbering off) is reported, since it has no mark of its own.
 */
export const numbering = (model, keys) => {
    const of = new Map();
    const problems = [];
    let num = { current: 1, step: 1, visible: false, by: undefined, used: true };
    const done = () => {
        if (num.used || num.by === undefined)
            return;
        const message = `the autonumber step ${String.slice(num.by, 6)} numbers no message; it has no mark of its own`;
        problems.push(Problem.make("omitted", `/${num.by}`, message));
    };
    Array.forEach(model.steps, (s, i) => {
        if (s.type === "autonumber") {
            done();
            const visible = s.off !== true;
            num = { current: s.start ?? num.current, step: s.step ?? num.step, visible, by: `steps/${keys[i]}`, used: false };
        }
        else if (s.type === "message") {
            if (num.visible || model.options?.numbered === true) {
                of.set(i, { number: globalThis.String(num.current), by: num.visible ? num.by : undefined });
            }
            num = { ...num, current: Number.round(num.current + num.step, 2), used: num.used || num.visible };
        }
    });
    done();
    return { of, problems };
};
/** Who each step names. */
export const usedOf = (model) => {
    const of = (s) => (s.type === "message" ? [s.from, s.to] : "participant" in s ? [s.participant] : []);
    return new Set(Array.flatMap(model.steps, (s) => (s.type === "note" ? [s.at, s.and ?? s.at] : of(s))));
};
export const item = (id, x, y, width, height) => ({
    id,
    x,
    y,
    width,
    height
});
export const first = (L) => L.cols[0]?.key ?? "participants";
export const yOnly = (L, id, height) => item(id, { on: first(L) }, { on: id, side: "after", gap: 0 }, 0, height);
/** Boxes no drawn participant stands in: not drawn, and said. */
export const emptyBoxes = (model, drawn) => Array.flatMap(model.boxes ?? [], (b) => Array.some(drawn, (p) => p.box === b.id)
    ? []
    : [
        Problem.make("omitted", Part.pointer(["boxes", b.id]), `the box ${b.id} holds no participant drawn; it is not drawn`)
    ]);
/** A number's pill: as wide as its digits, at least round. */
export const badgeWidth = (context, font, number) => Math.max(BADGE_H, context.measure({ text: number, font }).width + 10);
