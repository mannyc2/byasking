// Durable background work on a single long-lived runner with Postgres storage.
import { Cron, Effect, Layer, Schema } from "effect"
import { ClusterCron, ClusterWorkflowEngine, SingleRunner } from "effect/cluster"
import { Activity, DurableClock, Workflow } from "effect/workflow"
import { LearnerId, SkillId } from "./domain.ts"

// "Did it stick?" check a week after a level change. Survives restarts and deploys:
// the sleep is persisted, and completed activities are memoized on replay.
export const RetentionCheck = Workflow.make("RetentionCheck", {
  payload: { learnerId: LearnerId, skillId: SkillId, levelChangeId: Schema.String },
  idempotencyKey: (p) => p.levelChangeId // one check per level change, however often it is triggered
})

export const RetentionCheckLive = RetentionCheck.toLayer(Effect.fn(function*(p) {
  yield* DurableClock.sleep({ name: "wait-a-week", duration: "7 days" })
  yield* Activity.make({
    name: "MarkReviewDue",
    // Idempotent SQL (UPDATE ... SET due_at = now()) because an activity may run again.
    execute: Effect.log("mark due", p.learnerId, p.skillId)
  })
}))

// Account deletion: export first, then delete, with a compensating step if deletion fails half-way.
export const DeleteAccount = Workflow.make("DeleteAccount", {
  payload: { learnerId: LearnerId },
  idempotencyKey: (p) => `delete:${p.learnerId}`
})
export const DeleteAccountLive = DeleteAccount.toLayer(Effect.fn(function*(p) {
  yield* Activity.make({ name: "RevokeTokens", execute: Effect.log("revoke", p.learnerId) }).pipe(
    Workflow.withCompensation(() => Effect.log("restore tokens", p.learnerId))
  )
  yield* Activity.make({ name: "DeleteRows", execute: Effect.log("delete", p.learnerId) })
}))

// Daily digest, run once across the cluster (not once per replica).
export const DailyDigest = ClusterCron.make({
  name: "DailyDigest",
  cron: Cron.parseUnsafe("0 7 * * *"),
  execute: Effect.log("send digests")
})

// Engine + single runner persisted in the same Postgres (needs SqlClient + Digest).
export const BackgroundLive = Layer.mergeAll(RetentionCheckLive, DeleteAccountLive, DailyDigest).pipe(
  Layer.provide(ClusterWorkflowEngine.layer),
  Layer.provideMerge(SingleRunner.layer({ runnerStorage: "sql" }))
)
