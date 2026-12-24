import { Schema } from "effect"
import {
  Agent,
  CourseId,
  EventId,
  EventRecord,
  InvalidJobState,
  JobId,
  QuotaExceeded,
  RateLimited,
  SkillId,
  TextRejected,
  TokenId,
  UnknownJob
} from "@tutor/domain"
import { JobProgress, JobStatus, JobView, Principal, Scope, TranscriptTurn } from "@tutor/core"
import { LearnerPreferences, UpdateSettings } from "@tutor/core/capabilities/settings"
import { CommandFailure, CommandOutcome, TutorCommand } from "./commands.ts"
import { LearnerView } from "./repos/projection.ts"
import { StoreMethods } from "./storeRpc.ts"
import { BoardMethods } from "./boardRpc.ts"
import { method } from "./wire.ts"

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

export const SettingsWire = Schema.Struct({ timeZone: Schema.String, nudgesEnabled: Schema.Boolean })

const Empty = Schema.Struct({})
const jobFailures = [UnknownJob, InvalidJobState] as const

/** A secret's name in the learner's vault, such as `anthropic_api_key`. */
export const SecretName = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,63}$/u))
const SecretStatusWire = Schema.Struct({ lastFour: Schema.String, updatedAt: Schema.DateTimeUtcFromMillis })
const Named = Schema.Struct({ name: SecretName })

/** When the object next needs waking, and why: what the sweep writes to the directory's alarm index. */
export const NextAlarm = Schema.Struct({
  at: Schema.DateTimeUtcFromMillis,
  reason: Schema.Literals(["review_due", "outbox"])
})
export type NextAlarm = typeof NextAlarm.Type

/**
 * The account's methods: the settings page's preferences, the learner's sealed secrets, and what deletion and the sweep
 * ask of the object. A secret crosses the stub redacted.
 */
const AccountMethods = {
  preferences: method(Empty, LearnerPreferences),
  updatePreferences: method(UpdateSettings, LearnerPreferences, [TextRejected]),
  putSecret: method(
    Schema.Struct({ name: SecretName, value: Schema.RedactedFromValue(Schema.String) }),
    SecretStatusWire
  ),
  secretStatus: method(Named, Schema.OptionFromNullOr(SecretStatusWire)),
  getSecret: method(Named, Schema.OptionFromNullOr(Schema.RedactedFromValue(Schema.String))),
  deleteSecret: method(Named, Schema.Boolean),
  /** Deletes every row the learner has, closes their live sockets and clears the alarm. Safe to repeat. */
  wipeAll: method(Empty, Schema.Struct({ tables: Schema.Int, sockets: Schema.Int })),
  /** Runs the alarm's work now, for the sweep, and answers when the object next needs waking. */
  wake: method(Empty, Schema.OptionFromNullOr(NextAlarm))
}

/** Every method of the learner's object, by the name its one `call` takes. */
export const LearnerMethods = {
  execute: method(Schema.Struct({ principal: Principal, key: EventId, command: TutorCommand }), CommandOutcome, [
    CommandFailure
  ]),
  view: method(Empty, LearnerView),
  history: method(Schema.Struct({ courseId: CourseId, skillId: SkillId }), Schema.Array(EventRecord)),
  settings: method(Empty, SettingsWire),
  setTimeZone: method(Schema.Struct({ timeZone: Schema.String }), Schema.Void, [TextRejected]),
  setNudges: method(Schema.Struct({ enabled: Schema.Boolean }), Schema.Void),
  mintCredential: method(
    Schema.Struct({
      name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
      agent: Agent,
      scopes: Schema.Array(Scope),
      expiresInDays: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 366 }))),
      minted: Schema.Struct({ hash: Schema.String, prefix: Schema.String, lastFour: Schema.String })
    }),
    CredentialWire
  ),
  authenticate: method(Schema.Struct({ token: Schema.String }), Schema.OptionFromNullOr(CredentialWire)),
  listCredentials: method(Empty, Schema.Array(CredentialWire)),
  revokeCredential: method(Schema.Struct({ tokenId: TokenId }), Schema.Boolean),
  startJob: method(
    Schema.Struct({
      kind: Schema.String,
      ttlMs: Schema.NullOr(Schema.Int),
      statusMessage: Schema.NullOr(Schema.String)
    }),
    JobView
  ),
  getJob: method(Schema.Struct({ jobId: JobId }), JobView, [UnknownJob]),
  listJobs: method(Schema.Struct({ limit: Schema.Int }), Schema.Array(JobView)),
  updateJob: method(
    Schema.Struct({
      jobId: JobId,
      status: Schema.optionalKey(JobStatus),
      statusMessage: Schema.optionalKey(Schema.NullOr(Schema.String)),
      progress: Schema.optionalKey(Schema.NullOr(JobProgress)),
      result: Schema.optionalKey(Schema.NullOr(Schema.Json)),
      error: Schema.optionalKey(Schema.NullOr(Schema.Json))
    }),
    JobView,
    jobFailures
  ),
  cancelJob: method(Schema.Struct({ jobId: JobId }), JobView, jobFailures),
  appendTurns: method(
    Schema.Struct({ principal: Principal, turns: Schema.Array(TranscriptTurn) }),
    Schema.Struct({ inserted: Schema.Int, duplicates: Schema.Int }),
    [RateLimited, QuotaExceeded]
  ),
  listTurns: method(
    Schema.Struct({
      externalSessionId: Schema.String,
      limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 })),
      after: Schema.NullOr(Schema.Struct({ occurredAt: Schema.DateTimeUtcFromMillis, turnId: Schema.String }))
    }),
    Schema.Array(TranscriptTurn)
  ),
  ...StoreMethods,
  ...AccountMethods,
  ...BoardMethods
}
