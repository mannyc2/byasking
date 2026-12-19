import { Effect, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, SessionHandle } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { TranscriptStore, TranscriptTurn } from "../ports/TranscriptStore.ts"

const { externalSessionId, occurredAt, role, source, text, turnId } = TranscriptTurn.fields

/** Turns as a client sends them: what they share is said once. */
export const sentTurnFields = {
  externalSessionId,
  source,
  turns: Schema.Array(Schema.Struct({ turnId, role, text, occurredAt })).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(500)
  )
}

const IngestTurns = Schema.Struct({
  ...sentTurnFields,
  courseId: Schema.optional(CourseId),
  sessionId: Schema.optional(SessionHandle)
})
export type SentTurns = typeof IngestTurns.Type

export const storedTurns = ({ courseId, sessionId, turns, ...shared }: SentTurns): ReadonlyArray<TranscriptTurn> =>
  turns.map((turn) => ({
    ...turn,
    externalSessionId: shared.externalSessionId,
    source: shared.source,
    courseId: courseId ?? null,
    sessionId: sessionId ?? null
  }))

/** For a client's hook, not for a model, so it is no MCP tool. */
export const ingestTurns = defineContract("ingest_turns", {
  description: "Store turns of a conversation as they happen. Turns sent before are skipped, so a retry is safe.",
  scope: "tutor:write",
  input: IngestTurns,
  output: Schema.Struct({ stored: Schema.Int }),
  errors: [Declared.IdempotencyConflict, Declared.RateLimited, Declared.QuotaExceeded],
  annotations: { title: "Store transcript turns", readOnly: false, destructive: false, idempotent: true },
  dependencies: [TranscriptStore],
  http: { method: "POST", path: "/api/transcripts/turns" }
})

export const Transcripts = ingestTurns.layer((input) =>
  TranscriptStore.use((transcripts) => transcripts.appendTurns(storedTurns(input))).pipe(
    Effect.map((stored) => ({ stored })),
    Effect.unwrapReason("WriteRefused")
  )
)
