import type { CommandOptions, DialogOptions, NoticeAction, PressableOptions } from "@tutor/design-system/options"
import { type Agent, Agent as AgentSchema } from "@tutor/domain"
import { agentNames } from "../provenance/provenance.logic.ts"

/** The agents with their own way in. `other` is any agent that takes an MCP server's address. */
export const ConnectWay = AgentSchema.pick(["claude_code", "claude_ai", "other"])
export type ConnectWay = typeof ConnectWay.Type

/**
 * How to let an agent in, for someone who pressed something that needs one. The page keeps asking whether one has
 * come, and says so with `agent`. The same dialog then turns into what to do next.
 */
export interface ConnectAgentOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  readonly way: ConnectWay
  /** The tutor's address for agents: "https://tutor.example.com/mcp". */
  readonly address: string
  /** True for a moment after a copy. */
  readonly copied: boolean
  /** The agent that is connected, once one is. */
  readonly agent?: Agent | undefined
  /** What to do once one is connected. */
  readonly next: { readonly words: string; readonly action?: NoticeAction<M> | undefined }
  readonly onPick: (way: ConnectWay) => M
  readonly onCopy: M
  readonly onClose: M
}

const ways: Record<ConnectWay, { readonly label: string; readonly how: string }> = {
  claude_code: {
    label: agentNames.claude_code,
    how: "Run this in a terminal. Then type /mcp in Claude Code, and sign in."
  },
  claude_ai: {
    label: agentNames.claude_ai,
    how: "Add this address as a custom connector in Claude's settings, and sign in."
  },
  other: { label: "Another", how: "Add this address to your agent as an MCP server, and sign in." }
}

/** The text to copy: a command for Claude Code, and the bare address for the rest. */
export const connectText = ({ address, way }: Pick<ConnectAgentOptions<unknown>, "address" | "way">): string =>
  way === "claude_code" ? `claude mcp add --transport http tutor ${address}` : address

export const connectIntro =
  "You learn with an agent you already use. It teaches, and your levels and reviews stay here."

/**
 * Close comes first, where focus starts. The words under the title say how it
 * works while waiting, and what to do next once an agent has come, which is
 * also what screen readers hear the moment it does.
 */
export const connectAgent = <M>(
  o: ConnectAgentOptions<M>
): {
  readonly dialog: DialogOptions<M>
  readonly how: string
  readonly command: CommandOptions<M>
  readonly actions: ReadonlyArray<PressableOptions<M>>
  /** Said once an agent has come, and nothing before. */
  readonly arrived: string
} => {
  const title = o.agent === undefined ? "Connect an agent" : `${agentNames[o.agent]} is connected`
  return {
    dialog: {
      key: o.key,
      open: o.open,
      title,
      description: o.agent === undefined ? connectIntro : o.next.words,
      onClose: o.onClose,
      cancel: { label: "Close", onPress: o.onClose }
    },
    how: ways[o.way].how,
    command: {
      label: o.way === "claude_code" ? "Add the tutor to Claude Code" : "The tutor's address",
      command: connectText(o),
      copied: o.copied,
      onCopy: o.onCopy
    },
    actions: o.agent === undefined || o.next.action === undefined ? [] : [o.next.action],
    arrived: o.agent === undefined ? "" : `${title}. ${o.next.words}`
  }
}

export const waitingWords = "Waiting for an agent to connect"
export const wayChoices = ConnectWay.literals.map((value) => ({ value, label: ways[value].label }))
