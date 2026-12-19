// INTEGRATION: replace with @tutor/core / @tutor/auth / @tutor/learner-store exports after merging lanes 2 & 3
import { Effect } from "effect"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { getCourse, getDueReviews, listCourses, whoami } from "@tutor/core/contracts"
import { TextRejected, UnknownCourse } from "@tutor/domain"

/**
 * The read half of the v3 TutorApi, over the contracts this branch can already serve. Lane 2 projects the whole API
 * (read, write, manage, jobs, transcripts) from the contracts with `toHttpApi`. The web app's bridge declares the same
 * endpoints, and a test calls this server with that client.
 */
const Rejected = TextRejected.pipe(HttpApiSchema.status(422))
const NotEnrolled = UnknownCourse.pipe(HttpApiSchema.status(404))

/** A request that doesn't decode is answered as TextRejected, naming the part that was wrong. */
export class DecodeErrors extends HttpApiMiddleware.Service<DecodeErrors>()("tutor/core/DecodeErrors", {
  error: Rejected
}) {}

export const DecodeErrorsLive = HttpApiMiddleware.layerSchemaErrorTransform(DecodeErrors, (error) =>
  Effect.fail(new TextRejected({ field: error.kind, reason: "It doesn't match what this call takes" })))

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
