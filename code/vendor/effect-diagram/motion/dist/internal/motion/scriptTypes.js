/**
 * The vocabulary `Script`, `Move` and `Manner` share with their implementation: the facts every actor understands, an
 * actor and its seams, a move's keys, and a line with what it reports. None of the facts names a body: how a body
 * presses, lands or reaches is its manner's. The public modules re-export these.
 */
import * as Patch from "@effect-diagram/doc/Patch";
import * as Context from "effect/Context";
import * as Rational from "effect/Rational";
import * as Schema from "effect/Schema";
import { Part, Point } from "./pageTypes.js";
const id = /*#__PURE__*/ Schema.optionalKey(
/*#__PURE__*/ Schema.String.annotate({
    description: "Repeated by the fact's moments and contacts: a tool call's id."
}));
const way = /*#__PURE__*/ Schema.optionalKey(
/*#__PURE__*/ Schema.String.annotate({
    description: "A way of moving the actor's manner offers, by name: pound, flip, hop."
}));
/** The actor is on a part of the page, beside or over another. A state. */
export const Arrived = /*#__PURE__*/ Schema.TaggedStruct("Arrived", {
    on: Part,
    near: /*#__PURE__*/ Schema.optionalKey(Part),
    over: /*#__PURE__*/ Schema.optionalKey(Part),
    by: way,
    id
}).annotate({
    description: "The actor is on a part of the page, beside or over another. A state."
});
/** One of the actor's layers holds a named pose, aimed at a part if one is given (`camera` is the viewer). A state. */
export const Posed = /*#__PURE__*/ Schema.TaggedStruct("Posed", {
    name: /*#__PURE__*/ Schema.String.annotate({ description: "One of the actor's own pose names." }),
    toward: /*#__PURE__*/ Schema.optionalKey(Part),
    id
}).annotate({
    description: "One of the actor's layers holds a named pose, aimed at a part if one is given (camera is the viewer). A state."
});
/** The actor's model has this change: a trim to a number, a node added to a flowchart. A state. */
export const Patched = /*#__PURE__*/ Schema.TaggedStruct("Patched", { patch: Patch.Patch, id }).annotate({
    description: "The actor's model has this change, as JSON Patch: a trim to a number, a node added to a flowchart. A state."
});
/** The actor is drawn in this look. A state. */
export const Restyled = /*#__PURE__*/ Schema.TaggedStruct("Restyled", { look: Schema.String, id }).annotate({
    description: "The actor is drawn in this look. A state."
});
/** The actor is over a part. A contact. */
export const Hovered = /*#__PURE__*/ Schema.TaggedStruct("Hovered", { part: Part, id }).annotate({
    description: "The actor is over a part. A contact."
});
/** The actor has pressed a part, `clicks` times at once (1 unless given). A contact. */
export const Pressed = /*#__PURE__*/ Schema.TaggedStruct("Pressed", {
    part: Part,
    clicks: /*#__PURE__*/ Schema.optionalKey(
    /*#__PURE__*/ Schema.Int.check(/*#__PURE__*/ Schema.isBetween({ minimum: 1, maximum: 3 }))),
    by: way,
    id
}).annotate({
    description: "The actor has pressed a part, clicks times at once (1 unless given). A contact."
});
/** The actor holds a part. A contact: a grip. */
export const Held = /*#__PURE__*/ Schema.TaggedStruct("Held", { part: Part, id }).annotate({
    description: "The actor holds a part. A contact: a grip."
});
/** What the actor held is in this state: in a part, or at a value. A contact: a release. */
export const Dropped = /*#__PURE__*/ Schema.TaggedStruct("Dropped", {
    part: Part,
    into: /*#__PURE__*/ Schema.optionalKey(Part),
    at: /*#__PURE__*/ Schema.optionalKey(Schema.Finite),
    id
}).annotate({
    description: "What the actor held is in this state: in a part, or at a value. A contact: a release."
});
/** The text is in a part. A contact. */
export const Typed = /*#__PURE__*/ Schema.TaggedStruct("Typed", { part: Part, text: Schema.String, id }).annotate({
    description: "The text is in a part. A contact."
});
/** The page shows this part. A contact. */
export const Scrolled = /*#__PURE__*/ Schema.TaggedStruct("Scrolled", { to: Part, id }).annotate({
    description: "The page shows this part. A contact."
});
/** The facts every actor understands, one tagged union. An actor may add its own beside them. */
export const Fact = /*#__PURE__*/ Schema.Union([
    Arrived,
    Posed,
    Patched,
    Restyled,
    Hovered,
    Pressed,
    Held,
    Dropped,
    Typed,
    Scrolled
]).pipe(/*#__PURE__*/ Schema.toTaggedUnion("_tag"));
/** The facts that are inputs to a page: each is a contact, on the frame of the moment its actor's manner names. */
export const ContactFact = /*#__PURE__*/ Schema.Union([Hovered, Pressed, Held, Dropped, Typed, Scrolled]).pipe(
/*#__PURE__*/ Schema.toTaggedUnion("_tag"));
/** The film's frame rate, exact: 30000/1001 is a `Rational`. A film provides it once; it is 60 unless provided. */
export class FrameRate extends /*#__PURE__*/ Context.Reference("effect-diagram/Script/FrameRate", {
    defaultValue: () => Rational.makeUnsafe(60n, 1n)
}) {
}
/** A frame's number, never taken for a time. */
export const Frame = /*#__PURE__*/ Schema.Int.check(/*#__PURE__*/ Schema.isGreaterThanOrEqualTo(0)).pipe(
/*#__PURE__*/ Schema.brand("Frame"));
/** A named moment of a line: a landing, a contact, a takeoff, with where its point was and how fast it came. */
export const Moment = /*#__PURE__*/ Schema.Struct({
    /** The key's name, or `start` for the start of a move. */
    name: Schema.String,
    /** The index of the fact whose move it is in. */
    fact: Schema.Int,
    id,
    time: Schema.DurationFromMillis,
    frame: Frame,
    /** Whether its fact's time pinned it. */
    pinned: Schema.Boolean,
    /** The actor's point the key names, on the page. */
    point: /*#__PURE__*/ Schema.optionalKey(Point),
    /** How fast that point arrived, in px a second. */
    speed: Schema.Finite
}).annotate({ identifier: "Moment" });
/** A contact: an input on its frame, the actor's point that makes it, and how hard (the point's speed, px a second). */
export const Contact = /*#__PURE__*/ Schema.Struct({
    fact: ContactFact,
    index: Schema.Int,
    time: Schema.DurationFromMillis,
    frame: Frame,
    point: /*#__PURE__*/ Schema.optionalKey(Point),
    /** The actor's named point that makes it, when its key names one: a corner, the base, a hand. */
    with: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    force: Schema.Finite
}).annotate({ identifier: "Contact" });
/**
 * A fact's move on the body's track: when the actor leaves and when it lands, and the part its fact names (the part
 * it arrives over, beside or on, presses, drops into or scrolls to). What a camera frames as the action, and a contact
 * sheet's spans.
 */
export const Span = /*#__PURE__*/ Schema.Struct({
    fact: Schema.Int,
    id,
    start: Schema.DurationFromMillis,
    end: Schema.DurationFromMillis,
    part: /*#__PURE__*/ Schema.optionalKey(Part)
}).annotate({ identifier: "Span" });
/** A part the page doesn't have. */
export class UnknownPart extends /*#__PURE__*/ Schema.TaggedError()("UnknownPart", {
    part: Schema.String
}) {
}
/** A pose the actor doesn't have. */
export class UnknownPose extends /*#__PURE__*/ Schema.TaggedError()("UnknownPose", {
    pose: Schema.String
}) {
}
/** A way of moving (`by`) the actor's manner doesn't offer. */
export class UnknownWay extends /*#__PURE__*/ Schema.TaggedError()("UnknownWay", {
    way: Schema.String
}) {
}
/** A fact the actor doesn't understand. */
export class UnknownFact extends /*#__PURE__*/ Schema.TaggedError()("UnknownFact", {
    fact: Schema.String
}) {
}
/** A state the actor can't reach: a key fails its check, or a reach can't be solved. */
// @effect-diagnostics-next-line schemaClassMissingBrand:off -- drag's own `Unreachable` (`Drag.solve`, `Drag.targetOf`) must stay assignable to this one, so a script's seam that solves a drag fails as it did
export class Unreachable extends /*#__PURE__*/ Schema.TaggedError()("Unreachable", {
    reason: Schema.String
}) {
}
/** A state the fact would make that the actor's Schema rejects: a patch that doesn't hold. */
export class InvalidState extends /*#__PURE__*/ Schema.TaggedError()("InvalidState", {
    reason: Schema.String
}) {
}
