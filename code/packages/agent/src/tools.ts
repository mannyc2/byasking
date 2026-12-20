import { Layer } from "effect"
import { type Scope, type ToolContract, toToolkit } from "@tutor/capability"
import {
  cancelJob,
  Courses,
  createCourse,
  endSession,
  FollowJobs,
  getCourse,
  getDueReviews,
  getJob,
  getSkillHistory,
  ImportSession,
  importSession,
  Levels,
  listCourses,
  requestLevelChange,
  Reviews,
  Sessions,
  startSession,
  whoami,
  WhoAmI
} from "@tutor/core"
import { CorpusCapabilities, findBeats, getPassage, searchCorpus } from "@tutor/core/capabilities/corpus"
import {
  checkDiagram,
  DiagramCapabilities,
  getDiagram,
  guideDiagram,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "@tutor/core/capabilities/diagrams"
import { readAnswer, showBeat, StageCapabilities, updateStage } from "@tutor/core/capabilities/stage"
import { recordAnswer, RecordAnswerLive } from "./recordAnswer.ts"

/**
 * The scopes the hosted agent works in. `tutor:manage` (deleting a course, voiding a check, exporting data, setting up a
 * key) needs a fresh sign-in, which a chat can't give, so no manage tool is ever handed to our model.
 */
export const HOSTED_SCOPES: ReadonlyArray<Scope> = ["tutor:read", "tutor:write"]

/** What a contract has to say about itself for the filter. */
interface Describes {
  readonly contractName: string
  readonly spec: {
    readonly scope: Scope
    readonly annotations: { readonly openWorld?: boolean | undefined }
    readonly mcp?: { readonly usesElicitation?: boolean | undefined } | undefined
  }
}

/**
 * Whether the hosted agent may hold a tool: read or write scope, nothing that reaches outside (no web fetch, mail or
 * HTTP), and nothing that stops to ask the learner through their client, which the hosted chat doesn't have.
 */
export const isHostable = (contract: Describes): boolean =>
  HOSTED_SCOPES.includes(contract.spec.scope) &&
  contract.spec.annotations.openWorld !== true &&
  contract.spec.mcp?.usesElicitation !== true

/**
 * The core tools the hosted agent gets, by name, so the toolkit's type lists exactly them. `record_check` is the one
 * read or write tool left out: the hosted agent records answers through `record_answer`, which our grader rates.
 */
const hostedCore = [
  whoami,
  listCourses,
  getCourse,
  getDueReviews,
  getSkillHistory,
  getJob,
  createCourse,
  startSession,
  requestLevelChange,
  endSession,
  importSession,
  cancelJob
] as const

/**
 * The tools for a lesson with a stage: look in the course's saved beats and texts, then draw. `get_diagram` and
 * `read_answer` are here because `patch_diagram` and `show_beat` send the model to them.
 */
const stageTools = [
  findBeats,
  searchCorpus,
  getPassage,
  guideDiagram,
  checkDiagram,
  showDiagram,
  patchDiagram,
  getDiagram,
  recordBoardAction,
  showBeat,
  updateStage,
  readAnswer
] as const

const hostable = (contract: ToolContract & Describes) => isHostable(contract)

/** The tools of a hosted agent that only talks: there is no stage, diagram store or catalogue where it runs. */
export const talkContracts = [...hostedCore, recordAnswer].filter(hostable)

/** The hosted agent's tools, checked again here, so a manage or outbound tool added to a list above never gets in. */
export const agentContracts = [...hostedCore, recordAnswer, ...stageTools].filter(hostable)

/**
 * The tools whose failure goes back to the model as the call's answer, so it can fix a diagram the check refused or go
 * on without a passage that isn't there. Any other tool that fails ends the turn: a check that wasn't recorded isn't
 * something for the model to talk its way around.
 */
export const RECOVERABLE: ReadonlySet<string> = new Set(stageTools.map((contract) => contract.contractName))

/** The hosted agent's toolkits, built by `@tutor/capability` like every other surface. */
export const TalkTools = toToolkit(talkContracts)
export const AgentTools = toToolkit(agentContracts)

/** The toolkits to hand `LanguageModel`. */
export const talkTools = TalkTools.toolkit
export const agentTools = AgentTools.toolkit

/** What answers the tools of an agent that only talks: the core capabilities, and the graded `record_answer`. */
export const TalkCapabilities = Layer.mergeAll(
  WhoAmI,
  Courses,
  Reviews,
  Sessions,
  Levels,
  FollowJobs,
  ImportSession,
  RecordAnswerLive
)

/** What answers every hosted tool. Over the catalogue and the site's address; the stores come with each turn. */
export const AgentCapabilities = Layer.mergeAll(
  TalkCapabilities,
  DiagramCapabilities,
  StageCapabilities,
  CorpusCapabilities
)
