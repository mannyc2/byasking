import type { Agent } from "@tutor/domain"
import { agentNames } from "../provenance/provenance.logic.ts"

/** An agent teaching somewhere else, and the way to follow along. */
export interface AgentTeaching {
  readonly agent: Agent
  /** The course it's teaching: "Plato's Meno". */
  readonly course: string
  /** The session's page. */
  readonly href: string
}

export interface AgentActivityOptions {
  /** Every course being taught, at least one. */
  readonly teaching: ReadonlyArray<AgentTeaching>
}

/** What the list is, for screen readers. */
export const ACTIVITY_LABEL = "Being taught now"

/** All of it in one sentence, for a line with nothing beside it. */
export const activityWords = ({ agent, course }: AgentTeaching): string =>
  `${agentNames[agent]} is teaching ${course} now`

/** Under the course's own name. */
export const teacherWords = ({ agent }: AgentTeaching): string => `${agentNames[agent]} is teaching this now`

/** The link's name says what it opens, since a page may list more than one. */
export const watchLabel = ({ course }: AgentTeaching): string => `Watch ${course}`

/** One agent can teach two courses, and two agents can share a session's page. */
export const teachingKey = ({ agent, href }: AgentTeaching, index: number): string => `${index}:${agent}:${href}`
