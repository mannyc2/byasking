/**
 * The full-stack M0–M4 E2E harness: the real Worker routes, Learner objects, directory, catalogue and OAuth server in
 * one process on one TestClock, with only the outside world (mail, queues, Turnstile, Anthropic) faked.
 */
export type { DeletionRun } from "./background.ts"
export {
  makeStack,
  ORIGIN,
  type Outside,
  type Person,
  PLATFORM_KEY,
  type Stack,
  type StackOptions,
  START,
  USERS
} from "./harness.ts"
export type { LearnerHost, SchedulerKind } from "@tutor/api/testing/learnerObjects"
export type { ModelBlock, ModelCall } from "./fakes.ts"
