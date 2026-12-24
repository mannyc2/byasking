import { DateTime, Result } from "effect"
import {
  type Actor,
  CourseId,
  CourseVersion,
  EventId,
  type EventRecord,
  Level,
  project,
  type RuleSet,
  type ScheduleNext,
  SessionHandle,
  SkillId,
  TokenId,
  type TutorEvent
} from "../src/index.ts"

export const course = CourseId.make("logic")
export const session = SessionHandle.make("s_1")
export const a = SkillId.make("sk_a")
export const b = SkillId.make("sk_b")
export const actor: Actor = { client: "test", tokenId: TokenId.make("tok_1"), agent: "other" }

export const uuid = (n: number) => EventId.make(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
export const day = (n: number, hour = 12) => DateTime.makeUnsafe(Date.UTC(2026, 11, n, hour))
export const level = (n: number) => Level.make(n)

/** A stand-in schedule: counts ratings, and each one is due a day after the last. */
const schedule: ScheduleNext = (card, rating, at) => ({
  ...card,
  step: card.step + 1,
  due: DateTime.add(at, { days: 1 }),
  lapses: rating === "again" ? card.lapses + 1 : card.lapses
})
export const rules: RuleSet = { schedule, defaultTimeZone: "UTC" }

export const record = (seq: number, event: TutorEvent, occurredAt = day(1)): EventRecord => ({
  seq,
  eventId: uuid(seq),
  schemaVersion: 1,
  occurredAt,
  recordedAt: occurredAt,
  actor,
  event
})
export const log = (events: ReadonlyArray<TutorEvent>) => events.map((event, i) => record(i + 1, event))
export const stateOf = (events: ReadonlyArray<TutorEvent>) => project(log(events), rules)

export type CheckEvent = Extract<TutorEvent, { readonly _tag: "CheckRecorded" }>
export const check = (over: Partial<CheckEvent> = {}): CheckEvent => ({
  _tag: "CheckRecorded",
  checkId: uuid(900),
  session,
  courseId: course,
  skillId: a,
  kind: "practice",
  outcome: "correct",
  prompted: false,
  hintCount: 0,
  confidence: null,
  targetLevel: level(1),
  timeZone: null,
  misconceptions: [],
  resolvedMisconceptions: [],
  answerRef: null,
  grader: { _tag: "Agent" },
  ...over
})

export const seeds = [
  { id: b, name: "Proofs", prerequisites: [a] },
  { id: a, name: "Truth tables", prerequisites: [] }
]
export const enrolled: TutorEvent = {
  _tag: "Enrolled",
  courseId: course,
  title: "Logic",
  version: CourseVersion.make(1),
  skills: seeds
}
export const started: TutorEvent = { _tag: "SessionStarted", session, courseId: course }

export const failureOf = <A, E>(result: Result.Result<A, E>): E => Result.getOrThrow(Result.flip(result))

/** A beat as an agent sends it, but for whose it is: an argument with two premises, and a question about them. */
export const twoPremises = {
  title: "Two premises",
  scene: {
    _tag: "ArgumentMap",
    label: "Meno's argument",
    layout: "converging",
    premises: [
      { id: "p1", text: "You know it", madeBy: "source" },
      { id: "p2", text: "Or you don't", madeBy: "source" }
    ],
    conclusion: { id: "c", text: "You can't look for it", madeBy: "source" }
  },
  captions: [{ text: "Meno gives two cases." }],
  ask: { _tag: "Stage", says: { text: "Which would you give up?" } }
}
