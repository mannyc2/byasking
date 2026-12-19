import { Context, Effect, Layer, Match, Option, Result, Schema } from "effect"
import {
  CheckKind,
  Confidence,
  CourseId,
  CoursePinned,
  EventId,
  HintCount,
  IdempotencyConflict,
  InvalidSkillMap,
  Level,
  LevelChangeNotEarned,
  localDay,
  MisconceptionCode,
  Outcome,
  QuotaExceeded,
  RateLimited,
  SessionClosed,
  SessionHandle,
  SkillId,
  SkillSeed,
  StaleLevel,
  TextRejected,
  UnknownCourse,
  UnknownSkill
} from "@tutor/domain"
import { dieOnDbError } from "./db/client.ts"
import { SessionRepo } from "./repos/sessions.ts"
import { type Decision, LearnerTx, type WriteContext } from "./tx.ts"
import { Agent, Grader, type Principal, ShortPlan, TutorEvent } from "./v3Bridge.ts"
import {
  decideCheck,
  decideEndSession,
  decideEnroll,
  decideLevelChange,
  decideStartSession,
  decideVoidCheck
} from "./v3BridgeDeciders.ts"

/** The writes the learner's object runs. Each one is decided on the projection inside one LearnerTx. */
export const TutorCommand = Schema.TaggedUnion({
  Enroll: {
    courseId: CourseId,
    title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
    skills: Schema.Array(SkillSeed),
    placements: Schema.Array(Schema.Struct({ skillId: SkillId, level: Level }))
  },
  StartSession: { courseId: CourseId },
  RecordCheck: {
    session: SessionHandle,
    skillId: SkillId,
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean,
    hintCount: HintCount,
    confidence: Schema.NullOr(Confidence),
    targetLevel: Level,
    timeZone: Schema.NullOr(Schema.String),
    misconceptions: Schema.Array(MisconceptionCode),
    resolvedMisconceptions: Schema.Array(MisconceptionCode),
    answerRef: Schema.NullOr(EventId),
    grader: Grader
  },
  ChangeLevel: { session: SessionHandle, skillId: SkillId, expectedLevel: Level, to: Level },
  EndSession: { session: SessionHandle, focusNext: Schema.NullOr(SkillId), nextStep: Schema.NullOr(ShortPlan) },
  VoidCheck: { courseId: CourseId, skillId: SkillId, checkId: EventId }
})
export type TutorCommand = typeof TutorCommand.Type

/** What a command answers: the log position after it, the events it appended, and who else is tutoring. */
export const CommandOutcome = Schema.Struct({
  seq: Schema.Int,
  events: Schema.Array(TutorEvent),
  otherAgent: Schema.NullOr(Agent)
})
export type CommandOutcome = typeof CommandOutcome.Type

export const CommandFailure = Schema.Union([
  UnknownCourse,
  UnknownSkill,
  CoursePinned,
  InvalidSkillMap,
  StaleLevel,
  LevelChangeNotEarned,
  SessionClosed,
  TextRejected,
  IdempotencyConflict,
  RateLimited,
  QuotaExceeded
])
export type CommandFailure = typeof CommandFailure.Type

const outcome = (otherAgent: Agent | null = null) => (after: { readonly seq: number }, appended: ReadonlyArray<{ readonly event: TutorEvent }>): CommandOutcome => ({
  seq: after.seq,
  events: appended.map((r) => r.event),
  otherAgent
})

const decided = <E>(result: Result.Result<ReadonlyArray<TutorEvent>, E>, otherAgent: Agent | null = null) =>
  Effect.map(Effect.fromResult(result), (events) => ({ events, respond: outcome(otherAgent) }))

/** Runs one command for the caller, idempotently by `key`. */
export class LearnerCommands extends Context.Service<LearnerCommands, {
  readonly execute: (principal: Principal, key: EventId, command: TutorCommand) => Effect.Effect<CommandOutcome, CommandFailure>
}>()("tutor/learner-store/LearnerCommands") {
  static readonly layer = Layer.effect(
    LearnerCommands,
    Effect.gen(function*() {
      const tx = yield* LearnerTx
      const sessions = yield* SessionRepo
      const encodeCommand = Schema.encodeSync(TutorCommand)

      const execute = Effect.fn("LearnerCommands.execute")(function*(principal: Principal, key: EventId, command: TutorCommand) {
        const request = { principal, key, tool: command._tag, args: encodeCommand(command), output: CommandOutcome }
        const run = <E>(decide: (ctx: WriteContext) => Effect.Effect<Decision<CommandOutcome>, E>) => tx.write(request, decide)

        const result = yield* dieOnDbError(Match.valueTags(command, {
          Enroll: (c) => run(({ projection }) => decided(decideEnroll(projection, c))),
          StartSession: (c) =>
            run(({ projection }) =>
              Effect.gen(function*() {
                if (!projection.courses.has(c.courseId)) return yield* new UnknownCourse({ courseId: c.courseId })
                const opened = yield* sessions.open({ courseId: c.courseId, tokenId: principal.tokenId, agent: principal.agent })
                return yield* decided(
                  decideStartSession(projection, { courseId: c.courseId, session: opened.session }),
                  Option.getOrNull(opened.otherAgent)
                )
              })
            ),
          RecordCheck: ({ _tag, session, ...check }) =>
            run(({ projection }) =>
              Effect.flatMap(sessions.touch(session), (s) =>
                decided(decideCheck(projection, { _tag: "CheckRecorded", checkId: key, session, courseId: s.courseId, ...check }))
              )
            ),
          ChangeLevel: (c) =>
            run(({ now, projection, timeZone }) =>
              Effect.flatMap(sessions.touch(c.session), (s) =>
                decided(decideLevelChange(projection, {
                  courseId: s.courseId,
                  skillId: c.skillId,
                  expectedLevel: c.expectedLevel,
                  to: c.to,
                  today: localDay(now, timeZone)
                }))
              )
            ),
          EndSession: (c) =>
            run(({ projection }) =>
              Effect.flatMap(sessions.end(c), (s) =>
                decided(decideEndSession(projection, {
                  _tag: "SessionEnded",
                  session: c.session,
                  courseId: s.courseId,
                  focusNext: c.focusNext,
                  nextStep: c.nextStep
                }))
              )
            ),
          VoidCheck: ({ _tag, ...c }) => run(({ projection }) => decided(decideVoidCheck(projection, c)))
        }))
        return result.output
      })

      return LearnerCommands.of({ execute })
    })
  )
}
