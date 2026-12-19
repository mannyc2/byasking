import * as Cloudflare from "@alchemy.run/cloudflare"

/**
 * Accounts, personal tokens and Better Auth's tables. Learning data lives in each learner's Durable Object. Reads may
 * come from a nearby replica; a request's D1 session keeps them in order (auth/d1Session.ts).
 */
export const GlobalDb = Cloudflare.D1.Database("GlobalDb", {
  migrations: new URL("../../../packages/auth/migrations", import.meta.url).pathname,
  readReplication: { mode: "auto" }
})

/** One data point per failure; the emailed alert counts these. */
export const Failures = Cloudflare.AnalyticsEngine.Dataset("Failures")

/** Pseudonymous facts from every learner's outbox, on their way to the analytics bucket. */
export const AnalyticsQueue = Cloudflare.Queues.Queue("AnalyticsQueue")
export const AnalyticsDeadLetters = Cloudflare.Queues.Queue("AnalyticsDeadLetters")

/** Review reminders from every learner's outbox. */
export const NotificationsQueue = Cloudflare.Queues.Queue("NotificationsQueue")
export const NotificationsDeadLetters = Cloudflare.Queues.Queue("NotificationsDeadLetters")

/** Facts as newline-delimited JSON, one folder per day. */
export const AnalyticsBucket = Cloudflare.R2.Bucket("AnalyticsBucket")
