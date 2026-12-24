import { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Facts, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { profileFacts, zoneName } from "@tutor/ui/account/logic"
import { Section } from "@tutor/ui/tui"
import { DateTime, Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { TuiRoute } from "../../routes.ts"
import { GetSignIn, SignOut } from "../../signIn.ts"
import { Problem } from "../parts.ts"
import { settingsProps } from "@tutor/client/settingsHost"
import { host, Loaded } from "./common.ts"
import { GetMe, GetSettings } from "@tutor/client/reads"
import { SaveSettings } from "@tutor/client/settings"

const Message = UiSchema.TaggedEnum({
  PickedZone: { zone: Schema.String },
  Saved: {},
  Failed: { error: Schema.String },
  PressedRetry: {},
  PressedSignOut: {},
  SignedOut: {}
})

const ReadAgain = Command.make("ReadProfileAgain", {}, () =>
  Effect.as(Effect.all([GetMe.invalidate(), GetSettings.invalidate()]), Component.noop)
)

/** Who's signed in, and the time zone their days follow. What the tutor calls them is on the website. */
export const ProfileTab = OpenTui.component({
  name: "ProfileTab",
  props: settingsProps,
  model: Schema.Struct({
    /** What was picked, until it's saved. `null` shows what the server has. */
    zone: Schema.NullOr(Schema.String),
    saved: Schema.Boolean,
    error: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    me: { query: GetMe, args: () => ({}) },
    settings: { query: GetSettings, args: () => ({}) },
    signIn: { query: GetSignIn, args: () => ({}) }
  }
}).make({
  init: () => ({ zone: null, saved: false, error: null }),
  update: {
    PickedZone: ($, { zone }) => {
      const { site } = $.props
      return $.evolve({ zone, saved: false, error: null }).run(
        SaveSettings.make({ timeZone: zone }).pipe(
          Command.match({
            onSuccess: () => Message.Saved(),
            onFailure: (error) =>
              Message.Failed({ error: host.failed(error, { what: "Your time zone", tab: "profile", site }) })
          })
        )
      )
    },
    Saved: ($) => $.evolve({ saved: true }),
    Failed: ($, { error }) => $.evolve({ zone: null, error }),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    PressedSignOut: ($) =>
      $.run(
        SignOut.make().pipe(
          Command.match({
            onSuccess: () => Message.SignedOut(),
            onFailure: ({ message }) => Message.Failed({ error: message })
          })
        )
      ),
    SignedOut: ($) => $.run(Router.push(TuiRoute, TuiRoute.Login()).pipe(Command.asNoop))
  },
  view: (h, model) => {
    const here = DateTime.zoneToString(h.props.now.zone)
    const signIn = AsyncResult.isSuccess(h.queries.signIn) ? h.queries.signIn.value : "none"
    return Stack(h, { gap: 8 }).children(
      Loaded(h, h.queries.me, { what: "your profile", onRetry: Message.PressedRetry() }, ({ email }) =>
        Stack(h, { gap: 6 }).children(
          Facts(h, { layout: "rows" }, profileFacts({ email: email ?? "None" })),
          Loaded(h, h.queries.settings, { what: "your time zone", onRetry: Message.PressedRetry() }, ({ timeZone }) => {
            const value = model.zone ?? timeZone
            return Stack(h, { gap: 3 }).children(
              ChoiceGroup(h, {
                key: "zone",
                label: "Time zone",
                value,
                choices: [...new Set([value, timeZone, here, "UTC"])].map((zone) => ({
                  value: zone,
                  label: zoneName(zone)
                })),
                onPick: (zone) => Message.PickedZone({ zone })
              }),
              model.saved && Text(h).attr("role", "status").children("✓ Saved")
            )
          })
        )
      ),
      signIn !== "none" &&
        Section(
          h,
          { title: "This terminal" },
          signIn === "environment"
            ? Text(h, { tone: "quiet" }).children("It's signed in with TUTOR_TOKEN. Unset that to sign out.")
            : Row(h).children(Pressable(h, { label: "Sign out", onPress: Message.PressedSignOut() }))
        ),
      Problem(h, model.error)
    )
  }
})
