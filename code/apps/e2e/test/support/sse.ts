import { Schema } from "effect"
import { expect } from "vitest"
import { AgentStreamEvent } from "@tutor/agent"

const decodeEvent = Schema.decodeUnknownSync(Schema.fromJsonString(AgentStreamEvent))

/** The hosted tutor's events in an SSE body, in order, each named for its tag and decoded. */
export const sseEvents = (body: string): ReadonlyArray<AgentStreamEvent> =>
  body
    .split("\n\n")
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const field = (name: string) =>
        block
          .split("\n")
          .filter((line) => line.startsWith(`${name}:`))
          .map((line) => line.slice(name.length + 1).trimStart())
          .join("\n")
      const event = decodeEvent(field("data"))
      expect(field("event")).toBe(event._tag)
      return event
    })
