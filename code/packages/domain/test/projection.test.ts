import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, DateTime, Equal, HashMap, Hash, Option, Schema } from "effect"
import {
  CourseId,
  courseSkills,
  CourseVersion,
  emptyProjection,
  type EventRecord,
  findSkill,
  isDue,
  JobId,
  type LearnerProjection,
  nextSkill,
  project,
  SkillId,
  SkillKey,
  type SkillSeed,
  type TutorEvent
} from "../src/index.ts"
import {
  a,
  actor,
  b,
  check,
  course,
  day,
  enrolled,
  level,
  record,
  rules,
  session,
  started,
  stateOf,
  uuid
} from "./fixtures.ts"

const codes = ["mixes_up_or", "drops_negation", "affirms_consequent"] as const
const Codes = Schema.Array(Schema.Literals(codes))
const CheckStep = Schema.Struct({
  skill: Schema.Literals([a, b]),
  outcome: Schema.Literals(["correct", "partial", "wrong"]),
  prompted: Schema.Boolean,
  hour: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 400 })),
  misconceptions: Codes,
  resolvedMisconceptions: Codes,
  voided: Schema.Boolean
})
type CheckStep = typeof CheckStep.Type

/** A course with one session, the given checks, and a void after each check marked so. */
const history = (steps: ReadonlyArray<CheckStep>): ReadonlyArray<EventRecord> => {
  const at = (hour: number) => DateTime.add(day(2), { hours: hour })
  const events = steps.flatMap(
    ({ hour, skill, voided, ...rest }, i): ReadonlyArray<readonly [TutorEvent, DateTime.Utc]> => {
      const checkId = uuid(500 + i)
      const taken = [check({ checkId, skillId: skill, ...rest }), at(hour)] as const
      return voided ? [taken, [{ _tag: "CheckVoided", checkId, courseId: course, skillId: skill }, at(hour)]] : [taken]
    }
  )
  return [record(1, enrolled, day(1)), record(2, started, day(1)), ...events.map(([e, t], i) => record(i + 3, e, t))]
}
const Steps = Arbitrary.array(Arbitrary.schema(CheckStep), { maxLength: 12 })
const skill = (p: LearnerProjection, id = a) => Option.getOrThrow(findSkill(p, course, id))
const theCourse = (p: LearnerProjection) => Option.getOrThrow(HashMap.get(p.courses, course))

describe("project", () => {
  it.prop(
    "gives the same state whatever order events arrive in",
    [Steps, Schema.Array(Schema.Int)],
    ([steps, keys]) => {
      const records = history(steps)
      const shuffled = records
        .map((r, i) => ({ r, key: keys[i] ?? i }))
        .sort((x, y) => x.key - y.key)
        .map(({ r }) => r)
      return Equal.equals(project(shuffled, rules), project(records, rules))
    }
  )

  it.prop(
    "keeps a misconception open exactly when its last mention noted it without resolving it",
    [Steps],
    ([steps]) => {
      const p = project(history(steps), rules)
      const byTime = steps
        .map((s, i) => ({ s, i }))
        .sort((x, y) => x.s.hour - y.s.hour || x.i - y.i)
        .map(({ s }) => s)
      for (const id of [a, b]) {
        const counted = byTime.filter((s) => s.skill === id && !s.voided)
        const open = codes.filter((code) => {
          const last = counted.findLast(
            (s) => s.misconceptions.includes(code) || s.resolvedMisconceptions.includes(code)
          )
          return last !== undefined && !last.resolvedMisconceptions.includes(code)
        })
        expect([...skill(p, id).misconceptions].sort()).toEqual([...open].sort())
      }
    }
  )

  it.prop("leaves a voided check out, as if it had never been recorded", [Steps], ([steps]) => {
    const kept = project(history(steps.filter((s) => !s.voided)), rules)
    const all = project(history(steps), rules)
    for (const id of [a, b]) {
      expect({ ...skill(all, id), version: 0 }).toEqual({ ...skill(kept, id), version: 0 })
    }
  })

  it.prop("moves a card at most once per local day, except for a lapse", [Steps], ([steps]) => {
    const counted = steps.filter((s) => s.skill === a && !s.voided)
    const days = new Set(counted.map((s) => DateTime.formatIsoDateUtc(DateTime.add(day(2), { hours: s.hour }))))
    const { card } = skill(project(history(counted), rules))
    const lapses = counted.filter((s) => s.outcome === "wrong").length
    return card.lapses === lapses && card.step + 1 <= days.size + lapses
  })

  it("tracks what the last session left for the next, and which sessions are open", () => {
    const open = stateOf([enrolled, started])
    expect(Option.getOrThrow(HashMap.get(open.sessions, session))).toEqual({
      session,
      courseId: course,
      actor,
      startedAt: day(1),
      lastSeenAt: day(1)
    })
    const ended: TutorEvent = { _tag: "SessionEnded", session, courseId: course, focusNext: b, nextStep: "Try a proof" }
    const p = stateOf([enrolled, started, ended])
    expect(theCourse(p)).toMatchObject({ lastNextStep: "Try a proof", lastFocusNext: b })
    expect(HashMap.isEmpty(p.sessions)).toBe(true)
  })

  it("starts evidence over at a new level", () => {
    const raised: TutorEvent = {
      _tag: "LevelChanged",
      courseId: course,
      skillId: a,
      from: level(0),
      to: level(1),
      reason: "requested"
    }
    expect(skill(stateOf([enrolled, started, check(), raised]))).toMatchObject({ level: 1, evidence: [], version: 4 })
  })

  it("gives a skill that is ready with no check behind it a first review, since nobody will teach it again", () => {
    const to = (n: number): TutorEvent => ({
      _tag: "LevelChanged",
      courseId: course,
      skillId: a,
      from: level(0),
      to: level(n),
      reason: "placement"
    })
    const due = (...events: ReadonlyArray<TutorEvent>) => skill(stateOf([enrolled, started, ...events])).card.due
    expect(due(to(2))).toBeNull()
    expect(due(to(3))).toEqual(day(2))
    // A check's own date stands, unless the check was voided.
    const raisedLater = [record(1, enrolled), record(2, started), record(3, check()), record(4, to(3), day(5))]
    expect(skill(project(raisedLater, rules)).card.due).toEqual(day(2))
    const voided: TutorEvent = { _tag: "CheckVoided", checkId: check().checkId, courseId: course, skillId: a }
    expect(due(check(), to(3), voided)).toEqual(day(2))
  })

  it("uses the check's own time zone for its day, and the learner's otherwise", () => {
    const late = record(3, check({ timeZone: "Asia/Tokyo" }), day(2, 20))
    const plain = record(4, check({ checkId: uuid(2) }), day(2, 21))
    const p = project([record(1, enrolled), record(2, started), late, plain], rules)
    expect(skill(p).evidence.map((e) => e.day)).toEqual(["2026-12-03", "2026-12-02"])
  })

  it("folds a check from before the learner enrolled, such as an imported one, into the skill", () => {
    const imported = check({ misconceptions: ["mixes_up_or"], grader: { _tag: "Import", jobId: JobId.make("job_1") } })
    const p = project([record(1, enrolled, day(5)), record(2, started, day(5)), record(3, imported, day(1))], rules)
    expect(skill(p)).toMatchObject({
      evidence: [{ kind: "practice", outcome: "correct", day: "2026-12-01", at: day(1) }],
      card: { step: 0, due: DateTime.add(day(1), { days: 1 }) },
      misconceptions: ["mixes_up_or"],
      lastEvidenceAt: day(1),
      version: 3
    })
  })

  it("keeps a skill's version at the last seq to touch it, when a late check folds in before an earlier one", () => {
    const records = [record(1, enrolled, day(5)), record(2, started, day(5)), record(3, check(), day(6))]
    const p = project([...records, record(4, check({ outcome: "wrong" }), day(1))], rules)
    expect(skill(p).version).toBe(4)
  })

  it("ignores events for a course it has never seen", () => {
    expect(Equal.equals(stateOf([check()]), emptyProjection)).toBe(true)
  })
})

describe("reading a projection", () => {
  it("lists prerequisites first, and teaches the first skill whose prerequisites are ready", () => {
    const placed: TutorEvent = {
      _tag: "LevelChanged",
      courseId: course,
      skillId: a,
      from: level(0),
      to: level(3),
      reason: "placement"
    }
    const p = stateOf([enrolled])
    expect(courseSkills(p, theCourse(p)).map((s) => s.skillId)).toEqual([a, b])
    expect(Option.map(nextSkill(p, theCourse(p)), (s) => s.skillId)).toEqual(Option.some(a))
    const q = stateOf([enrolled, placed])
    expect(Option.map(nextSkill(q, theCourse(q)), (s) => s.skillId)).toEqual(Option.some(b))
  })
  it("calls a skill due from the moment its card says so", () => {
    const p = stateOf([enrolled, started, check()])
    expect([isDue(skill(p), day(1)), isDue(skill(p), day(2)), isDue(skill(p, b), day(30))]).toEqual([
      false,
      true,
      false
    ])
  })
})

describe("a course enrolled again: an edited map", () => {
  const c = SkillId.make("sk_c")
  const again = (version: number, skills: ReadonlyArray<SkillSeed>): TutorEvent => ({
    _tag: "Enrolled",
    courseId: course,
    title: "Logic",
    version: CourseVersion.make(version),
    skills
  })
  const renamed = { id: a, name: "Tables", prerequisites: [] }

  it("takes the new names, order and prerequisites, and keeps what the learner has done", () => {
    const edited = again(2, [
      renamed,
      { id: c, name: "Models", prerequisites: [a] },
      { id: b, name: "Proofs", prerequisites: [c] }
    ])
    const before = [enrolled, started, check({ misconceptions: ["mixes_up_or"] })]
    const p = stateOf([...before, edited])
    expect(theCourse(p)).toMatchObject({ version: 2, skillOrder: [a, c, b] })
    expect(skill(p)).toEqual({ ...skill(stateOf(before)), name: "Tables" })
    expect(skill(p, b)).toMatchObject({ prerequisites: [c], version: 1 })
    expect(skill(p, c)).toMatchObject({ name: "Models", level: 0, evidence: [], version: 4 })
  })

  it("drops a skill the new map leaves out, whatever happened to it, and leaves other courses alone", () => {
    const other: TutorEvent = { ...enrolled, courseId: CourseId.make("rhetoric") }
    const p = stateOf([enrolled, other, started, check({ skillId: b }), again(2, [renamed])])
    expect(Option.isNone(findSkill(p, course, b))).toBe(true)
    expect(HashMap.size(p.skills)).toBe(3)
  })

  it("starts a skill that comes back at the edit that brought it back", () => {
    const p = stateOf([
      enrolled,
      again(2, [renamed]),
      again(3, [renamed, { id: b, name: "Proofs", prerequisites: [a] }])
    ])
    expect(skill(p, b)).toMatchObject({ level: 0, version: 3 })
  })
})

describe("SkillKey", () => {
  it("is a value: equal parts make an equal key", () => {
    const key = () => new SkillKey({ courseId: course, skillId: a })
    expect(Equal.equals(key(), key())).toBe(true)
    expect(Hash.hash(key())).toBe(Hash.hash(key()))
    expect(Equal.equals(key(), new SkillKey({ courseId: course, skillId: b }))).toBe(false)
  })
})
