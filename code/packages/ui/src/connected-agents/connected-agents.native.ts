import type { Native } from "@effect/ui-native"
import { Facts, Pressable, Stack, Text, Time } from "@tutor/design-system/native"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.native.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  agentName,
  type ConnectedAgentsOptions,
  grantAccess,
  noAgents,
  revokeButton,
  revokedWords,
  revokeGrant
} from "./connected-agents.logic.ts"

export const ConnectedAgents = <M>(h: Native.Tags<M>, o: ConnectedAgentsOptions<M>) => {
  if (o.grants.length === 0) return EmptyState(h, noAgents)
  return Stack(h, { gap: 4 }).children(
    DataList(
      h,
      { label: "Connected agents" },
      o.grants.map((grant) => {
        const revoke = revokeButton(grant, o.onRevoke)
        return {
          key: grant.key,
          title: agentName(grant),
          detail: grant.host,
          ends: [
            Facts(h, { layout: "rows" }, [
              {
                label: "Can",
                value: Stack(h, { gap: 0 }).children(
                  grantAccess(grant).map((words) => Text(h, { role: "small" }).key(words).children(words))
                )
              },
              {
                label: "Last used",
                value: grant.lastUsed === null ? "Never" : Time(h, { at: grant.lastUsed, now: o.now, role: "small" })
              }
            ]),
            revoke === undefined
              ? Text(h, { role: "small", tone: "muted" }).children(revokedWords)
              : Pressable(h, revoke)
          ]
        }
      })
    ),
    ConfirmDialog(h, revokeGrant(o))
  )
}
