import { OpenTui } from "@effect/ui-opentui"
import { Stack, Tabs } from "@tutor/design-system/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { SettingsTab, TuiRoute } from "../routes.ts"
import { GetManages, GetSite } from "../settings.ts"
import { OnTheWeb } from "./OnTheWeb.ts"
import { Screen } from "./parts.ts"
import { AgentsTab } from "./settings/AgentsTab.ts"
import { AppearanceTab } from "./settings/AppearanceTab.ts"
import { Loaded, webSettings } from "./settings/common.ts"
import { DeleteTab } from "./settings/DeleteTab.ts"
import { ExportTab } from "./settings/ExportTab.ts"
import { KeyTab } from "./settings/KeyTab.ts"
import { NotificationsTab } from "./settings/NotificationsTab.ts"
import { PlanTab } from "./settings/PlanTab.ts"
import { ProfileTab } from "./settings/ProfileTab.ts"
import { TokensTab } from "./settings/TokensTab.ts"

const tabs: ReadonlyArray<{ readonly value: SettingsTab; readonly label: string }> = [
  { value: "profile", label: "Profile" },
  { value: "agents", label: "Connected agents" },
  { value: "tokens", label: "Access tokens" },
  { value: "key", label: "Anthropic key" },
  { value: "plan", label: "Plan and billing" },
  { value: "notifications", label: "Notifications" },
  { value: "appearance", label: "Appearance" },
  { value: "export", label: "Export your data" },
  { value: "delete", label: "Delete your account" }
]

/** The tabs that change the account, and what the website says for each when this terminal's sign-in may not. */
const managed: Partial<Record<SettingsTab, string>> = {
  agents: "Agents are let in and disconnected on the website.",
  tokens: "Tokens are made and revoked on the website.",
  key: "Your Anthropic key is saved and removed on the website.",
  notifications: "Notifications are set on the website.",
  export: "Your data is exported on the website.",
  delete: "Your account is deleted on the website."
}

const Message = UiSchema.TaggedEnum({ PickedTab: { tab: SettingsTab }, PressedRetry: {} })

const ReadAgain = Command.make("ReadManagesAgain", {}, () => Effect.as(GetManages.invalidate(), Component.noop))

/** Beside their tabs the settings need this much. A narrower terminal has the tabs in lines over them. */
const SIDE_BY_SIDE = 76

/** The learner's settings, a tab each. The tab is in the address, so going back to the screen keeps it. */
export const SettingsScreen = OpenTui.component({
  name: "SettingsScreen",
  props: Schema.Struct({ tab: SettingsTab, now: Schema.DateTimeZoned, columns: Schema.Int }),
  model: Schema.Struct({}),
  message: Message,
  queries: { manages: { query: GetManages, args: () => ({}) }, site: { query: GetSite, args: () => ({}) } }
}).make({
  init: () => ({}),
  update: {
    PickedTab: ($, { tab }) =>
      $.run(Router.replace(TuiRoute, TuiRoute.Settings({ search: { tab } })).pipe(Command.asNoop)),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h) => {
    const { columns, now, tab } = h.props
    const key = `settings:${tab}`
    const site = Option.getOrUndefined(AsyncResult.value(h.queries.site))
    const props = site === undefined ? { now } : { now, site }
    const onTheWeb = managed[tab]
    return Screen(
      h,
      "Settings",
      Tabs(
        h,
        {
          key: "tabs",
          label: "Settings",
          value: tab,
          tabs,
          vertical: columns >= SIDE_BY_SIDE,
          onPick: (picked) => Message.PickedTab({ tab: picked })
        },
        Stack(h).children(
          tab === "profile" && ProfileTab(h, { key, props }),
          tab === "plan" && PlanTab(h, { key, props: { now } }),
          tab === "appearance" && AppearanceTab(h, { key }),
          onTheWeb !== undefined &&
            Loaded(h, h.queries.manages, { what: "your settings", onRetry: Message.PressedRetry() }, ({ scopes }) =>
              Stack(h).children(
                ...(scopes.includes("tutor:manage")
                  ? [
                      tab === "agents" && AgentsTab(h, { key, props }),
                      tab === "tokens" && TokensTab(h, { key, props }),
                      tab === "key" && KeyTab(h, { key, props }),
                      tab === "notifications" && NotificationsTab(h, { key, props }),
                      tab === "export" && ExportTab(h, { key }),
                      tab === "delete" && DeleteTab(h, { key, props })
                    ]
                  : [OnTheWeb(h, { key: `web:${tab}`, props: { says: onTheWeb, path: webSettings(tab) } })])
              )
            )
        )
      )
    )
  }
})
