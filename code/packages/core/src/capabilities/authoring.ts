/**
 * What the studio asks our model for: changes to a course's skill map, and what an added text says about itself. Neither
 * saves anything. The page shows what came back, and the author saves it with `edit_skill_map` or `add_source`. A
 * connected agent has a model of its own, so neither is an MCP tool. apps/api implements both, since only the server
 * holds the model.
 */
import { Effect, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, CourseVersion } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { ModelRefused } from "../hosted/refusals.ts"
import { NotCourseOwner } from "../ports/CorpusSearch.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import { findCourse, Refused } from "./catalogue.ts"
import { SkillMapChange } from "./skillMap.ts"

/** The longest thing an author can ask for at once, and the longest earlier message sent back for context. */
export const MAX_AUTHOR_MESSAGE = 2000
/** How many earlier messages go with a new one. */
export const MAX_EARLIER = 12
/** How much of a text's opening is read. A title page and a licence stand well inside it. */
export const MAX_OPENING = 6000

const Written = (max: number) =>
  Schema.String.check(
    Schema.makeFilter((text: string) => text.trim().length > 0 || "it is empty"),
    Schema.isMaxLength(max)
  )

/** One message of the talk about the map so far, which only the page keeps. */
export const AuthorMessage = Schema.Struct({
  by: Schema.Literals(["author", "assistant"]),
  text: Schema.String.check(Schema.isMaxLength(MAX_AUTHOR_MESSAGE))
})
export type AuthorMessage = typeof AuthorMessage.Type

export const ProposeMapChanges = Schema.Struct({
  courseId: CourseId,
  message: Written(MAX_AUTHOR_MESSAGE),
  /** Oldest first. */
  earlier: Schema.Array(AuthorMessage).check(Schema.isMaxLength(MAX_EARLIER))
})
export type ProposeMapChanges = typeof ProposeMapChanges.Type

export const MapProposal = Schema.Struct({
  /** What to tell the author, in a sentence or three. */
  say: Schema.String,
  /** The map's version the changes were made for: the first one's `expectedVersion`. Each one moves it on by one. */
  version: CourseVersion,
  /** Applied in this order, each one is valid. Empty when there is nothing to change. */
  changes: Schema.Array(SkillMapChange)
})
export type MapProposal = typeof MapProposal.Type

const modelRefusals = [
  ModelRefused.NotEntitled,
  ModelRefused.BudgetExhausted,
  ModelRefused.ByoKeyRejected,
  ModelRefused.ModelUnavailable
] as const

export const proposeMapChanges = defineContract("propose_map_changes", {
  description:
    "Ask our model how to change a course's skill map. It answers in words, with the changes to look at. Nothing is " +
    "saved: apply the ones to keep with edit_skill_map, in order.",
  scope: "tutor:write",
  input: ProposeMapChanges,
  output: MapProposal,
  errors: [Declared.UnknownCourse, ...modelRefusals],
  annotations: { title: "Propose changes to a skill map", readOnly: true, openWorld: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/courses/:courseId/map/propose" }
})

export const DescribeText = Schema.Struct({
  courseId: CourseId,
  /** The text from its first line on. */
  opening: Written(MAX_OPENING),
  fileName: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200)))
})
export type DescribeText = typeof DescribeText.Type

/** What a text says about itself. A field it doesn't show is empty, never guessed. */
export const TextDescription = Schema.Struct({
  title: Schema.String,
  author: Schema.String,
  translator: Schema.String,
  edition: Schema.String,
  licence: Schema.String
})
export type TextDescription = typeof TextDescription.Type

export const describeText = defineContract("describe_text", {
  description:
    "Read the opening of a text for its title, author, translator, edition and licence. What it doesn't show comes " +
    "back empty. Nothing is saved: add the text with add_source.",
  scope: "tutor:write",
  input: DescribeText,
  output: TextDescription,
  errors: [Declared.UnknownCourse, Refused.NotCourseOwner, ...modelRefusals],
  annotations: { title: "Describe a text", readOnly: true, openWorld: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/courses/:courseId/sources/describe" }
})

/**
 * The caller's own copy of a course that isn't someone else's, whose texts they may add to. Unlike `ownedCourse` it only
 * reads: asking the model about a text puts nothing in the catalogue.
 */
export const authoredCourse = Effect.fn("authoredCourse")(function* (courseId: CourseId) {
  const { learnerId } = yield* CurrentPrincipal
  const learner = yield* LearnerStore
  const found = yield* Effect.option(findCourse(learnerId, courseId))
  if (Option.exists(found, ({ mine }) => !mine)) return yield* new NotCourseOwner({ courseId })
  return yield* learner.getCourse({ courseId })
})
