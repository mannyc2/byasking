/** Settings about the learner: profile and reminders. All but the views. */
import type { LearnerPreferences, UpdateSettings } from "@tutor/core/capabilities/settings"
import { Name } from "@tutor/domain"
import { normalizeClock, type NudgesOptions } from "@tutor/ui/account/logic"
import { DateTime, Effect, Option, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { GetMe, GetSettings } from "./reads.ts"
import { SaveSettings } from "./settings.ts"
import { type SettingsHost, settingsProps, siteProps } from "./settingsHost.ts"

/** What the settings read of who is signed in. */
export interface SignedInAs {
  readonly email: string | null
}

/** How far a change that saves itself has got. */
const Saving = Schema.TaggedUnion({ Idle: {}, Saving: {}, Saved: {}, Failed: { message: Schema.String } })

const ReadSettings = Command.make("ReadProfileAgain", {}, () =>
  Effect.as(Effect.all([GetMe.invalidate(), GetSettings.invalidate()]), Component.noop)
)

export const NudgesMessage = UiSchema.TaggedEnum({
  Toggled: { enabled: Schema.Boolean },
  TypedTime: { at: Schema.String },
  Saved: {},
  Failed: { message: Schema.String },
  PressedRetry: {}
})
const NudgesModel = Schema.Struct({
  /** What the learner changed. It shows over what the server has until the server agrees. */
  enabled: Schema.NullOr(Schema.Boolean),
  at: Schema.NullOr(Schema.String),
  state: Saving
})

/** An email when reviews are due. Each change saves at once, and a time as soon as it reads as one. */
export const nudgesLogic = (host: SettingsHost) => {
  /** `SaveSettings` switches, so the last change is the one the server ends up with. */
  const save = (patch: UpdateSettings, site: string | undefined) =>
    SaveSettings.make(patch).pipe(
      Command.match({
        onSuccess: () => NudgesMessage.Saved(),
        onFailure: (error) =>
          NudgesMessage.Failed({
            message: host.failed(error, { tab: "notifications", what: "Your notifications", site })
          })
      })
    )
  const saving = Saving.cases.Saving.make({})
  return Component.define({
    name: "NotificationsSection",
    props: siteProps,
    model: NudgesModel,
    message: NudgesMessage,
    queries: { settings: { query: GetSettings, args: () => ({}) } }
  }).logic({
    init: () => ({ enabled: null, at: null, state: Saving.cases.Idle.make({}) }),
    update: {
      Toggled: ($, { enabled }) =>
        $.evolve({ enabled, state: saving }).run(save({ nudgesEnabled: enabled }, $.props.site)),
      // An emptied field shows empty, and the reminder stays at the time it had.
      TypedTime: ($, { at }) => {
        const time = normalizeClock(at)
        return time === undefined
          ? $.evolve({ at })
          : $.evolve({ at, state: saving }).run(save({ nudgeTime: time }, $.props.site))
      },
      Saved: ($) => $.evolve({ state: Saving.cases.Saved.make({}) }),
      // What didn't save goes back to what the server has.
      Failed: ($, { message }) => $.evolve({ enabled: null, at: null, state: Saving.cases.Failed.make({ message }) }),
      PressedRetry: ($) => $.run(ReadSettings.make())
    }
  })
}

export const nudgesParts = (
  model: typeof NudgesModel.Type,
  saved: LearnerPreferences
): NudgesOptions<typeof NudgesMessage.Type> => ({
  key: "nudges",
  enabled: model.enabled ?? saved.nudgesEnabled,
  at: model.at ?? saved.nudgeTime,
  onToggle: (enabled: boolean) => NudgesMessage.Toggled({ enabled }),
  onTime: (at: string) => NudgesMessage.TypedTime({ at })
})

/** Why the last change didn't save, if it didn't. */
export const problemOf = (state: typeof Saving.Type) => (state._tag === "Failed" ? state.message : null)

export const ProfileMessage = UiSchema.TaggedEnum({
  TypedName: { name: Schema.String },
  PickedZone: { zone: Schema.String },
  PressedSave: {},
  Saved: {},
  FailedSave: { message: Schema.String },
  PressedRetry: {}
})
const ProfileModel = Schema.Struct({
  /** What's typed or picked, until it's saved. `null` shows what the server has. */
  name: Schema.NullOr(Schema.String),
  zone: Schema.NullOr(Schema.String),
  state: Saving
})

/** The server stores no name with a link or markup in it. An empty one takes the name away. */
const nameFrom = (typed: string) =>
  typed.trim() === "" ? Option.some({ name: null }) : Option.map(Schema.decodeOption(Name)(typed), (name) => ({ name }))

/** What the tutor calls the learner, and the time zone their days follow, saved together. */
export const profileLogic = (host: SettingsHost) =>
  Component.define({
    name: "ProfileSection",
    props: settingsProps,
    model: ProfileModel,
    message: ProfileMessage,
    queries: { me: { query: GetMe, args: () => ({}) }, settings: { query: GetSettings, args: () => ({}) } }
  }).logic({
    init: () => ({ name: null, zone: null, state: Saving.cases.Idle.make({}) }),
    update: {
      TypedName: ($, { name }) => $.evolve({ name, state: Saving.cases.Idle.make({}) }),
      PickedZone: ($, { zone }) => $.evolve({ zone, state: Saving.cases.Idle.make({}) }),
      PressedSave: ($) => {
        const { name, state, zone } = $.model
        const { site } = $.props
        if (state._tag === "Saving" || (name === null && zone === null)) return $.model
        const called = name === null ? Option.some({}) : nameFrom(name)
        if (Option.isNone(called)) {
          const message = "A name can't have a link or markup in it, or be longer than 120 characters."
          return $.evolve({ state: Saving.cases.Failed.make({ message }) })
        }
        const patch = { ...called.value, ...(zone === null ? {} : { timeZone: zone }) }
        return $.evolve({ state: Saving.cases.Saving.make({}) }).run(
          SaveSettings.make(patch).pipe(
            Command.match({
              onSuccess: () => ProfileMessage.Saved(),
              onFailure: (error) =>
                ProfileMessage.FailedSave({
                  message: host.failed(error, { tab: "profile", what: "Your profile", site })
                })
            })
          )
        )
      },
      Saved: ($) => $.evolve({ name: null, zone: null, state: Saving.cases.Saved.make({}) }),
      FailedSave: ($, { message }) => $.evolve({ state: Saving.cases.Failed.make({ message }) }),
      PressedRetry: ($) => $.run(ReadSettings.make())
    }
  })

export const profileParts = (
  model: typeof ProfileModel.Type,
  now: DateTime.Zoned,
  { email }: SignedInAs,
  saved: LearnerPreferences
) => ({
  key: "profile",
  state: model.state,
  name: model.name ?? saved.name ?? "",
  email: email ?? "",
  timeZone: model.zone ?? saved.timeZone,
  deviceZone: DateTime.zoneToString(now.zone),
  onName: (name: string) => ProfileMessage.TypedName({ name }),
  onSave: ProfileMessage.PressedSave(),
  onTimeZone: (zone: string) => ProfileMessage.PickedZone({ zone })
})
