/**
 * Settings, as iOS has them: a grouped list, and each section on a screen of
 * its own pushed over it, so Back, or the swipe from the edge, returns to the
 * list. A link can open any section: `byasking://settings?tab=tokens`.
 */
import { Native } from "@effect/ui-native"
import { DEFAULT_NUDGE_TIME } from "@tutor/core/capabilities/settings"
import { type DateTime, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { go } from "../navigation.ts"
import { IosRoute, SettingsTab } from "../routes.ts"
import { GetMe } from "../services/queries.ts"
import { LeaveSection, SettingsLive } from "../services/settings.ts"
import { GetSettings } from "../services/settingsApi.ts"
import { SignOut } from "../services/signIn.ts"
import { Loading, Screen } from "./parts.ts"
import { AgentsSection } from "./settings/AgentsSection.ts"
import { AppearanceSection } from "./settings/AppearanceSection.ts"
import { titleOf } from "./settings/common.ts"
import { DeleteSection } from "./settings/DeleteSection.ts"
import { ExportSection } from "./settings/ExportSection.ts"
import { KeySection } from "./settings/KeySection.ts"
import { SettingsList } from "./settings/List.ts"
import { NudgesSection } from "./settings/NudgesSection.ts"
import { PlanSection } from "./settings/PlanSection.ts"
import { ProfileSection } from "./settings/ProfileSection.ts"
import { TokensSection } from "./settings/TokensSection.ts"

const SettingsMessage = UiSchema.TaggedEnum({
  PressedSection: { tab: SettingsTab },
  PressedBack: {},
  PressedSignOut: {}
})
type SettingsMessage = typeof SettingsMessage.Type

/** One section's own screen. Each keeps its state while it's open, keyed by its tab. */
const section = <M>(s: Native.H<M>, tab: SettingsTab, now: DateTime.Zoned) => {
  const key = `settings:${tab}`
  switch (tab) {
    case "profile":
      return ProfileSection(s, { key, props: { now } })
    case "agents":
      return AgentsSection(s, { key, props: { now } })
    case "tokens":
      return TokensSection(s, { key, props: { now } })
    case "export":
      return ExportSection(s, { key, props: { now } })
    case "delete":
      return DeleteSection(s, { key, props: { now } })
    case "nudges":
      return NudgesSection(s, { key })
    case "appearance":
      return AppearanceSection(s, { key })
    case "key":
      return KeySection(s, { key })
    case "plan":
      return PlanSection(s, { key, props: { now } })
  }
}

export const SettingsScreen = Native.component({
  name: "SettingsScreen",
  props: Schema.Struct({ tab: Schema.optional(SettingsTab), now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: Schema.Struct({ signingOut: Schema.Boolean }),
  message: SettingsMessage,
  queries: {
    // The list says who's signed in and when reminders come; a section reads its own.
    me: { query: GetMe, args: ($) => ($.props.tab === undefined ? {} : undefined) },
    settings: { query: GetSettings, args: ($) => ($.props.tab === undefined ? {} : undefined) }
  }
})
  .make({
    init: () => ({ signingOut: false }),
    update: {
      PressedSection: ($, { tab }) => $.run(go(IosRoute.Settings({ search: { tab } }))),
      PressedBack: ($) => $.run(LeaveSection.make().pipe(Command.asNoop)),
      PressedSignOut: ($) =>
        $.model.signingOut ? $.model : $.evolve({ signingOut: true }).run(SignOut.make().pipe(Command.asNoop))
    },
    view: (h, model) => {
      const { now, tab } = h.props
      if (tab !== undefined) {
        return Screen<SettingsMessage>(h, {
          header: titleOf(tab),
          onBack: SettingsMessage.PressedBack(),
          backLabel: "Settings"
        })(now === null ? Loading(h, "Loading your settings.") : h.view.children(section(h, tab, now)))
      }
      const { me, settings } = h.queries
      const email = AsyncResult.isSuccess(me) ? me.value.email : null
      const saved = AsyncResult.isSuccess(settings) ? settings.value : undefined
      const nudges =
        saved === undefined || saved.nudgesEnabled === undefined
          ? undefined
          : saved.nudgesEnabled
            ? `At ${saved.nudgeTime ?? DEFAULT_NUDGE_TIME}`
            : "Off"
      return Screen<SettingsMessage>(h, { header: "Settings" })(
        SettingsList(h, {
          details: { ...(email === null ? {} : { profile: email }), ...(nudges === undefined ? {} : { nudges }) },
          signingOut: model.signingOut,
          onPick: (picked) => SettingsMessage.PressedSection({ tab: picked }),
          onSignOut: SettingsMessage.PressedSignOut()
        })
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer, SignOut.layer)))
