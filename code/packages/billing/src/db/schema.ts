import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/**
 * Billing's tables in D1. They hold who pays, what our model cost and whether a learner may hold an account, and nothing
 * of what anyone learned. Times are epoch milliseconds and money is micro-cents.
 */

export const subscriptions = sqliteTable(
  "subscriptions",
  {
    learnerId: text("learner_id").primaryKey(),
    customerId: text("customer_id").notNull(),
    subscriptionId: text("subscription_id").notNull(),
    status: text("status", { enum: ["active", "trialing", "past_due", "canceled"] }).notNull(),
    currentPeriodEnd: integer("current_period_end"),
    cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" }).notNull(),
    /** When Stripe made the event this row came from. */
    asOf: integer("as_of").notNull()
  },
  (t) => [index("subscriptions_customer").on(t.customerId)]
)

/** Every Stripe event we took, by Stripe's own id, so one delivered twice changes nothing the second time. */
export const billingEvents = sqliteTable("billing_events", {
  eventId: text("event_id").primaryKey(),
  type: text("type").notNull(),
  /** Null when the event wasn't about a learner of ours. */
  learnerId: text("learner_id"),
  occurredAt: integer("occurred_at").notNull(),
  receivedAt: integer("received_at").notNull()
})

export const usageLedger = sqliteTable(
  "usage_ledger",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    learnerId: text("learner_id").notNull(),
    monthKey: text("month_key").notNull(),
    source: text("source", { enum: ["chat", "grader", "beat_writer", "narration", "course_draft"] }).notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    microCents: integer("micro_cents").notNull(),
    occurredAt: integer("occurred_at").notNull()
  },
  // Holds every column a month's total reads, so the check before each model call never touches the table itself.
  (t) => [
    index("usage_ledger_month").on(t.learnerId, t.monthKey, t.source, t.microCents, t.inputTokens, t.outputTokens)
  ]
)

/** What our key gave away in a month, over every account. It names nobody, so it stays when an account is deleted. */
export const freeSpend = sqliteTable("free_spend", {
  monthKey: text("month_key").primaryKey(),
  microCents: integer("micro_cents").notNull()
})

/** The outcome of the age question and the age it was held against. What the learner typed is never kept. */
export const ageAttestations = sqliteTable("age_attestations", {
  learnerId: text("learner_id").primaryKey(),
  outcome: text("outcome", { enum: ["Allowed", "ParentalConsentRequired"] }).notNull(),
  countryCode: text("country_code").notNull(),
  consentAge: integer("consent_age").notNull(),
  decidedAt: integer("decided_at").notNull()
})
