/**
 * Stripe's webhook: checks that the body is Stripe's, then changes the learner's subscription once for each event,
 * however often it is delivered. Whatever it can't store fails, so Stripe sends it again.
 */
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect"
import { Mac } from "effect/crypto"
import type { LearnerId } from "@tutor/domain"
import { BillingRepo } from "./db/repo.ts"
import { BillingUnavailable, WebhookRejected } from "./errors.ts"
import { StripeConfig } from "./stripeConfig.ts"
import { AnyEvent, applyPlanEvent, PLAN_EVENTS, PlanEvent, subjectOf } from "./stripeEvents.ts"
import { verifySignature } from "./stripeSignature.ts"

/** What became of an event. Every one of these is a success to Stripe. */
export const WebhookOutcome = Schema.Struct({
  eventId: Schema.String,
  result: Schema.Literals([
    /** It changed a subscription. */
    "applied",
    /** It had been taken before, so it changed nothing. */
    "duplicate",
    /** It is recorded, and changes nothing: not about a plan, not about a learner of ours, or overtaken. */
    "ignored"
  ])
})
export type WebhookOutcome = typeof WebhookOutcome.Type

const decodeAny = Schema.decodeUnknownEffect(Schema.fromJsonString(AnyEvent))
const decodePlanEvent = Schema.decodeUnknownEffect(Schema.fromJsonString(PlanEvent))
const unreadable = () => new WebhookRejected({ problem: "unreadable" })

/**
 * Whether a learner an event names still has an account. Stripe goes on sending events about a subscription after its
 * learner is deleted, and one of those mustn't write them down again. Everyone does, unless the directory is provided.
 */
export const KnownLearner = Context.Reference<(learnerId: LearnerId) => Effect.Effect<boolean>>(
  "@tutor/billing/webhook/KnownLearner",
  { defaultValue: () => () => Effect.succeed(true) }
)

export class StripeWebhook extends Context.Service<
  StripeWebhook,
  {
    /** Takes the body's bytes as they arrived, with the `Stripe-Signature` header. */
    readonly receive: (
      signature: Option.Option<string>,
      body: Uint8Array
    ) => Effect.Effect<WebhookOutcome, WebhookRejected | BillingUnavailable>
  }
>()("@tutor/billing/webhook/StripeWebhook") {
  static readonly layer = Layer.effect(
    StripeWebhook,
    Effect.gen(function* () {
      const config = yield* StripeConfig
      const isKnown = yield* KnownLearner
      const repo = yield* BillingRepo
      const mac = yield* Mac.Mac

      /** The learner an event is about, and the subscription they hold. */
      const holderOf = Effect.fnUntraced(function* (event: PlanEvent) {
        const { customerId, learnerId } = subjectOf(event)
        if (Option.isSome(learnerId)) {
          if (!(yield* isKnown(learnerId.value))) return Option.none()
          return Option.some({ learnerId: learnerId.value, held: yield* repo.subscriptionOf(learnerId.value) })
        }
        if (Option.isNone(customerId)) return Option.none()
        return Option.map(yield* repo.subscriptionOfCustomer(customerId.value), (held) => ({
          learnerId: held.learnerId,
          held: Option.some(held)
        }))
      })

      const receive = Effect.fn("StripeWebhook.receive")(function* (
        signature: Option.Option<string>,
        body: Uint8Array
      ): Effect.fn.Return<WebhookOutcome, WebhookRejected | BillingUnavailable> {
        if (Option.isNone(config)) return yield* new BillingUnavailable({})
        yield* verifySignature(config.value.webhookSecret, signature, body).pipe(Effect.provideService(Mac.Mac, mac))

        const text = new TextDecoder().decode(body)
        const any = yield* Effect.mapError(decodeAny(text), unreadable)
        const recorded = { eventId: any.id, type: any.type, occurredAt: DateTime.makeUnsafe(any.created * 1000) }
        const ignore = Effect.map(
          repo.applyEvent({ ...recorded, learnerId: Option.none() }, Option.none()),
          (first): WebhookOutcome => ({ eventId: any.id, result: first ? "ignored" : "duplicate" })
        )
        if (!PLAN_EVENTS.includes(any.type)) return yield* ignore

        const event = yield* Effect.mapError(decodePlanEvent(text), unreadable)
        const holder = yield* holderOf(event)
        if (Option.isNone(holder)) {
          yield* Effect.logWarning("A Stripe event named no learner of ours", { eventId: any.id, type: any.type })
          return yield* ignore
        }
        const { held, learnerId } = holder.value
        const change = applyPlanEvent(held, learnerId, event)
        const first = yield* repo.applyEvent({ ...recorded, learnerId: Option.some(learnerId) }, change)
        return { eventId: any.id, result: !first ? "duplicate" : Option.isSome(change) ? "applied" : "ignored" }
      })

      return StripeWebhook.of({ receive })
    })
  )
}
