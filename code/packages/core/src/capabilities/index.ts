import { Layer } from "effect"
import type { Scope } from "@tutor/capability"
import { Accounts, deleteAccount, getAccountStatus, getMe, undoAccountDeletion } from "./account.ts"
import { Agents, listAgents, listGrants, revokeGrant } from "./agents.ts"
import { describeText, proposeMapChanges } from "./authoring.ts"
import { attestAge, getPlan, getUsage, openBillingPortal, startCheckout } from "./billing.ts"
import { configureByoKey, ByoKey } from "./byoKey.ts"
import { browseCourses, copyCourse, getCourseCounts, publishCourse, reportCourse } from "./catalogue.ts"
import { Checks, recordCheck, voidCheck } from "./checks.ts"
import {
  addSource,
  checkBeat,
  CorpusCapabilities,
  findBeats,
  getPassage,
  openCorpusContracts,
  searchCorpus
} from "./corpus.ts"
import { CourseDeletion, Courses, createCourse, deleteCourse, getCourse, listCourses } from "./courses.ts"
import { exportMyData, MyData } from "./data.ts"
import { approveDevice, Devices, lookUpDevice } from "./devices.ts"
import {
  checkDiagram,
  DiagramCapabilities,
  diagramHttpContracts,
  getDiagram,
  guideDiagram,
  listDiagrams,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "./diagrams.ts"
import { correctGrade, Grades } from "./grades.ts"
import { takeTurn } from "./hosted.ts"
import { cancelJob, FollowJobs, getJob, ImportSession, importSession, SubmitImport, submitImport } from "./jobs.ts"
import { deleteKey, getKeyStatus, Keys, saveKey } from "./keys.ts"
import { getCourseLearners, Learners, showOnCourse } from "./learners.ts"
import { Levels, requestLevelChange } from "./levels.ts"
import { getDueReviews, getSkillHistory, Reviews } from "./reviews.ts"
import { endSession, Sessions, startSession } from "./sessions.ts"
import { getSettings, Settings, updateSettings } from "./settings.ts"
import { editSkillMap, SkillMaps } from "./skillMap.ts"
import { readAnswer, showBeat, StageCapabilities, stageHttpContracts, updateStage } from "./stage.ts"
import { createToken, listTokens, revokeToken, signOut, Tokens } from "./tokens.ts"
import { ingestTurns, Transcripts } from "./transcripts.ts"
import { whoami, WhoAmI } from "./whoami.ts"

export * from "./account.ts"
export * from "./agents.ts"
export * from "./authoring.ts"
export * from "./billing.ts"
export * from "./byoKey.ts"
export * from "./catalogue.ts"
export * from "./checks.ts"
export * from "./corpus.ts"
export * from "./coursePages.ts"
export * from "./courseReader.ts"
export * from "./courses.ts"
export * from "./data.ts"
export * from "./devices.ts"
export * from "./diagrams.ts"
export * from "./grades.ts"
export * from "./hosted.ts"
export * from "./jobs.ts"
export * from "./keys.ts"
export * from "./learners.ts"
export * from "./levels.ts"
export * from "./reviews.ts"
export * from "./sessions.ts"
export * from "./settings.ts"
export * from "./skillMap.ts"
export * from "./stage.ts"
export * from "./tokens.ts"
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
 * The HTTP API's groups: `open` answers anyone, and each of the others needs a sign-in. What isn't here is what a
 * contract can't say: OAuth and sign-in, the live socket, Stripe's webhook, one-click unsubscribe, the export as a file
 * and an upload's bytes. Those are apps/api's own routes.
 */
export const apiContracts = {
  open: [getMe, ...openCorpusContracts],
  read: [
    whoami,
    listCourses,
    getCourse,
    getDueReviews,
    getSkillHistory,
    getSettings,
    getAccountStatus,
    getKeyStatus,
    getPlan,
    getUsage,
    listAgents,
    findBeats,
    checkBeat,
    getCourseCounts,
    getCourseLearners,
    ...stageHttpContracts.read,
    ...diagramHttpContracts.read
  ],
  write: [
    createCourse,
    copyCourse,
    editSkillMap,
    addSource,
    reportCourse,
    startSession,
    recordCheck,
    requestLevelChange,
    endSession,
    ...stageHttpContracts.write,
    ...diagramHttpContracts.write,
    takeTurn,
    proposeMapChanges,
    describeText,
    attestAge,
    signOut
  ],
  manage: [
    deleteCourse,
    publishCourse,
    showOnCourse,
    voidCheck,
    correctGrade,
    exportMyData,
    updateSettings,
    listTokens,
    createToken,
    revokeToken,
    listGrants,
    revokeGrant,
    lookUpDevice,
    approveDevice,
    saveKey,
    deleteKey,
    startCheckout,
    openBillingPortal,
    deleteAccount,
    undoAccountDeletion
  ],
  jobs: [getJob, cancelJob, submitImport],
  transcripts: [ingestTurns]
} as const

/** What both surfaces serve. */
const Shared = Layer.mergeAll(
  WhoAmI,
  Courses,
  CourseDeletion,
  Reviews,
  Sessions,
  Checks,
  Levels,
  FollowJobs,
  MyData,
  StageCapabilities,
  DiagramCapabilities,
  Settings,
  SkillMaps,
  CorpusCapabilities
)

/** The capabilities behind `toolContracts`. */
export const McpCapabilities = Layer.mergeAll(Shared, ImportSession, ByoKey)

/**
 * The capabilities behind `apiContracts`, but for the ones only a server has: billing, the age gate, the hosted tutor,
 * what the studio asks our model for and the check of a beat's citations, which apps/api implements.
 */
export const HttpCapabilities = Layer.mergeAll(
  Shared,
  SubmitImport,
  Transcripts,
  Grades,
  Learners,
  Accounts,
  Agents,
  Devices,
  Keys,
  Tokens
)

/** Every capability, implemented over the ports. Each surface brings its own request services. */
export const Capabilities = Layer.mergeAll(McpCapabilities, HttpCapabilities)
