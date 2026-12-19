// INTEGRATION: replace with @tutor/core / @tutor/auth / @tutor/learner-store exports after merging lanes 2 & 3
import { Schema } from "effect"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { getCourse, getDueReviews, listCourses, whoami } from "@tutor/core/contracts"
import { CourseId, TextRejected, UnknownCourse } from "@tutor/domain"

/**
 * The read half of the v3 TutorApi, as apps/api/src/v3Bridge.api.ts declares it. The web app can't import the API
 * Worker, so each has a copy until core exports one, and a test calls that server with this client.
 */
const Rejected = TextRejected.pipe(HttpApiSchema.status(422))
const NotEnrolled = UnknownCourse.pipe(HttpApiSchema.status(404))

export class DecodeErrors extends HttpApiMiddleware.Service<DecodeErrors>()("tutor/core/DecodeErrors", {
  error: Rejected
}) {}

// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const ListCourses = HttpApiEndpoint.get("list_courses", "/courses", { success: listCourses.output })
// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const GetCourse = HttpApiEndpoint.get("get_course", "/courses/:courseId", {
  params: getCourse.input.fields,
  success: getCourse.output,
  error: NotEnrolled
})
// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const GetDueReviews = HttpApiEndpoint.get("get_due_reviews", "/reviews/due", { success: getDueReviews.output })
// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const WhoAmI = HttpApiEndpoint.get("whoami", "/whoami", { success: whoami.output })

// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const Read = HttpApiGroup.make("read").add(ListCourses, GetCourse, GetDueReviews, WhoAmI).middleware(DecodeErrors)

// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
export const TutorApi = HttpApi.make("TutorApi").add(Read).prefix("/api")

export const CourseList = listCourses.output
export const CourseView = getCourse.output
export type CourseView = typeof CourseView.Type
export const DueReviews = getDueReviews.output
export type DueReview = typeof DueReviews.Type["dueNow"][number]

/** The course's latest session: which agent teaches it, and whether it's over. */
export const SessionStatus = Schema.Struct({
  agent: Schema.String,
  ended: Schema.Boolean
})
export type SessionStatus = typeof SessionStatus.Type

/**
 * What the learner's object sends down /api/live. Lane 3 replaces it with ProjectionChanged, DiagramChanged and
 * JobChanged. The page takes a message as "something moved" and reads the course again, so only the status is read here.
 */
export const LiveChange = Schema.TaggedUnion({
  SessionChanged: {
    view: Schema.Struct({ courseId: CourseId, seq: Schema.Int, session: Schema.NullOr(SessionStatus) })
  }
})
