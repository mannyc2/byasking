import { Array as Arr, DateTime, HashMap, Option, Order, Result } from "effect"
import {
  type Agent,
  type CourseId,
  type CourseState,
  courseSkills,
  type EventRecord,
  findSkill,
  isDue,
  localDay,
  type MasteryRules,
  nextSkill,
  type OpenSession,
  type SkillId,
  type SkillState,
  UnknownCourse,
  UnknownSkill
} from "@tutor/domain"
import type { CourseList } from "../capabilities/courses.ts"
import type { DataPage, ExportMyData } from "../capabilities/data.ts"
import type { GetDueReviews, GetSkillHistory } from "../capabilities/reviews.ts"
import type { LearnerSnapshot } from "../ports/LearnerStore.ts"
import type { CourseView, DueReview, DueReviews, NextSkill, SkillHistory, SkillStanding } from "../views.ts"

// What each read answers, as plain functions of the learner's data at one moment.

const PAGE = 20
const EXPORT_PAGE = 200

export const today = (snapshot: LearnerSnapshot): string => localDay(snapshot.now, snapshot.settings.timeZone)

export const courseOf = (
  { projection }: LearnerSnapshot,
  courseId: CourseId
): Result.Result<CourseState, UnknownCourse> =>
  Result.fromOption(HashMap.get(projection.courses, courseId), () => new UnknownCourse({ courseId }))

/** A skill as it is after a write; the one the write started from, if the write took it away. */
export const latest = ({ projection }: LearnerSnapshot, before: SkillState): SkillState =>
  Option.getOrElse(findSkill(projection, before.courseId, before.skillId), () => before)

const briefly = ({ level, name, skillId }: SkillState): NextSkill => ({ skillId, name, level })

export const nextToTeach = (
  { projection }: LearnerSnapshot,
  courseId: CourseId,
  rules: MasteryRules
): NextSkill | null =>
  HashMap.get(projection.courses, courseId).pipe(
    Option.flatMap((course) => nextSkill(projection, course, rules)),
    Option.map(briefly),
    Option.getOrNull
  )

export const standing = ({ card, level, misconceptions, skillId }: SkillState): SkillStanding => ({
  skillId,
  level,
  dueAt: card.due,
  misconceptions
})

/** The skill a session should open on: the one the last session chose, or else the next one to teach. */
export const focusOf = (snapshot: LearnerSnapshot, course: CourseState, rules: MasteryRules): NextSkill | null =>
  Option.fromNullOr(course.lastFocusNext).pipe(
    Option.flatMap((skillId) => findSkill(snapshot.projection, course.courseId, skillId)),
    Option.match({ onNone: () => nextToTeach(snapshot, course.courseId, rules), onSome: briefly })
  )

/** An agent counts as still tutoring a course this long after its last call. */
const LEASE = { minutes: 10 }

const lastSeen = Order.mapInput(Order.Number, (session: OpenSession) => DateTime.toEpochMillis(session.lastSeenAt))

/** The sessions going on in a course now, the one seen last first. */
export const activeSessions = ({ now, projection }: LearnerSnapshot, courseId: CourseId): ReadonlyArray<OpenSession> =>
  Arr.sort(
    Array.from(HashMap.values(projection.sessions)).filter(
      (session) => session.courseId === courseId && DateTime.isGreaterThan(DateTime.add(session.lastSeenAt, LEASE), now)
    ),
    Order.flip(lastSeen)
  )

/** The agent tutoring a course right now. */
const activeAgent = (snapshot: LearnerSnapshot, courseId: CourseId): Agent | null =>
  activeSessions(snapshot, courseId)[0]?.actor.agent ?? null

/** Where the log last touched a course's skills. Making it counts, so a new course is the latest until another is taught. */
const lastTouched = (skills: ReadonlyArray<SkillState>) => Math.max(0, ...skills.map(({ version }) => version))

interface Listed {
  readonly course: CourseState
  readonly skills: ReadonlyArray<SkillState>
}

/** The last one taught first; courses touched at the same seq by courseId, so the list never follows the hashing. */
const byLastTaught = Order.combine(
  Order.flip(Order.mapInput(Order.Number, ({ skills }: Listed) => lastTouched(skills))),
  Order.mapInput(Order.String, ({ course }: Listed) => course.courseId)
)

/** A skill begins with its first check, right or wrong. */
const isBegun = ({ lastEvidenceAt, level }: SkillState) => level > 0 || lastEvidenceAt !== null

/** Every course, the last one taught first. */
export const listCourses = (snapshot: LearnerSnapshot, rules: MasteryRules): CourseList => ({
  courses: Arr.sort(
    Array.from(HashMap.values(snapshot.projection.courses), (course): Listed => ({
      course,
      skills: courseSkills(snapshot.projection, course)
    })),
    byLastTaught
  ).map(({ course: { courseId, title, version }, skills }) => ({
    courseId,
    title,
    version,
    skills: skills.length,
    due: skills.filter((skill) => isDue(skill, snapshot.now)).length,
    started: skills.some(isBegun),
    learned: skills.filter(({ level }) => level >= rules.readyLevel).length,
    nextSkill: nextToTeach(snapshot, courseId, rules),
    activeAgent: activeAgent(snapshot, courseId)
  }))
})

export const viewCourse = (snapshot: LearnerSnapshot, course: CourseState, rules: MasteryRules): CourseView => ({
  courseId: course.courseId,
  title: course.title,
  version: course.version,
  skills: courseSkills(snapshot.projection, course).map((skill) => ({
    ...standing(skill),
    name: skill.name,
    prerequisites: skill.prerequisites
  })),
  nextSkill: nextToTeach(snapshot, course.courseId, rules),
  activeAgent: activeAgent(snapshot, course.courseId)
})

const byDueDate = Order.mapInput(Order.Number, (review: DueReview) => DateTime.toEpochMillis(review.dueAt))

/** Every skill with a review planned, soonest first, in one course or all of them. */
export const plannedReviews = ({ projection }: LearnerSnapshot, courseId?: CourseId): ReadonlyArray<DueReview> =>
  Arr.sort(
    Array.from(HashMap.values(projection.skills)).flatMap(({ card, level, name, skillId, ...skill }) =>
      card.due === null || (courseId !== undefined && skill.courseId !== courseId)
        ? []
        : [{ courseId: skill.courseId, skillId, name, level, dueAt: card.due }]
    ),
    byDueDate
  )

export const isPast = ({ now }: LearnerSnapshot, review: DueReview): boolean =>
  !DateTime.isGreaterThan(review.dueAt, now)

export const dueReviews = (
  snapshot: LearnerSnapshot,
  { courseId, limit = PAGE }: GetDueReviews
): Result.Result<DueReviews, UnknownCourse> => {
  const read = (): DueReviews => {
    const planned = plannedReviews(snapshot, courseId)
    const now = planned.filter((review) => isPast(snapshot, review))
    const later = planned.slice(now.length)
    const isToday = (review: DueReview) => localDay(review.dueAt, snapshot.settings.timeZone) === today(snapshot)
    return {
      dueNow: now.slice(0, limit),
      dueLaterToday: later.filter(isToday).slice(0, limit),
      nextDueAt: later[0]?.dueAt ?? null
    }
  }
  return courseId === undefined ? Result.succeed(read()) : Result.map(courseOf(snapshot, courseId), read)
}

const aboutSkill =
  (courseId: CourseId, skillId: SkillId) =>
  ({ event }: EventRecord) =>
    "skillId" in event && event.courseId === courseId && event.skillId === skillId

export const skillHistory = (
  snapshot: LearnerSnapshot,
  { before = Number.MAX_SAFE_INTEGER, courseId, limit = PAGE, skillId }: GetSkillHistory
): Result.Result<SkillHistory, UnknownCourse | UnknownSkill> =>
  Result.gen(function* () {
    yield* courseOf(snapshot, courseId)
    yield* Result.fromOption(findSkill(snapshot.projection, courseId, skillId), () => new UnknownSkill({ skillId }))
    const newestFirst = snapshot.records.filter(aboutSkill(courseId, skillId)).reverse()
    const voided = new Set(newestFirst.flatMap(({ event }) => (event._tag === "CheckVoided" ? [event.checkId] : [])))
    const checks = newestFirst.flatMap(({ event, occurredAt: at, seq }) =>
      event._tag === "CheckRecorded" && seq < before ? [{ at, event, seq }] : []
    )
    const page = checks.slice(0, limit)
    return {
      checks: page.map(({ at, event }) => ({
        checkId: event.checkId,
        at,
        kind: event.kind,
        outcome: event.outcome,
        prompted: event.prompted,
        hintCount: event.hintCount,
        targetLevel: event.targetLevel,
        misconceptions: event.misconceptions,
        resolvedMisconceptions: event.resolvedMisconceptions,
        voided: voided.has(event.checkId)
      })),
      levelChanges: newestFirst.flatMap(({ event, occurredAt: at }) =>
        event._tag === "LevelChanged" ? [{ at, from: event.from, to: event.to, reason: event.reason }] : []
      ),
      nextBefore: checks.length > limit ? (page.at(-1)?.seq ?? null) : null
    }
  })

export const dataPage = (
  { records }: LearnerSnapshot,
  { afterSeq = 0, limit = EXPORT_PAGE }: ExportMyData
): DataPage => {
  const rest = records.filter((record) => record.seq > afterSeq)
  const events = rest.slice(0, limit)
  return { events, nextAfterSeq: rest.length > limit ? (events.at(-1)?.seq ?? null) : null }
}
