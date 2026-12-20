/**
 * Who the learner is signed in as, and the zone their days follow. The
 * phone's zone is the guess until one is saved; changing it saves at once.
 */
import { Native } from "@effect/ui-native"
import { Facts, Pressable, Stack, Text } from "@tutor/design-system/native"
import { profileFacts, zoneWords } from "@tutor/ui/account/logic"
import { Section, StatedGuess } from "@tutor/ui/native"
import { DateTime, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetMe } from "../../services/queries.ts"
import { ReadAgain, SaveSettings, SettingsLive } from "../../services/settings.ts"
import { GetSettings } from "../../services/settingsApi.ts"
import { SignOut } from "../../services/signIn.ts"
import { failedWords, Loaded } from "./common.ts"

const ProfileMessage = UiSchema.TaggedEnum({
  PickedZone: { zone: Schema.String },
  Saved: {},
  FailedSave: { message: Schema.String },
  PressedRetry: {},
  PressedSignOut: {}
})
type ProfileMessage = typeof ProfileMessage.Type

const ProfileState = Schema.TaggedUnion({
  Idle: {},
  Saving: {},
  Saved: {},
  Failed: { message: Schema.String },
  SigningOut: {}
})

const statusWords = (state: typeof ProfileState.Type): string => {
  switch (state._tag) {
    case "Saving":
      return "Saving"
    case "Saved":
      return "Saved"
    case "Failed":
      return state.message
    case "SigningOut":
      return "Signing out"
    case "Idle":
      return ""
  }
}

export const ProfileSection = Native.component({
  name: "ProfileSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    /** The zone picked, until the server says it's saved. */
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
    init: () => ({ zone: null, state: ProfileState.cases.Idle.make({}) }),
    update: {
      PickedZone: ($, { zone }) =>
        $.evolve({ zone, state: ProfileState.cases.Saving.make({}) }).run(
          SaveSettings.make({ timeZone: zone }).pipe(
            Command.match({
              onSuccess: () => ProfileMessage.Saved(),
              onFailure: ({ status }) => ProfileMessage.FailedSave({ message: failedWords(status, "Your time zone") })
            })
          )
        ),
      Saved: ($) => $.evolve({ state: ProfileState.cases.Saved.make({}) }),
      // The zone goes back to the one saved, with why.
      FailedSave: ($, { message }) => $.evolve({ zone: null, state: ProfileState.cases.Failed.make({ message }) }),
      PressedRetry: ($) => $.run(ReadAgain.make()),
      PressedSignOut: ($) =>
        $.model.state._tag === "SigningOut"
          ? $.model
          : $.evolve({ state: ProfileState.cases.SigningOut.make({}) }).run(SignOut.make().pipe(Command.asNoop))
    },
    view: (h, model) => {
      const { me, settings } = h.queries
      const here = DateTime.zoneToString(h.props.now.zone)
      // A server that keeps no zone yet reads as none saved, so the phone's is the guess.
      const saved = AsyncResult.isSuccess(settings) ? settings.value.timeZone : undefined
      const zone = model.zone ?? saved ?? here
      const signingOut = model.state._tag === "SigningOut"
      return Loaded(
        h,
        me,
        { what: "your profile", tab: "profile", onRetry: ProfileMessage.PressedRetry(), missing: "Your profile" },
        ({ email }) =>
          Stack(h, { gap: 8 }).children(
            Section(h, { title: "Signed in" }, Facts(h, { layout: "rows" }, profileFacts({ email: email ?? "" }))),
            Section(
              h,
              { title: "Your days" },
              Stack(h, { gap: 3 }).children(
                StatedGuess(h, {
                  key: "profile:zone",
                  lead: "Your days follow",
                  value: zone,
                  readings: [...new Set([zone, here])].map((value) => ({ value, words: zoneWords(value) })),
                  ...(model.state._tag === "Failed" ? { error: model.state.message } : {}),
                  onChange: (picked) => ProfileMessage.PickedZone({ zone: picked })
                }),
                Text(h, { tone: "quiet" }).children("Reviews come due, and days count, by this zone's midnight.")
              )
            ),
            Pressable<ProfileMessage>(h, {
              label: signingOut ? "Signing out" : "Sign out",
              disabled: signingOut,
              onPress: ProfileMessage.PressedSignOut()
            }),
            Text(h, { role: "small", tone: "quiet" })
              .prop("accessibilityLiveRegion", "polite")
              .children(statusWords(model.state))
          )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer, SignOut.layer)))
