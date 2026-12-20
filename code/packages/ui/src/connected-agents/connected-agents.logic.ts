/** Settings: the agents let in, what each can do, when each was last used, and a way to shut one out. */
import type { PressableOptions } from "@tutor/design-system/options"
import type { Agent } from "@tutor/domain"
import type { DateTime } from "effect"
import { type AccessScope, accessWords } from "../consent-screen/consent-screen.logic.ts"
import type { ConfirmDialogOptions } from "../confirm-dialog/confirm-dialog.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { agentNames } from "../provenance/provenance.logic.ts"

/** Where one grant, or one token, stands. Revoking can't be undone. */
export type AccessState = "Active" | "Revoking" | "Revoked"

export interface AgentGrant {
  readonly key: string
  readonly agent: Agent
  /** The host the app was checked against when it was let in. */
  readonly host: string
  readonly scopes: ReadonlyArray<AccessScope>
  /** `null` before its first use. */
  readonly lastUsed: DateTime.DateTime | null
  readonly state: AccessState
}

export interface ConnectedAgentsOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly grants: ReadonlyArray<AgentGrant>
  /** The grant whose Revoke was pressed, while the learner confirms. */
  readonly confirming: string | null
  /** Why the last revoke didn't happen. */
  readonly error?: string | undefined
  readonly onRevoke: (key: string) => M
  readonly onConfirm: M
  readonly onCancel: M
}

export const agentName = ({ agent }: Pick<AgentGrant, "agent">): string => agentNames[agent]

/** Before anything is connected. */
export const noAgents: EmptyStateOptions<never> = {
  title: "No agents connected",
  body: "An agent you connect shows here, with what it can do and when it last did something."
}

/** A row's button, or nothing once it's gone. */
export const revokeButton = <M>(
  { key, state }: { readonly key: string; readonly state: AccessState },
  onRevoke: (key: string) => M
): PressableOptions<M> | undefined => {
  switch (state) {
    case "Active":
      return { label: "Revoke", size: "small", onPress: onRevoke(key) }
    case "Revoking":
      return { label: "Revoking", size: "small", disabled: true, onPress: onRevoke(key) }
    case "Revoked":
      return undefined
  }
}

export const revokedWords = "Revoked"

export const grantAccess = ({ scopes }: Pick<AgentGrant, "scopes">): ReadonlyArray<string> => accessWords(scopes)

/** The dialog for the grant being revoked. It stays open, working, until the page says the grant is gone. */
export const revokeGrant = <M>(o: ConnectedAgentsOptions<M>): ConfirmDialogOptions<M> => {
  const grant = o.grants.find(({ key }) => key === o.confirming)
  const name = grant === undefined ? "this agent" : agentName(grant)
  return {
    key: `${o.key}:revoke`,
    open: grant !== undefined && grant.state !== "Revoked",
    title: `Revoke access for ${name}?`,
    losses:
      grant === undefined
        ? []
        : grantAccess(grant).map((words) => `It can't ${words.charAt(0).toLowerCase()}${words.slice(1)}`),
    recovery: "It stops at once. You can't undo this, but you can connect it again.",
    confirm: "Revoke access",
    working: grant?.state === "Revoking" ? "Revoking" : undefined,
    error: o.error,
    onConfirm: o.onConfirm,
    onClose: o.onCancel
  }
}
