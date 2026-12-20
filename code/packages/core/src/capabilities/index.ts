import { Layer } from "effect"
import type { Scope } from "@tutor/capability"
import { configureByoKey, ByoKey } from "./byoKey.ts"
import { Checks, recordCheck, voidCheck } from "./checks.ts"
import { Courses, createCourse, deleteCourse, getCourse, listCourses } from "./courses.ts"
import { exportMyData, MyData } from "./data.ts"
import { cancelJob, FollowJobs, getJob, ImportSession, importSession, SubmitImport, submitImport } from "./jobs.ts"
import { Levels, requestLevelChange } from "./levels.ts"
import { getDueReviews, getSkillHistory, Reviews } from "./reviews.ts"
import { endSession, Sessions, startSession } from "./sessions.ts"
import { ingestTurns, Transcripts } from "./transcripts.ts"
import { whoami, WhoAmI } from "./whoami.ts"

export * from "./byoKey.ts"
export * from "./checks.ts"
export * from "./courses.ts"
export * from "./data.ts"
export * from "./jobs.ts"
export * from "./levels.ts"
export * from "./reviews.ts"
export * from "./sessions.ts"
export * from "./transcripts.ts"
export * from "./whoami.ts"

/** The MCP tools, in the order tools/list shows them. */
export const toolContracts = [
  whoami,
  listCourses,
  getCourse,
  getDueReviews,
  getSkillHistory,
  getJob,
  createCourse,
  startSession,
  recordCheck,
  requestLevelChange,
  endSession,
  importSession,
  cancelJob,
  deleteCourse,
  voidCheck,
  exportMyData,
  configureByoKey
] as const

/** The scope each tool needs, by its name, for a check at the edge before anything runs. */
export const toolScopes: ReadonlyMap<string, Scope> = new Map(
  toolContracts.map((contract) => [contract.contractName, contract.spec.scope])
)

/** The HTTP API's groups. */
export const apiContracts = {
  read: [whoami, listCourses, getCourse, getDueReviews, getSkillHistory],
  write: [createCourse, startSession, recordCheck, requestLevelChange, endSession],
  manage: [deleteCourse, voidCheck, exportMyData],
  jobs: [getJob, cancelJob, submitImport],
  transcripts: [ingestTurns]
} as const

/** What both surfaces serve. */
const Shared = Layer.mergeAll(WhoAmI, Courses, Reviews, Sessions, Checks, Levels, FollowJobs, MyData)

/** The capabilities behind `toolContracts`, and no more. */
export const McpCapabilities = Layer.mergeAll(Shared, ImportSession, ByoKey)

/** The capabilities behind `apiContracts`, and no more. */
export const HttpCapabilities = Layer.mergeAll(Shared, SubmitImport, Transcripts)

/** Every capability, implemented over the ports. Each surface brings its own request services. */
export const Capabilities = Layer.mergeAll(McpCapabilities, HttpCapabilities)
