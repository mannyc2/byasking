import * as Alchemy from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect, Layer } from "effect"
import { keepsData } from "./site.ts"

const { RemovalPolicy } = Alchemy

/** Whether this stage holds data worth keeping. Alchemy then refuses any plan that would delete or replace it. */
const holdsData = Effect.map(Alchemy.Stage, keepsData)
const protectData = RemovalPolicy.protect(holdsData)

/** The same for the API Worker, whose Durable Objects hold each learner's courses. A layer, as the Worker is one. */
export const ProtectedWorker = Layer.effect(
  RemovalPolicy.RemovalPolicy,
  Effect.map(holdsData, (holds) => (holds ? "protect" : "destroy"))
)

/**
 * The directory of learners, and Better Auth's tables, which it migrates itself. Tokens, settings and learning data
 * live in each learner's Durable Object. Reads may come from a nearby replica; a request's D1 session keeps them in
 * order (auth/d1Session.ts).
 *
 * The first migration is v2's, byte for byte: `dev` had applied it, and Alchemy refuses a history with a file missing
 * or changed. Nothing reads its two tables now.
 */
export const GlobalDb = Cloudflare.D1.Database("GlobalDb", {
  migrations: new URL("../../../packages/auth/drizzle", import.meta.url).pathname,
  readReplication: { mode: "auto" }
}).pipe(protectData)

/**
 * The shared catalogue: courses, their versions and texts, and the index over the texts' pieces. Nothing about a
 * learner is in it but who owns a course.
 */
export const CatalogueDb = Cloudflare.D1.Database("CatalogueDb", {
  migrations: new URL("../../../packages/course/drizzle", import.meta.url).pathname,
  readReplication: { mode: "auto" }
}).pipe(protectData)

/**
 * Billing: each learner's plan, what the hosted tutor spent on them by month, and whether they may agree for themselves.
 * It names learners by their pseudonymous id alone, and a deleted account's rows go with it.
 */
export const BillingDb = Cloudflare.D1.Database("BillingDb", {
  migrations: new URL("../../../packages/billing/drizzle", import.meta.url).pathname,
  readReplication: { mode: "auto" }
}).pipe(protectData)

/** Texts uploaded to a course, waiting for the ingest workflow to take them in. Each is removed once it is. */
export const CorpusBucket = Cloudflare.R2.Bucket("CorpusBucket").pipe(protectData)

/** One data point per failure; the emailed alert counts these. */
export const Failures = Cloudflare.AnalyticsEngine.Dataset("Failures")

/** Pseudonymous facts from every learner's outbox, on their way to the analytics bucket. */
export const AnalyticsQueue = Cloudflare.Queues.Queue("AnalyticsQueue")
export const AnalyticsDeadLetters = Cloudflare.Queues.Queue("AnalyticsDeadLetters")

/** Review reminders from every learner's outbox. */
export const NotificationsQueue = Cloudflare.Queues.Queue("NotificationsQueue")
export const NotificationsDeadLetters = Cloudflare.Queues.Queue("NotificationsDeadLetters")

/** Facts as newline-delimited JSON, one folder per day. */
export const AnalyticsBucket = Cloudflare.R2.Bucket("AnalyticsBucket").pipe(protectData)
