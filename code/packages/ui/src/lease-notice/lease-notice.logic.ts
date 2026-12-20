import type { PressableOptions } from "@tutor/design-system/options"
import { Agent } from "@tutor/domain"
import { Schema } from "effect"
import { agentInside, agentNames } from "../provenance/provenance.logic.ts"

/** Who has the session: another agent, or the same one on another device of the learner's. */
export const LeaseHolder = Schema.Struct({ agent: Agent, where: Schema.Literals(["other-agent", "other-device"]) })
export type LeaseHolder = typeof LeaseHolder.Type

/**
 * Only one place can teach at a time. It's a line above the stage and not a dialog, so the
 * learner can just read. Announce its words from a region that was there before it, as `SessionShell` does.
 */
export interface LeaseNoticeOptions<M> {
  readonly holder: LeaseHolder
  readonly onWatch: M
  readonly onTakeOver: M
}

export const leaseWords = ({ agent, where }: LeaseHolder): { readonly title: string; readonly body: string } =>
  where === "other-agent"
    ? {
        title: `${agentNames[agent]} is teaching this session`,
        body: `You can watch it here. If you take over, ${agentInside(agent)} stops.`
      }
    : {
        title: "This session is open on another device",
        body: `You can watch it here, or go on from here with ${agentInside(agent)}. The other device stops then.`
      }

export const leaseButtons = <M>({
  holder,
  onTakeOver,
  onWatch
}: LeaseNoticeOptions<M>): { readonly watch: PressableOptions<M>; readonly takeOver: PressableOptions<M> } => ({
  watch: { label: "Watch", size: "small", onPress: onWatch },
  takeOver: {
    label: holder.where === "other-agent" ? "Take over" : "Continue here",
    emphasis: "primary",
    size: "small",
    onPress: onTakeOver
  }
})
