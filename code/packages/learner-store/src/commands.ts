import { Context, Effect, HashMap, Layer, Match, Option, Result, Schema } from "effect"
import {
  Agent,
  CheckKind,
  checkHistory,
  Confidence,
  CourseId,
  CoursePinned,
  decideCheck,
  decideEndSession,
  decideEnroll,
  decideLevelChange,
  decideStartSession,
  decideVoidCheck,
  EventId,
  Grader,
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
  ShortPlan,
  SkillId,
  SkillSeed,
  StaleLevel,
  TextRejected,
  TutorEvent,
  UnknownCheck,
  UnknownCourse,
  UnknownSkill
} from "@tutor/domain"
import type { Principal } from "@tutor/core"
import { dieOnDbError } from "./db/client.ts"
import { SessionRepo } from "./repos/sessions.ts"
import { type Decision, LearnerTx, type WriteContext } from "./tx.ts"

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
  UnknownCheck,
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

const outcome =
  (otherAgent: Agent | null = null) =>
  (after: { readonly seq: number }, appended: ReadonlyArray<{ readonly event: TutorEvent }>): CommandOutcome => ({
    seq: after.seq,
    events: appended.map((r) => r.event),
    otherAgent
  })

const decided = <E>(result: Result.Result<ReadonlyArray<TutorEvent>, E>, otherAgent: Agent | null = null) =>
  Effect.map(Effect.fromResult(result), (events) => ({ events, respond: outcome(otherAgent) }))

const encodeCommand = (command: TutorCommand) => Effect.orDie(Schema.encodeEffect(TutorCommand)(command))

/** Runs one command for the caller, idempotently by `key`. */
export class LearnerCommands extends Context.Service<
  LearnerCommands,
  {
    readonly execute: (
      principal: Principal,
      key: EventId,
      command: TutorCommand
    ) => Effect.Effect<CommandOutcome, CommandFailure>
  }
>()("@tutor/learner-store/commands/LearnerCommands") {
  static readonly layer = Layer.effect(
    LearnerCommands,
    Effect.gen(function* () {
      const tx = yield* LearnerTx
      const sessions = yield* SessionRepo

      const execute = Effect.fn("LearnerCommands.execute")(function* (
        principal: Principal,
        key: EventId,
        command: TutorCommand
      ) {
        const request = {
          principal,
          key,
          tool: command._tag,
          args: yield* encodeCommand(command),
          output: CommandOutcome
        }
        const run = <E>(decide: (ctx: WriteContext) => Effect.Effect<Decision<CommandOutcome>, E>) =>
          tx.write(request, decide)

        const result = yield* dieOnDbError(
          Match.valueTags(command, {
            Enroll: (c) =>
              run(({ projection }) => {
                const placed = new Map(c.placements.map((p) => [p.skillId, p.level]))
                const skills = c.skills.map((s) => ({ ...s, placement: placed.get(s.id) }))
                return decided(decideEnroll(projection, { courseId: c.courseId, title: c.title, skills }))
              }),
            StartSession: (c) =>
              run(({ projection }) =>
                Effect.gen(function* () {
                  if (!HashMap.has(projection.courses, c.courseId))
                    return yield* new UnknownCourse({ courseId: c.courseId })
                  const opened = yield* sessions.open({
                    courseId: c.courseId,
                    tokenId: principal.tokenId,
                    agent: principal.agent
                  })
                  return yield* decided(
                    decideStartSession(projection, { courseId: c.courseId, session: opened.session }),
                    Option.getOrNull(opened.otherAgent)
                  )
                })
              ),
            RecordCheck: ({ _tag, session, ...check }) =>
              run(({ projection }) =>
                Effect.flatMap(sessions.touch(session), () =>
                  decided(decideCheck(projection, { checkId: key, session, ...check }))
                )
              ),
            ChangeLevel: (c) =>
              run(({ now, projection, timeZone }) =>
                Effect.flatMap(sessions.touch(c.session), () =>
                  decided(
                    decideLevelChange(projection, {
                      session: c.session,
                      skillId: c.skillId,
                      expectedLevel: c.expectedLevel,
                      to: c.to,
                      today: localDay(now, timeZone)
                    })
                  )
                )
              ),
            EndSession: (c) =>
              run(({ projection }) =>
                Effect.flatMap(sessions.end(c), () =>
                  decided(
                    decideEndSession(projection, {
                      session: c.session,
                      focusNext: c.focusNext,
                      nextStep: c.nextStep
                    })
                  )
                )
              ),
            VoidCheck: (c) =>
              run(({ records }) => decided(decideVoidCheck(checkHistory(records, c.checkId), { checkId: c.checkId })))
          })
        )
        return result.output
      })

      return LearnerCommands.of({ execute })
    })
  )
}
