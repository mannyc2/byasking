import type { PressableOptions } from "@tutor/design-system/options"
import type { Agent } from "@tutor/domain"
import { Schema } from "effect"
import { agentInside, agentNames } from "../provenance/provenance.logic.ts"

/** `slow` after some seconds without an answer, `lost` when the connection is gone. */
export const TutorWait = Schema.Literals(["waiting", "slow", "lost"])
export type TutorWait = typeof TutorWait.Type

/** The learner has answered and the tutor hasn't yet. It takes the caption's place. */
export interface TutorWaitingOptions<M> {
  readonly agent: Agent
  /** `null` while nobody waits. Draw it then too, so it's there to be announced. */
  readonly wait: TutorWait | null
  /** For `lost`: send the answer again, or open the session again when the agent is gone. */
  readonly action?: { readonly does: "retry" | "reopen"; readonly onPress: M } | undefined
}

export const waitingWords = ({ agent, wait }: Pick<TutorWaitingOptions<unknown>, "agent" | "wait">): string => {
  switch (wait) {
    case null:
      return ""
    case "waiting":
      return `${agentNames[agent]} is thinking`
    case "slow":
      return `${agentNames[agent]} is still thinking. This one is taking longer.`
    case "lost":
      return `Lost the connection to ${agentInside(agent)}. Your answer is saved.`
  }
}

export const waitingButton = <M>({ action, wait }: TutorWaitingOptions<M>): PressableOptions<M> | undefined =>
  wait !== "lost" || action === undefined
    ? undefined
    : { label: action.does === "retry" ? "Try again" : "Reopen the session", size: "small", onPress: action.onPress }
