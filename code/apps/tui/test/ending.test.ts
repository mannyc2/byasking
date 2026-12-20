import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { at, open, pass } from "./support/app.ts"
import { type Answer, fakeTutor, moved, turnOf } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const STAGE = "GET /api/sessions/meno/stage"
const COURSE = "GET /api/courses/meno"
const TURN = "POST /api/agent/turn"

/** Every skill of the Meno ready, so its final check is up. */
const ready = (activeAgent: string | null) => ({
  ...wire.meno,
  skills: wire.meno.skills.map((skill) => ({ ...skill, level: 3 })),
  nextSkill: null,
  activeAgent
})

/** A correct final on each skill at `on`, as the learner's record has it. */
const finals = (on: string, from = 20) =>
  wire.meno.skills.map(({ skillId }, i) => ({
    seq: from + i,
    eventId: `0f0a1f6e-6a39-4c5c-9b53-0d2f3f0a01${from + i}`,
    schemaVersion: 1,
    occurredAt: Date.parse(on),
    recordedAt: Date.parse(on),
    actor: { client: "claude-code", tokenId: "token-1", agent: "claude_code" },
    event: {
      _tag: "CheckRecorded",
      checkId: `0f0a1f6e-6a39-4c5c-9b53-0d2f3f0a02${from + i}`,
      session: "session-0",
      courseId: "meno",
      skillId,
      kind: "final",
      outcome: "correct",
      prompted: false,
      hintCount: 0,
      confidence: null,
      targetLevel: 3,
      timeZone: null,
      misconceptions: [],
      resolvedMisconceptions: [],
      answerRef: null,
      grader: { _tag: "Agent" }
    }
  }))

const record = (events: ReadonlyArray<object>) => ({ events: [...wire.events.events, ...events], nextAfterSeq: null })

const on = (answers: Record<string, Answer>) => {
  const tutor = fakeTutor(answers)
  return { tutor, layer: at("/sessions/meno", tutor) }
}

describe("The end of a session", () => {
  it.effect("says what it came to once it closes, and Done goes back to the course as it is now", () => {
    const { layer, tutor } = on({
      [COURSE]: () => wire.taught,
      [STAGE]: () => wire.session(wire.asksWords, wire.diagram)
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Step 2 of 2")
      // Claude Code ends it: the stage empties, and the answer it marked raised the level.
      tutor.answers[STAGE] = () => wire.emptyStage("meno")
      tutor.answers[COURSE] = () => ({
        ...wire.taught,
        activeAgent: null,
        skills: wire.meno.skills.map((skill) => (skill.skillId === "paradox" ? { ...skill, level: 3 } : skill))
      })
      tutor.sockets[0]?.says(moved)
      yield* pass("1 second")
      const said = play.root.text()
      expect(said).toContain("You worked on Meno's paradox.")
      expect(said).toContain("Levels that changed")
      expect(said).toContain("Answers checked")
      expect(said).toContain("3 minutes")
      expect(said).toContain("Next time starts with Meno's paradox.")
      yield* play.click("Done")
      yield* pass("1 second")
      expect(play.root.text()).not.toContain("You worked on")
      expect(play.root.text()).toContain("Nobody is teaching this course right now.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("isn't said for a session that closed before the screen opened", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).not.toContain("You worked on")
      expect(play.root.text()).toContain("Skills")
    }).pipe(Effect.provide(on({}).layer), Effect.scoped)
  )
})

describe("The final check", () => {
  it.effect("is offered once every skill is ready, and asks the tutor here for it", () => {
    const { layer, tutor } = on({
      [COURSE]: () => ready(null),
      [TURN]: () => turnOf({ _tag: "TextDelta", text: "First question." }, { _tag: "Done" })
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("You're ready for the final check on Plato's Meno")
      expect(play.root.text()).toContain("It's 3 questions, with no hints.")
      yield* play.click("Start final check")
      yield* pass("1 second")
      expect(tutor.to("POST", "/api/agent/turn").map(({ body }) => JSON.parse(body).message)).toEqual([
        "I'm ready for the final check. Ask me one question on each skill, with no hints."
      ])
      expect(play.root.text()).toContain("First question.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says to ask the learner's own agent for it when that agent teaches the course", () => {
    const { layer, tutor } = on({ [COURSE]: () => ready("claude_code") })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Start final check")
      expect(play.root.text()).toContain("Ask Claude Code for the final check")
      expect(tutor.to("POST", "/api/agent/turn")).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says when it was passed, and when the later check is", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("You passed the final check on Plato's Meno")
      expect(play.root.text()).toContain("Next check")
      expect(play.root.text()).not.toContain("Start final check")
    }).pipe(
      Effect.provide(
        on({ [COURSE]: () => ready(null), "GET /api/export": () => record(finals("2026-12-17T09:00:00Z")) }).layer
      ),
      Effect.scoped
    )
  )

  it.effect("says the course is mastered once it held a week later", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("mastered")
      expect(play.root.text()).toContain("You still knew it on a later day.")
    }).pipe(
      Effect.provide(
        on({
          [COURSE]: () => ready(null),
          "GET /api/export": () => record([...finals("2026-12-01T09:00:00Z"), ...finals("2026-12-10T09:00:00Z", 40)])
        }).layer
      ),
      Effect.scoped
    )
  )

  it.effect("isn't shown while a skill still isn't ready", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).not.toContain("final check")
    }).pipe(Effect.provide(on({}).layer), Effect.scoped)
  )
})
