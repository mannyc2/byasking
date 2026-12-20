import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Ref } from "effect"
import { TestClock } from "effect/testing"
import { AiError, type Response } from "effect/ai"
import { Level, MisconceptionCode } from "@tutor/domain"
import { GradeUnavailable } from "../src/errors.ts"
import {
  type DecisionGrade,
  DecisionGrader,
  GRADE_PROMPT_VERSION,
  GRADE_TIMEOUT,
  type GradeRequest,
  settle,
  toGrade
} from "../src/grader.ts"
import { CurrentExchange, recordAnswer, RecordAnswerLive } from "../src/recordAnswer.ts"
import { aiError, json, type Reply, scripted } from "./support/scripted.ts"
import { checksOf, course, Learner, openSession, tables, uuid } from "./support/world.ts"

const code = (text: string) => MisconceptionCode.make(text)
const request: GradeRequest = {
  skill: { id: tables, name: "Truth tables", level: Level.make(1) },
  targetLevel: Level.make(2),
  question: "What is true AND false?",
  answer: "False, because AND needs both sides true.",
  hintCount: 0,
  openMisconceptions: [code("treats_and_as_or")]
}
const verdictOf = (outcome: DecisionGrade["outcome"]): DecisionGrade => ({
  outcome,
  misconceptions: [],
  resolvedMisconceptions: [],
  confidence: "medium",
  rationale: "Scripted."
})
const verdict = {
  outcome: "correct",
  misconceptions: [],
  resolvedMisconceptions: ["treats_and_as_or"],
  confidence: "high",
  rationale: "Gives the value and the reason."
}

/** Grades `request` against one scripted reply. */
const gradeWith = (reply: Reply<Response.PartEncoded>) =>
  Effect.gen(function* () {
    const model = yield* scripted({ generate: [reply] })
    const grade = yield* DecisionGrader.use((grader) => grader.grade(request)).pipe(
      Effect.provide(DecisionGrader.decisionLayer.pipe(Layer.provide(model.layer)))
    )
    return { grade, sent: yield* Ref.get(model.sent) }
  })

const unavailable = (reply: Reply<Response.PartEncoded>) =>
  Effect.flip(Effect.map(gradeWith(reply), ({ grade }) => grade))

describe("DecisionGrader", () => {
  it.effect("decodes the model's verdict", () =>
    Effect.gen(function* () {
      const { grade, sent } = yield* gradeWith(json(verdict))
      expect(grade).toEqual({ ...verdict, resolvedMisconceptions: [code("treats_and_as_or")] })
      const format = sent[0]?.responseFormat
      expect(format?.type === "json" && format.objectName).toBe("grade")
      const said = JSON.stringify(sent[0]?.prompt.content)
      expect(said).toContain("<<<question\\nWhat is true AND false?\\nquestion>>>")
      expect(said).toContain("<<<answer\\nFalse, because AND needs both sides true.\\nanswer>>>")
    })
  )

  it.effect("is GradeUnavailable when the model refuses", () =>
    Effect.gen(function* () {
      expect(yield* unavailable(json(verdict, "content-filter"))).toMatchObject({ problem: "refused" })
      const policy = aiError(new AiError.ContentPolicyError({ description: "declined" }))
      expect(yield* unavailable(policy)).toMatchObject({ problem: "refused" })
    })
  )

  it.effect("is GradeUnavailable, never a guess, when the reply isn't a verdict", () =>
    Effect.gen(function* () {
      const malformed = [{ type: "text", text: "Looks right to me!" }, json(verdict)[1]!] as const
      for (const reply of [malformed, json({ ...verdict, outcome: "great" }), json(verdict, "length")]) {
        const error = yield* unavailable(reply)
        expect(error).toBeInstanceOf(GradeUnavailable)
        expect(error.problem).toBe("invalid_output")
      }
      expect(
        yield* unavailable(
          aiError(new AiError.NetworkError({ reason: "TransportError", method: "POST", url: "https://model.test" }))
        )
      ).toMatchObject({
        problem: "model_error"
      })
    })
  )

  it.effect("is GradeUnavailable when the model takes too long", () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(unavailable("hang"))
      yield* TestClock.adjust(GRADE_TIMEOUT)
      expect(yield* Fiber.join(fiber)).toMatchObject({ problem: "timeout" })
    })
  )

  it("resolves only open codes, only on a correct answer, and never opens what it resolves", () => {
    const open = [code("a"), code("b")]
    const settled = settle(
      {
        outcome: "correct",
        misconceptions: [code("b"), code("c"), code("c")],
        resolvedMisconceptions: [code("a"), code("b"), code("z")],
        confidence: "medium",
        rationale: ""
      },
      open
    )
    expect(settled.resolvedMisconceptions).toEqual([code("a"), code("b")])
    expect(settled.misconceptions).toEqual([code("c")])
    expect(settle({ ...settled, outcome: "partial" }, open).resolvedMisconceptions).toEqual([])
  })

  it("stamps the grade with the model and the prompt's version", () => {
    const decided: DecisionGrade = { ...settle(verdictOf("wrong"), []), confidence: "low" }
    expect(toGrade(decided, "m")).toEqual({
      outcome: "wrong",
      grader: { _tag: "Decision", model: `m@${GRADE_PROMPT_VERSION}` }
    })
  })
})

describe("record_answer", () => {
  const answer = (reply: Reply<Response.PartEncoded>) =>
    Effect.gen(function* () {
      const model = yield* scripted({ generate: [reply] })
      const sessionId = yield* openSession
      const graded = RecordAnswerLive.pipe(Layer.provide(DecisionGrader.decisionLayer), Layer.provide(model.layer))
      const result = yield* Effect.flatMap(recordAnswer.service, (run) =>
        run({
          eventId: uuid(3),
          sessionId,
          skillId: tables,
          kind: "practice",
          prompted: false,
          hintCount: 0,
          targetLevel: Level.make(1),
          question: "What is true AND false?"
        })
      ).pipe(
        Effect.provide(graded),
        Effect.provideService(CurrentExchange, { courseId: course, answer: "False." }),
        Effect.result
      )
      return { result, checks: yield* checksOf(tables) }
    }).pipe(Effect.provide(Learner))

  it.effect("records nothing when the answer can't be graded", () =>
    Effect.gen(function* () {
      for (const reply of [json(verdict, "content-filter"), json({ nope: true })]) {
        const { result, checks } = yield* answer(reply)
        expect(result._tag).toBe("Failure")
        expect(result._tag === "Failure" && result.failure._tag).toBe("GradeUnavailable")
        expect(checks).toEqual([])
      }
    })
  )

  it.effect("records the grader's verdict, not the agent's", () =>
    Effect.gen(function* () {
      const { result, checks } = yield* answer(json({ ...verdict, outcome: "partial", resolvedMisconceptions: [] }))
      expect(result._tag).toBe("Success")
      expect(checks.map((check) => check.outcome)).toEqual(["partial"])
    })
  )
})
