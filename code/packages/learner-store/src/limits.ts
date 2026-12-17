import { QuotaExceeded, RateLimited } from "@tutor/domain"
import type { SyncSql } from "./sql.ts"

/** A GCRA limit: `count` calls per `periodMs`, with up to `burst` at once. */
export interface Limit {
  readonly count: number
  readonly periodMs: number
  readonly burst: number
}

export interface Limits {
  readonly writesPerToken: Limit
  readonly writesPerLearner: Limit
  readonly maxEnrolments: number
  readonly maxSkills: number
  readonly maxEvents: number
  /** Distinct beat bodies kept for this learner. */
  readonly maxBeats?: number
}

// The design fixes the quotas; the write rates are this build's own picks, to revisit with real use.
export const defaultLimits: Limits = {
  writesPerToken: { count: 60, periodMs: 60_000, burst: 30 },
  writesPerLearner: { count: 1_000, periodMs: 3_600_000, burst: 120 },
  maxEnrolments: 2_000,
  maxSkills: 20_000,
  maxEvents: 500_000,
  maxBeats: 20_000
}

/** Takes one from a GCRA bucket, or refuses with how long to wait. Runs inside the write's transaction. */
export const take = (sql: SyncSql, key: string, limit: Limit, nowMs: number): RateLimited | null => {
  const interval = limit.periodMs / limit.count
  const tolerance = interval * (limit.burst - 1)
  const row = sql.all("SELECT tat FROM rate_buckets WHERE key = ?", key)[0]
  const tat = Math.max(row === undefined ? nowMs : Number(row.tat), nowMs)
  const allowAt = tat - tolerance
  if (nowMs < allowAt) return new RateLimited({ retryInSeconds: Math.max(1, Math.ceil((allowAt - nowMs) / 1000)) })
  sql.run(
    "INSERT INTO rate_buckets (key, tat) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET tat = excluded.tat",
    key,
    tat + interval
  )
  return null
}

export const checkQuota = (quota: string, used: number, adding: number, limit: number): QuotaExceeded | null =>
  used + adding > limit ? new QuotaExceeded({ quota, limit }) : null
