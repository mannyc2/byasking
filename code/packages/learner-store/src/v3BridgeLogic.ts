// INTEGRATION: replace with @tutor/domain & @tutor/core exports after merging lane/core
import { DateTime, Match, Option, Result } from "effect"
import {
  canRaise,
  type Card,
  CoursePinned,
  type CourseId,
  type CourseVersion,
  CourseVersion as CourseVersionSchema,
  type EventId,
  type Evidence,
  inPrerequisiteOrder,
  InvalidSkillMap,
  type Level,
  Level as LevelSchema,
  LevelChangeNotEarned,
  localDay,
  newCard,
  rating,
  type ScheduleNext,
  type SessionHandle,
  type SkillId,
  skillKey,
  type SkillSeed,
  StaleLevel,
  TextRejected,
  UnknownCourse,
  UnknownSkill,
  validateSkillMap
} from "@tutor/domain"
import type { AnalyticsFact, EventRecord, TutorEvent } from "./v3Bridge.ts"

// The v3 projection and deciders SPEC.md gives Lane 2 (`project`, `decide*`), cut to what the store needs to run.

export const PROJECTION_VERSION = 1

export interface RuleSet {
  readonly schedule: ScheduleNext
  /** The learner's time zone setting, for checks that carry none. */
  readonly defaultTimeZone: string
}

export interface SkillState {
  readonly courseId: CourseId
  readonly skillId: SkillId
  readonly name: string
  readonly prerequisites: ReadonlyArray<SkillId>
  readonly level: Level
  readonly card: Card
  readonly lastRatedDay: string | null
  /** Checks since the last level change, voided ones left out. */
  readonly evidence: ReadonlyArray<Evidence>
  /** Every check on the skill that still counts, so a void can find it. */
  readonly checkIds: ReadonlyArray<EventId>
  readonly lastEvidenceAt: DateTime.Utc | null
  readonly misconceptions: ReadonlyArray<string>
  /** seq of the last event that touched this skill. */
  readonly version: number
}

export interface CourseState {
  readonly courseId: CourseId
  readonly title: string
  readonly version: CourseVersion
  readonly skillOrder: ReadonlyArray<SkillId>
  readonly lastFocusNext: SkillId | null
  readonly lastNextStep: string | null
}

export interface LearnerProjection {
  readonly seq: number
  readonly courses: ReadonlyMap<CourseId, CourseState>
  readonly skills: ReadonlyMap<string, SkillState>
}

interface Draft {
  readonly courses: Map<CourseId, CourseState>
  readonly skills: Map<string, SkillState>
  readonly voided: ReadonlySet<string>
  readonly rules: RuleSet
}

type Step = (d: Draft, r: EventRecord) => void

const update = (d: Draft, courseId: CourseId, skillId: SkillId, f: (s: SkillState) => SkillState) => {
  const key = skillKey(courseId, skillId)
  const s = d.skills.get(key)
  if (s !== undefined) d.skills.set(key, f(s))
}

const skip: Step = () => {}

const step = Match.type<TutorEvent>().pipe(Match.tagsExhaustive({
  Enrolled: (e): Step => (d, r) => {
    d.courses.set(e.courseId, {
      courseId: e.courseId,
      title: e.title,
      version: e.version,
      skillOrder: inPrerequisiteOrder(e.skills),
      lastFocusNext: null,
      lastNextStep: null
    })
    for (const s of e.skills) {
      const key = skillKey(e.courseId, s.id)
      if (d.skills.has(key)) continue
      d.skills.set(key, {
        courseId: e.courseId,
        skillId: s.id,
        name: s.name,
        prerequisites: s.prerequisites,
        level: LevelSchema.make(0),
        card: newCard,
        lastRatedDay: null,
        evidence: [],
        checkIds: [],
        lastEvidenceAt: null,
        misconceptions: [],
        version: r.seq
      })
    }
  },
  CheckRecorded: (e): Step => (d, r) => {
    if (d.voided.has(e.checkId)) return
    update(d, e.courseId, e.skillId, (s) => {
      const day = localDay(r.occurredAt, e.timeZone ?? d.rules.defaultTimeZone)
      const rate = rating(e, s.level)
      // One rating per local day moves the card; a lapse always does.
      const moves = s.lastRatedDay !== day || rate === "again"
      const kept = s.misconceptions.filter((m) => !e.resolvedMisconceptions.includes(m))
      return {
        ...s,
        card: moves ? d.rules.schedule(s.card, rate, r.occurredAt) : s.card,
        lastRatedDay: moves ? day : s.lastRatedDay,
        evidence: [...s.evidence, { kind: e.kind, outcome: e.outcome, prompted: e.prompted, day }],
        checkIds: [...s.checkIds, e.checkId],
        lastEvidenceAt: r.occurredAt,
        misconceptions: [...kept, ...e.misconceptions.filter((m) => !kept.includes(m))],
        version: r.seq
      }
    })
  },
  CheckVoided: (e): Step => (d, r) => update(d, e.courseId, e.skillId, (s) => ({ ...s, version: r.seq })),
  LevelChanged: (e): Step => (d, r) =>
    update(d, e.courseId, e.skillId, (s) => ({ ...s, level: e.to, evidence: [], version: r.seq })),
  SessionEnded: (e): Step => (d) => {
    const course = d.courses.get(e.courseId)
    if (course !== undefined) d.courses.set(e.courseId, { ...course, lastFocusNext: e.focusNext, lastNextStep: e.nextStep })
  },
  SessionStarted: () => skip,
  DiagramShown: () => skip,
  DiagramPatched: () => skip,
  BoardActionRecorded: () => skip
}))

const byOccurrence = (a: EventRecord, b: EventRecord): number =>
  DateTime.toEpochMillis(a.occurredAt) - DateTime.toEpochMillis(b.occurredAt) || a.seq - b.seq

/** Replays a learner's events. Pure. A late event with an earlier occurredAt lands in its place. */
export const project = (records: ReadonlyArray<EventRecord>, rules: RuleSet): LearnerProjection => {
  const voided = new Set<string>()
  for (const r of records) if (r.event._tag === "CheckVoided") voided.add(r.event.checkId)
  const d: Draft = { courses: new Map(), skills: new Map(), voided, rules }
  for (const r of [...records].sort(byOccurrence)) step(r.event)(d, r)
  return { seq: records.reduce((max, r) => Math.max(max, r.seq), 0), courses: d.courses, skills: d.skills }
}

export const skillsOf = (p: LearnerProjection, courseId: CourseId): ReadonlyArray<SkillState> =>
  (p.courses.get(courseId)?.skillOrder ?? []).flatMap((id) => {
    const s = p.skills.get(skillKey(courseId, id))
    return s === undefined ? [] : [s]
  })

/** The earliest review due in the projection, if any card is scheduled. */
export const earliestDue = (skills: Iterable<SkillState>): Option.Option<DateTime.Utc> => {
  let best: DateTime.Utc | null = null
  for (const s of skills) if (s.card.due !== null && (best === null || DateTime.isLessThan(s.card.due, best))) best = s.card.due
  return Option.fromNullishOr(best)
}

/** The pseudonymous analytics fact for one event: structured codes only, never text or the learner's id. */
export const toAnalyticsFact = (r: EventRecord, cohortId: string): Option.Option<AnalyticsFact> => {
  const base = { cohortId, eventId: r.eventId, occurredAt: r.occurredAt }
  const e = r.event
  switch (e._tag) {
    case "Enrolled":
      return Option.some({ _tag: "Enrolled", ...base, skillCount: e.skills.length })
    case "SessionStarted":
      return Option.some({ _tag: "SessionStarted", ...base })
    case "SessionEnded":
      return Option.some({ _tag: "SessionEnded", ...base, planned: e.nextStep !== null || e.focusNext !== null })
    case "CheckRecorded":
      return Option.some({
        _tag: "CheckRecorded",
        ...base,
        kind: e.kind,
        outcome: e.outcome,
        prompted: e.prompted,
        hintCount: e.hintCount,
        targetLevel: e.targetLevel,
        misconceptions: e.misconceptions,
        resolvedMisconceptions: e.resolvedMisconceptions,
        grader: e.grader._tag
      })
    case "CheckVoided":
      return Option.some({ _tag: "CheckVoided", ...base })
    case "LevelChanged":
      return Option.some({ _tag: "LevelChanged", ...base, from: e.from, to: e.to, reason: e.reason })
    case "DiagramShown":
    case "DiagramPatched":
    case "BoardActionRecorded":
      return Option.none()
  }
}
