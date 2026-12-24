import { Schema } from "effect"
import { AgentStreamEvent } from "@tutor/core/hosted/events"

const decodeEvent = Schema.decodeUnknownSync(Schema.fromJsonString(AgentStreamEvent))

/** The hosted tutor's events in an SSE body, in order, each decoded. */
export const sseEvents = (body: string): ReadonlyArray<AgentStreamEvent> =>
  body
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => decodeEvent(line.slice(5).trimStart()))
