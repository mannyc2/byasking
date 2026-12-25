import * as Ios from "@tutor/design-system/native"
import { Heading } from "@tutor/design-system/web"
import type { AccountMenuOptions, AppShellOptions, LiveStatusOptions, ShellLayout } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { AccountMenu, AppShell, LiveStatus } from "@tutor/ui/dashboard/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { navItems } from "./dashboard-samples.ts"

/** A wide window has the nav down the side, and a phone has a tab bar. A session hides both. */
const layoutOf = (ctx: Ctx): ShellLayout => {
  if (ctx.variants["frame"] === "session") return "session"
  return ctx.surface === "web-desktop" ? "web" : "phone"
}

const shell = (ctx: Ctx): AppShellOptions<Sync> => ({
  layout: layoutOf(ctx),
  state:
    ctx.state === "signed-out"
      ? { _tag: "SignedOut", signIn: { label: "Sign in", href: "#sign-in" } }
      : ctx.state === "offline"
        ? { _tag: "Offline" }
        : ctx.state === "unknown"
          ? { _tag: "Unknown" }
          : { _tag: "SignedIn" },
  nav: { label: "Main", items: navItems("today", 3, () => ctx.to(ctx.state)) }
})

const account = (ctx: Ctx): AccountMenuOptions<Sync> => ({
  key: ctx.key("account"),
  name: "Ada Lovelace",
  email: "ada@example.com",
  open: false,
  onToggle: () => ctx.to(ctx.state),
  onPick: () => ctx.to(ctx.state)
})

const live = (ctx: Ctx): LiveStatusOptions<Sync> =>
  ctx.state === "offline" ? { state: "offline", onRetry: ctx.to("signed-in") } : { state: "live" }

export const appShellExhibit = defineExhibit({
  id: "app-shell",
  title: "AppShell",
  group: "Screens",
  summary: "What frames every signed-in screen: the nav, the page, who's signed in, and whether it's live.",
  code: ["AppShell(h, { layout, state, nav }, { main, status: LiveStatus(h, live), account: AccountMenu(h, me) })"],
  variants: [axis("frame", "Frame", { nav: "With the nav", session: "In a session" })],
  states: {
    "signed-in": ["Signed in", "The nav down the side, or a tab bar at the foot of a phone."],
    offline: ["Offline", "The page stays, with a notice, and Try again beside Offline."],
    "signed-out": ["Signed out", "No nav: there's nowhere to go but in."],
    unknown: ["Not known yet", "The signed-out frame without its link, until the server says who this is."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...composed(({ draw, Stack, Text }, ctx) =>
    draw(AppShell<Sync>, IosUi.AppShell, shell(ctx), {
      main: Stack({ gap: 3 }).children(
        draw(Heading<Sync>, Ios.Heading, 1).children("Today"),
        Text({ tone: "quiet" }).children("3 reviews are due. The oldest is Meno's paradox, from Thursday.")
      ),
      status: draw(LiveStatus<Sync>, IosUi.LiveStatus, live(ctx)),
      account: draw(AccountMenu<Sync>, IosUi.AccountMenu, account(ctx))
    })
  )
})
