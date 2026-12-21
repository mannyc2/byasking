import { Tabs } from "@tutor/design-system/web"
import { Schema } from "effect"
import type { HttpClient } from "effect/http"
import { Command, Head, Router, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, SettingsTab } from "../routes.ts"
import { AgentsTab } from "../services/settings/AgentsTab.ts"
import { AppearanceTab } from "../services/settings/AppearanceTab.ts"
import { BillingTab } from "../services/settings/BillingTab.ts"
import { DeleteTab } from "../services/settings/DeleteTab.ts"
import { ExportTab } from "../services/settings/ExportTab.ts"
import { KeyTab } from "../services/settings/KeyTab.ts"
import { NudgesTab } from "../services/settings/NudgesTab.ts"
import { ProfileTab } from "../services/settings/ProfileTab.ts"
import { TokensTab } from "../services/settings/TokensTab.ts"
import { Loading, Screen } from "./parts.ts"

const tabs: ReadonlyArray<{ readonly value: SettingsTab; readonly label: string }> = [
  { value: "profile", label: "Profile" },
  { value: "agents", label: "Connected agents" },
  { value: "tokens", label: "Tokens" },
  { value: "export", label: "Export your data" },
  { value: "delete", label: "Delete your account" },
  { value: "nudges", label: "Nudges" },
  { value: "appearance", label: "Appearance" },
  { value: "key", label: "Tutor key" },
  { value: "billing", label: "Plan & billing" }
]

const titleOf = (tab: SettingsTab) => tabs.find(({ value }) => value === tab)?.label ?? "Settings"

const SettingsMessage = UiSchema.TaggedEnum({ PickedTab: { tab: SettingsTab } })

/**
 * SAFETY: the tabs read and write through the app's HttpClient, which main.ts provides at the root for every page. The
 * design system's Tabs takes a panel that needs nothing, so the requirement is dropped here and met by the root.
 */
const panel = <M>(content: View.Content<M, HttpClient.HttpClient>) => content as unknown as View.Content<M, never>

/** The learner's settings, a tab each. The tab is in the address, so a link can open any of them. */
export const Settings = Html.component({
  name: "Settings",
  props: Schema.Struct({
    tab: SettingsTab,
    now: Schema.NullOr(Schema.DateTimeZoned),
    narrow: Schema.Boolean
  }),
  model: Schema.Struct({}),
  message: SettingsMessage
}).make({
  init: () => ({}),
  update: {
    PickedTab: ($, { tab }) =>
      $.run(Router.replace(AppRoute, AppRoute.Settings({ search: { tab } })).pipe(Command.asNoop))
  },
  head: ({ props }) => [Head.title(`${titleOf(props.tab)} settings`)],
  view: (h) => {
    const { narrow, now, tab } = h.props
    if (now === null) return Screen(h, "Settings")(Loading(h, "Loading your settings."))
    const key = `settings:${tab}`
    const shown = (() => {
      switch (tab) {
        case "profile":
          return ProfileTab(h, { key, props: { now } })
        case "agents":
          return AgentsTab(h, { key, props: { now } })
        case "tokens":
          return TokensTab(h, { key, props: { now } })
        case "export":
          return ExportTab(h, { key, props: { now } })
        case "delete":
          return DeleteTab(h, { key, props: { now } })
        case "nudges":
          return NudgesTab(h, { key })
        case "appearance":
          return AppearanceTab(h, { key })
        case "key":
          return KeyTab(h, { key })
        case "billing":
          return BillingTab(h, { key, props: { now } })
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
          vertical: !narrow,
          onPick: (picked) => SettingsMessage.PickedTab({ tab: picked })
        },
        panel(shown)
      )
    )
  }
})
