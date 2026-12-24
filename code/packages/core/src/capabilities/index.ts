import { Layer } from "effect"
import { Accounts } from "./account.ts"
import { Agents } from "./agents.ts"
import { ByoKey } from "./byoKey.ts"
import { Checks } from "./checks.ts"
import { CorpusCapabilities } from "./corpus.ts"
import { CourseDeletion, Courses } from "./courses.ts"
import { MyData } from "./data.ts"
import { Devices } from "./devices.ts"
import { DiagramCapabilities } from "./diagrams.ts"
import { Grades } from "./grades.ts"
import { FollowJobs } from "./jobs.ts"
import { Keys } from "./keys.ts"
import { Learners } from "./learners.ts"
import { Levels } from "./levels.ts"
import { Reviews } from "./reviews.ts"
import { Sessions } from "./sessions.ts"
import { Settings } from "./settings.ts"
import { SkillMaps } from "./skillMap.ts"
import { StageCapabilities } from "./stage.ts"
import { Tokens } from "./tokens.ts"
import { Transcripts } from "./transcripts.ts"
import { WhoAmI } from "./whoami.ts"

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
export * from "./contracts.ts"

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
export const McpCapabilities = Layer.mergeAll(Shared, ByoKey)

/**
 * The capabilities behind `apiContracts`, but for the ones only a server has: billing, the age gate, the hosted tutor,
 * what the studio asks our model for and the check of a beat's citations, which apps/api implements.
 */
export const HttpCapabilities = Layer.mergeAll(
  Shared,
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
