import { Context, DateTime, Effect, Layer, Option } from "effect"
import { and, eq, sql } from "drizzle-orm"
import type { AgeAttestation } from "@tutor/core/capabilities/billing"
import { LearnerId } from "@tutor/domain"
import { MicroCents, type MonthKey, periodAt, type SourceUsage, type Subscription, type UsageEntry } from "../schema.ts"
import { BillingDb } from "./client.ts"
import { ageAttestations, billingEvents, freeSpend as freeSpendTable, subscriptions, usageLedger } from "./schema.ts"

/** A Stripe event as the ledger keeps it: which one, about what, and for whom if we know them. */
export interface LedgerEvent {
  readonly eventId: string
  readonly type: string
  readonly learnerId: Option.Option<LearnerId>
  readonly occurredAt: DateTime.Utc
}

const millis = DateTime.toEpochMillis
const subscriptionOfRow = (row: typeof subscriptions.$inferSelect): Subscription => ({
  learnerId: LearnerId.make(row.learnerId),
  customerId: row.customerId,
  subscriptionId: row.subscriptionId,
  status: row.status,
  currentPeriodEnd: row.currentPeriodEnd === null ? null : DateTime.makeUnsafe(row.currentPeriodEnd),
  cancelAtPeriodEnd: row.cancelAtPeriodEnd,
  asOf: DateTime.makeUnsafe(row.asOf)
})

/**
 * Billing's rows. A database that fails is a defect here, never an answer: a budget that can't be read must stop the
 * call it guards, and a webhook that can't be stored must fail so Stripe sends it again.
 */
export class BillingRepo extends Context.Service<
  BillingRepo,
  {
    readonly subscriptionOf: (learnerId: LearnerId) => Effect.Effect<Option.Option<Subscription>>
    /** The subscription of a Stripe customer, for events that name only them. */
    readonly subscriptionOfCustomer: (customerId: string) => Effect.Effect<Option.Option<Subscription>>
    readonly hasEvent: (eventId: string) => Effect.Effect<boolean>
    /**
     * Records the event and what it changed, both or neither. False when the event was already there, and then nothing
     * changes. A change older than the row it lands on is dropped, with the event still recorded.
     */
    readonly applyEvent: (event: LedgerEvent, change: Option.Option<Subscription>) => Effect.Effect<boolean>
    /** Counts a call against its learner, and a free one against everyone's month as well. */
    readonly addUsage: (entry: UsageEntry, terms: { readonly free: boolean }) => Effect.Effect<void>
    readonly monthSpend: (learnerId: LearnerId, monthKey: MonthKey) => Effect.Effect<MicroCents>
    /** Only the sources that spent something. */
    readonly monthUsage: (learnerId: LearnerId, monthKey: MonthKey) => Effect.Effect<ReadonlyArray<SourceUsage>>
    /** All a learner ever used of our key: the drafts by number, and the rest by cost. */
    readonly freeUseOf: (
      learnerId: LearnerId
    ) => Effect.Effect<{ readonly drafts: number; readonly lessonMicroCents: number }>
    /** What every account's free use came to in a month. */
    readonly freeSpend: (monthKey: MonthKey) => Effect.Effect<number>
    readonly attestationOf: (learnerId: LearnerId) => Effect.Effect<Option.Option<AgeAttestation>>
    readonly saveAttestation: (learnerId: LearnerId, attestation: AgeAttestation) => Effect.Effect<void>
    /** Erases everything about a learner, for when their account is deleted. Stripe keeps its own records. */
    readonly forget: (learnerId: LearnerId) => Effect.Effect<void>
  }
>()("@tutor/billing/db/repo/BillingRepo") {
  static readonly layer = Layer.effect(
    BillingRepo,
    Effect.gen(function* () {
      const { batch, db } = yield* BillingDb

      const oneSubscription = (where: ReturnType<typeof eq>) =>
        db
          .select()
          .from(subscriptions)
          .where(where)
          .limit(1)
          .pipe(
            Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), subscriptionOfRow)),
            Effect.orDie
          )

      const subscriptionOf = Effect.fn("BillingRepo.subscriptionOf")(function* (learnerId: LearnerId) {
        return yield* oneSubscription(eq(subscriptions.learnerId, learnerId))
      })
      const subscriptionOfCustomer = Effect.fn("BillingRepo.subscriptionOfCustomer")(function* (customerId: string) {
        return yield* oneSubscription(eq(subscriptions.customerId, customerId))
      })

      const hasEvent = Effect.fn("BillingRepo.hasEvent")(function* (eventId: string) {
        const rows = yield* db
          .select({ eventId: billingEvents.eventId })
          .from(billingEvents)
          .where(eq(billingEvents.eventId, eventId))
          .limit(1)
          .pipe(Effect.orDie)
        return rows.length > 0
      })

      const upsert = (next: Subscription) => {
        const { learnerId, ...row } = {
          ...next,
          currentPeriodEnd: next.currentPeriodEnd === null ? null : millis(next.currentPeriodEnd),
          asOf: millis(next.asOf)
        }
        return db
          .insert(subscriptions)
          .values({ learnerId, ...row })
          .onConflictDoUpdate({
            target: subscriptions.learnerId,
            set: row,
            setWhere: sql`${subscriptions.asOf} <= excluded.as_of`
          })
      }

      const applyEvent = Effect.fn("BillingRepo.applyEvent")(function* (
        event: LedgerEvent,
        change: Option.Option<Subscription>
      ) {
        if (yield* hasEvent(event.eventId)) return false
        // A plain insert, so the event's own id stops a second delivery that races this one, and the change with it.
        const recorded = db.insert(billingEvents).values({
          eventId: event.eventId,
          type: event.type,
          learnerId: Option.getOrNull(event.learnerId),
          occurredAt: millis(event.occurredAt),
          receivedAt: millis(yield* DateTime.now)
        })
        return yield* batch([recorded, ...Option.toArray(Option.map(change, upsert))]).pipe(
          Effect.as(true),
          Effect.catch((error) =>
            Effect.flatMap(hasEvent(event.eventId), (raced) => (raced ? Effect.succeed(false) : Effect.die(error)))
          )
        )
      })

      const addUsage = Effect.fn("BillingRepo.addUsage")(function* (
        entry: UsageEntry,
        { free }: { readonly free: boolean }
      ) {
        const { monthKey } = periodAt(entry.occurredAt)
        const { microCents } = entry
        const used = db.insert(usageLedger).values({ ...entry, monthKey, occurredAt: millis(entry.occurredAt) })
        const given = db
          .insert(freeSpendTable)
          .values({ monthKey, microCents })
          .onConflictDoUpdate({
            target: freeSpendTable.monthKey,
            set: { microCents: sql`${freeSpendTable.microCents} + excluded.micro_cents` }
          })
        yield* batch(free ? [used, given] : [used]).pipe(Effect.orDie)
      })

      const inMonth = (learnerId: LearnerId, monthKey: MonthKey) =>
        and(eq(usageLedger.learnerId, learnerId), eq(usageLedger.monthKey, monthKey))

      const monthSpend = Effect.fn("BillingRepo.monthSpend")(function* (learnerId: LearnerId, monthKey: MonthKey) {
        const rows = yield* db
          .select({ spent: sql<number>`coalesce(sum(${usageLedger.microCents}), 0)` })
          .from(usageLedger)
          .where(inMonth(learnerId, monthKey))
          .pipe(Effect.orDie)
        return MicroCents.make(rows[0]?.spent ?? 0)
      })

      const monthUsage = Effect.fn("BillingRepo.monthUsage")(function* (learnerId: LearnerId, monthKey: MonthKey) {
        const rows = yield* db
          .select({
            source: usageLedger.source,
            calls: sql<number>`count(*)`,
            inputTokens: sql<number>`sum(${usageLedger.inputTokens})`,
            outputTokens: sql<number>`sum(${usageLedger.outputTokens})`,
            microCents: sql<number>`sum(${usageLedger.microCents})`
          })
          .from(usageLedger)
          .where(inMonth(learnerId, monthKey))
          .groupBy(usageLedger.source)
          .pipe(Effect.orDie)
        return rows.map((row): SourceUsage => ({ ...row, microCents: MicroCents.make(row.microCents) }))
      })

      const freeUseOf = Effect.fn("BillingRepo.freeUseOf")(function* (learnerId: LearnerId) {
        const isDraft = sql`${usageLedger.source} = 'course_draft'`
        const rows = yield* db
          .select({
            drafts: sql<number>`coalesce(sum(${isDraft}), 0)`,
            lessonMicroCents: sql<number>`coalesce(sum(case when ${isDraft} then 0 else ${usageLedger.microCents} end), 0)`
          })
          .from(usageLedger)
          .where(eq(usageLedger.learnerId, learnerId))
          .pipe(Effect.orDie)
        return rows[0] ?? { drafts: 0, lessonMicroCents: 0 }
      })

      const freeSpend = Effect.fn("BillingRepo.freeSpend")(function* (monthKey: MonthKey) {
        const rows = yield* db
          .select({ spent: freeSpendTable.microCents })
          .from(freeSpendTable)
          .where(eq(freeSpendTable.monthKey, monthKey))
          .pipe(Effect.orDie)
        return rows[0]?.spent ?? 0
      })

      const attestationOf = Effect.fn("BillingRepo.attestationOf")(function* (learnerId: LearnerId) {
        const rows = yield* db
          .select()
          .from(ageAttestations)
          .where(eq(ageAttestations.learnerId, learnerId))
          .limit(1)
          .pipe(Effect.orDie)
        return Option.map(
          Option.fromNullishOr(rows[0]),
          ({ consentAge, countryCode, decidedAt, outcome }): AgeAttestation => ({
            decision: { _tag: outcome, countryCode, consentAge },
            decidedAt: DateTime.makeUnsafe(decidedAt)
          })
        )
      })

      const saveAttestation = Effect.fn("BillingRepo.saveAttestation")(function* (
        learnerId: LearnerId,
        { decidedAt, decision }: AgeAttestation
      ) {
        const { consentAge, countryCode } = decision
        const row = { outcome: decision._tag, countryCode, consentAge, decidedAt: millis(decidedAt) }
        yield* db
          .insert(ageAttestations)
          .values({ learnerId, ...row })
          .onConflictDoUpdate({ target: ageAttestations.learnerId, set: row })
          .pipe(Effect.orDie)
      })

      const forget = Effect.fn("BillingRepo.forget")(function* (learnerId: LearnerId) {
        yield* batch([
          db.delete(subscriptions).where(eq(subscriptions.learnerId, learnerId)),
          db.delete(usageLedger).where(eq(usageLedger.learnerId, learnerId)),
          db.delete(ageAttestations).where(eq(ageAttestations.learnerId, learnerId)),
          // The ids stay, so an old event sent again can't bring the row back. Whose they were doesn't.
          db.update(billingEvents).set({ learnerId: null }).where(eq(billingEvents.learnerId, learnerId))
        ]).pipe(Effect.orDie)
      })

      return BillingRepo.of({
        subscriptionOf,
        subscriptionOfCustomer,
        hasEvent,
        applyEvent,
        addUsage,
        monthSpend,
        monthUsage,
        freeUseOf,
        freeSpend,
        attestationOf,
        saveAttestation,
        forget
      })
    })
  )
}
