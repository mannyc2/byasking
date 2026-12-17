import { describe, expect, it } from "@effect/vitest"
import { DateTime, Schema } from "effect"
import { ladderNext } from "../src/index.ts"
import {
  CourseId, CourseVersion, EventId, type EventRecord, Level, nextSkill, PayloadRef, project, SessionHandle, SkillId,
  skillKey, type TutorEvent, TokenId
} from "@tutor/domain"

const course = CourseId.make("co_1")
const a = SkillId.make("sk_a")
const b = SkillId.make("sk_b")
const actor = { client: "test", tokenId: TokenId.make("tok"), agent: "other" } as const
const rules = { schedule: ladderNext, defaultTimeZone: "UTC" }
const day = (n: number, h = 12) => DateTime.makeUnsafe(Date.UTC(2026, 11, n, h))

let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`
const rec = (seq: number, at: DateTime.Utc, event: TutorEvent): EventRecord => ({
  seq, eventId: EventId.make(uuid()), schemaVersion: 1, occurredAt: at, recordedAt: at, actor, event
})
const check = (skillId: SkillId, outcome: "correct" | "partial" | "wrong", prompted = false): TutorEvent => ({
  _tag: "CheckRecorded", checkId: EventId.make(uuid()), session: SessionHandle.make("s1"), courseId: course, skillId,
  kind: "practice", outcome, prompted, hintCount: 0, confidence: null, targetLevel: Level.make(1), timeZone: null,
  question: PayloadRef.make(1), answer: PayloadRef.make(2)
})
const enrolled: TutorEvent = {
  _tag: "Enrolled", courseId: course, title: "Logic", version: CourseVersion.make(1),
  skills: [{ id: b, name: "B", prerequisites: [a] }, { id: a, name: "A", prerequisites: [] }]
}

const history: ReadonlyArray<EventRecord> = [
  rec(1, day(1, 9), enrolled),
  rec(2, day(1), check(a, "correct")),
  rec(3, day(1, 13), check(a, "correct")),
  rec(4, day(2), check(a, "wrong")),
  rec(5, day(4), check(a, "correct", true)),
  rec(6, day(5), check(b, "partial"))
]

describe("project", () => {
  it("rates once per local day and schedules from the ladder", () => {
    const s = project(history, rules).skills.get(skillKey(course, a))!
    // day 1: good (step 0) then a second good the same day is ignored; day 2: again (step 0); day 4: hard (stays at 0)
    expect(s.card.step).toBe(0)
    expect(s.card.due).toEqual(DateTime.add(day(4), { days: 1 }))
    expect(s.evidence).toHaveLength(4)
    expect(s.card.lapses).toBe(1)
  })

  it.prop("gives the same state whatever order events arrive in", [Schema.Array(Schema.Int)], ([keys]) => {
    const shuffled = history
      .map((r, i) => ({ r, k: keys[i] ?? i }))
      .sort((x, y) => x.k - y.k)
      .map((x) => x.r)
    expect(project(shuffled, rules)).toEqual(project(history, rules))
  })

  it("leaves voided checks out", () => {
    const voidable = history[2]!
    const id = voidable.event._tag === "CheckRecorded" ? voidable.event.checkId : EventId.make(uuid())
    const p = project([...history, rec(7, day(6), { _tag: "CheckVoided", checkId: id, courseId: course, skillId: a })], rules)
    expect(p.skills.get(skillKey(course, a))!.evidence).toHaveLength(3)
  })

  it("resets evidence on a level change and picks the next skill by prerequisites", () => {
    const p1 = project(history, rules)
    expect(nextSkill(p1, course)?.skillId).toBe(a)
    const p2 = project([...history, rec(7, day(6), { _tag: "LevelChanged", courseId: course, skillId: a, from: Level.make(0), to: Level.make(3), reason: "placement" })], rules)
    expect(p2.skills.get(skillKey(course, a))!.evidence).toEqual([])
    expect(nextSkill(p2, course)?.skillId).toBe(b)
  })
})
