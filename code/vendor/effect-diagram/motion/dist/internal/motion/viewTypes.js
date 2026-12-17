import * as Schema from "effect/Schema";
import { Box, Part } from "./pageTypes.js";
/** Where the camera looks: the middle of what it shows, in the page's space, and how far in (1 shows the frame). */
export const View = /*#__PURE__*/ Schema.Struct({
    x: Schema.Finite,
    y: Schema.Finite,
    zoom: /*#__PURE__*/ Schema.Finite.check(/*#__PURE__*/ Schema.isGreaterThan(0))
}).annotate({ identifier: "View" });
const id = /*#__PURE__*/ Schema.optionalKey(
/*#__PURE__*/ Schema.String.annotate({ description: "Repeated by the fact's moments: a tool call's id." }));
const way = /*#__PURE__*/ Schema.optionalKey(
/*#__PURE__*/ Schema.String.annotate({ description: "A way the camera moves, by name: cut." }));
/** What a camera looks at: the action, the whole page, some of its parts (or the actors it watches), or a box. */
export const Shot = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.Literals(["action", "page"]),
    /*#__PURE__*/ Schema.NonEmptyArray(Part),
    Box
]).annotate({
    description: "action: the actors watched and what they act on next; page: the whole frame; parts by name; a box."
});
/** The camera looks at something from then on, arriving when its time says. A state. */
export const LookedAt = /*#__PURE__*/ Schema.TaggedStruct("LookedAt", { at: Shot, by: way, id }).annotate({
    description: "The camera looks at something from then on, arriving when its time says. A state."
});
/** The camera keeps a moving part in frame: an actor it watches, by its line's name, or a part of the page. */
export const Followed = /*#__PURE__*/ Schema.TaggedStruct("Followed", { part: Part, by: way, id }).annotate({
    description: "The camera keeps a moving part in frame: an actor it watches, by its line's name, or a part of the page."
});
/** The camera's facts: one tagged union of Schemas. */
export const Fact = /*#__PURE__*/ Schema.Union([LookedAt, Followed]).pipe(/*#__PURE__*/ Schema.toTaggedUnion("_tag"));
