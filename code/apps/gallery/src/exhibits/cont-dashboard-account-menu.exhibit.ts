import "@tutor/ui/dashboard.css"
import type { AccountMenuOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { AccountMenu } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const account = <M>(ctx: RenderContext<M>): AccountMenuOptions<M> => ({
  key: `account:${ctx.instance}`,
  name: "Ada Lovelace",
  email: ctx.state === "long" ? "augusta.ada.king.countess.of.lovelace@example.com" : "ada@example.com",
  open: ctx.state === "open",
  onToggle: (open) => ctx.onSync({ state: open ? "open" : "closed" }),
  onPick: () => ctx.onSync({ state: "closed" })
})

export const accountMenuExhibit = defineExhibit({
  id: "account-menu",
  title: "AccountMenu",
  group: "Components",
  kind: "component",
  summary: "Who is signed in, and a menu with Settings and Sign out.",
  code: ['AccountMenu(h, { key, name: "Ada Lovelace", email, open, onToggle, onPick })'],
  variants: [],
  states: [
    { id: "closed", label: "Closed", description: "The name and address, each on its own line." },
    {
      id: "open",
      label: "Open",
      description: "Settings, then Sign out. Signing out can be done again, so it doesn't ask."
    },
    { id: "long", label: "A long address", description: "It wraps rather than pushing the menu away." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => AccountMenu(h, account(ctx)),
  renderNative: (h, ctx) => IosUi.AccountMenu(h, account(ctx))
})
