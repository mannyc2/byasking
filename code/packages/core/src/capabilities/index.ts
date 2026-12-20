import { Layer } from "effect"
import type { Scope } from "@tutor/capability"
import { configureByoKey, ByoKey } from "./byoKey.ts"
import { browseCourses, copyCourse, getCourseCounts, publishCourse, reportCourse } from "./catalogue.ts"
import { Checks, recordCheck, voidCheck } from "./checks.ts"
import { addSource, CorpusCapabilities, findBeats, getPassage, searchCorpus } from "./corpus.ts"
import { Courses, createCourse, deleteCourse, getCourse, listCourses } from "./courses.ts"
import { exportMyData, MyData } from "./data.ts"
import {
  checkDiagram,
  DiagramCapabilities,
  getDiagram,
  guideDiagram,
  listDiagrams,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "./diagrams.ts"
import { correctGrade, Grades } from "./grades.ts"
import { cancelJob, FollowJobs, getJob, ImportSession, importSession, SubmitImport, submitImport } from "./jobs.ts"
import { Levels, requestLevelChange } from "./levels.ts"
import { getDueReviews, getSkillHistory, Reviews } from "./reviews.ts"
import { endSession, Sessions, startSession } from "./sessions.ts"
import { getSettings, Settings } from "./settings.ts"
import { editSkillMap, SkillMaps } from "./skillMap.ts"
import { listBeats, readAnswer, showBeat, StageCapabilities, submitAnswer, updateStage } from "./stage.ts"
import { ingestTurns, Transcripts } from "./transcripts.ts"
import { whoami, WhoAmI } from "./whoami.ts"

export * from "./byoKey.ts"
export * from "./catalogue.ts"
export * from "./checks.ts"
export * from "./corpus.ts"
export * from "./courses.ts"
export * from "./data.ts"
export * from "./diagrams.ts"
export * from "./grades.ts"
export * from "./jobs.ts"
export * from "./levels.ts"
export * from "./reviews.ts"
export * from "./sessions.ts"
export * from "./settings.ts"
export * from "./skillMap.ts"
export * from "./stage.ts"
export * from "./transcripts.ts"
export * from "./whoami.ts"

/**
 * The MCP tools, in the order tools/list shows them: reading first, then the loop, the stage and the board, the
 * shared catalogue, and last what manages the account.
 */
export const toolContracts = [
  whoami,
  getSettings,
  listCourses,
  getCourse,
  getDueReviews,
  getSkillHistory,
  getJob,
  createCourse,
  editSkillMap,
  startSession,
  recordCheck,
  requestLevelChange,
  endSession,
  importSession,
  cancelJob,
  showBeat,
  updateStage,
  readAnswer,
  guideDiagram,
  checkDiagram,
  showDiagram,
  patchDiagram,
  recordBoardAction,
  getDiagram,
  listDiagrams,
  browseCourses,
  copyCourse,
  searchCorpus,
  getPassage,
  findBeats,
  addSource,
  publishCourse,
  getCourseCounts,
  reportCourse,
  deleteCourse,
  voidCheck,
  exportMyData,
  configureByoKey
] as const

/** The scope each tool needs, by its name, for a check at the edge before anything runs. */
export const toolScopes: ReadonlyMap<string, Scope> = new Map(
  toolContracts.map((contract) => [contract.contractName, contract.spec.scope])
)

/**
 * The HTTP API's groups. The catalogue, settings, tokens, keys, the agent and the stage's own routes (steering, own
 * nodes, PATCHing a beat) live in apps/api's dedicated routers, under addresses none of these claims.
 */
export const apiContracts = {
  read: [
    whoami,
    listCourses,
    getCourse,
    getDueReviews,
    getSkillHistory,
    readAnswer,
    listBeats,
    guideDiagram,
    checkDiagram,
    getDiagram,
    listDiagrams
  ],
  write: [
    createCourse,
    startSession,
    recordCheck,
    requestLevelChange,
    endSession,
    showBeat,
    submitAnswer,
    showDiagram,
    patchDiagram,
    recordBoardAction
  ],
  manage: [deleteCourse, voidCheck, exportMyData, correctGrade],
  jobs: [getJob, cancelJob, submitImport],
  transcripts: [ingestTurns]
} as const

/** What both surfaces serve. */
const Shared = Layer.mergeAll(
  WhoAmI,
  Courses,
  Reviews,
  Sessions,
  Checks,
  Levels,
  FollowJobs,
  MyData,
  StageCapabilities,
  DiagramCapabilities
)

/** The capabilities behind `toolContracts`, and no more. */
export const McpCapabilities = Layer.mergeAll(Shared, ImportSession, ByoKey, Settings, SkillMaps, CorpusCapabilities)

/** The capabilities behind `apiContracts`, and no more. */
export const HttpCapabilities = Layer.mergeAll(Shared, SubmitImport, Transcripts, Grades)

/** Every capability, implemented over the ports. Each surface brings its own request services. */
export const Capabilities = Layer.mergeAll(McpCapabilities, HttpCapabilities)
