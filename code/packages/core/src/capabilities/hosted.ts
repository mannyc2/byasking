import { Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract } from "@tutor/capability"
import { CourseId, SessionHandle } from "@tutor/domain"
import { AgentStreamEvent } from "../hosted/events.ts"
import { JobRunner } from "../ports/JobRunner.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import { CurrentReader } from "./courseReader.ts"

/** The longest thing a learner can say in one turn. */
export const MAX_MESSAGE = 4000

/** What a page sends: the course it is on, its open session if any, and what the learner wrote. */
export const TakeTurn = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.optionalKey(SessionHandle),
  message: Schema.String.check(
    Schema.makeFilter((text: string) => text.trim().length > 0 || "it is empty"),
    Schema.isMaxLength(MAX_MESSAGE)
  )
})
export type TakeTurn = typeof TakeTurn.Type

/** One turn with the hosted tutor. apps/api implements it, since only the server holds the tutor. */
export const takeTurn = defineContract("take_turn", {
  description:
    "Send the hosted tutor what the learner wrote, and stream its turn. The stream ends after Done or Failed, and the " +
    "turn stops, model call and tools included, when the page goes away.",
  scope: "tutor:write",
  input: TakeTurn,
  output: HttpApiSchema.StreamSse({ data: AgentStreamEvent, keepAlive: "15 seconds" }),
  errors: [],
  annotations: { title: "Take a turn", readOnly: false, destructive: false, openWorld: true },
  dependencies: [CurrentPrincipal, CurrentReader, LearnerStore, JobRunner],
  http: { method: "POST", path: "/api/agent/turn" }
})
