import { Facts, Pressable, Span, Stack, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.web.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  agentName,
  type ConnectedAgentsOptions,
  grantAccess,
  noAgents,
  revokeButton,
  revokedWords,
  revokeGrant
} from "./connected-agents.logic.ts"

export const ConnectedAgents = <M>(h: Html.H<M>, o: ConnectedAgentsOptions<M>) => {
  if (o.grants.length === 0) return EmptyState(h, noAgents)
  return Stack(h, { gap: 4 })
    .class("c-settings")
    .children(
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
              Facts(h, { layout: "columns" }, [
                {
                  label: "Can",
                  value: Stack(h, { gap: 0 }).children(
                    grantAccess(grant).map((words) => Span(h, { role: "small" }).key(words).children(words))
                  )
                },
                {
                  label: "Last used",
                  value: grant.lastUsed === null ? "Never" : Time(h, { at: grant.lastUsed, now: o.now, role: "small" })
                }
              ]),
              revoke === undefined
                ? Span(h, { role: "small", tone: "muted" }).children(revokedWords)
                : Pressable(h, revoke)
            ]
          }
        })
      ),
      ConfirmDialog(h, revokeGrant(o))
    )
}
