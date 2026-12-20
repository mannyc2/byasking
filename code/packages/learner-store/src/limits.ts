import { Context, Duration } from "effect"
import { QuotaExceeded } from "@tutor/domain"

/** A GCRA limit: `count` calls per `period`, with up to `burst` at once. */
export interface Limit {
  readonly count: number
  readonly period: Duration.Duration
  readonly burst: number
}

export interface Limits {
  readonly writesPerToken: Limit
  readonly writesPerLearner: Limit
  readonly maxEnrolments: number
  readonly maxSkills: number
  readonly maxEvents: number
  readonly maxTurnsPerAppend: number
  readonly maxTranscriptTurns: number
  /** UTF-8 bytes of transcript text, over every conversation the learner has stored. */
  readonly maxTranscriptBytes: number
}

/** The learner's limits. The quotas are the design's; the write rates are this build's picks, to revisit with use. */
export const LearnerLimits = Context.Reference<Limits>("tutor/learner-store/LearnerLimits", {
  defaultValue: () => ({
    writesPerToken: { count: 60, period: Duration.minutes(1), burst: 30 },
    writesPerLearner: { count: 1_000, period: Duration.hours(1), burst: 120 },
    maxEnrolments: 2_000,
    maxSkills: 20_000,
    maxEvents: 500_000,
    maxTurnsPerAppend: 500,
    maxTranscriptTurns: 200_000,
    maxTranscriptBytes: 256 * 1024 * 1024
  })
})

export const checkQuota = (quota: string, used: number, adding: number, limit: number): QuotaExceeded | null =>
  used + adding > limit ? new QuotaExceeded({ quota, limit }) : null
