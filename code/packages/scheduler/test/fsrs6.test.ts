import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, DateTime, Effect, Layer, Option, Schema } from "effect"
import { default_w, FSRSVersion } from "ts-fsrs"
import {
  Card,
  CourseId,
  CourseVersion,
  EventId,
  type EventRecord,
  findSkill,
  type FsrsCard,
  type LadderCard,
  Level,
  newCard,
  newFsrsCard,
  project,
  Rating,
  SessionHandle,
  SkillId,
  TokenId
} from "@tutor/domain"
import {
  asFsrs,
  FSRS6_MAXIMUM_INTERVAL_DAYS,
  FSRS6_WEIGHTS,
  fromLadder,
  fsrs6Schedule,
  LADDER_DAYS,
  ladderNext,
  retrievability,
  ReviewScheduler
} from "../src/index.ts"

const t0 = DateTime.makeUnsafe("2026-12-01T09:00:00Z")
const Hours = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 24 * 120 }))
const Review = Schema.Struct({ rate: Rating, hours: Hours })
const History = Schema.Array(Review).check(Schema.isMaxLength(10))
type History = typeof History.Type

const encodeCard = Schema.encodeSync(Schema.fromJsonString(Card))
const ms = (at: DateTime.Utc | null) => (at === null ? Number.NaN : DateTime.toEpochMillis(at))

/** Replays reviews from a new card, each `hours` after the one before; the card and when the last one happened. */
const replay = (history: History, start: Card = newFsrsCard) =>
  history.reduce(
    ({ at, card }, { hours, rate }) => {
      const next = DateTime.add(at, { hours })
      return { at: next, card: fsrs6Schedule(card, rate, next) }
    },
    { at: t0, card: start }
  )

describe("fsrs6Schedule", () => {
  it("is pinned to FSRS-6 with ts-fsrs's own weights", () => {
    expect(FSRSVersion).toContain("FSRS-6")
    expect([...FSRS6_WEIGHTS]).toEqual([...default_w])
    expect(FSRS6_WEIGHTS).toHaveLength(21)
  })

  it.prop("replays to byte-identical cards", [History], ([history]) => {
    const once = replay(history)
    const again = replay(history)
    return encodeCard(once.card) === encodeCard(again.card)
  })

  it.prop(
    "orders intervals: again before hard, hard no later than good, good no later than easy",
    [History, Hours],
    ([history, hours]) => {
      const { at, card } = replay(history)
      const when = DateTime.add(at, { hours })
      const [again, hard, good, easy] = (["again", "hard", "good", "easy"] as const).map((rate) =>
        ms(fsrs6Schedule(card, rate, when).due)
      )
      return again! < hard! && hard! <= good! && good! <= easy!
    }
  )

  it.prop("never lengthens the interval on a lapse", [History, Hours], ([history, hours]) => {
    const { at, card } = replay(history)
    const before = asFsrs(card)
    const after = fsrs6Schedule(card, "again", DateTime.add(at, { hours }))
    return before.state === "new" || after.scheduledDays <= before.scheduledDays
  })

  it.prop("schedules no review more than 365 days ahead", [History, Rating, Hours], ([history, rate, hours]) => {
    const { at, card } = replay(history)
    const when = DateTime.add(at, { hours })
    const next = fsrs6Schedule(card, rate, when)
    return (
      next.scheduledDays <= FSRS6_MAXIMUM_INTERVAL_DAYS &&
      ms(next.due) <= ms(DateTime.add(when, { days: FSRS6_MAXIMUM_INTERVAL_DAYS }))
    )
  })

  it("counts reps and lapses and plans in whole days", () => {
    const first = fsrs6Schedule(newFsrsCard, "good", t0)
    expect(first).toMatchObject({ _tag: "Fsrs", state: "review", reps: 1, lapses: 0, scheduledDays: 3, step: 1 })
    expect(first.due).toEqual(DateTime.add(t0, { days: 3 }))
    expect(first.lastReview).toEqual(t0)
    const lapsed = fsrs6Schedule(first, "again", first.due!)
    expect(lapsed).toMatchObject({ reps: 2, lapses: 1 })
    expect(lapsed.scheduledDays).toBeLessThanOrEqual(first.scheduledDays)
  })
})

describe("retrievability", () => {
  it.prop("stays within 0 and 1 and never rises with time", [History, Hours, Hours], ([history, a, b]) => {
    const { at, card } = replay(history)
    const sooner = retrievability(card, DateTime.add(at, { hours: Math.min(a, b) }))
    const later = retrievability(card, DateTime.add(at, { hours: Math.max(a, b) }))
    return sooner >= 0 && sooner <= 1 && later >= 0 && later <= 1 && later <= sooner
  })

  it("is 0 before the first rating and 1 at a review", () => {
    expect(retrievability(newFsrsCard, t0)).toBe(0)
    expect(retrievability(newCard, t0)).toBe(0)
    const card = fsrs6Schedule(newFsrsCard, "good", t0)
    expect(retrievability(card, t0)).toBe(1)
    // Stability is the interval at which recall falls to 90%.
    expect(
      retrievability(card, DateTime.add(t0, { milliseconds: Math.round(card.stability * 86_400_000) }))
    ).toBeCloseTo(0.9, 6)
  })
})

describe("moving a ladder card to FSRS-6", () => {
  const ladder: LadderCard = { _tag: "Ladder", step: 2, due: DateTime.add(t0, { days: 7 }), reps: 4, lapses: 1 }

  it("keeps its due date, reps and lapses, and reads 90% recall on its due date", () => {
    const moved = fromLadder(ladder)
    expect(moved).toMatchObject({ _tag: "Fsrs", step: 2, reps: 4, lapses: 1, state: "review", scheduledDays: 7 })
    expect(moved.due).toEqual(ladder.due)
    expect(moved.lastReview).toEqual(t0)
    expect(retrievability(ladder, ladder.due!)).toBeCloseTo(0.9, 6)
  })

  it("starts a never-rated ladder card as new", () => {
    expect(fromLadder({ _tag: "Ladder", step: -1, due: null, reps: 0, lapses: 0 })).toEqual(newFsrsCard)
  })

  it.prop(
    "rates a ladder card as FSRS-6 would rate it moved",
    [Schema.Int.check(Schema.isBetween({ minimum: -1, maximum: 5 })), Rating],
    ([step, rate]) => {
      const card: LadderCard = {
        _tag: "Ladder",
        step,
        due: step < 0 ? null : DateTime.add(t0, { days: LADDER_DAYS[step]! }),
        reps: step + 1,
        lapses: 0
      }
      const at = card.due ?? t0
      const next = fsrs6Schedule(card, rate, at)
      expect(next).toEqual(fsrs6Schedule(fromLadder(card), rate, at))
      expect(next.reps).toBe(card.reps + 1)
      expect(next.lapses).toBe(rate === "again" && step >= 0 ? 1 : 0)
    }
  )

  it("lets the ladder carry on from an FSRS card", () => {
    const card = replay([
      { rate: "good", hours: 1 },
      { rate: "good", hours: 24 * 3 }
    ]).card as FsrsCard
    const back = ladderNext(card, "good", DateTime.add(t0, { days: 30 }))
    expect(back).toMatchObject({ _tag: "Ladder", step: Math.min(card.step + 1, 5), reps: card.reps + 1 })
  })

  it("round-trips through the stored card's schema", () => {
    const card = fsrs6Schedule(ladder, "good", ladder.due!)
    const decode = Schema.decodeSync(Schema.fromJsonString(Card))
    expect(decode(encodeCard(card))).toEqual(card)
  })
})

describe("the projection under FSRS-6", () => {
  const course = CourseId.make("logic")
  const skillId = SkillId.make("sk_a")
  const session = SessionHandle.make("s_1")
  const uuid = (n: number) => EventId.make(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
  const record = (seq: number, at: DateTime.Utc, event: EventRecord["event"]): EventRecord => ({
    seq,
    eventId: uuid(seq),
    schemaVersion: 1,
    occurredAt: at,
    recordedAt: at,
    actor: { client: "test", tokenId: TokenId.make("tok"), agent: "other" },
    event
  })
  const enrolled = record(1, t0, {
    _tag: "Enrolled",
    courseId: course,
    title: "Logic",
    version: CourseVersion.make(1),
    skills: [{ id: skillId, name: "Truth tables", prerequisites: [] }]
  })
  const Outcomes = Schema.Array(
    Schema.Struct({ outcome: Schema.Literals(["correct", "partial", "wrong"]), hours: Hours })
  ).check(Schema.isMaxLength(8))

  it.prop("gives the same card whatever order the events arrive in", [Outcomes], ([outcomes]) => {
    let at = t0
    const checks = outcomes.map(({ hours, outcome }, i) => {
      at = DateTime.add(at, { hours })
      return record(i + 2, at, {
        _tag: "CheckRecorded",
        checkId: uuid(i + 2),
        session,
        courseId: course,
        skillId,
        kind: "practice",
        outcome,
        prompted: false,
        hintCount: 0,
        confidence: null,
        targetLevel: Level.make(1),
        timeZone: null,
        misconceptions: [],
        resolvedMisconceptions: [],
        answerRef: null,
        grader: { _tag: "Agent" }
      })
    })
    const cardOf = (records: ReadonlyArray<EventRecord>) =>
      Option.getOrThrow(
        findSkill(project(records, { schedule: fsrs6Schedule, defaultTimeZone: "UTC" }), course, skillId)
      ).card
    const inOrder = cardOf([enrolled, ...checks])
    const reversed = cardOf([...checks].reverse().concat(enrolled))
    return encodeCard(inOrder) === encodeCard(reversed)
  })
})

describe("ReviewScheduler", () => {
  const kindWith = (env: Record<string, string>) =>
    ReviewScheduler.use((s) => Effect.succeed(s.kind)).pipe(
      Effect.provide(ReviewScheduler.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))))
    )

  it.effect("defaults to the ladder", () =>
    Effect.gen(function* () {
      expect(yield* kindWith({})).toBe("ladder")
    })
  )

  it.effect("picks FSRS-6 when SCHEDULER says so", () =>
    Effect.gen(function* () {
      expect(yield* kindWith({ SCHEDULER: "fsrs6" })).toBe("fsrs6")
    })
  )

  it.effect("refuses a schedule it doesn't know", () =>
    Effect.gen(function* () {
      const result = yield* Effect.result(kindWith({ SCHEDULER: "sm2" }))
      expect(result._tag).toBe("Failure")
    })
  )
})
