/**
 * History's read: every event recorded about the learner, a page of the
 * export at a time, and how it reads as sessions and checks. The same record
 * the web app reads, so both say the same about the same past.
 */
import { type Agent, type CheckKind, type CourseId, EventRecord, type Level } from "@tutor/domain"
import type { EvidenceCheck, HistoryEntry, HistorySession } from "@tutor/ui/dashboard/logic"
import { DateTime, Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { type HistoryKind, IosRoute } from "../routes.ts"
import { ApiClient, ApiFailed, asApiFailed } from "./api.ts"

/** The most one page of the export holds. */
const PAGE = 500
/** A bound on the pages read, so a server that never says "last page" can't keep the screen loading. */
const MOST_PAGES = 200

/** Every event recorded about the learner, oldest first, read a page at a time. */
export const allEvents = Effect.gen(function* () {
  const client = yield* ApiClient
  const events: Array<EventRecord> = []
  let afterSeq: number | null | undefined = undefined
  for (let page = 0; page < MOST_PAGES && afterSeq !== null; page++) {
    const query: { readonly limit: number; readonly afterSeq?: number } =
      afterSeq === undefined ? { limit: PAGE } : { limit: PAGE, afterSeq }
    const answer = yield* client.manage.export_my_data({ query })
    events.push(...answer.events)
    afterSeq = answer.nextAfterSeq
  }
  return events
}).pipe(asApiFailed)

/** Everything the learner and their agents did, for History. One read covers every course. */
export class GetHistory extends Query.Service<GetHistory>()("tutor/ios/GetHistory", {
  success: Schema.Array(EventRecord),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(ApiClient, (client) => () => Effect.provideService(allEvents, ApiClient, client))
  )
}

const askedWords: Record<CheckKind, string> = {
  diagnostic: "A placement question",
  practice: "A practice question",
  review: "A review question",
  edge_case: "An edge case",
  teachback: "Teaching it back",
  final: "The final check"
}

/** What a check asked, as far as the record says: the tutor keeps results, not the talk. */
export const checkQuestion = (kind: CheckKind, targetLevel: Level) => `${askedWords[kind]} at level ${targetLevel}`

/** Why a removed check no longer counts. */
export const VOIDED_WORDS = "Removed, so it doesn't count towards the level"

type Names = { readonly courses: Map<string, string>; readonly skills: Map<string, string> }

const namesOf = (events: ReadonlyArray<EventRecord>): Names => {
  const names: Names = { courses: new Map(), skills: new Map() }
  for (const { event } of events) {
    if (event._tag !== "Enrolled") continue
    names.courses.set(event.courseId, event.title)
    for (const skill of event.skills) names.skills.set(`${event.courseId}:${skill.id}`, skill.name)
  }
  return names
}

interface OpenSession {
  readonly courseId: CourseId
  readonly agent: Agent
  readonly at: DateTime.Utc
  last: DateTime.Utc
  readonly skills: Set<string>
}

const minutesBetween = (from: DateTime.Utc, to: DateTime.Utc) =>
  Math.max(1, Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 60_000))

/** A session a screen opened to ask for a level, with no checks in it. That's not teaching. */
const taught = (open: OpenSession) => open.agent !== "web" || open.skills.size > 0

/** Every check and session in the record, newest last, with names for what they're about. */
export const historyEntries = (events: ReadonlyArray<EventRecord>): ReadonlyArray<HistoryEntry> => {
  const names = namesOf(events)
  const voided = new Set(events.flatMap(({ event }) => (event._tag === "CheckVoided" ? [event.checkId] : [])))
  const sessions = new Map<string, OpenSession>()
  const checks: Array<HistoryEntry> = []
  for (const { actor, event, occurredAt } of events) {
    if (event._tag === "SessionStarted") {
      const opened = { courseId: event.courseId, agent: actor.agent, at: occurredAt, last: occurredAt }
      sessions.set(event.session, { ...opened, skills: new Set() })
    } else if (event._tag === "SessionEnded" || event._tag === "CheckRecorded") {
      const open = sessions.get(event.session)
      if (open !== undefined) open.last = occurredAt
      if (event._tag !== "CheckRecorded") continue
      open?.skills.add(event.skillId)
      const check: EvidenceCheck = {
        key: event.checkId,
        question: checkQuestion(event.kind, event.targetLevel),
        outcome: event.outcome,
        by: actor.agent,
        at: occurredAt,
        status: voided.has(event.checkId) ? { _tag: "Voided", reason: VOIDED_WORDS } : { _tag: "Recorded" },
        skill: names.skills.get(`${event.courseId}:${event.skillId}`) ?? event.skillId,
        course: names.courses.get(event.courseId) ?? event.courseId
      }
      checks.push({ _tag: "Check", check })
    }
  }
  const held = [...sessions].filter(([, open]) => taught(open))
  const listed: Array<HistoryEntry> = held.map(([key, open]) => {
    const session: HistorySession = {
      key,
      course: names.courses.get(open.courseId) ?? open.courseId,
      agent: open.agent,
      at: open.at,
      minutes: minutesBetween(open.at, open.last),
      skills: open.skills.size,
      replay: IosRoute.Session.href({ params: { courseId: open.courseId } })
    }
    return { _tag: "Session", session }
  })
  return [...listed, ...checks]
}

/** Which course each entry is from, to filter by. */
const courseOf = (events: ReadonlyArray<EventRecord>) => {
  const of = new Map<string, string>()
  for (const { event } of events) {
    if (event._tag === "SessionStarted") of.set(event.session, event.courseId)
    if (event._tag === "CheckRecorded") of.set(event.checkId, event.courseId)
  }
  return of
}

export type HistoryFilter = { readonly course: CourseId | undefined; readonly kind: HistoryKind }

const kindMatches = (entry: HistoryEntry, kind: HistoryKind) => {
  if (kind === "all") return true
  if (kind === "sessions") return entry._tag === "Session"
  return entry._tag === "Check" && entry.check.outcome === kind
}

/** The entries the filters let through. */
export const filteredHistory = (events: ReadonlyArray<EventRecord>, { course, kind }: HistoryFilter) => {
  const courses = courseOf(events)
  return historyEntries(events).filter((entry) => {
    const key = entry._tag === "Check" ? entry.check.key : entry.session.key
    return kindMatches(entry, kind) && (course === undefined || courses.get(key) === course)
  })
}

/** The course and skill a check is about, so its menu can open the skill's screen. */
export const checkPlace = (events: ReadonlyArray<EventRecord>, checkId: string) => {
  for (const { event } of events) {
    if (event._tag === "CheckRecorded" && event.checkId === checkId) {
      return { courseId: event.courseId, skillId: event.skillId }
    }
  }
  return undefined
}
