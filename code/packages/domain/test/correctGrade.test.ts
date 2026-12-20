import { describe, expect, it } from "@effect/vitest"
import { Option, Result, Schema } from "effect"
import { type CorrectGrade, decideCorrectGrade, GradeCorrection } from "../src/deciders/correctGrade.ts"
import { checkHistory, type EventRecord, findSkill, project, TokenId } from "../src/index.ts"
import { a, check, course, day, enrolled, failureOf, record, rules, started, uuid } from "./fixtures.ts"

const learner = { client: "web", tokenId: TokenId.make("web:lrn_1"), agent: "web" } as const
const graded = check({ checkId: uuid(10), outcome: "wrong", misconceptions: ["confuses_and_with_or"] })
const records: ReadonlyArray<EventRecord> = [record(1, enrolled), record(2, started), record(3, graded, day(2))]

const command = (over: Partial<CorrectGrade> = {}): CorrectGrade => ({
  checkId: uuid(10),
  correctionId: uuid(11),
  newOutcome: "correct",
  actor: learner,
  ...over
})
const decide = (over: Partial<CorrectGrade> = {}, log = records) =>
  decideCorrectGrade(checkHistory(log, over.checkId ?? uuid(10)), command(over))

describe("decideCorrectGrade", () => {
  it("voids the check and records it again with the learner's outcome, keeping everything else", () => {
    const { correction, events } = Result.getOrThrow(decide())
    expect(events).toEqual([
      { _tag: "CheckVoided", checkId: uuid(10), courseId: course, skillId: a },
      { ...graded, checkId: uuid(11), outcome: "correct" }
    ])
    expect(correction).toEqual(
      Option.some({
        checkId: uuid(10),
        correctionId: uuid(11),
        courseId: course,
        skillId: a,
        from: "wrong",
        to: "correct",
        grader: { _tag: "Agent" },
        reason: null,
        actor: learner
      })
    )
  })

  it("keeps the learner's reason as plain text, and refuses one that isn't", () => {
    const kept = Result.getOrThrow(decide({ reason: "  I wrote the right rule,\u200b just slowly  " }))
    expect(Option.map(kept.correction, (c) => c.reason)).toEqual(Option.some("I wrote the right rule, just slowly"))
    expect(Option.map(Result.getOrThrow(decide({ reason: "" })).correction, (c) => c.reason)).toEqual(Option.some(null))
    expect(failureOf(decide({ reason: "<b>no</b>" }))).toMatchObject({ _tag: "TextRejected", field: "reason" })
    expect(failureOf(decide({ reason: "x".repeat(281) }))).toMatchObject({ _tag: "TextRejected", field: "reason" })
  })

  it("refuses a check that isn't there, or was voided: only its correction can be corrected", () => {
    expect(failureOf(decide({ checkId: uuid(99) }))).toMatchObject({ _tag: "UnknownCheck", checkId: uuid(99) })
    const { events } = Result.getOrThrow(decide())
    const corrected = [...records, ...events.map((e, i) => record(4 + i, e, day(3)))]
    expect(failureOf(decide({ checkId: uuid(10), correctionId: uuid(12) }, corrected))._tag).toBe("UnknownCheck")
    const again = Result.getOrThrow(
      decide({ checkId: uuid(11), correctionId: uuid(12), newOutcome: "partial" }, corrected)
    )
    expect(Option.map(again.correction, ({ from, to }) => [from, to])).toEqual(Option.some(["correct", "partial"]))
  })

  it("changes nothing when the check already has that outcome", () => {
    expect(decide({ newOutcome: "wrong" })).toEqual(Result.succeed({ events: [], correction: Option.none() }))
  })

  it("refuses to record the correction under the check's own id", () => {
    expect(failureOf(decide({ correctionId: uuid(10) }))).toMatchObject({ _tag: "TextRejected", field: "eventId" })
  })

  it("moves the skill's evidence and review schedule to the corrected outcome when the log replays", () => {
    const before = findSkill(project(records, rules), course, a).pipe(Option.getOrThrow)
    const { events } = Result.getOrThrow(decide())
    const after = findSkill(
      project([...records, ...events.map((e, i) => record(4 + i, e, day(3)))], rules),
      course,
      a
    ).pipe(Option.getOrThrow)
    expect(before.evidence.map((e) => e.outcome)).toEqual(["wrong"])
    expect(before.card.lapses).toBe(1)
    expect(after.evidence.map((e) => e.outcome)).toEqual(["correct"])
    expect(after.card.lapses).toBe(0)
    expect(after.version).toBeGreaterThan(before.version)
  })

  it("gives a correction that crosses the wire and back unchanged", () => {
    const correction = Option.getOrThrow(Result.getOrThrow(decide({ reason: "close enough" })).correction)
    const codec = Schema.toCodecJson(GradeCorrection)
    expect(Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(correction))))).toEqual(
      correction
    )
  })
})
