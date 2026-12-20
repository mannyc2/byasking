/** The sheet that connects an agent, as Today opens it. */
import { type ConnectAgentOptions, ConnectWay } from "@tutor/ui/logic"
import type { Schema } from "effect"
import type { Agents } from "../../services/queries.ts"

export type TodayModel = {
  readonly starting: boolean
  readonly connecting: boolean
  readonly way: Schema.Schema.Type<typeof ConnectWay>
  readonly copied: boolean
  readonly refreshing: boolean
}

type Sends<M> = {
  readonly start: M
  readonly pick: (way: TodayModel["way"]) => M
  readonly copy: M
  readonly close: M
}

/** How an agent gets in, and what to do once it has. Someone with no course yet goes back to the agent to make one. */
export const connectOptions = <M>(
  { connecting, copied, way }: TodayModel,
  { address, agents }: Agents,
  hasCourse: boolean,
  send: Sends<M>
): ConnectAgentOptions<M> => ({
  key: "connect",
  open: connecting,
  way,
  address,
  copied,
  agent: agents[0],
  next: hasCourse
    ? {
        words: "Open the session, then ask your agent to begin. The session follows along.",
        action: { label: "Open the session", emphasis: "primary", onPress: send.start }
      }
    : { words: "Tell it what you want to learn. The course shows here once it's made." },
  onPick: send.pick,
  onCopy: send.copy,
  onClose: send.close
})
