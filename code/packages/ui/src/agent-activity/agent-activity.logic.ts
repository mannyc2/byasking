import type { Agent } from "@tutor/domain"
import { agentNames } from "../provenance/provenance.logic.ts"

/** Something going on now. The dot always has words beside it, since on its own it says nothing. */
export interface LiveDotOptions {
  /** "Live", "Connecting", or who is teaching. */
  readonly words: string
  /** Hollow and still, until there is something to follow. */
  readonly connecting?: boolean
}

/** An agent teaching somewhere else, and the way to follow along. */
export interface AgentActivityOptions {
  readonly agent: Agent
  /** The course it's teaching: "Plato's Meno". */
  readonly course: string
  /** The session's page. */
  readonly href: string
}

export const activityWords = ({ agent, course }: AgentActivityOptions): string =>
  `${agentNames[agent]} is teaching ${course} now`

/** The link's name says what it opens, since a page may list more than one. */
export const watchLabel = ({ course }: AgentActivityOptions): string => `Watch ${course}`
