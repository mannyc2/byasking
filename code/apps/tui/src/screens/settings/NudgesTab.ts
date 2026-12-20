import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import type { UpdateSettings } from "@tutor/core/capabilities/settings"
import { clockProblem, normalizeClock } from "@tutor/ui/account/logic"
import { Nudges } from "@tutor/ui/account/tui"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetSettings, GetSite, SaveSettings } from "../../settings.ts"
import { Problem } from "../parts.ts"
import { failedWords, Loaded } from "./common.ts"

const Message = UiSchema.TaggedEnum({
  Toggled: { enabled: Schema.Boolean },
  TypedTime: { at: Schema.String },
  Saved: {},
  Failed: { error: Schema.String },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadNudgesAgain", {}, () => Effect.as(GetSettings.invalidate(), Component.noop))

const saving = (patch: UpdateSettings, site: AsyncResult.AsyncResult<string, unknown>) =>
  SaveSettings.make(patch).pipe(
    Command.match({
      onSuccess: () => Message.Saved(),
      onFailure: (error) => Message.Failed({ error: failedWords(error, { what: "Reminders", tab: "nudges", site }) })
    })
  )

/** An email when reviews are due. Each change saves at once, and a time as soon as it reads as one. */
export const NudgesTab = OpenTui.component({
  name: "NudgesTab",
  model: Schema.Struct({
    /** What the learner changed. It shows over what the server has until the server agrees. */
    enabled: Schema.NullOr(Schema.Boolean),
    at: Schema.NullOr(Schema.String),
    error: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    settings: { query: GetSettings, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({ enabled: null, at: null, error: null }),
  update: {
    Toggled: ($, { enabled }) => $.evolve({ enabled }).run(saving({ nudgesEnabled: enabled }, $.queries.site)),
    TypedTime: ($, { at }) => {
      const time = normalizeClock(at)
      const typed = $.evolve({ at })
      return time === undefined || clockProblem(at) !== undefined
        ? typed
        : typed.run(saving({ nudgeTime: time }, $.queries.site))
    },
    Saved: ($) => $.evolve({ error: null }),
    Failed: ($, { error }) => $.evolve({ enabled: null, at: null, error }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.settings, { what: "your reminders", onRetry: Message.PressedRetry() }, (saved) =>
      Stack(h, { gap: 4 }).children(
        Nudges(h, {
          key: "nudges",
          emailOnly: true,
          enabled: model.enabled ?? saved.nudgesEnabled,
          at: model.at ?? saved.nudgeTime,
          channel: "email",
          onToggle: (enabled) => Message.Toggled({ enabled }),
          onTime: (at) => Message.TypedTime({ at }),
          onChannel: () => Message.Saved()
        }),
        Problem(h, model.error)
      )
    )
})
