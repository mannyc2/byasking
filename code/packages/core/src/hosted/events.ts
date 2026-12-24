/**
 * What a hosted turn streams to the page, in order: the tutor's words as they come, each tool it calls and how that
 * went, each diagram as it is shown or changed, at most one beat for the stage, then `Done` or `Failed`. Nothing else
 * follows either of those. A `SpendNotice` can come anywhere before them, once for each level.
 */
import { Schema } from "effect"
import { DiagramBody } from "@tutor/diagram/types"
import { DiagramId, DiagramRevision } from "@tutor/domain"
import { HostedBeat } from "./beat.ts"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** How near the month's budget is to its end: 80% used, or all of it. */
export const SpendLevel = Schema.Literals(["warning", "exhausted"])
export type SpendLevel = typeof SpendLevel.Type

export const AgentStreamEvent = Schema.TaggedUnion({
  /** More of the tutor's reply. */
  TextDelta: { text: Schema.String },
  /** The tutor called a tool. Its input stays on the server. */
  ToolCall: { id: Schema.String, name: Schema.String },
  ToolResult: { id: Schema.String, name: Schema.String, ok: Schema.Boolean },
  /** The stage for what the tutor just said. */
  BeatReady: { beat: HostedBeat },
  /** A diagram the tutor showed, or the next revision of one, as it is stored. */
  DiagramReady: { diagramId: DiagramId, revision: DiagramRevision, diagram: DiagramBody },
  /** The month's budget for our model is nearly used, or used up. Never sent while the learner's own key pays. */
  SpendNotice: { level: SpendLevel, percentUsed: Count, resetsAt: Schema.DateTimeUtcFromString },
  /** The turn is over and kept. */
  Done: { finishReason: Schema.String, inputTokens: Count, outputTokens: Count },
  /** The turn stopped and wasn't kept. `error` is the failure's tag; `message` is for the learner. */
  Failed: { error: Schema.String, message: Schema.String }
})
export type AgentStreamEvent = typeof AgentStreamEvent.Type
