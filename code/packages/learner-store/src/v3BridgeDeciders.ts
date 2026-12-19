// INTEGRATION: replace with @tutor/domain & @tutor/core exports after merging lane/core
import { DateTime, Option, Result } from "effect"
import {
  canRaise,
  CoursePinned,
  type CourseId,
  CourseVersion,
  type EventId,
  InvalidSkillMap,
  type Level,
  Level as LevelSchema,
  LevelChangeNotEarned,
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
import type { TutorEvent } from "./v3Bridge.ts"
import type { LearnerProjection } from "./v3BridgeLogic.ts"

// The pure deciders SPEC.md gives Lane 2 (`decideEnroll`, `decideStartSession`, `decideCheck`, ...): no I/O, no throw.

type Decided<E> = Result.Result<ReadonlyArray<TutorEvent>, E>

const findSkill = (p: LearnerProjection, courseId: CourseId, skillId: SkillId) =>
  Option.fromNullishOr(p.skills.get(skillKey(courseId, skillId)))

export const decideEnroll = (p: LearnerProjection, cmd: {
  readonly courseId: CourseId
  readonly title: string
  readonly skills: ReadonlyArray<SkillSeed>
  readonly placements: ReadonlyArray<{ readonly skillId: SkillId; readonly level: Level }>
}): Decided<CoursePinned | InvalidSkillMap> => {
  const existing = p.courses.get(cmd.courseId)
  if (existing !== undefined) return Result.fail(new CoursePinned({ courseId: cmd.courseId, pinned: existing.version }))
  const problems = validateSkillMap(cmd.skills)
  if (problems.length > 0) return Result.fail(new InvalidSkillMap({ problems }))
  const zero = LevelSchema.make(0)
  return Result.succeed([
    { _tag: "Enrolled", courseId: cmd.courseId, title: cmd.title, version: CourseVersion.make(1), skills: cmd.skills },
    ...cmd.placements.filter((pl) => pl.level > 0).map((pl): TutorEvent => ({
      _tag: "LevelChanged", courseId: cmd.courseId, skillId: pl.skillId, from: zero, to: pl.level, reason: "placement"
    }))
  ])
}

export const decideStartSession = (p: LearnerProjection, cmd: {
  readonly courseId: CourseId
  readonly session: SessionHandle
}): Decided<UnknownCourse> =>
  p.courses.has(cmd.courseId)
    ? Result.succeed([{ _tag: "SessionStarted", session: cmd.session, courseId: cmd.courseId }])
    : Result.fail(new UnknownCourse({ courseId: cmd.courseId }))

export const decideCheck = (
  p: LearnerProjection,
  check: Extract<TutorEvent, { readonly _tag: "CheckRecorded" }>
): Decided<UnknownSkill | TextRejected> => {
  if (Option.isNone(findSkill(p, check.courseId, check.skillId))) return Result.fail(new UnknownSkill({ skillId: check.skillId }))
  if (check.timeZone !== null && Option.isNone(DateTime.zoneMakeNamed(check.timeZone))) {
    return Result.fail(new TextRejected({ field: "timeZone", reason: "it isn't an IANA time zone such as Europe/Paris" }))
  }
  return Result.succeed([check])
}

export const decideLevelChange = (p: LearnerProjection, cmd: {
  readonly courseId: CourseId
  readonly skillId: SkillId
  readonly expectedLevel: Level
  readonly to: Level
  readonly today: string
}): Decided<UnknownSkill | StaleLevel | LevelChangeNotEarned> => {
  const found = findSkill(p, cmd.courseId, cmd.skillId)
  if (Option.isNone(found)) return Result.fail(new UnknownSkill({ skillId: cmd.skillId }))
  const s = found.value
  if (s.level !== cmd.expectedLevel) return Result.fail(new StaleLevel({ skillId: cmd.skillId, current: s.level }))
  if (cmd.to === s.level) return Result.succeed([])
  if (cmd.to > s.level) {
    if (cmd.to > s.level + 1) {
      return Result.fail(new LevelChangeNotEarned({ skillId: cmd.skillId, missing: [`one level at a time: ask for ${s.level + 1}`] }))
    }
    const decision = canRaise(s.level, s.evidence, cmd.today)
    if (decision._tag === "Refused") return Result.fail(new LevelChangeNotEarned({ skillId: cmd.skillId, missing: decision.missing }))
  }
  return Result.succeed([
    { _tag: "LevelChanged", courseId: cmd.courseId, skillId: cmd.skillId, from: s.level, to: cmd.to, reason: "requested" }
  ])
}

export const decideEndSession = (
  p: LearnerProjection,
  end: Extract<TutorEvent, { readonly _tag: "SessionEnded" }>
): Decided<UnknownSkill> =>
  end.focusNext !== null && Option.isNone(findSkill(p, end.courseId, end.focusNext))
    ? Result.fail(new UnknownSkill({ skillId: end.focusNext }))
    : Result.succeed([end])

/** Voiding a check that doesn't count (unknown or already voided) changes nothing, so a retry is harmless. */
export const decideVoidCheck = (p: LearnerProjection, cmd: {
  readonly courseId: CourseId
  readonly skillId: SkillId
  readonly checkId: EventId
}): Decided<UnknownSkill> => {
  const found = findSkill(p, cmd.courseId, cmd.skillId)
  if (Option.isNone(found)) return Result.fail(new UnknownSkill({ skillId: cmd.skillId }))
  return Result.succeed(found.value.checkIds.includes(cmd.checkId) ? [{ _tag: "CheckVoided", ...cmd }] : [])
}
