import "@tutor/ui/dashboard.css"
import * as IosUi from "@tutor/ui/dashboard/native"
import { AccountMenu } from "@tutor/ui/dashboard/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

export const accountMenuExhibit = defineExhibit({
  id: "account-menu",
  title: "AccountMenu",
  group: "Components",
  summary: "Who is signed in, and a menu with Settings and Sign out.",
  code: ['AccountMenu(h, { key, name: "Ada Lovelace", email, open, onToggle, onPick })'],
  states: {
    closed: ["Closed", "The name and address, each on its own line."],
    open: ["Open", "Settings, then Sign out. Signing out can be done again, so it doesn't ask."],
    long: ["A long address", "It wraps rather than pushing the menu away."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  ...drawn(AccountMenu<Sync>, IosUi.AccountMenu, (ctx) => ({
    key: ctx.key("account"),
    name: "Ada Lovelace",
    email: ctx.state === "long" ? "augusta.ada.king.countess.of.lovelace@example.com" : "ada@example.com",
    open: ctx.state === "open",
    onToggle: (open) => ctx.to(open ? "open" : "closed"),
    onPick: () => ctx.to("closed")
  }))
})
