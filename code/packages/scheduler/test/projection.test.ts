import { describe, expect, it } from "@effect/vitest"
import { DateTime, Option } from "effect"
import {
  CourseId,
  CourseVersion,
  EventId,
  type EventRecord,
  findSkill,
  Level,
  project,
  SessionHandle,
  SkillId,
  TokenId,
  type TutorEvent
} from "@tutor/domain"
import { ladderNext } from "../src/index.ts"

const course = CourseId.make("logic")
const skillId = SkillId.make("sk_a")
const session = SessionHandle.make("s_1")
const uuid = (n: number) => EventId.make(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
const day = (n: number, hour = 12) => DateTime.makeUnsafe(Date.UTC(2026, 11, n, hour))

const record = (seq: number, at: DateTime.Utc, event: TutorEvent): EventRecord => ({
  seq,
  eventId: uuid(seq),
  schemaVersion: 1,
  occurredAt: at,
  recordedAt: at,
  actor: { client: "test", tokenId: TokenId.make("tok"), agent: "other" },
  event
})
const check = (seq: number, at: DateTime.Utc, outcome: "correct" | "wrong", prompted = false) =>
  record(seq, at, {
    _tag: "CheckRecorded",
    checkId: uuid(seq),
    session,
    courseId: course,
    skillId,
    kind: "practice",
    outcome,
    prompted,
    hintCount: 0,
    confidence: null,
    targetLevel: Level.make(1),
    timeZone: null,
    misconceptions: [],
    resolvedMisconceptions: [],
    answerRef: null,
    grader: { _tag: "Agent" }
  })

describe("project with the ladder", () => {
  it("rates once per local day and schedules from the ladder", () => {
    const history = [
      record(1, day(1, 9), {
        _tag: "Enrolled",
        courseId: course,
        title: "Logic",
        version: CourseVersion.make(1),
        skills: [{ id: skillId, name: "Truth tables", prerequisites: [] }]
      }),
      check(2, day(1), "correct"),
      check(3, day(1, 13), "correct"),
      check(4, day(2), "wrong"),
      check(5, day(4), "correct", true)
    ]
    const skill = Option.getOrThrow(
      findSkill(project(history, { schedule: ladderNext, defaultTimeZone: "UTC" }), course, skillId)
    )
    // day 1: good (step 0), and a second good the same day doesn't count; day 2: again (step 0); day 4: hard (stays at 0)
    expect(skill.card).toMatchObject({ step: 0, lapses: 1, due: DateTime.add(day(4), { days: 1 }) })
    expect(skill.evidence).toHaveLength(4)
  })
})
