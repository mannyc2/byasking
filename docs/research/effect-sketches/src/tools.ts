// One Toolkit, two consumers: the MCP server (external clients) and the
// first-party agent (in-process). Schemas become the MCP inputSchema via JSON Schema export.
import { Context, Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CheckKind, FreeText, LearnerId, Level, LevelChangeRefused, Outcome, SkillId, SkillNotFound } from "./domain.ts"
import { Tutor } from "./repo.ts"

export class CurrentLearner extends Context.Service<CurrentLearner, {
  readonly id: LearnerId
  readonly scopes: ReadonlySet<"tutor.read" | "tutor.write">
}>()("tutor/CurrentLearner") {}

const SkillView = Schema.Struct({ skillId: SkillId, level: Level, dueAt: Schema.NullOr(Schema.String) })

export const GetDueReviews = Tool.make("get_due_reviews", {
  description: "List skills whose spaced review is due now for the current learner.",
  success: Schema.Array(SkillView),
  dependencies: [CurrentLearner]
}).annotate(Tool.Readonly, true)

export const RecordCheck = Tool.make("record_check", {
  description: "Record the outcome of one check the learner just answered. Call once per check.",
  parameters: Schema.Struct({
    skillId: SkillId,
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean.annotate({ description: "True if you gave a hint before the answer" }),
    note: Schema.NullOr(FreeText)
  }),
  success: SkillView,
  failure: SkillNotFound,
  // "return": the model sees the typed failure as a tool result and can recover,
  // instead of the whole call failing.
  failureMode: "return",
  dependencies: [CurrentLearner]
}).annotate(Tool.Destructive, false)

export const RaiseLevel = Tool.make("raise_level", {
  description: "Ask to raise a skill one level. Refused with the missing evidence if the rules are not met.",
  parameters: Schema.Struct({ skillId: SkillId }),
  success: SkillView,
  failure: Schema.Union([SkillNotFound, LevelChangeRefused]),
  failureMode: "return",
  dependencies: [CurrentLearner]
}).annotate(Tool.Idempotent, false)

export const TutorTools = Toolkit.make(GetDueReviews, RecordCheck, RaiseLevel)

const view = (m: { skillId: SkillId; level: Level; dueAt: { toString(): string } | null }) =>
  ({ skillId: m.skillId, level: m.level, dueAt: m.dueAt === null ? null : m.dueAt.toString() })

// Handlers read CurrentLearner per call; Tutor is a construction-time dependency.
export const TutorToolsLive = TutorTools.toLayer(Effect.gen(function*() {
  const tutor = yield* Tutor
  return TutorTools.of({
    get_due_reviews: Effect.fn("tool.get_due_reviews")(function*() {
      const me = yield* CurrentLearner
      return (yield* tutor.due(me.id)).map(view)
    }),
    record_check: Effect.fn("tool.record_check")(function*(p) {
      const me = yield* CurrentLearner
      return view(yield* tutor.recordCheck(me.id, { ...p, learnerId: me.id }))
    }),
    raise_level: Effect.fn("tool.raise_level")(function*({ skillId }) {
      const me = yield* CurrentLearner
      return view(yield* tutor.raiseLevel(me.id, skillId))
    })
  })
}))
