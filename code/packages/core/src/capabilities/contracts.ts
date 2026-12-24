import type { Scope } from "@tutor/capability"
import { deleteAccount, getAccountStatus, getMe, undoAccountDeletion } from "./account.ts"
import { listAgents, listGrants, revokeGrant } from "./agents.ts"
import { describeText, draftCourse, proposeMapChanges } from "./authoring.ts"
import { attestAge, getPlan, getUsage, openBillingPortal, startCheckout } from "./billing.ts"
import { configureByoKey } from "./byoKey.ts"
import { browseCourses, copyCourse, getCourseCounts, publishCourse, reportCourse } from "./catalogue.ts"
import { recordCheck, voidCheck } from "./checks.ts"
import { addSource, checkBeat, findBeats, getPassage, openCorpusContracts, searchCorpus } from "./corpus.ts"
import { createCourse, deleteCourse, getCourse, listCourses } from "./courses.ts"
import { exportMyData } from "./data.ts"
import { approveDevice, lookUpDevice } from "./devices.ts"
import {
  checkDiagram,
  diagramHttpContracts,
  getDiagram,
  guideDiagram,
  listDiagrams,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "./diagramContracts.ts"
import { correctGrade } from "./grades.ts"
import { takeTurn } from "./hosted.ts"
import { cancelJob, getJob } from "./jobs.ts"
import { deleteKey, getKeyStatus, saveKey } from "./keys.ts"
import { getCourseLearners, showOnCourse } from "./learners.ts"
import { requestLevelChange } from "./levels.ts"
import { getDueReviews, getSkillHistory } from "./reviews.ts"
import { endSession, startSession } from "./sessions.ts"
import { getSettings, updateSettings } from "./settings.ts"
import { editSkillMap } from "./skillMap.ts"
import { readAnswer, showBeat, stageHttpContracts, updateStage } from "./stage.ts"
import { createToken, listTokens, revokeToken, signOut } from "./tokens.ts"
import { ingestTurns } from "./transcripts.ts"
import { whoami } from "./whoami.ts"

// What every client is made from. Nothing here may reach the diagram engine: a page that only calls the API would load the
// whole drawing library with it.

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
    draftCourse,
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
  jobs: [getJob, cancelJob],
  transcripts: [ingestTurns]
} as const
