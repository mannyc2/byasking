import { Effect, Option } from "effect"
import { WriteRefused } from "@tutor/domain"
import { JobRunner, LearnerStore, type Principal, TranscriptStore } from "@tutor/core"
import { GradeBook } from "@tutor/core/capabilities/grades"
import { SettingsStore } from "@tutor/core/capabilities/settings"
import { type KeyStatus, KeyVault, noKey } from "@tutor/core/ports/KeyVault"
import type { LearnerClient } from "./client.ts"
import { learnerClient } from "./client.ts"
import type { LearnerShape } from "./Learner.do.ts"
import { type AccountMethodName, AccountMethods } from "./rpc.ts"
import { call, type ClientOf, type WireResult } from "./wire.ts"

/** Every per-learner port `@tutor/core` needs, bound to one learner's object and caller. */
export interface LearnerPorts {
  readonly store: LearnerStore["Service"]
  readonly jobs: JobRunner["Service"]
  readonly transcripts: TranscriptStore["Service"]
}

const DEFAULT_LIST_LIMIT = 50
const DEFAULT_TURN_LIMIT = 1000

/** Builds `@tutor/core`'s `LearnerStore`, `JobRunner` and `TranscriptStore` over a typed {@link LearnerClient}. */
export const learnerPorts = (client: LearnerClient<never>, principal: Principal): LearnerPorts => ({
  store: LearnerStore.of({
    settings: client.settings({}),
    listCourses: client.listCourses({ principal }),
    getCourse: (input) => client.getCourse({ principal, input }),
    getDueReviews: (input) => client.getDueReviews({ principal, input }),
    getSkillHistory: (input) => client.getSkillHistory({ principal, input }),
    exportMyData: (input) => client.exportMyData({ principal, input }),
    createCourse: (input) => client.createCourse({ principal, input }),
    deleteCourse: (input) => client.deleteCourse({ principal, input }),
    startSession: (input) => client.startSession({ principal, input }),
    endSession: (input) => client.endSession({ principal, input }),
    recordCheck: (input, grade) => client.recordCheck({ principal, input, grade }),
    voidCheck: (input) => client.voidCheck({ principal, input }),
    requestLevelChange: (input) => client.requestLevelChange({ principal, input })
  }),
  jobs: JobRunner.of({
    start: (request) => client.startImportJob({ principal, request }),
    get: (jobId) => client.getJob({ jobId }),
    list: client.listJobs({ limit: DEFAULT_LIST_LIMIT }),
    cancel: (jobId) => client.cancelJob({ jobId }),
    submitInput: (jobId, input) => client.submitJobInput({ jobId, input })
  }),
  transcripts: TranscriptStore.of({
    appendTurns: (turns) =>
      client.appendTurns({ principal, turns }).pipe(
        Effect.map(({ inserted }) => inserted),
        Effect.mapError((reason) => new WriteRefused({ reason }))
      ),
    listTurns: (externalSessionId) => client.listTurns({ externalSessionId, limit: DEFAULT_TURN_LIMIT, after: null })
  })
})

/** A typed client over an Alchemy Durable Object stub (or any object implementing {@link LearnerShape}). */
export const learnerClientFromStub = (stub: LearnerShape): LearnerClient<never> =>
  learnerClient((method, wire) => stub.call(method, wire))

/** The account's methods on the learner's object, typed: settings, secrets, corrections, deletion and the sweep. */
export type AccountClient<R> = ClientOf<typeof AccountMethods, R>

/** Builds the typed account client over `send`, usually `(method, wire) => stub.call(method, wire)`. */
export const accountClient = <R>(
  send: (method: AccountMethodName, wire: unknown) => Effect.Effect<WireResult, never, R>
): AccountClient<R> => {
  const via = (method: AccountMethodName) => (wire: unknown) => send(method, wire)
  const M = AccountMethods
  return {
    preferences: call(M.preferences, via("preferences")),
    updatePreferences: call(M.updatePreferences, via("updatePreferences")),
    putSecret: call(M.putSecret, via("putSecret")),
    secretStatus: call(M.secretStatus, via("secretStatus")),
    getSecret: call(M.getSecret, via("getSecret")),
    deleteSecret: call(M.deleteSecret, via("deleteSecret")),
    wipeAll: call(M.wipeAll, via("wipeAll")),
    wake: call(M.wake, via("wake")),
    correctGrade: call(M.correctGrade, via("correctGrade"))
  }
}

export const accountClientFromStub = (stub: LearnerShape): AccountClient<never> =>
  accountClient((method, wire) => stub.call(method, wire))

/** The learner's Anthropic API key, by its name in their vault. */
export const ANTHROPIC_KEY = "anthropic_api_key"

const configured = (status: { readonly lastFour: string; readonly updatedAt: KeyStatus["updatedAt"] }): KeyStatus => ({
  configured: true,
  ...status
})

/** The ports `@tutor/core`'s account capabilities need, over one learner's object and caller. */
export interface AccountPorts {
  readonly vault: KeyVault["Service"]
  readonly settings: SettingsStore["Service"]
  readonly grades: GradeBook["Service"]
}

export const accountPorts = (client: AccountClient<never>, principal: Principal): AccountPorts => ({
  vault: KeyVault.of({
    putAnthropicKey: (value) => Effect.map(client.putSecret({ name: ANTHROPIC_KEY, value }), configured),
    getAnthropicKey: client.getSecret({ name: ANTHROPIC_KEY }),
    keyStatus: Effect.map(
      client.secretStatus({ name: ANTHROPIC_KEY }),
      Option.match({ onNone: () => noKey, onSome: configured })
    ),
    deleteAnthropicKey: client.deleteSecret({ name: ANTHROPIC_KEY })
  }),
  settings: SettingsStore.of({ get: client.preferences({}), update: client.updatePreferences }),
  grades: GradeBook.of({ correctGrade: (input) => client.correctGrade({ principal, input }) })
})
