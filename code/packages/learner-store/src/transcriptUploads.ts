import { Effect } from "effect"
import type { Principal, TranscriptTurn } from "@tutor/core"
import { LearnerDb } from "./db/client.ts"
import { checkQuota, LearnerLimits } from "./limits.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { RateGate } from "./repos/rateGate.ts"
import { TranscriptRepo } from "./repos/transcripts.ts"

/**
 * Stores an agent's transcript turns, as a write like any other: it takes from the same rate buckets, and what it adds
 * counts against the learner's transcript quotas. Turns stored before cost nothing, so a retry never runs into them.
 */
export const makeAppendTurns = Effect.gen(function* () {
  const { transaction } = yield* LearnerDb
  const gate = yield* RateGate
  const settings = yield* LearnerSettingsRepo
  const transcripts = yield* TranscriptRepo

  return Effect.fn("LearnerObject.appendTurns")(function* (principal: Principal, turns: ReadonlyArray<TranscriptTurn>) {
    const limits = yield* LearnerLimits
    const tooMany = checkQuota("turnsPerAppend", 0, turns.length, limits.maxTurnsPerAppend)
    if (tooMany !== null) return yield* tooMany
    return yield* transaction(
      Effect.gen(function* () {
        yield* gate.take(`token:${principal.tokenId}`, limits.writesPerToken)
        yield* gate.take("learner", limits.writesPerLearner)
        const used = yield* settings.counters
        const { bytes, duplicates, inserted } = yield* transcripts.appendTurns(turns)
        // Checked once they are in, when it is known which were new. Failing takes them out again.
        const quota =
          checkQuota("transcriptTurns", used.turns, inserted, limits.maxTranscriptTurns) ??
          checkQuota("transcriptBytes", used.turnBytes, bytes, limits.maxTranscriptBytes)
        if (quota !== null && inserted > 0) return yield* quota
        yield* settings.addCounts({ turns: inserted, turnBytes: bytes })
        return { inserted, duplicates }
      })
    )
  })
})
