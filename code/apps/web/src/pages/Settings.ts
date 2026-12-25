import type { Tab } from "@tutor/design-system/options"
import { Stack, Tabs } from "@tutor/design-system/web"
import { Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"
import { Command, Head, Router, Subscription, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, SettingsTab } from "../routes.ts"
import { tightWindow } from "../services/browser.ts"
import { AgentsSection } from "../services/settings/AgentsSection.ts"
import { AppearanceTab } from "../services/settings/AppearanceTab.ts"
import { BillingTab } from "../services/settings/BillingTab.ts"
import { DeleteSection } from "../services/settings/DeleteSection.ts"
import { ExportSection } from "../services/settings/ExportSection.ts"
import { KeySection } from "../services/settings/KeySection.ts"
import { NotificationsTab } from "../services/settings/NotificationsTab.ts"
import { ProfileTab } from "../services/settings/ProfileTab.ts"
import { TokensSection } from "../services/settings/TokensSection.ts"
import { Loading, Screen } from "./parts.ts"

/** What a learner changes often comes first, and what can't be undone last. */
const tabs: ReadonlyArray<Tab<SettingsTab>> = [
  { value: "profile", icon: "user", label: "Profile" },
  { value: "appearance", icon: "eye", label: "Appearance" },
  { value: "notifications", icon: "bell", label: "Notifications" },
  { value: "billing", icon: "card", label: "Plan & billing" },
  { value: "connections", icon: "link", label: "Connections" },
  { value: "data", icon: "download", label: "Your data" }
]

const titleOf = (tab: SettingsTab) => tabs.find(({ value }) => value === tab)?.label ?? "Settings"

const SettingsMessage = UiSchema.TaggedEnum({ PickedTab: { tab: SettingsTab }, Resized: { tight: Schema.Boolean } })

/**
 * SAFETY: the tabs read and write through the app's HttpClient, which main.ts provides at the root for every page. The
 * design system's Tabs takes a panel that needs nothing, so the requirement is dropped here and met by the root.
 */
const panel = <M>(content: View.Content<M, HttpClient.HttpClient>) => content as unknown as View.Content<M, never>

/** The learner's settings, a tab each. The tab is in the address, so a link can open any of them. */
export const Settings = Html.component({
  name: "Settings",
  props: Schema.Struct({ tab: SettingsTab, now: Schema.NullOr(Schema.DateTimeZoned) }),
  /** The tabs run along the top while the window is `tight`, and down the side when there's room. */
  model: Schema.Struct({ tight: Schema.Boolean }),
  message: SettingsMessage
}).make({
  init: () => ({ tight: tightWindow.now() }),
  subscriptions: () => [
    Subscription.make(
      "tight",
      Stream.map(tightWindow.changes, (tight) => SettingsMessage.Resized({ tight }))
    )
  ],
  update: {
    Resized: ($, { tight }) => $.evolve({ tight }),
    PickedTab: ($, { tab }) =>
      $.run(Router.replace(AppRoute, AppRoute.Settings({ search: { tab } })).pipe(Command.asNoop))
  },
  head: ({ props }) => [Head.title(`${titleOf(props.tab)} settings`)],
  view: (h, model) => {
    const { now, tab } = h.props
    if (now === null) return Screen(h, "Settings")(Loading(h, "Loading your settings."))
    const key = `settings:${tab}`
    const shown = (() => {
      switch (tab) {
        case "profile":
          return ProfileTab(h, { key, props: { now } })
        case "appearance":
          return AppearanceTab(h, { key })
        case "notifications":
          return NotificationsTab(h, { key, props: {} })
        case "billing":
          return BillingTab(h, { key, props: { now } })
        case "connections":
          return Stack(h, { gap: 4 })
            .key(key)
            .children(
              AgentsSection(h, { key: "agents", props: { now } }),
              TokensSection(h, { key: "tokens", props: { now } }),
              KeySection(h, { key: "key" })
            )
        case "data":
          return Stack(h, { gap: 4 })
            .key(key)
            .children(ExportSection(h, { key: "export" }), DeleteSection(h, { key: "delete", props: { now } }))
      }
    })()
    return Screen(
      h,
      "Settings"
    )(
      Tabs(
        h,
        {
          key: "tabs",
          label: "Settings",
          value: tab,
          tabs,
          vertical: !model.tight,
          onPick: (picked) => SettingsMessage.PickedTab({ tab: picked })
        },
        panel(shown)
      )
    )
  }
})
