/** Every read more than one of our apps makes. Screens that read the same thing share one answer. */
import type { ApiClient } from "@tutor/core/client"
import { ApiFailed } from "@tutor/core/client"
import { EventRecord } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { apiQuery, calling } from "./api.ts"

/** Who is signed in. */
export class GetMe extends apiQuery<GetMe>()("open", "get_me", { staleTime: "30 seconds" }) {}

/**
 * Who can reach the learner's courses. It has no `refetchInterval`, since it can't know whether anyone is waiting for an
 * agent: Today asks again while its dialog is open, and an idle page wakes nothing.
 */
export class GetAgents extends apiQuery<GetAgents>()("read", "list_agents", { staleTime: "5 seconds" }) {}

export class ListCourses extends apiQuery<ListCourses>()("read", "list_courses", { staleTime: "10 seconds" }) {}

/** As many due reviews as one answer holds. */
export const MOST_DUE = 100

export class GetDueReviews extends apiQuery<GetDueReviews>()("read", "get_due_reviews", {
  staleTime: "10 seconds",
  fixed: { limit: MOST_DUE }
}) {}

export class GetCourse extends apiQuery<GetCourse>()("read", "get_course", { staleTime: "10 seconds" }) {}

/** As many checks of one skill as one answer holds. */
export const MOST_CHECKS = 50

/** One skill's checks and level changes, newest first. */
export class GetSkillHistory extends apiQuery<GetSkillHistory>()("read", "get_skill_history", {
  staleTime: "10 seconds",
  fixed: { limit: MOST_CHECKS }
}) {}

/**
 * Who else is learning a course, and who can open it. Reading them also tells the server where the reader is now, if
 * they're shown.
 */
export class GetCourseLearners extends apiQuery<GetCourseLearners>()("read", "get_course_learners", {
  staleTime: "30 seconds"
}) {}

/** The most one page of the export holds. */
const PAGE = 500
/** A bound on the pages read, so a server that never says "last page" can't keep the screen loading. */
const MOST_PAGES = 200

/** Every event recorded about the learner, oldest first, read a page at a time. */
export const allEvents = Effect.fnUntraced(function* ({ manage }: ApiClient["Service"]) {
  const events: Array<EventRecord> = []
  let afterSeq: number | null | undefined
  for (let page = 0; page < MOST_PAGES && afterSeq !== null; page++) {
    const query = { limit: PAGE, ...(afterSeq === undefined ? {} : { afterSeq }) }
    const answer: Effect.Success<ReturnType<typeof manage.export_my_data>> = yield* manage.export_my_data({ query })
    events.push(...answer.events)
    afterSeq = answer.nextAfterSeq
  }
  return events
})

const encodeEvents = Schema.encodeSync(Schema.toCodecJson(Schema.Array(EventRecord)))

/** An export as a file's text: every event, oldest first, as the API keeps them. */
export const exportText = (events: ReadonlyArray<EventRecord>, at: DateTime.Utc) =>
  JSON.stringify({ exportedAt: DateTime.formatIso(at), events: encodeEvents(events) }, null, 2)

/** Everything the learner and their agents did, for History. One read covers every course. */
export class GetHistory extends Query.Service<GetHistory>()("tutor/GetHistory", {
  success: Schema.Array(EventRecord),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(calling(allEvents))
}

export class GetSettings extends apiQuery<GetSettings>()("read", "get_settings", { staleTime: "30 seconds" }) {}
export class GetTokens extends apiQuery<GetTokens>()("manage", "list_tokens", { staleTime: "10 seconds" }) {}
/** The agents let in through a browser. */
export class GetGrants extends apiQuery<GetGrants>()("manage", "list_grants", { staleTime: "10 seconds" }) {}
export class GetKeyStatus extends apiQuery<GetKeyStatus>()("read", "get_key_status", { staleTime: "30 seconds" }) {}
export class GetAccountStatus extends apiQuery<GetAccountStatus>()("read", "get_account_status", {
  staleTime: "30 seconds"
}) {}
/** The learner's plan, and below it this month's spend. */
export class GetPlan extends apiQuery<GetPlan>()("read", "get_plan", { staleTime: "30 seconds" }) {}
export class GetUsage extends apiQuery<GetUsage>()("read", "get_usage", { staleTime: "30 seconds" }) {}

/** The reads every part of an app shares. */
export const ReadsLive = Layer.mergeAll(
  GetMe.layer,
  GetAgents.layer,
  ListCourses.layer,
  GetDueReviews.layer,
  GetCourse.layer,
  GetSkillHistory.layer,
  GetCourseLearners.layer
)

/** What only Settings reads. */
export const SettingsReadsLive = Layer.mergeAll(
  GetSettings.layer,
  GetTokens.layer,
  GetGrants.layer,
  GetKeyStatus.layer,
  GetAccountStatus.layer
)
