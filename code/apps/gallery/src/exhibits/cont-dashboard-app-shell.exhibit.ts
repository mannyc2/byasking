import "@tutor/ui/dashboard.css"
import * as Ios from "@tutor/design-system/native"
import { Heading, Stack, Text } from "@tutor/design-system/web"
import type { AccountMenuOptions, AppShellOptions, LiveStatusOptions, ShellLayout } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { AccountMenu, AppShell, LiveStatus } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { navItems } from "./cont-dashboard-samples.exhibit.ts"

/** A wide window has the nav down the side, and a phone has a tab bar. A session hides both. */
const layoutOf = <M>(ctx: RenderContext<M>): ShellLayout => {
  if (variantValue(ctx.variants, "frame", "nav") === "session") return "session"
  return ctx.surface === "web-desktop" ? "web" : "phone"
}

const shell = <M>(ctx: RenderContext<M>): AppShellOptions<M> => ({
  layout: layoutOf(ctx),
  state:
    ctx.state === "signed-out"
      ? { _tag: "SignedOut", signIn: { label: "Sign in", href: "#sign-in" } }
      : ctx.state === "offline"
        ? { _tag: "Offline" }
        : { _tag: "SignedIn" },
  nav: { label: "Main", items: navItems("today", 3, () => ctx.onSync({ state: ctx.state })) }
})

const account = <M>(ctx: RenderContext<M>): AccountMenuOptions<M> => ({
  key: `account:${ctx.instance}`,
  name: "Ada Lovelace",
  email: "ada@example.com",
  open: false,
  onToggle: () => ctx.onSync({ state: ctx.state }),
  onPick: () => ctx.onSync({ state: ctx.state })
})

const live = <M>(ctx: RenderContext<M>): LiveStatusOptions<M> =>
  ctx.state === "offline" ? { state: "offline", onRetry: ctx.onSync({ state: "signed-in" }) } : { state: "live" }

const TITLE = "Today"
const BODY = "3 reviews are due. The oldest is Meno's paradox, from Thursday."

export const appShellExhibit = defineExhibit({
  id: "app-shell",
  title: "AppShell",
  group: "Screens",
  kind: "screen",
  summary: "What frames every signed-in screen: the nav, the page, who's signed in, and whether it's live.",
  code: ["AppShell(h, { layout, state, nav }, { main, status: LiveStatus(h, live), account: AccountMenu(h, me) })"],
  variants: [
    {
      key: "frame",
      label: "Frame",
      defaultValue: "nav",
      options: [
        { value: "nav", label: "With the nav" },
        { value: "session", label: "In a session" }
      ]
    }
  ],
  states: [
    { id: "signed-in", label: "Signed in", description: "The nav down the side, or a tab bar at the foot of a phone." },
    { id: "offline", label: "Offline", description: "The page stays, with a notice, and Try again beside Offline." },
    { id: "signed-out", label: "Signed out", description: "No nav: there's nowhere to go but in." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) =>
    AppShell(h, shell(ctx), {
      main: Stack(h, { gap: 3 }).children(Heading(h, 1).children(TITLE), Text(h, { tone: "quiet" }).children(BODY)),
      status: LiveStatus(h, live(ctx)),
      account: AccountMenu(h, account(ctx))
    }),
  renderNative: (h, ctx) =>
    IosUi.AppShell(h, shell(ctx), {
      main: Ios.Stack(h, { gap: 3 }).children(
        Ios.Heading(h, 1).children(TITLE),
        Ios.Text(h, { tone: "quiet" }).children(BODY)
      ),
      status: IosUi.LiveStatus(h, live(ctx)),
      account: IosUi.AccountMenu(h, account(ctx))
    })
})
