/**
 * What a hosted turn streams to the page, in order: the tutor's words as they come, each tool it calls and how that
 * went, at most one beat for the stage, then `Done` or `Failed`. Nothing else follows either of those.
 */
import { Schema } from "effect"
import { HostedBeat } from "./beat.ts"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export const AgentStreamEvent = Schema.TaggedUnion({
  /** More of the tutor's reply. */
  TextDelta: { text: Schema.String },
  /** The tutor called a tool. Its input stays on the server. */
  ToolCall: { id: Schema.String, name: Schema.String },
  ToolResult: { id: Schema.String, name: Schema.String, ok: Schema.Boolean },
  /** The stage for what the tutor just said. */
  BeatReady: { beat: HostedBeat },
  /** The turn is over and kept. */
  Done: { finishReason: Schema.String, inputTokens: Count, outputTokens: Count },
  /** The turn stopped and wasn't kept. `error` is the failure's tag; `message` is for the learner. */
  Failed: { error: Schema.String, message: Schema.String }
})
export type AgentStreamEvent = typeof AgentStreamEvent.Type
