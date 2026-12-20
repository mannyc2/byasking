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
import { CorrectionMethods, StoreMethods } from "./storeRpc.ts"
import { method } from "./wire.ts"

export { call, type Method, method, serve, type WireResult } from "./wire.ts"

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
const JobFailure = Schema.Union([UnknownJob, InvalidJobState])

export const LearnerMethods = {
  execute: method({
    input: Schema.Struct({ principal: Principal, key: EventId, command: TutorCommand }),
    success: CommandOutcome,
    failure: CommandFailure
  }),
  view: method({ input: Empty, success: LearnerView, failure: Schema.Never }),
  history: method({
    input: Schema.Struct({ courseId: CourseId, skillId: SkillId }),
    success: Schema.Array(EventRecord),
    failure: Schema.Never
  }),
  settings: method({ input: Empty, success: SettingsWire, failure: Schema.Never }),
  setTimeZone: method({
    input: Schema.Struct({ timeZone: Schema.String }),
    success: Schema.Void,
    failure: TextRejected
  }),
  setNudges: method({ input: Schema.Struct({ enabled: Schema.Boolean }), success: Schema.Void, failure: Schema.Never }),
  mintCredential: method({
    input: Schema.Struct({
      name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
      agent: Agent,
      scopes: Schema.Array(Scope),
      expiresInDays: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 366 }))),
      minted: Schema.Struct({ hash: Schema.String, prefix: Schema.String, lastFour: Schema.String })
    }),
    success: CredentialWire,
    failure: Schema.Never
  }),
  authenticate: method({
    input: Schema.Struct({ token: Schema.String }),
    success: Schema.OptionFromNullOr(CredentialWire),
    failure: Schema.Never
  }),
  listCredentials: method({ input: Empty, success: Schema.Array(CredentialWire), failure: Schema.Never }),
  revokeCredential: method({
    input: Schema.Struct({ tokenId: TokenId }),
    success: Schema.Boolean,
    failure: Schema.Never
  }),
  startJob: method({
    input: Schema.Struct({
      kind: Schema.String,
      ttlMs: Schema.NullOr(Schema.Int),
      statusMessage: Schema.NullOr(Schema.String)
    }),
    success: JobView,
    failure: Schema.Never
  }),
  getJob: method({ input: Schema.Struct({ jobId: JobId }), success: JobView, failure: UnknownJob }),
  listJobs: method({
    input: Schema.Struct({ limit: Schema.Int }),
    success: Schema.Array(JobView),
    failure: Schema.Never
  }),
  updateJob: method({
    input: Schema.Struct({
      jobId: JobId,
      status: Schema.optionalKey(JobStatus),
      statusMessage: Schema.optionalKey(Schema.NullOr(Schema.String)),
      progress: Schema.optionalKey(Schema.NullOr(JobProgress)),
      result: Schema.optionalKey(Schema.NullOr(Schema.Json)),
      error: Schema.optionalKey(Schema.NullOr(Schema.Json))
    }),
    success: JobView,
    failure: JobFailure
  }),
  cancelJob: method({
    input: Schema.Struct({ jobId: JobId }),
    success: JobView,
    failure: JobFailure
  }),
  appendTurns: method({
    input: Schema.Struct({ principal: Principal, turns: Schema.Array(TranscriptTurn) }),
    success: Schema.Struct({ inserted: Schema.Int, duplicates: Schema.Int }),
    failure: Schema.Union([RateLimited, QuotaExceeded])
  }),
  listTurns: method({
    input: Schema.Struct({
      externalSessionId: Schema.String,
      limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 })),
      after: Schema.NullOr(Schema.Struct({ occurredAt: Schema.DateTimeUtcFromMillis, turnId: Schema.String }))
    }),
    success: Schema.Array(TranscriptTurn),
    failure: Schema.Never
  }),
  ...StoreMethods
}

export type LearnerMethodName = keyof typeof LearnerMethods

export const isLearnerMethod = (name: string): name is LearnerMethodName => Object.hasOwn(LearnerMethods, name)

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
 * The account's methods, beside {@link LearnerMethods}: the settings page's preferences, the learner's sealed secrets,
 * the grade corrections, and what deletion and the sweep ask of the object. A secret crosses the stub redacted.
 */
export const AccountMethods = {
  preferences: method({ input: Empty, success: LearnerPreferences, failure: Schema.Never }),
  updatePreferences: method({ input: UpdateSettings, success: LearnerPreferences, failure: TextRejected }),
  putSecret: method({
    input: Schema.Struct({ name: SecretName, value: Schema.RedactedFromValue(Schema.String) }),
    success: SecretStatusWire,
    failure: Schema.Never
  }),
  secretStatus: method({ input: Named, success: Schema.OptionFromNullOr(SecretStatusWire), failure: Schema.Never }),
  getSecret: method({
    input: Named,
    success: Schema.OptionFromNullOr(Schema.RedactedFromValue(Schema.String)),
    failure: Schema.Never
  }),
  deleteSecret: method({ input: Named, success: Schema.Boolean, failure: Schema.Never }),
  /** Deletes every row the learner has, closes their live sockets and clears the alarm. Safe to repeat. */
  wipeAll: method({
    input: Empty,
    success: Schema.Struct({ tables: Schema.Int, sockets: Schema.Int }),
    failure: Schema.Never
  }),
  /** Runs the alarm's work now, for the sweep, and answers when the object next needs waking. */
  wake: method({ input: Empty, success: Schema.OptionFromNullOr(NextAlarm), failure: Schema.Never }),
  ...CorrectionMethods
}

export type AccountMethodName = keyof typeof AccountMethods

export const isAccountMethod = (name: string): name is AccountMethodName => Object.hasOwn(AccountMethods, name)
