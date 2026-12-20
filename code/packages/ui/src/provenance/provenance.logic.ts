import type { Agent } from "@tutor/domain"
import type { DateTime } from "effect"

/** The names people know the tutoring agents by. */
export const agentNames: Record<Agent, string> = {
  claude_code: "Claude Code",
  claude_ai: "Claude",
  cursor: "Cursor",
  chatgpt: "ChatGPT",
  web: "The web tutor",
  hosted: "The hosted tutor",
  other: "Your agent"
}

/** The name in the middle of a sentence: "Claude Code", "your agent". */
export const agentInside = (agent: Agent): string =>
  agent === "web" || agent === "hosted" || agent === "other"
    ? agentNames[agent].charAt(0).toLowerCase() + agentNames[agent].slice(1)
    : agentNames[agent]

/** Who made something, and when. */
export interface ProvenanceOptions {
  readonly by: Agent | "learner"
  readonly at: DateTime.DateTime
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  /** What it was made from: "Meno 82b". */
  readonly from?: string
}

export const makerName = (by: ProvenanceOptions["by"]): string => (by === "learner" ? "You" : agentNames[by])
