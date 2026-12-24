import { Array as Arr, DateTime, HashMap, Match, Option, Order } from "effect"
import { type Card, newCard, type ScheduleNext } from "./card.ts"
import { Level } from "./check.ts"
import { shouldDemote } from "./deciders/demotion.ts"
import type { CheckRecorded, Enrolled, EventRecord, SkillSeed, TutorEvent } from "./events.ts"
import { type Actor, type CourseId, type CourseVersion, type SessionHandle, type SkillId, SkillKey } from "./ids.ts"
import { defaultMasteryRules, type Evidence, localDay, type MasteryRules, rating } from "./policy.ts"
import { inPrerequisiteOrder } from "./skillMap.ts"
import type { MisconceptionCode } from "./text.ts"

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
  /** Open misconceptions, in the order they were first noted. */
  readonly misconceptions: ReadonlyArray<MisconceptionCode>
  /** seq of the last event that touched this skill: the skill's version on the live socket. */
  readonly version: number
}

export interface CourseState {
  readonly courseId: CourseId
  readonly title: string
  readonly version: CourseVersion
  readonly skillOrder: ReadonlyArray<SkillId>
  /** What the last session to end left for the next one. */
  readonly lastNextStep: string | null
  readonly lastFocusNext: SkillId | null
}

export interface OpenSession {
  readonly session: SessionHandle
  readonly courseId: CourseId
  readonly actor: Actor
  readonly startedAt: DateTime.Utc
  readonly lastSeenAt: DateTime.Utc
}

export interface LearnerProjection {
  readonly courses: HashMap.HashMap<CourseId, CourseState>
  readonly skills: HashMap.HashMap<SkillKey, SkillState>
  /** Sessions that have started and not ended. */
  readonly sessions: HashMap.HashMap<SessionHandle, OpenSession>
}

export const emptyProjection: LearnerProjection = {
  courses: HashMap.empty(),
  skills: HashMap.empty(),
  sessions: HashMap.empty()
}

/** Raised when the fold changes, so stored projections are rebuilt from the events. */
export const PROJECTION_VERSION = 5

/** A skill nobody has worked on yet. */
export const seedSkill = (courseId: CourseId, seed: SkillSeed, version: number): SkillState => ({
  courseId,
  skillId: seed.id,
  name: seed.name,
  prerequisites: seed.prerequisites,
  level: Level.make(0),
  card: newCard,
  lastRatedDay: null,
  evidence: [],
  lastEvidenceAt: null,
  misconceptions: [],
  version
})

/** Adds the codes a check noted, then drops the ones it resolved. */
const updateMisconceptions = (open: ReadonlyArray<MisconceptionCode>, check: CheckRecorded) =>
  Arr.dedupe([...open, ...check.misconceptions]).filter((code) => !check.resolvedMisconceptions.includes(code))

/** A skill's version only goes up: a late check folded in its place, before later ones, still counts as the latest. */
const touched = (skill: SkillState, record: EventRecord) => Math.max(skill.version, record.seq)

/** Records the check, then lowers the level if that makes one miss too many. Voiding the check puts the level back. */
const applyCheck = (skill: SkillState, check: CheckRecorded, record: EventRecord, rules: RuleSet): SkillState => {
  const day = localDay(record.occurredAt, check.timeZone ?? rules.defaultTimeZone)
  const rate = rating(check, skill.level)
  // One rating per local day moves the card, so cramming can't push intervals out.
  // A lapse still counts, so a wrong answer is never hidden by an earlier right one.
  const moves = skill.lastRatedDay !== day || rate === "again"
  const checked: SkillState = {
    ...skill,
    card: moves ? rules.schedule(skill.card, rate, record.occurredAt) : skill.card,
    lastRatedDay: moves ? day : skill.lastRatedDay,
    evidence: [
      ...skill.evidence,
      { kind: check.kind, outcome: check.outcome, prompted: check.prompted, day, at: record.occurredAt }
    ],
    lastEvidenceAt: record.occurredAt,
    misconceptions: updateMisconceptions(skill.misconceptions, check),
    version: touched(skill, record)
  }
  return Option.match(shouldDemote(checked, checked.evidence), {
    onNone: () => checked,
    onSome: ({ to }) => applyLevel(checked, to, record, rules)
  })
}

/**
 * A new level starts evidence over. From readyLevel up nobody teaches a skill again, so only a review brings it back:
 * one that gets there with no review date, such as one a diagnostic placed, has the level count as a first good answer.
 */
const applyLevel = (skill: SkillState, to: Level, record: EventRecord, rules: RuleSet): SkillState => {
  const moved = { ...skill, level: to, evidence: [], version: touched(skill, record) }
  if (to < defaultMasteryRules.readyLevel || skill.card.due !== null) return moved
  return {
    ...moved,
    card: rules.schedule(skill.card, "good", record.occurredAt),
    lastRatedDay: localDay(record.occurredAt, rules.defaultTimeZone)
  }
}

type Step = (state: LearnerProjection, record: EventRecord) => LearnerProjection

const onSkill =
  (
    { courseId, skillId }: { readonly courseId: CourseId; readonly skillId: SkillId },
    f: (skill: SkillState, record: EventRecord) => SkillState
  ): Step =>
  (state, record) => ({
    ...state,
    skills: HashMap.modify(state.skills, new SkillKey({ courseId, skillId }), (skill) => f(skill, record))
  })

const touchSession =
  (session: SessionHandle): Step =>
  (state, record) => ({
    ...state,
    sessions: HashMap.modify(state.sessions, session, (s) => ({ ...s, lastSeenAt: record.occurredAt }))
  })

const both =
  (first: Step, second: Step): Step =>
  (state, record) =>
    second(first(state, record), record)

/**
 * A course's skills once it's enrolled with this map. Enrolling it again is an edit: its names and prerequisites replace
 * the ones before, a skill it leaves out (one that was split) goes, and what the learner has done stays.
 */
const withMap = (all: LearnerProjection["skills"], { courseId, skills }: Enrolled, seq: number) => {
  const named = new Set<string>(skills.map((seed) => seed.id))
  return skills.reduce(
    (next, seed) =>
      HashMap.modifyAt(next, new SkillKey({ courseId, skillId: seed.id }), (skill) =>
        Option.some({
          ...Option.getOrElse(skill, () => seedSkill(courseId, seed, seq)),
          name: seed.name,
          prerequisites: seed.prerequisites
        })
      ),
    HashMap.filter(all, (skill) => skill.courseId !== courseId || named.has(skill.skillId))
  )
}

/** One step of the fold per kind of event. Adding an event without a step here is a type error. */
const stepFor = (rules: RuleSet, voided: ReadonlySet<string>) =>
  Match.type<TutorEvent>().pipe(
    Match.tagsExhaustive({
      Enrolled:
        (e): Step =>
        (state, record) => ({
          ...state,
          courses: HashMap.set(state.courses, e.courseId, {
            courseId: e.courseId,
            title: e.title,
            version: e.version,
            skillOrder: inPrerequisiteOrder(e.skills),
            lastNextStep: null,
            lastFocusNext: null
          }),
          skills: withMap(state.skills, e, record.seq)
        }),
      SessionStarted:
        (e): Step =>
        (state, record) => ({
          ...state,
          sessions: HashMap.set(state.sessions, e.session, {
            session: e.session,
            courseId: e.courseId,
            actor: record.actor,
            startedAt: record.occurredAt,
            lastSeenAt: record.occurredAt
          })
        }),
      SessionEnded:
        (e): Step =>
        (state) => ({
          ...state,
          sessions: HashMap.remove(state.sessions, e.session),
          courses: HashMap.modify(state.courses, e.courseId, (course) => ({
            ...course,
            lastNextStep: e.nextStep,
            lastFocusNext: e.focusNext
          }))
        }),
      CheckRecorded: (e): Step =>
        voided.has(e.checkId)
          ? touchSession(e.session)
          : both(
              touchSession(e.session),
              onSkill(e, (skill, record) => applyCheck(skill, e, record, rules))
            ),
      CheckVoided: (e): Step => onSkill(e, (skill, record) => ({ ...skill, version: touched(skill, record) })),
      LevelChanged: (e): Step => onSkill(e, (skill, record) => applyLevel(skill, e.to, record, rules)),
      DiagramShown: (e): Step => touchSession(e.session),
      DiagramPatched: (e): Step => touchSession(e.session),
      BoardActionRecorded: (e): Step => touchSession(e.session)
    })
  )

const bySeq = Order.mapInput(Order.Number, (r: EventRecord) => r.seq)

/**
 * Fold order: every enrolment first, by seq, so each skill is there before anything happens to it; then everything
 * else by when it happened, then seq. Any arrival order gives the same state.
 */
const foldOrder = Order.combineAll([
  Order.mapInput(Order.Boolean, (r: EventRecord) => r.event._tag !== "Enrolled"),
  Order.mapInput(Order.Number, (r: EventRecord) =>
    r.event._tag === "Enrolled" ? 0 : DateTime.toEpochMillis(r.occurredAt)
  ),
  bySeq
])

/**
 * Replays a learner's events. Pure: no clock, no side effects.
 * A late check with an earlier occurredAt lands in its place, so the skill re-projects as if it came in order. That
 * holds for a check imported from before the learner enrolled, too: the enrolment is folded first.
 */
export const project = (records: ReadonlyArray<EventRecord>, rules: RuleSet): LearnerProjection => {
  const { ordered, step } = foldOf(records, rules)
  return ordered.reduce(step, emptyProjection)
}

/** The events in fold order, and the step that takes them one at a time. */
export const foldOf = (records: ReadonlyArray<EventRecord>, rules: RuleSet) => {
  const voided = new Set(records.flatMap((r) => (r.event._tag === "CheckVoided" ? [r.event.checkId] : [])))
  const stepOf = stepFor(rules, voided)
  const step: Step = (state, record) => stepOf(record.event)(state, record)
  return { ordered: Arr.sort(records, foldOrder), step }
}

export const findSkill = (p: LearnerProjection, courseId: CourseId, skillId: SkillId): Option.Option<SkillState> =>
  HashMap.get(p.skills, new SkillKey({ courseId, skillId }))

/** A course's skills, every prerequisite before the skills that need it. */
export const courseSkills = (p: LearnerProjection, course: CourseState): ReadonlyArray<SkillState> =>
  Arr.getSomes(course.skillOrder.map((id) => findSkill(p, course.courseId, id)))

export const isDue = (skill: SkillState, now: DateTime.Utc): boolean =>
  skill.card.due !== null && !DateTime.isGreaterThan(skill.card.due, now)

/** The next skill to teach: the first, in prerequisite order, not yet ready to build on, whose prerequisites all are. */
export const nextSkill = (
  p: LearnerProjection,
  course: CourseState,
  rules: MasteryRules = defaultMasteryRules
): Option.Option<SkillState> => {
  const isReady = (id: SkillId) =>
    Option.exists(findSkill(p, course.courseId, id), (skill) => skill.level >= rules.readyLevel)
  return Arr.findFirst(courseSkills(p, course), (s) => !isReady(s.skillId) && s.prerequisites.every(isReady))
}
