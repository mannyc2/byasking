import { DateTime, HashMap, Option, Result, Schema } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { DataPage } from "@tutor/core/capabilities/data"
import { bktMastery } from "@tutor/domain/bkt"
import { canMarkMastered, delayedFinalDueAt, shouldDemote } from "@tutor/domain/deciders/demotion"
import { type Evidence, type EventRecord, Level, localDay, project, type SkillState } from "@tutor/domain"
import { fsrs6Schedule } from "@tutor/scheduler"
import { makeStack, type Stack, START } from "../src/harness.ts"
import { agentOf, ev } from "./support/agent.ts"

const DAY = 86_400_000
const HOUR = 3_600_000
const GEOMETRY = {
  courseId: "geometry",
  title: "Geometry",
  skills: [
    { id: "squares", name: "Doubling a square", prerequisites: [] },
    { id: "diagonal", name: "The diagonal", prerequisites: [] },
    { id: "proof", name: "The whole proof", prerequisites: [] }
  ]
}
const decodePage = Schema.decodeUnknownSync(Schema.toCodecJson(DataPage))

/** A learner studying with Claude Code on one stack: a session per sitting, a check per answer, on the stack's clock. */
const learnerOn = async (stack: Stack) => {
  const agent = agentOf(stack)
  const { token } = await agent.personalToken("ada")
  const ids = { n: 100 }
  const next = () => ev(ids.n++)
  await agent.ok(token, "create_course", { eventId: next(), ...GEOMETRY })
  /** One sitting: start, one answer, end. Answers where the skill stands after it. */
  const study = async (skillId: string, outcome: string, over: Record<string, unknown> = {}) => {
    const { sessionId } = await agent.ok(token, "start_session", { eventId: next(), courseId: "geometry" })
    const recorded = await agent.ok(token, "record_check", {
      eventId: next(),
      sessionId,
      skillId,
      kind: "review",
      outcome,
      prompted: false,
      hintCount: 0,
      targetLevel: 1,
      ...over
    })
    await agent.ok(token, "end_session", { eventId: next(), sessionId })
    return recorded
  }
  const changeLevel = async (skillId: string, expectedLevel: number, to: number) => {
    const { sessionId } = await agent.ok(token, "start_session", { eventId: next(), courseId: "geometry" })
    return agent.tool(token, "request_level_change", { eventId: next(), sessionId, skillId, expectedLevel, to })
  }
  /** The skill's checks and level changes as the server keeps them, oldest first. */
  const history = async (skillId: string) => {
    const { checks, levelChanges } = await agent.ok(token, "get_skill_history", {
      courseId: "geometry",
      skillId,
      limit: 50
    })
    return { checks: [...checks].reverse(), levelChanges: [...levelChanges].reverse() }
  }
  /** Checks as the deciders read them: since the last level change, voided ones left out, days in UTC. */
  const evidenceOf = async (skillId: string): Promise<ReadonlyArray<Evidence>> => {
    const { checks, levelChanges } = await history(skillId)
    const since = levelChanges.length === 0 ? 0 : Date.parse(levelChanges.at(-1).at)
    return checks
      .filter((c: any) => !c.voided && Date.parse(c.at) > since)
      .map((c: any) => {
        const at = DateTime.makeUnsafe(Date.parse(c.at))
        return { kind: c.kind, outcome: c.outcome, prompted: c.prompted, day: localDay(at, "UTC"), at }
      })
  }
  const due = async () => (await agent.ok(token, "get_due_reviews", { courseId: "geometry" })).dueNow
  const course = async () => agent.ok(token, "get_course", { courseId: "geometry" })
  /** Moves the clock to `at`, epoch milliseconds. */
  const goTo = async (at: number) => stack.advance(at - (await stack.now()))
  return { agent, changeLevel, course, due, evidenceOf, goTo, history, study, token }
}

/** A projection's skills as plain values, to compare two folds by. */
const skillsOf = (skills: HashMap.HashMap<unknown, SkillState>) =>
  Array.from(HashMap.values(skills))
    .map(({ card, evidence, level, skillId }) => ({
      skillId,
      level,
      due: card.due === null ? null : DateTime.formatIso(card.due),
      reps: card.reps,
      lapses: card.lapses,
      evidence: evidence.length
    }))
    .toSorted((a, b) => a.skillId.localeCompare(b.skillId))

/** A fixed shuffle, so a failure can be run again. */
const shuffled = <A>(items: ReadonlyArray<A>, seed: number): Array<A> => {
  const out = [...items]
  let state = seed
  for (let i = out.length - 1; i > 0; i--) {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    const j = state % (i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/**
 * M4: two months of reviews under FSRS-6, replayed in any order to the same state, with BKT's estimate beside them;
 * then the rules a level answers to over time: the two-day demotion and the delayed final.
 */
describe("M4: FSRS-6 over 60 days", () => {
  let stack: Stack
  let me: Awaited<ReturnType<typeof learnerOn>>
  const reviews: Array<{ readonly day: number; readonly outcome: string; readonly interval: number }> = []
  beforeAll(async () => {
    stack = await makeStack({ scheduler: "fsrs6" })
    me = await learnerOn(stack)
  })
  afterAll(() => stack.dispose())

  it("spaces each review further out while the answers are right, and pulls it in after a lapse", async () => {
    const first = await me.study("squares", "correct", { kind: "practice" })
    let dueAt = Date.parse(first.dueAt)
    reviews.push({ day: 0, outcome: "correct", interval: (dueAt - START) / DAY })
    while (dueAt <= START + 60 * DAY) {
      // Not a minute early: the review is due when the schedule says, and the server agrees.
      await me.goTo(dueAt - 60_000)
      expect(await me.due()).toEqual([])
      await me.goTo(dueAt)
      expect((await me.due()).map((r: any) => r.skillId)).toEqual(["squares"])

      // The third answer, on day 17, is a lapse.
      const outcome = reviews.length === 2 ? "wrong" : "correct"
      const recorded = await me.study("squares", outcome)
      const now = await stack.now()
      dueAt = Date.parse(recorded.dueAt)
      reviews.push({ day: (now - START) / DAY, outcome, interval: (dueAt - now) / DAY })
    }

    // FSRS-6's pinned weights make the trajectory exact: 3 and 14 days, the lapse back to 2, then 5, 13 and 29.
    expect(reviews.map(({ day, interval, outcome }) => `day ${day}: ${outcome}, next in ${interval}`)).toEqual([
      "day 0: correct, next in 3",
      "day 3: correct, next in 14",
      "day 17: wrong, next in 2",
      "day 19: correct, next in 5",
      "day 24: correct, next in 13",
      "day 37: correct, next in 29"
    ])
    expect(reviews.at(-1)!.day).toBeLessThanOrEqual(60)
    for (const [i, review] of reviews.entries()) {
      const before = reviews[i - 1]
      if (before === undefined) continue
      if (review.outcome === "wrong") expect(review.interval, `review ${i}`).toBeLessThan(before.interval)
      else if (before.outcome === "correct") expect(review.interval, `review ${i}`).toBeGreaterThan(before.interval)
    }
    // FSRS-6 schedules in whole days, never past its 365-day cap.
    for (const { interval } of reviews) {
      expect(Number.isInteger(interval)).toBe(true)
      expect(interval).toBeLessThanOrEqual(365)
    }
    expect(reviews.filter((r) => r.outcome === "wrong")).toHaveLength(1)
  })

  it("replays the exported log to the same state in any order, and the server's state is that state", async () => {
    const records: Array<EventRecord> = []
    let afterSeq: number | null = 0
    while (afterSeq !== null) {
      const page = await stack.page("ada", `/api/export?afterSeq=${afterSeq}&limit=25`)
      expect(page.status).toBe(200)
      const decoded: DataPage = decodePage(page.json)
      records.push(...decoded.events)
      afterSeq = decoded.nextAfterSeq
    }
    expect(records.filter((r) => r.event._tag === "CheckRecorded")).toHaveLength(reviews.length)

    const rules = { schedule: fsrs6Schedule, defaultTimeZone: "UTC" }
    const inOrder = skillsOf(project(records, rules).skills)
    expect(skillsOf(project([...records].reverse(), rules).skills)).toEqual(inOrder)
    for (const seed of [1, 7, 42, 1_000_003]) {
      expect(skillsOf(project(shuffled(records, seed), rules).skills), `seed ${seed}`).toEqual(inOrder)
    }

    const squares = inOrder.find((s) => s.skillId === "squares")!
    expect(squares).toMatchObject({ reps: reviews.length, lapses: 1, evidence: reviews.length })
    const server = (await me.course()).skills.find((s: any) => s.skillId === "squares")
    expect(server).toMatchObject({ level: squares.level, dueAt: squares.due })
  })

  it("keeps BKT's estimate beside the levels, never deciding one", async () => {
    const evidence = await me.evidenceOf("squares")
    const { pKnown, trajectory } = bktMastery(evidence)
    expect(trajectory.map((p) => p.outcome)).toEqual(reviews.map((r) => r.outcome))
    const lapse = trajectory.findIndex((p) => p.outcome === "wrong")
    expect(trajectory[lapse]!.pKnown).toBeLessThan(trajectory[lapse - 1]!.pKnown)
    for (const [i, point] of trajectory.entries()) {
      if (i > 0 && point.outcome === "correct") expect(point.pKnown).toBeGreaterThan(trajectory[i - 1]!.pKnown)
    }
    expect(pKnown).toBeGreaterThan(0.9)
    // However sure BKT is, the level is the one the rules and the agent set: still 0, as nobody asked for a raise.
    expect((await me.course()).skills.find((s: any) => s.skillId === "squares").level).toBe(0)
  })
})

describe("M4: the rules a level answers to over time", () => {
  let stack: Stack
  let me: Awaited<ReturnType<typeof learnerOn>>
  beforeAll(async () => {
    stack = await makeStack({ scheduler: "fsrs6" })
    me = await learnerOn(stack)
  })
  afterAll(() => stack.dispose())

  it("lowers a level only for unprompted misses on two days, at least 12 hours apart", async () => {
    await me.study("diagonal", "correct", { kind: "practice" })
    await me.study("diagonal", "correct", { kind: "practice", prompted: true })
    const raised = await me.changeLevel("diagonal", 0, 1)
    expect(raised.structuredContent).toMatchObject({ level: 1 })
    const demotion = async () => shouldDemote({ level: Level.make(1) }, await me.evidenceOf("diagonal"))

    const day0 = START - 9 * HOUR // Midnight UTC on the first day.
    await me.goTo(day0 + 16 * HOUR)
    await me.study("diagonal", "wrong")
    await me.study("diagonal", "wrong", { prompted: true, hintCount: 2 })
    expect(Option.isNone(await demotion())).toBe(true)
    await me.goTo(day0 + 23.5 * HOUR)
    await me.study("diagonal", "wrong")
    // Two misses, but on one day.
    expect(Option.isNone(await demotion())).toBe(true)
    await me.goTo(day0 + 25 * HOUR)
    await me.study("diagonal", "wrong")
    // Two days now, but the first and last misses are 9 hours apart: a midnight isn't a second day.
    expect(Option.isNone(await demotion())).toBe(true)
    await me.goTo(day0 + 34 * HOUR)
    await me.study("diagonal", "wrong")
    const due = await demotion()
    expect(Option.getOrNull(due)).toMatchObject({ from: 1, to: 0 })

    // The agent acts on it, and the server keeps the change.
    const lowered = await me.changeLevel("diagonal", 1, 0)
    expect(lowered.structuredContent).toMatchObject({ level: 0 })
    const { levelChanges } = await me.history("diagonal")
    expect(levelChanges.map((c: any) => `${c.from}->${c.to}`)).toEqual(["0->1", "1->0"])
    // After the change the slate is clean: nothing more to lower.
    expect(await me.evidenceOf("diagonal")).toEqual([])
  })

  it("marks a course mastered only after a retention check at least 7 days after the final", async () => {
    await me.study("proof", "correct", { kind: "final", targetLevel: 5 })
    const finalAt = DateTime.makeUnsafe(await stack.now())
    /** The final's pass and the latest retention pass after it, as the history has them, put to the rule. */
    const masteredAt = async () => {
      const passes = (await me.evidenceOf("proof")).filter((e) => e.outcome === "correct")
      const final = passes.find((e) => e.kind === "final")
      const retention = passes.filter((e) => e.kind === "review" && final !== undefined && e.at > final.at).at(-1)
      return canMarkMastered(final?.at ?? null, retention?.at ?? null, DateTime.makeUnsafe(await stack.now()))
    }
    expect(Result.getFailure(await masteredAt())).toEqual(
      Option.some([`a passed retention check on or after ${DateTime.formatIso(delayedFinalDueAt(finalAt))}`])
    )

    // A retention pass three days on is recency, not memory.
    await stack.advance(3 * DAY)
    await me.study("proof", "correct")
    const early = Result.getFailure(await masteredAt())
    expect(Option.getOrThrow(early)[0]).toMatch(/^a retention check at least 7 days after the final/)

    // The next one, once 7 days have passed since the final, is.
    const dueAt = DateTime.toEpochMillis(delayedFinalDueAt(finalAt))
    expect(dueAt - DateTime.toEpochMillis(finalAt)).toBe(7 * DAY)
    await me.goTo(dueAt)
    await me.study("proof", "correct")
    expect(Result.getSuccess(await masteredAt()).pipe(Option.map(DateTime.toEpochMillis))).toEqual(Option.some(dueAt))
  })
})
