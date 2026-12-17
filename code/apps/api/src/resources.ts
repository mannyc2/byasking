import * as Cloudflare from "@alchemy.run/cloudflare"

/** Accounts, personal tokens and Better Auth's tables. Learning data lives in each learner's Durable Object. */
export const GlobalDb = Cloudflare.D1.Database("GlobalDb", {
  migrations: new URL("../../../packages/auth/migrations", import.meta.url).pathname
})

/** One data point per cron or dead-letter failure; the emailed alert counts these. */
export const Failures = Cloudflare.AnalyticsEngine.Dataset("Failures")
