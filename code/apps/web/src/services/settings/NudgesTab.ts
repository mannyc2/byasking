import { Stack, Text } from "@tutor/design-system/web"
import { Nudges } from "@tutor/ui/account/web"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { GetSettings, type ServerSettings } from "../SettingsApi.ts"
import { failedWords, isNotThereYet, Loaded, NotYet } from "./common.ts"
import { SaveSettings, SettingsLive } from "./commands.ts"

const Channel = Schema.Literals(["email", "push"])

const NudgesMessage = UiSchema.TaggedEnum({
  Toggled: { enabled: Schema.Boolean },
  PickedTime: { at: Schema.String },
  PickedChannel: { channel: Channel },
  Saved: {},
  Failed: { error: Schema.String },
  PressedRetry: {}
})

/** Off, at nine in the morning, by email, until the learner says otherwise. */
const DEFAULTS = { enabled: false, at: "09:00", channel: "email" as const }

const ReadAgain = Command.make("ReadNudgesAgain", {}, () => Effect.as(GetSettings.invalidate(), Component.noop))

/** `switch`, so the last change is the one the server ends up with. */
const saving = (patch: ServerSettings) =>
  SaveSettings.make(patch).pipe(
    Command.match({
      onSuccess: () => NudgesMessage.Saved(),
      onFailure: ({ status }) => NudgesMessage.Failed({ error: failedWords(status, "Nudges") })
    })
  )

/** A reminder when reviews are due. Each change saves at once. */
export const NudgesTab = Html.component({
  name: "NudgesTab",
  model: Schema.Struct({
    /** What the learner changed. It shows over what the server has until the server agrees. */
    draft: Schema.Struct({
      enabled: Schema.optional(Schema.Boolean),
      at: Schema.optional(Schema.String),
      channel: Schema.optional(Channel)
    }),
    error: Schema.NullOr(Schema.String)
  }),
  message: NudgesMessage,
  queries: { settings: { query: GetSettings, args: () => ({}) } }
})
  .make({
    init: () => ({ draft: {}, error: null }),
    update: {
      Toggled: ($, { enabled }) =>
        $.evolve({ draft: { ...$.model.draft, enabled } }).run(saving({ nudgesEnabled: enabled })),
      PickedTime: ($, { at }) => $.evolve({ draft: { ...$.model.draft, at } }).run(saving({ nudgeTime: at })),
      PickedChannel: ($, { channel }) =>
        $.evolve({ draft: { ...$.model.draft, channel } }).run(saving({ nudgeChannel: channel })),
      Saved: ($) => $.evolve({ error: null }),
      Failed: ($, { error }) => $.evolve({ draft: {}, error }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { settings } = h.queries
      if (AsyncResult.isFailure(settings) && isNotThereYet(settings.cause)) return NotYet(h, "Nudges")
      return Loaded(
        h,
        settings,
        { what: "your nudges", tab: "nudges", onRetry: NudgesMessage.PressedRetry(), missing: "Nudges" },
        (saved) =>
          Stack(h, { gap: 3 }).children(
            Nudges(h, {
              key: "nudges",
              enabled: model.draft.enabled ?? saved.nudgesEnabled ?? DEFAULTS.enabled,
              at: model.draft.at ?? saved.nudgeTime ?? DEFAULTS.at,
              channel: model.draft.channel ?? saved.nudgeChannel ?? DEFAULTS.channel,
              onToggle: (enabled) => NudgesMessage.Toggled({ enabled }),
              onTime: (at) => NudgesMessage.PickedTime({ at }),
              onChannel: (channel) => NudgesMessage.PickedChannel({ channel })
            }),
            model.error !== null && Text(h).attr("role", "alert").children(model.error)
          )
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
