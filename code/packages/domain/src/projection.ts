import { DateTime } from "effect"
import { type Card, newCard, type ScheduleNext } from "./card.ts"
import type { Level } from "./check.ts"
import { Level as LevelSchema } from "./check.ts"
import type { EventRecord, SkillSeed } from "./events.ts"
import type { CourseId, CourseVersion, SkillId } from "./ids.ts"
import { canRaise, type Decision, type Evidence, localDay, rating } from "./rules.ts"
import { inPrerequisiteOrder, READY_LEVEL } from "./skillMap.ts"

export interface RuleSet {
  readonly schedule: ScheduleNext
  /** The learner's own time zone setting, used when a check carries none. */
  readonly defaultTimeZone: string
}

export interface SkillState {
  readonly courseId: CourseId
  readonly skillId: SkillId
  readonly name: string
  readonly prerequisites: ReadonlyArray<SkillId>
  readonly level: Level
  readonly card: Card
  /** Local day of the last rating that moved the card: one rating per skill per local day. */
  readonly lastRatedDay: string | null
  /** Checks since the last level change, voided ones left out. */
  readonly evidence: ReadonlyArray<Evidence>
  readonly lastEvidenceAt: DateTime.Utc | null
  readonly misconceptions: ReadonlyArray<string>
  /** seq of the last event that touched this skill: the skill's version on the live socket. */
  readonly version: number
}

export interface CourseState {
  readonly courseId: CourseId
  readonly title: string
  readonly version: CourseVersion
  readonly skillOrder: ReadonlyArray<SkillId>
}

export interface LearnerProjection {
  readonly courses: ReadonlyMap<CourseId, CourseState>
  readonly skills: ReadonlyMap<string, SkillState>
}

export const skillKey = (courseId: CourseId, skillId: SkillId): string => `${courseId}\u0000${skillId}`

export const PROJECTION_VERSION = 1

const seed = (courseId: CourseId, s: SkillSeed, version: number): SkillState => ({
  courseId,
  skillId: s.id,
  name: s.name,
  prerequisites: s.prerequisites,
  level: LevelSchema.make(0),
  card: newCard,
  lastRatedDay: null,
  evidence: [],
  lastEvidenceAt: null,
  misconceptions: [],
  version
})

/** Fold order: when it happened, then seq. Any arrival order gives the same state. */
const byOccurrence = (a: EventRecord, b: EventRecord): number => {
  const d = DateTime.toEpochMillis(a.occurredAt) - DateTime.toEpochMillis(b.occurredAt)
  return d !== 0 ? d : a.seq - b.seq
}

/**
 * Replays a learner's events. Pure: no clock, no side effects. Notifications go through the outbox.
 * A late check with an earlier occurredAt lands in its place, so the skill re-projects as if it came in order.
 */
export const project = (records: ReadonlyArray<EventRecord>, rules: RuleSet): LearnerProjection => {
  const voided = new Set<string>()
  for (const r of records) if (r.event._tag === "CheckVoided") voided.add(r.event.checkId)

  const courses = new Map<CourseId, CourseState>()
  const skills = new Map<string, SkillState>()
  const update = (courseId: CourseId, skillId: SkillId, f: (s: SkillState) => SkillState) => {
    const key = skillKey(courseId, skillId)
    const s = skills.get(key)
    if (s !== undefined) skills.set(key, f(s))
  }

  for (const r of [...records].sort(byOccurrence)) {
    const e = r.event
    switch (e._tag) {
      case "Enrolled": {
        courses.set(e.courseId, { courseId: e.courseId, title: e.title, version: e.version, skillOrder: inPrerequisiteOrder(e.skills) })
        for (const s of e.skills) {
          const key = skillKey(e.courseId, s.id)
          if (!skills.has(key)) skills.set(key, seed(e.courseId, s, r.seq))
        }
        break
      }
      case "CheckRecorded": {
        if (voided.has(e.checkId)) break
        update(e.courseId, e.skillId, (s) => {
          const day = localDay(r.occurredAt, e.timeZone ?? rules.defaultTimeZone)
          const rate = rating(e, s.level)
          // One rating per local day moves the card, so cramming can't push intervals out.
          // A lapse still counts, so a wrong answer is never hidden by an earlier right one.
          const moves = s.lastRatedDay !== day || rate === "again"
          return {
            ...s,
            card: moves ? rules.schedule(s.card, rate, r.occurredAt) : s.card,
            lastRatedDay: moves ? day : s.lastRatedDay,
            evidence: [...s.evidence, { kind: e.kind, outcome: e.outcome, prompted: e.prompted, day }],
            lastEvidenceAt: r.occurredAt,
            version: r.seq
          }
        })
        break
      }
      case "LevelChanged": {
        update(e.courseId, e.skillId, (s) => ({ ...s, level: e.to, evidence: [], version: r.seq }))
        break
      }
      case "MisconceptionNoted": {
        update(e.courseId, e.skillId, (s) => ({
          ...s,
          misconceptions: s.misconceptions.includes(e.code) ? s.misconceptions : [...s.misconceptions, e.code],
          version: r.seq
        }))
        break
      }
      case "CheckVoided": {
        update(e.courseId, e.skillId, (s) => ({ ...s, version: r.seq }))
        break
      }
      case "SessionStarted":
      case "SessionEnded":
      case "BeatShown":
      case "AnswerGiven":
        break
    }
  }
  return { courses, skills }
}

/** Whether a raise is earned now, and what's missing if not. */
export const assessRaise = (s: SkillState, today: string): Decision => canRaise(s.level, s.evidence, today)

export const isDue = (s: SkillState, now: DateTime.Utc): boolean =>
  s.card.due !== null && !DateTime.isGreaterThan(s.card.due, now)

/**
 * The next skill to teach in a course: the first, in prerequisite order, below level READY_LEVEL
 * whose prerequisites are all at READY_LEVEL or above.
 */
export const nextSkill = (p: LearnerProjection, courseId: CourseId): SkillState | null => {
  const course = p.courses.get(courseId)
  if (course === undefined) return null
  for (const id of course.skillOrder) {
    const s = p.skills.get(skillKey(courseId, id))
    if (s === undefined || s.level >= READY_LEVEL) continue
    const ready = s.prerequisites.every((q) => (p.skills.get(skillKey(courseId, q))?.level ?? 0) >= READY_LEVEL)
    if (ready) return s
  }
  return null
}
