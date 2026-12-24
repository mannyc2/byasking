/** A learner's turns with the hosted tutor: how to run one, what it said, and an answer to grade. */
import { Option, Stream } from "effect"
import type { SessionHandle } from "@tutor/domain"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import { ChatThreadStore } from "../../src/threadStore.ts"
import { TutorAgent } from "../../src/tutorAgent.ts"
import { caller, course, tables, uuid } from "./world.ts"

/** One turn, to its end. */
export const turn = (message: string, sessionId?: SessionHandle) =>
  TutorAgent.use((agent) =>
    Stream.runCollect(
      agent.turn({
        learnerId: caller.learnerId,
        courseId: course,
        sessionId: Option.fromUndefinedOr(sessionId),
        message
      })
    )
  )

/** The thread kept for the next turn. */
export const saved = ChatThreadStore.use((threads) => threads.load({ learnerId: caller.learnerId, courseId: course }))

export const tags = (events: ReadonlyArray<AgentStreamEvent>) => events.map((event) => event._tag)

/** What the tutor asks `record_answer` for. */
export const practice = (n: number, sessionId: SessionHandle, question = "What is true AND false?") => ({
  eventId: uuid(n),
  sessionId,
  skillId: tables,
  kind: "practice",
  prompted: false,
  hintCount: 0,
  targetLevel: 1,
  question
})

/** The grader's own answer to that. */
export const verdict = {
  outcome: "correct",
  misconceptions: [],
  resolvedMisconceptions: [],
  confidence: "high",
  rationale: "Right."
}
