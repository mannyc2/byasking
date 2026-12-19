import { DateTime, HashMap, Option, Result } from "effect"
import {
  type Agent, assessRaise, checkHistory, type CourseId, courseSkills, decideCheck, decideEndSession, decideEnroll,
  decideLevelChange, decideStartSession, decideVoidCheck, findSkill, FIRST_VERSION, type MasteryRules, SessionHandle,
  sessionSkill, type SkillState, type TutorEvent, UnknownCheck
} from "@tutor/domain"
import type { CheckRecordedView, RecordCheck, VoidCheck } from "../capabilities/checks.ts"
import type { CourseCreated, CreateCourse, DeleteCourse } from "../capabilities/courses.ts"
import type { LevelView, RequestLevelChange } from "../capabilities/levels.ts"
import type { EndSession, SessionEndedView, SessionStartedView, StartSession } from "../capabilities/sessions.ts"
import type { Grade } from "../ports/Grader.ts"
import { LearnerChange, type LearnerDecision, type LearnerSnapshot } from "../ports/LearnerStore.ts"
import type { SkillStanding } from "../views.ts"
import { courseOf, focusOf, isPast, latest, nextToTeach, plannedReviews, standing, today } from "./read.ts"

// What each write decides, and how it answers once its change is in. The domain's deciders make the rules; these put
// a tool's input in front of them and a tool's answer behind them.

const append = <A>(events: ReadonlyArray<TutorEvent>, reply: LearnerDecision<A>["reply"]): LearnerDecision<A> => ({
  change: LearnerChange.Append({ events }),
  reply
})

/** Another agent counts as still tutoring a course this long after its last call. */
const LEASE = { minutes: 10 }

/** Some other token's session on the course, seen recently. */
const otherAgentOn = ({ actor, now, projection }: LearnerSnapshot, courseId: CourseId): Agent | null =>
  Option.getOrNull(Option.map(
    HashMap.findFirst(projection.sessions, (session) =>
      session.courseId === courseId && session.actor.tokenId !== actor.tokenId &&
      DateTime.isGreaterThan(DateTime.add(session.lastSeenAt, LEASE), now)),
    ([, session]) => session.actor.agent
  ))

const recorded = (skill: SkillState, after: LearnerSnapshot, rules: MasteryRules): CheckRecordedView => ({
  ...standing(skill),
  ...(skill.level >= rules.raises.length
    ? { raiseEligible: false, missing: [] }
    : Result.match(assessRaise(skill, today(after), rules), {
      onFailure: (missing) => ({ raiseEligible: false, missing }),
      onSuccess: () => ({ raiseEligible: true, missing: [] })
    }))
})

export const createCourse = (input: CreateCourse, rules: MasteryRules) => (before: LearnerSnapshot) =>
  Result.map(decideEnroll(before.projection, input), (events) =>
    append(events, (after): CourseCreated => ({
      courseId: input.courseId,
      version: FIRST_VERSION,
      nextSkill: nextToTeach(after, input.courseId, rules)
    })))

export const deleteCourse = ({ courseId }: DeleteCourse) => (before: LearnerSnapshot) =>
  Result.map(courseOf(before, courseId), (): LearnerDecision<void> => ({
    change: LearnerChange.ForgetCourse({ courseId }),
    reply: () => undefined
  }))

export const startSession = ({ courseId, eventId }: StartSession, rules: MasteryRules) => (before: LearnerSnapshot) =>
  Result.gen(function*() {
    // Named after its eventId, so a retry names the same session.
    const session = SessionHandle.make(`s_${eventId}`)
    const events = yield* decideStartSession(before.projection, { session, courseId })
    const course = yield* courseOf(before, courseId)
    const otherAgent = otherAgentOn(before, courseId)
    return append(events, (after): SessionStartedView => ({
      sessionId: session,
      dueReviews: plannedReviews(after, courseId).filter((review) => isPast(after, review)),
      focus: focusOf(after, course, rules),
      nextStep: course.lastNextStep,
      openMisconceptions: courseSkills(after.projection, course).flatMap(({ misconceptions, skillId }) =>
        misconceptions.map((code) => ({ skillId, code }))
      ),
      otherAgent
    }))
  })

export const endSession = ({ focusNext, nextStep, sessionId }: EndSession) => (before: LearnerSnapshot) =>
  Result.map(
    decideEndSession(before.projection, {
      session: sessionId,
      focusNext: focusNext ?? null,
      // Trimmed to nothing is the same as not given.
      nextStep: nextStep === undefined || nextStep === "" ? null : nextStep
    }),
    (events) =>
      append(events, (after): SessionEndedView => {
        const planned = plannedReviews(after)
        return {
          dueReviews: planned.filter((review) => isPast(after, review)).length,
          nextDueAt: planned.find((review) => !isPast(after, review))?.dueAt ?? null
        }
      })
  )

export const recordCheck = (input: RecordCheck, grade: Grade, rules: MasteryRules) => (before: LearnerSnapshot) =>
  Result.gen(function*() {
    const events = yield* decideCheck(before.projection, {
      checkId: input.eventId,
      session: input.sessionId,
      skillId: input.skillId,
      kind: input.kind,
      outcome: grade.outcome,
      prompted: input.prompted,
      hintCount: input.hintCount,
      confidence: input.confidence ?? null,
      targetLevel: input.targetLevel,
      timeZone: input.timeZone ?? null,
      misconceptions: input.misconceptions ?? [],
      resolvedMisconceptions: input.resolvedMisconceptions ?? [],
      answerRef: null,
      grader: grade.grader
    })
    const skill = yield* sessionSkill(before.projection, input.sessionId, input.skillId)
    return append(events, (after) => recorded(latest(after, skill), after, rules))
  })

export const voidCheck = ({ checkId }: VoidCheck) => (before: LearnerSnapshot) =>
  Result.gen(function*() {
    const history = checkHistory(before.records, checkId)
    const events = yield* decideVoidCheck(history, { checkId })
    const skill = yield* Result.fromOption(
      Option.flatMap(history.check, ({ courseId, skillId }) => findSkill(before.projection, courseId, skillId)),
      () => new UnknownCheck({ checkId })
    )
    return append(events, (after): SkillStanding => standing(latest(after, skill)))
  })

export const requestLevelChange = (input: RequestLevelChange, rules: MasteryRules) => (before: LearnerSnapshot) =>
  Result.gen(function*() {
    const { expectedLevel, sessionId: session, skillId, to } = input
    const command = { session, skillId, expectedLevel, to, today: today(before) }
    const events = yield* decideLevelChange(before.projection, command, rules)
    const skill = yield* sessionSkill(before.projection, session, skillId)
    return append(events, (after): LevelView => {
      const { dueAt, level } = standing(latest(after, skill))
      return { level, dueAt, nextSkill: nextToTeach(after, skill.courseId, rules) }
    })
  })
