import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import type { ScreenLinkKit } from "../kit/kit.ts"
import {
  agentName,
  agentsTitle,
  type ConnectedAgentsOptions,
  grantCan,
  grantMeta,
  noAgents,
  revokeButton,
  revokedWords,
  revokeGrant,
  usedMeta
} from "./connected-agents.logic.ts"

const Grants = <M>(Ui: ScreenLinkKit<M>, o: ConnectedAgentsOptions<M>) => {
  const web = Ui.surface === "web"
  return Ui.DataList(
    { label: agentsTitle },
    o.grants.map((grant) => {
      const revoke = revokeButton(grant, o.onRevoke)
      const end = revoke === undefined ? Ui.Badge({ label: revokedWords }) : Ui.Pressable(revoke)
      const can = web ? grant.scopes.length > 0 && [grantCan(grant)] : grantMeta(grant)
      return {
        key: grant.key,
        lead: Ui.Avatar({ name: agentName(grant) }),
        title: agentName(grant),
        ...(grant.host !== "" && { detail: grant.host }),
        meta: Ui.Meta([...(can || []), usedMeta(grant.lastUsed, o.now)]),
        ...(web ? { act: end } : { ends: [end] })
      }
    })
  )
}

export const ConnectedAgents = <M>(Ui: ScreenLinkKit<M>, o: ConnectedAgentsOptions<M>) => {
  const none = o.grants.length === 0
  const dialog = ConfirmDialog(Ui, revokeGrant(o))
  if (Ui.surface === "web") {
    return Ui.Block({ web: "c-settings" }).children(
      none
        ? Ui.Panel({ title: agentsTitle, detail: "None yet." })
        : Ui.Panel({ title: agentsTitle, flush: true }, Grants(Ui, o)),
      dialog
    )
  }
  return none ? Ui.EmptyState(noAgents) : Ui.Stack({ gap: 4 }).children(Grants(Ui, o), dialog)
}
