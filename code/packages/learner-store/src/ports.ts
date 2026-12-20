import { Effect } from "effect"
import { WriteRefused } from "@tutor/domain"
import { JobRunner, LearnerStore, type Principal, TranscriptStore } from "@tutor/core"
import type { LearnerClient } from "./client.ts"
import { learnerClient } from "./client.ts"
import type { LearnerShape } from "./Learner.do.ts"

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
