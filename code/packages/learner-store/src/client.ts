import type { Effect } from "effect"
import { call, LearnerMethods, type LearnerMethodName, type Method, type WireResult } from "./rpc.ts"

/** Sends one encoded call to the learner's object: its stub's `call`, in the Worker. A call that can't be sent dies. */
export type Send<R> = (method: LearnerMethodName, wire: unknown) => Effect.Effect<WireResult, never, R>

type Fn<T, R> =
  T extends Method<infer IA, infer _II, infer AA, infer _AI, infer EA, infer _EI>
    ? (input: IA) => Effect.Effect<AA, EA, R>
    : never

/** The Learner object's methods, typed, over a stub. Transport failures are defects; declared failures are typed. */
export type LearnerClient<R> = { readonly [K in LearnerMethodName]: Fn<(typeof LearnerMethods)[K], R> }

/** Builds the typed client over `send`, usually `(method, wire) => stub.call(method, wire)`. */
export const learnerClient = <R>(send: Send<R>): LearnerClient<R> => {
  const via = (method: LearnerMethodName) => (wire: unknown) => send(method, wire)
  const M = LearnerMethods
  return {
    execute: call(M.execute, via("execute")),
    view: call(M.view, via("view")),
    history: call(M.history, via("history")),
    settings: call(M.settings, via("settings")),
    setTimeZone: call(M.setTimeZone, via("setTimeZone")),
    setNudges: call(M.setNudges, via("setNudges")),
    mintCredential: call(M.mintCredential, via("mintCredential")),
    authenticate: call(M.authenticate, via("authenticate")),
    listCredentials: call(M.listCredentials, via("listCredentials")),
    revokeCredential: call(M.revokeCredential, via("revokeCredential")),
    startJob: call(M.startJob, via("startJob")),
    getJob: call(M.getJob, via("getJob")),
    listJobs: call(M.listJobs, via("listJobs")),
    updateJob: call(M.updateJob, via("updateJob")),
    cancelJob: call(M.cancelJob, via("cancelJob")),
    appendTurns: call(M.appendTurns, via("appendTurns")),
    listTurns: call(M.listTurns, via("listTurns")),
    listCourses: call(M.listCourses, via("listCourses")),
    getCourse: call(M.getCourse, via("getCourse")),
    getDueReviews: call(M.getDueReviews, via("getDueReviews")),
    getSkillHistory: call(M.getSkillHistory, via("getSkillHistory")),
    exportMyData: call(M.exportMyData, via("exportMyData")),
    createCourse: call(M.createCourse, via("createCourse")),
    deleteCourse: call(M.deleteCourse, via("deleteCourse")),
    startSession: call(M.startSession, via("startSession")),
    endSession: call(M.endSession, via("endSession")),
    recordCheck: call(M.recordCheck, via("recordCheck")),
    voidCheck: call(M.voidCheck, via("voidCheck")),
    requestLevelChange: call(M.requestLevelChange, via("requestLevelChange")),
    startImportJob: call(M.startImportJob, via("startImportJob")),
    submitJobInput: call(M.submitJobInput, via("submitJobInput"))
  }
}
