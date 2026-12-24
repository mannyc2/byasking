/** A hosted tutor with everything it works with: a scripted model, the learner's stage and diagrams, and billing. */
import { DateTime, Effect, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { BillingDbMemory } from "@tutor/billing/db/memory"
import { BillingRepo } from "@tutor/billing/db/repo"
import { noByoKey, ProBudget, SpendGovernance } from "@tutor/billing/governance"
import type { Subscription } from "@tutor/billing/schema"
import { LearnerStoreLive, type Principal } from "@tutor/core"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import type { SessionHandle } from "@tutor/domain"
import { MemoryDiagrams } from "../../../core/test/memoryDiagrams.ts"
import { MemoryStage } from "../../../core/test/memoryStage.ts"
import { MemoryTx } from "../../../core/test/memoryStore.ts"
import { Site } from "../../../core/test/world.ts"
import { catalogue } from "../../../course/test/support.ts"
import { ClientMap, PlatformKey } from "../../src/clientMap.ts"
import { HostedStores } from "../../src/hostedStores.ts"
import { ByoKeys, ModelAccess, type ModelGrant } from "../../src/modelAccess.ts"
import { ChatThreadStore } from "../../src/threadStore.ts"
import { TutorAgent } from "../../src/tutorAgent.ts"
import { fakeHttp } from "../../../domain/test/fakeHttp.ts"
import { type Script, scripted } from "./scripted.ts"
import { caller, course, Learner, proofs, tables } from "./world.ts"

/** The learner, with their diagrams on the same journal as their courses. `fresh`, for `Learner` has a store of its own. */
export const StageLearner = Layer.fresh(Layer.mergeAll(LearnerStoreLive, MemoryDiagrams)).pipe(
  Layer.provide(MemoryTx(caller)),
  Layer.provideMerge(Learner)
)

/** Billing in memory: this learner on the paid plan, or not, with a month's budget of so many micro-cents. */
export const billing = (capMicroCents: number, { paid = true } = {}) => {
  const repo = BillingRepo.layer.pipe(Layer.provide(BillingDbMemory))
  const subscribed = Layer.effectDiscard(
    Effect.gen(function* () {
      if (!paid) return
      const { learnerId } = caller
      const now = yield* DateTime.now
      const event = { eventId: "evt_1", type: "customer.subscription.updated", occurredAt: now }
      const subscription: Subscription = {
        learnerId,
        customerId: "cus_1",
        subscriptionId: "sub_1",
        status: "active",
        currentPeriodEnd: now,
        cancelAtPeriodEnd: false,
        asOf: now
      }
      yield* BillingRepo.use((repo) =>
        repo.applyEvent({ ...event, learnerId: Option.some(learnerId) }, Option.some(subscription))
      )
    })
  )
  return Layer.merge(SpendGovernance.layer, subscribed).pipe(
    Layer.provide(Layer.succeed(ProBudget, { capMicroCents })),
    Layer.provideMerge(repo)
  )
}

/** What this learner's month has cost so far, and the calls it paid for, by what each was for. */
export const spentBy = SpendGovernance.use((governance) => governance.usage(caller.learnerId, noByoKey)).pipe(
  Effect.map(({ sources, spend }) => ({
    total: spend.usedMicroCents,
    calls: Object.fromEntries(sources.filter(({ calls }) => calls > 0).map(({ calls, source }) => [source, calls]))
  }))
)

const OURS = Redacted.make("sk-ant-platform-0123456789abcdef")

/** `ModelAccess` as it is, but for the model it grants: ours is a script. */
const governedWith = (model: ModelGrant["model"]) =>
  Layer.effect(
    ModelAccess,
    Effect.map(ModelAccess, (access) =>
      ModelAccess.of({ grant: (...asked) => Effect.map(access.grant(...asked), (grant) => ({ ...grant, model })) })
    )
  ).pipe(
    Layer.provide(ModelAccess.layer),
    Layer.provide(
      Layer.mergeAll(ClientMap.layer, Layer.succeed(PlatformKey, Option.some(OURS)), Digest.layerWebCrypto)
    ),
    Layer.provide(fakeHttp(() => new Response(null, { status: 500 })).layer)
  )

/** The whole tutor on a script, for one open session: what the model was sent, and whose stores the turn asked for. */
export const staged = (
  sessionId: SessionHandle,
  script: Script,
  {
    byoKey = Option.none<Redacted.Redacted<string>>(),
    money = billing(1_000_000_000),
    provider
  }: {
    readonly byoKey?: Option.Option<Redacted.Redacted<string>>
    readonly money?: ReturnType<typeof billing>
    /** A real provider's model, in place of the script. */
    readonly provider?: ModelGrant["model"]
  } = {}
) =>
  Effect.gen(function* () {
    const model = yield* scripted(script)
    const asked: Array<Principal> = []
    const diagrams = yield* DiagramStore
    const stores = Layer.effect(
      HostedStores,
      Effect.map(StageStore, (stage) => ({
        of: (principal) => {
          asked.push(principal)
          return { diagrams, stage }
        }
      }))
    ).pipe(Layer.provideMerge(MemoryStage([{ sessionId, courseId: course, skills: [tables, proofs] }])))
    const layer = TutorAgent.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          governedWith(provider ?? model.layer).pipe(Layer.provideMerge(money)),
          Layer.succeed(ByoKeys, { keyOf: () => Effect.succeed(byoKey) }),
          ChatThreadStore.memory,
          stores,
          catalogue(),
          Digest.layerWebCrypto,
          Site
        )
      )
    )
    return { layer, sent: model.sent, asked }
  })
