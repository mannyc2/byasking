import { OpenTui } from "@effect/ui-opentui"
import { Facts, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { profileFacts, zoneWords } from "@tutor/ui/account/logic"
import { Section, StatedGuess } from "@tutor/ui/tui"
import { DateTime, Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { GetMe } from "../../queries.ts"
import { TuiRoute } from "../../routes.ts"
import { GetSettings, GetSite, SaveSettings } from "../../settings.ts"
import { GetSignIn, SignOut } from "../../signIn.ts"
import { Problem } from "../parts.ts"
import { failedWords, Loaded } from "./common.ts"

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

/** Who's signed in, and the time zone their days follow. The server keeps no name, so none is asked for. */
export const ProfileTab = OpenTui.component({
  name: "ProfileTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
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
    site: { query: GetSite, args: () => ({}) },
    signIn: { query: GetSignIn, args: () => ({}) }
  }
}).make({
  init: () => ({ zone: null, saved: false, error: null }),
  update: {
    PickedZone: ($, { zone }) => {
      const { site } = $.queries
      return $.evolve({ zone, saved: false, error: null }).run(
        SaveSettings.make({ timeZone: zone }).pipe(
          Command.match({
            onSuccess: () => Message.Saved(),
            onFailure: (error) =>
              Message.Failed({ error: failedWords(error, { what: "Your time zone", tab: "profile", site }) })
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
              StatedGuess(h, {
                key: "zone",
                lead: "Your days follow",
                value,
                readings: [...new Set([value, timeZone, here, "UTC"])].map((zone) => ({
                  value: zone,
                  words: zoneWords(zone)
                })),
                onChange: (zone) => Message.PickedZone({ zone })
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
