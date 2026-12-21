import { OpenTui } from "@effect/ui-opentui"
import { Stack, Tabs } from "@tutor/design-system/tui"
import { Schema } from "effect"
import { Command, Router, UiSchema } from "effect/ui"
import { SettingsTab, TuiRoute } from "../routes.ts"
import { Screen } from "./parts.ts"
import { AgentsTab } from "./settings/AgentsTab.ts"
import { AppearanceTab } from "./settings/AppearanceTab.ts"
import { DeleteTab } from "./settings/DeleteTab.ts"
import { ExportTab } from "./settings/ExportTab.ts"
import { KeyTab } from "./settings/KeyTab.ts"
import { NudgesTab } from "./settings/NudgesTab.ts"
import { PlanTab } from "./settings/PlanTab.ts"
import { ProfileTab } from "./settings/ProfileTab.ts"
import { TokensTab } from "./settings/TokensTab.ts"

const tabs: ReadonlyArray<{ readonly value: SettingsTab; readonly label: string }> = [
  { value: "profile", label: "Profile" },
  { value: "agents", label: "Connected agents" },
  { value: "tokens", label: "Tokens" },
  { value: "key", label: "Tutor key" },
  { value: "plan", label: "Plan and billing" },
  { value: "nudges", label: "Nudges" },
  { value: "appearance", label: "Appearance" },
  { value: "export", label: "Export your data" },
  { value: "delete", label: "Delete your account" }
]

const Message = UiSchema.TaggedEnum({ PickedTab: { tab: SettingsTab } })

/** Beside their tabs the settings need this much. A narrower terminal has the tabs in lines over them. */
const SIDE_BY_SIDE = 76

/** The learner's settings, a tab each. The tab is in the address, so going back to the screen keeps it. */
export const SettingsScreen = OpenTui.component({
  name: "SettingsScreen",
  props: Schema.Struct({ tab: SettingsTab, now: Schema.DateTimeZoned, columns: Schema.Int }),
  model: Schema.Struct({}),
  message: Message
}).make({
  init: () => ({}),
  update: {
    PickedTab: ($, { tab }) =>
      $.run(Router.replace(TuiRoute, TuiRoute.Settings({ search: { tab } })).pipe(Command.asNoop))
  },
  view: (h) => {
    const { columns, now, tab } = h.props
    const key = `settings:${tab}`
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
          tab === "profile" && ProfileTab(h, { key, props: { now } }),
          tab === "agents" && AgentsTab(h, { key, props: { now } }),
          tab === "tokens" && TokensTab(h, { key, props: { now } }),
          tab === "key" && KeyTab(h, { key }),
          tab === "plan" && PlanTab(h, { key, props: { now } }),
          tab === "nudges" && NudgesTab(h, { key }),
          tab === "appearance" && AppearanceTab(h, { key }),
          tab === "export" && ExportTab(h, { key, props: { now } }),
          tab === "delete" && DeleteTab(h, { key, props: { now } })
        )
      )
    )
  }
})
