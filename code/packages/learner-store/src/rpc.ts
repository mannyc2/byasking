import { call } from "@tutor/capability"
import { Schema } from "effect"
import { Agent, InvalidJobState, JobId, QuotaExceeded, RateLimited, TokenId, UnknownJob } from "@tutor/domain"
import { CallerCalls, JobProgress, JobStatus, JobView, OwnCalls, Principal, Scope, TranscriptTurn } from "@tutor/core"
import { forCaller } from "./wire.ts"

/** A personal token as the settings page shows it: never the token, never its hash. */
export const CredentialWire = Schema.Struct({
  tokenId: TokenId,
  name: Schema.String,
  agent: Agent,
  prefix: Schema.String,
  lastFour: Schema.String,
  scopes: Schema.Array(Scope),
  createdAt: Schema.DateTimeUtcFromMillis,
  expiresAt: Schema.OptionFromNullOr(Schema.DateTimeUtcFromMillis),
  lastUsedAt: Schema.OptionFromNullOr(Schema.DateTimeUtcFromMillis)
})

/** What a job's runner changes about it. What's left out stays as it is. */
export const JobPatch = Schema.Struct({
  status: Schema.optionalKey(JobStatus),
  statusMessage: Schema.optionalKey(Schema.NullOr(Schema.String)),
  progress: Schema.optionalKey(Schema.NullOr(JobProgress)),
  result: Schema.optionalKey(Schema.NullOr(Schema.Json)),
  error: Schema.optionalKey(Schema.NullOr(Schema.Json))
})
export type JobPatch = typeof JobPatch.Type

const Empty = Schema.Struct({})

/** A secret's name in the learner's vault, such as `anthropic_api_key`. */
export const SecretName = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,63}$/u))
/** What a page may know of a stored secret. */
export const SecretStatus = Schema.Struct({ lastFour: Schema.String, updatedAt: Schema.DateTimeUtcFromMillis })
export type SecretStatus = typeof SecretStatus.Type
const Named = Schema.Struct({ name: SecretName })

/** When the object next needs waking, and why: what the sweep writes to the directory's alarm index. */
export const NextAlarm = Schema.Struct({
  at: Schema.DateTimeUtcFromMillis,
  reason: Schema.Literals(["review_due", "outbox"])
})
export type NextAlarm = typeof NextAlarm.Type

/**
 * The account's methods: the learner's sealed secrets, and what deletion and the sweep ask of the object. A secret crosses the stub redacted.
 */
const AccountMethods = {
  putSecret: call(Schema.Struct({ name: SecretName, value: Schema.RedactedFromValue(Schema.String) }), SecretStatus),
  secretStatus: call(Named, Schema.OptionFromNullOr(SecretStatus)),
  getSecret: call(Named, Schema.OptionFromNullOr(Schema.RedactedFromValue(Schema.String))),
  deleteSecret: call(Named, Schema.Boolean),
  /** Deletes every row the learner has, closes their live sockets and clears the alarm. Safe to repeat. */
  wipeAll: call(Empty, Schema.Struct({ tables: Schema.Int, sockets: Schema.Int })),
  /** Runs the alarm's work now, for the sweep, and answers when the object next needs waking. */
  wake: call(Empty, Schema.OptionFromNullOr(NextAlarm))
}

/** Every method of the learner's object, by the name its one `call` takes: their own data's, and what only a server asks. */
export const LearnerMethods = {
  mintCredential: call(
    Schema.Struct({
      name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
      agent: Agent,
      scopes: Schema.Array(Scope),
      expiresInDays: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 366 }))),
      minted: Schema.Struct({ hash: Schema.String, prefix: Schema.String, lastFour: Schema.String })
    }),
    CredentialWire
  ),
  authenticate: call(Schema.Struct({ token: Schema.String }), Schema.OptionFromNullOr(CredentialWire)),
  listCredentials: call(Empty, Schema.Array(CredentialWire)),
  revokeCredential: call(Schema.Struct({ tokenId: TokenId }), Schema.Boolean),
  updateJob: call(Schema.Struct({ jobId: JobId, ...JobPatch.fields }), JobView, [UnknownJob, InvalidJobState]),
  appendTurns: call(
    Schema.Struct({ principal: Principal, turns: Schema.Array(TranscriptTurn) }),
    Schema.Struct({ inserted: Schema.Int, duplicates: Schema.Int }),
    [RateLimited, QuotaExceeded]
  ),
  listTurns: call(
    Schema.Struct({
      externalSessionId: Schema.String,
      limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 })),
      after: Schema.NullOr(Schema.Struct({ occurredAt: Schema.DateTimeUtcFromMillis, turnId: Schema.String }))
    }),
    Schema.Array(TranscriptTurn)
  ),
  ...AccountMethods,
  ...forCaller(CallerCalls),
  ...OwnCalls
}
