import { Profile } from "@tutor/ui/account/web"
import { DateTime, Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Loading } from "../../pages/parts.ts"
import { Account } from "../Account.ts"
import { GetMe } from "../GetMe.ts"
import { GetSettings } from "../SettingsApi.ts"
import { failedWords, Loaded } from "./common.ts"
import { SaveSettings, SettingsLive } from "./commands.ts"

const ProfileMessage = UiSchema.TaggedEnum({
  TypedName: { name: Schema.String },
  PickedZone: { zone: Schema.String },
  PressedSave: {},
  Saved: {},
  FailedSave: { message: Schema.String },
  PressedRetry: {}
})

const ProfileState = Schema.TaggedUnion({ Idle: {}, Saving: {}, Saved: {}, Failed: { message: Schema.String } })

const ReadAgain = Command.make("ReadProfileAgain", {}, () =>
  Effect.as(Effect.all([GetMe.invalidate(), GetSettings.invalidate()]), Component.noop)
)

/** The learner's name and the time zone their days follow. The browser's zone is the guess until one is saved. */
export const ProfileTab = Html.component({
  name: "ProfileTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    /** What's typed or picked, until it's saved. `null` shows what the server has. */
    name: Schema.NullOr(Schema.String),
    zone: Schema.NullOr(Schema.String),
    state: ProfileState
  }),
  message: ProfileMessage,
  queries: {
    me: { query: GetMe, args: () => ({}) },
    settings: { query: GetSettings, args: () => ({}) }
  }
})
  .make({
    init: () => ({ name: null, zone: null, state: ProfileState.cases.Idle.make({}) }),
    update: {
      TypedName: ($, { name }) => $.evolve({ name, state: ProfileState.cases.Idle.make({}) }),
      PickedZone: ($, { zone }) => $.evolve({ zone, state: ProfileState.cases.Idle.make({}) }),
      PressedSave: ($) => {
        const { name, zone } = $.model
        if ($.model.state._tag === "Saving" || (name === null && zone === null)) return $.model
        const patch = { ...(name === null ? {} : { name: name.trim() }), ...(zone === null ? {} : { timeZone: zone }) }
        return $.evolve({ state: ProfileState.cases.Saving.make({}) }).run(
          SaveSettings.make(patch).pipe(
            Command.match({
              onSuccess: () => ProfileMessage.Saved(),
              onFailure: ({ status }) => ProfileMessage.FailedSave({ message: failedWords(status, "Your profile") })
            })
          )
        )
      },
      Saved: ($) => $.evolve({ name: null, zone: null, state: ProfileState.cases.Saved.make({}) }),
      FailedSave: ($, { message }) => $.evolve({ state: ProfileState.cases.Failed.make({ message }) }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { me, settings } = h.queries
      const here = DateTime.zoneToString(h.props.now.zone)
      // Settings the server doesn't keep yet read as none saved.
      const saved = AsyncResult.isSuccess(settings) ? settings.value : {}
      if (AsyncResult.isSuccess(me) && !AsyncResult.isSuccess(settings) && !AsyncResult.isFailure(settings)) {
        return Loading(h, "Loading your profile.")
      }
      return Loaded(
        h,
        me,
        { what: "your profile", tab: "profile", onRetry: ProfileMessage.PressedRetry(), missing: "Your profile" },
        ({ email }) =>
          Profile(h, {
            key: "profile",
            state: model.state,
            name: model.name ?? saved.name ?? "",
            email: email ?? "",
            timeZone: model.zone ?? saved.timeZone ?? here,
            zones: [here],
            onName: (name) => ProfileMessage.TypedName({ name }),
            onSave: ProfileMessage.PressedSave(),
            onTimeZone: (zone) => ProfileMessage.PickedZone({ zone })
          })
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer.pipe(Layer.provide(Account.layerHttp)))))
