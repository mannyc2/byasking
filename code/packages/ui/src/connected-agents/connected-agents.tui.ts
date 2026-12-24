import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Pressable, Stack, Text, Time } from "@tutor/design-system/tui"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import { DataList } from "../data-list/data-list.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
import {
  agentName,
  type ConnectedAgentsOptions,
  grantAccess,
  noAgents,
  revokeButton,
  revokedWords,
  revokeGrant
} from "./connected-agents.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

export const ConnectedAgents = <M>(h: OpenTui.Tags<M>, o: ConnectedAgentsOptions<M>) => {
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
                value: Stack(h).children(grantAccess(grant).map((words) => Text(h).key(words).children(words)))
              },
              {
                label: "Last used",
                value: grant.lastUsed === null ? "Never" : Time(h, { at: grant.lastUsed, now: o.now })
              }
            ]),
            revoke === undefined ? Text(h, { tone: "muted" }).children(revokedWords) : Pressable(h, revoke)
          ]
        }
      })
    ),
    ConfirmDialog(tuiKit(h), revokeGrant(o))
  )
}
