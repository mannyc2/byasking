/**
 * What the screen saw of a session while it was open. Once a session closes the server's stage is empty, so this is
 * all that's left to say what it came to.
 */
import type { CourseView } from "@tutor/core/views"
import { Level, SessionHandle, SkillId } from "@tutor/domain"
import type { SessionSummaryContent } from "@tutor/ui/session-stage/logic"
import { DateTime, Schema } from "effect"
import type { LiveCourse } from "../live.ts"

export const Levels = Schema.Record(SkillId, Level)
export type Levels = typeof Levels.Type

export const SessionRun = Schema.Struct({
  sessionId: SessionHandle,
  /** The skills its beats were on, in the order they first came up. */
  skills: Schema.Array(SkillId),
  /** Beats that asked something and were moved on from, so they were answered. */
  asked: Schema.Int,
  /** The last beat had its answer in. */
  answered: Schema.Boolean,
  startedAt: Schema.NullOr(Schema.DateTimeUtc),
  lastAt: Schema.NullOr(Schema.DateTimeUtc),
  /** The levels when the screen first saw the session, so the summary can say which moved. */
  before: Levels
})
export type SessionRun = typeof SessionRun.Type

export const levelsOf = ({ skills }: CourseView): Levels =>
  Object.fromEntries(skills.map(({ level, skillId }) => [skillId, level]))

/** The run as the stage stands now. A closed session's run stays as it was last seen. */
export const runOf = (run: SessionRun | null, levels: Levels, { course, stage }: LiveCourse): SessionRun | null => {
  if (stage.sessionId === null) return run
  const same = run !== null && run.sessionId === stage.sessionId ? run : null
  const first = stage.beats[0]
  const last = stage.beats.at(-1)
  const asked = stage.beats.slice(0, -1).filter(({ ask }) => ask !== null).length
  return {
    sessionId: stage.sessionId,
    skills: [...new Set([...(same?.skills ?? []), ...stage.beats.map(({ skillId }) => skillId)])],
    asked: Math.max(same?.asked ?? 0, asked),
    answered: stage.pendingAnswer !== null,
    startedAt: same?.startedAt ?? first?.createdAt ?? null,
    lastAt: last?.createdAt ?? same?.lastAt ?? null,
    before: same?.before ?? (Object.keys(levels).length > 0 ? levels : levelsOf(course))
  }
}

/** The session the screen watched has closed. */
export const hasEnded = (run: SessionRun | null, { stage }: LiveCourse): run is SessionRun =>
  run !== null && stage.sessionId === null

const minutesBetween = (from: DateTime.DateTime, to: DateTime.DateTime) =>
  Math.max(1, Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 60_000))

/** What the session came to, from what the screen saw of it and the course as it is now. */
export const summaryOf = (run: SessionRun, course: CourseView): SessionSummaryContent => {
  const worked = new Set(run.skills)
  const covered = course.skills.filter(({ skillId }) => worked.has(skillId))
  return {
    covered: covered.map(({ name }) => name),
    struggled: covered.filter(({ misconceptions }) => misconceptions.length > 0).map(({ name }) => name),
    next: course.nextSkill === null ? undefined : `Next time starts with ${course.nextSkill.name}.`,
    reviews: covered.flatMap(({ dueAt, name }) => (dueAt === null ? [] : [{ skill: name, at: dueAt }])),
    levels: course.skills.flatMap(({ level, name, skillId }) => {
      const from = run.before[skillId]
      return from === undefined || from === level ? [] : [{ skill: name, from, to: level }]
    }),
    checks: run.asked + (run.answered ? 1 : 0),
    minutes: run.startedAt === null || run.lastAt === null ? 0 : minutesBetween(run.startedAt, run.lastAt)
  }
}
