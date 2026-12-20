import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Schema } from "effect"
import { AnalyticsFact, CohortId, EventRecord, Grader, JobId, toAnalyticsFact, TutorEvent } from "../src/index.ts"
import { check, record } from "./fixtures.ts"

const cohort = CohortId.make("c_1")
const marker = "PRIVATE"
/** Marks every string a person or an agent could have written, or that points back at the learner. */
const marked = (event: TutorEvent): TutorEvent => {
  const text = {
    session: marker,
    courseId: marker,
    skillId: marker,
    diagramId: marker,
    title: marker,
    nextStep: marker,
    focusNext: marker,
    picked: [marker],
    timeZone: marker
  }
  const grader =
    "grader" in event
      ? {
          grader: Grader.match(event.grader, {
            Agent: (agent) => agent,
            Decision: (decision) => ({ ...decision, model: marker }),
            Import: (job) => ({ ...job, jobId: JobId.make(marker) })
          })
        }
      : {}
  return Object.assign({}, event, Object.fromEntries(Object.entries(text).filter(([k]) => k in event)), grader)
}

describe("toAnalyticsFact", () => {
  it.prop("gives every event a well-formed fact with nothing private in it", [Arbitrary.schema(EventRecord)], ([r]) => {
    const fact = toAnalyticsFact(
      { ...r, actor: { client: marker, tokenId: r.actor.tokenId, agent: "other" }, event: marked(r.event) },
      cohort
    )
    const json = JSON.stringify(Schema.encodeSync(Schema.toCodecJson(AnalyticsFact))(fact))
    expect(Schema.is(AnalyticsFact)(fact)).toBe(true)
    expect(json).not.toContain(marker)
    expect(fact).toMatchObject({ cohortId: cohort, eventId: r.eventId, seq: r.seq })
  })

  it("keeps the codes a check carries", () => {
    const event = check({ misconceptions: ["mixes_up_or"], grader: { _tag: "Decision", model: "m" } })
    expect(toAnalyticsFact(record(3, event), cohort)).toMatchObject({
      _tag: "CheckRecorded",
      outcome: "correct",
      misconceptions: ["mixes_up_or"],
      grader: "Decision",
      answeredOnBoard: false
    })
  })
})
