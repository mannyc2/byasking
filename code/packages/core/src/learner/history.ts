/** The record of everything a learner did, read as sessions: who taught, for how long, and how each skill went. */
import type { Agent, CheckKind, CourseId, EventRecord, Level, Outcome, SkillId } from "@tutor/domain"
import { DateTime, Schema } from "effect"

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

/** Which sessions to list: every one, or those with an answer graded this way. */
export const HistoryKind = Schema.Literals(["all", "correct", "partial", "wrong"])
export type HistoryKind = typeof HistoryKind.Type

export interface PastSkill {
  readonly skillId: SkillId
  readonly name: string
  /** The grades that count, oldest first. */
  readonly outcomes: ReadonlyArray<Outcome>
  /** Grades taken back since, which no longer count. */
  readonly removed: number
}

export interface PastSession {
  readonly key: string
  readonly courseId: CourseId
  readonly course: string
  readonly agent: Agent
  /** When it started. */
  readonly at: DateTime.Utc
  readonly minutes: number
  /** The skills it checked, in the order they came up. */
  readonly skills: ReadonlyArray<PastSkill>
}

export interface HistoryFilter {
  readonly course: CourseId | undefined
  readonly kind: HistoryKind
}

interface Checked {
  readonly outcomes: Array<Outcome>
  removed: number
}

interface OpenSession extends Pick<PastSession, "key" | "courseId" | "agent" | "at"> {
  last: DateTime.Utc
  readonly skills: Map<SkillId, Checked>
}

const minutesBetween = (from: DateTime.Utc, to: DateTime.Utc) =>
  Math.max(1, Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 60_000))

/** Every session in the record, newest first. */
export const pastSessions = (events: ReadonlyArray<EventRecord>): ReadonlyArray<PastSession> => {
  const courses = new Map<string, string>()
  const names = new Map<string, string>()
  const voided = new Set<string>()
  const open = new Map<string, OpenSession>()
  for (const { event } of events) {
    if (event._tag === "CheckVoided") voided.add(event.checkId)
    if (event._tag !== "Enrolled") continue
    courses.set(event.courseId, event.title)
    for (const { id, name } of event.skills) names.set(`${event.courseId}:${id}`, name)
  }
  for (const { actor, event, occurredAt } of events) {
    if (event._tag === "SessionStarted") {
      const { courseId, session: key } = event
      open.set(key, { key, courseId, agent: actor.agent, at: occurredAt, last: occurredAt, skills: new Map() })
    }
    if (event._tag !== "SessionEnded" && event._tag !== "CheckRecorded") continue
    const session = open.get(event.session)
    if (session === undefined) continue
    session.last = occurredAt
    if (event._tag !== "CheckRecorded") continue
    const checked = session.skills.get(event.skillId) ?? { outcomes: [], removed: 0 }
    if (voided.has(event.checkId)) checked.removed += 1
    else checked.outcomes.push(event.outcome)
    session.skills.set(event.skillId, checked)
  }
  return (
    [...open.values()]
      // The page opens a session of its own to ask for a level, with no checks in it. That's not teaching.
      .filter(({ agent, skills }) => agent !== "web" || skills.size > 0)
      .sort((a, b) => DateTime.toEpochMillis(b.at) - DateTime.toEpochMillis(a.at))
      .map(({ last, skills, ...session }) => ({
        ...session,
        course: courses.get(session.courseId) ?? session.courseId,
        minutes: minutesBetween(session.at, last),
        skills: [...skills].map(([skillId, checked]) => ({
          ...checked,
          skillId,
          name: names.get(`${session.courseId}:${skillId}`) ?? skillId
        }))
      }))
  )
}

/** The sessions the filters let through, each with only the skills that match. */
export const filteredSessions = (
  events: ReadonlyArray<EventRecord>,
  { course, kind }: HistoryFilter
): ReadonlyArray<PastSession> =>
  pastSessions(events).flatMap((session) => {
    if (course !== undefined && session.courseId !== course) return []
    if (kind === "all") return [session]
    const skills = session.skills.filter(({ outcomes }) => outcomes.includes(kind))
    return skills.length === 0 ? [] : [{ ...session, skills }]
  })
