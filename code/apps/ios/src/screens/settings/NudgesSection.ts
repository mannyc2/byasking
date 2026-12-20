/**
 * A reminder on days when reviews are due, at a time the learner picks. The
 * switch and the time each save as they change; the time is the native
 * field, two wheels VoiceOver turns with a swipe up or down.
 */
import { Native } from "@effect/ui-native"
import { DEFAULT_NUDGE_TIME } from "@tutor/core/capabilities/settings"
import { Stack, Switch, Text } from "@tutor/design-system/native"
import { TimeField } from "@tutor/design-system/native/extra"
import { nudgeSwitch, type NudgesOptions, nudgeTime } from "@tutor/ui/account/logic"
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { SaveSettings, SettingsLive } from "../../services/settings.ts"
import { GetSettings } from "../../services/settingsApi.ts"
import { failedWords, Loaded } from "./common.ts"

const NudgesMessage = UiSchema.TaggedEnum({
  Toggled: { enabled: Schema.Boolean },
  Timed: { at: Schema.NullOr(Schema.String) },
  Saved: {},
  Failed: { message: Schema.String },
  PressedRetry: {}
})
type NudgesMessage = typeof NudgesMessage.Type

const ReadAgain = Command.make("ReadNudgesAgain", {}, () => Effect.as(GetSettings.invalidate(), Component.noop))

const NudgesState = Schema.TaggedUnion({ Idle: {}, Saving: {}, Saved: {}, Failed: { message: Schema.String } })

const statusWords = (state: typeof NudgesState.Type) =>
  state._tag === "Saving" ? "Saving" : state._tag === "Saved" ? "Saved" : state._tag === "Failed" ? state.message : ""

const save = (patch: { readonly nudgesEnabled?: boolean; readonly nudgeTime?: string }) =>
  SaveSettings.make(patch).pipe(
    Command.match({
      onSuccess: () => NudgesMessage.Saved(),
      onFailure: ({ status }) => NudgesMessage.Failed({ message: failedWords(status, "Your reminders") })
    })
  )

export const NudgesSection = Native.component({
  name: "NudgesSection",
  model: Schema.Struct({
    /** What the learner changed, until the server's answer is read again. `null` shows the server's. */
    enabled: Schema.NullOr(Schema.Boolean),
    at: Schema.NullOr(Schema.String),
    state: NudgesState
  }),
  message: NudgesMessage,
  queries: { settings: { query: GetSettings, args: () => ({}) } }
})
  .make({
    init: () => ({ enabled: null, at: null, state: NudgesState.cases.Idle.make({}) }),
    update: {
      Toggled: ($, { enabled }) =>
        $.evolve({ enabled, state: NudgesState.cases.Saving.make({}) }).run(save({ nudgesEnabled: enabled })),
      // A time cleared isn't one to save: the reminder keeps the last whole time.
      Timed: ($, { at }) =>
        at === null ? $.model : $.evolve({ at, state: NudgesState.cases.Saving.make({}) }).run(save({ nudgeTime: at })),
      Saved: ($) => $.evolve({ state: NudgesState.cases.Saved.make({}) }),
      // What didn't save goes back to what the server has.
      Failed: ($, { message }) =>
        $.evolve({ enabled: null, at: null, state: NudgesState.cases.Failed.make({ message }) }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) =>
      Loaded(
        h,
        h.queries.settings,
        { what: "your reminders", tab: "nudges", onRetry: NudgesMessage.PressedRetry(), missing: "Your reminders" },
        (saved) => {
          const options: NudgesOptions<NudgesMessage> = {
            key: "nudges",
            enabled: model.enabled ?? saved.nudgesEnabled ?? false,
            at: model.at ?? saved.nudgeTime ?? DEFAULT_NUDGE_TIME,
            channel: "email",
            onToggle: (enabled) => NudgesMessage.Toggled({ enabled }),
            onTime: (at) => NudgesMessage.Timed({ at: at === "" ? null : at }),
            // Reminders go by email only, so no channel is offered and this is never sent.
            onChannel: () => NudgesMessage.Saved()
          }
          return Stack(h, { gap: 5 }).children(
            Switch<NudgesMessage>(h, nudgeSwitch(options)),
            options.enabled &&
              Stack(h, { gap: 3 }).children(
                TimeField<NudgesMessage>(h, nudgeTime(options)),
                Text(h, { tone: "quiet" }).children("Reminders come by email, to the address you sign in with.")
              ),
            Text(h, { role: "small", tone: "quiet" })
              .prop("accessibilityLiveRegion", "polite")
              .children(statusWords(model.state))
          )
        }
      )
  })
  .pipe(Component.provide(SettingsLive))
