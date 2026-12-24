/**
 * What a page asks our model about courses: a plan for a new one, changes to a course's skill map, and what an added text
 * says about itself. None of them saves anything: what came back is saved with `create_course`, `edit_skill_map` or
 * `add_source`. A connected agent has a model of its own, so none is an MCP tool. apps/api implements them, since only the
 * server holds the model.
 */
import { Effect, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, CourseVersion, Name } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { ModelRefused } from "../hosted/refusals.ts"
import { NotCourseOwner } from "../ports/CorpusSearch.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import { findCourse, Refused } from "./catalogue.ts"
import { NewSkill } from "./courses.ts"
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

/** The longest goal a course is planned from. */
export const MAX_GOAL = 500
/** More skills than this isn't a plan someone would start on. The model is asked for fewer. */
const MAX_DRAFTED = 30

/** A course as `create_course` takes it, without an id. */
export const DraftedCourse = Schema.Struct({
  title: Name,
  skills: Schema.Array(NewSkill).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_DRAFTED))
})
export type DraftedCourse = typeof DraftedCourse.Type

export const draftCourse = defineContract("draft_course", {
  description:
    "Ask our model to plan a course from what the learner wants to learn: a title and a skill map. Nothing is saved: " +
    "start it with create_course.",
  scope: "tutor:write",
  input: Schema.Struct({ goal: Written(MAX_GOAL) }),
  output: DraftedCourse,
  errors: modelRefusals,
  annotations: { title: "Plan a course", readOnly: true, openWorld: true },
  dependencies: [CurrentPrincipal],
  http: { method: "POST", path: "/api/courses/draft" }
})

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
