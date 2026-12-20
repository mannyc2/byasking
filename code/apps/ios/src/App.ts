/**
 * The root. It holds the stack of screens the router reports, keeps the
 * learner signed in or sends them to sign-in, draws the four tabs, presents
 * a session over everything as a modal (with no tab bar, decision 11), and
 * says when the API can't be reached.
 */
import { Native } from "@effect/ui-native"
import { Modal, Stack, StackSwipe, StackTransition } from "@effect/ui-native/kit"
import { color, kitHelper } from "@tutor/design-system/native/theme"
import { Array as Arr, DateTime, Effect, Layer, Schedule, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, RouterStack, Subscription, UiSchema } from "effect/ui"
import { goBack, SwitchTab } from "./navigation.ts"
import { IosRoute, isPublic, returnRoute, signInRoute, Tab, tabOf, tabRoot } from "./routes.ts"
import { AgeGateLive, Attest } from "./services/ageGate.ts"
import { AppearanceLive, RestoreLook } from "./services/appearance.ts"
import { Auth, AuthState, Network, networkChanges } from "./services/auth.ts"
import { PlayHaptic } from "./services/haptics.ts"
import { FlushOutbox, Outbox } from "./services/outbox.ts"
import { GetDueReviews, ReadsLive } from "./services/queries.ts"
import { OfflineBanner } from "./shell/Banner.ts"
import { drawScreen } from "./shell/screens.ts"
import { TabBar } from "./shell/TabBar.ts"

export const AppMessage = UiSchema.TaggedEnum({
  Navigated: { navigation: RouterStack.Navigation(IosRoute) },
  AuthChanged: { state: AuthState },
  NetworkChanged: { online: Schema.Boolean },
  OutboxChanged: { waiting: Schema.Int },
  Ticked: { now: Schema.DateTimeZoned },
  PressedTab: { tab: Tab },
  ClosedSession: {},
  /** Asks the API again: the banner's Try again, or the quiet check while offline. */
  Reconnect: {}
})
type AppMessage = typeof AppMessage.Type

const AppModel = Schema.Struct({
  stack: RouterStack.Stack(IosRoute),
  /** `null` for the moment before the Keychain answers. */
  auth: Schema.NullOr(AuthState),
  online: Schema.Boolean,
  /** Writes held for the network. */
  waiting: Schema.Int,
  /** The learner's time, in the phone's zone. `null` until the first tick, right after launch. */
  now: Schema.NullOr(Schema.DateTimeZoned),
  /** Sign-in is being opened: the screens popped on the way aren't gated again, so the screen to return to holds. */
  gating: Schema.Boolean
})
type AppModel = typeof AppModel.Type
type Entry = AppModel["stack"][number]

const topOf = (stack: AppModel["stack"]): IosRoute => Arr.lastNonEmpty(stack).route

/** Reads what's due again: any answer at all says the API is back. */
const AskAgain = Command.make("AskAgain", {}, () => Effect.as(GetDueReviews.invalidate(), Component.noop))

const whileOffline = Stream.fromEffect(Effect.sleep("15 seconds")).pipe(
  Stream.forever,
  Stream.map(() => AppMessage.Reconnect())
)

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => AppMessage.Ticked({ now }))
)

/** Opens `route` as the only screen: sign-in, or the screen sign-in was for. */
const resetTo = (route: IosRoute) => SwitchTab.make({ route }).pipe(Command.asNoop)

/** A signed-out learner can only open sign-in: anything else waits behind it, remembered. */
const gate = (auth: AuthState | null, route: IosRoute) =>
  auth?._tag === "SignedOut" && !isPublic(route) ? resetTo(signInRoute(IosRoute.printPath(route))) : undefined

/** A session is presented over the tabs, so the stack under it draws what was there, or Today. */
const underSession = (stack: AppModel["stack"]): ReadonlyArray<Entry> => {
  const below = stack.filter((entry) => entry.route._tag !== "Session")
  return below.length > 0 ? below : [{ id: -1, route: IosRoute.Today(), index: 0 }]
}

export const IosApp = Native.component({
  name: "IosApp",
  props: Schema.Struct({ stack: RouterStack.Stack(IosRoute) }),
  model: AppModel,
  message: AppMessage,
  queries: {
    due: { query: GetDueReviews, args: ($) => ($.model.auth?._tag === "SignedIn" ? {} : undefined) }
  }
})
  .make({
    init: ($) =>
      $.set({ stack: $.props.stack, auth: null, online: true, waiting: 0, now: null, gating: false }).run(
        RestoreLook.make().pipe(Command.asNoop)
      ),
    update: {
      Navigated: ($, { navigation }) => {
        const stack = RouterStack.follow(IosRoute, $.model.stack, navigation)
        const top = topOf(stack)
        if ($.model.gating) return $.evolve({ stack, gating: !isPublic(top) })
        const held = gate($.model.auth, top)
        return held === undefined ? $.evolve({ stack }) : $.evolve({ stack, gating: true }).run(held)
      },
      AuthChanged: ($, { state }) => {
        const next = $.evolve({ auth: state })
        const top = topOf($.model.stack)
        if (state._tag === "SignedOut") {
          const held = gate(state, top)
          return held === undefined || $.model.gating ? next : next.evolve({ gating: true }).run(held)
        }
        // Signed in just now, not found signed in at launch: the server hears the age the gate was answered with.
        const told = $.model.auth?._tag === "SignedOut" ? next.run(Attest.make().pipe(Command.asNoop)) : next
        // In again: back to where sign-in was asked for.
        return top._tag === "SignIn" ? told.run(resetTo(returnRoute(top.search.return_to))) : told
      },
      NetworkChanged: ($, { online }) => {
        const next = $.evolve({ online })
        return online && $.model.waiting > 0 ? next.run(FlushOutbox.make().pipe(Command.asNoop)) : next
      },
      OutboxChanged: ($, { waiting }) => $.evolve({ waiting }),
      Ticked: ($, { now }) => {
        // The next review came due: the badge is out of date.
        const { due } = $.queries
        const next = AsyncResult.isSuccess(due) ? due.value.nextDueAt : null
        const stale = next !== null && DateTime.isLessThanOrEqualTo(next, now)
        return stale ? $.evolve({ now }).run(AskAgain.make()) : $.evolve({ now })
      },
      PressedTab: ($, { tab }) => {
        const top = topOf($.model.stack)
        // The tab you're on, at its first screen: nothing to do.
        if (tabOf(top) === tab && $.model.stack.length === 1 && top._tag === tabRoot(tab)._tag) return $
        return $.run(resetTo(tabRoot(tab))).run(PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop))
      },
      ClosedSession: ($) => $.run(goBack()),
      Reconnect: ($) => $.run(AskAgain.make())
    },
    subscriptions: ({ model }) => [
      RouterStack.subscription(IosRoute, model.stack, (navigation) => AppMessage.Navigated({ navigation })),
      Subscription.make(
        "auth",
        Stream.unwrap(Effect.map(Auth, (auth) => auth.changes)).pipe(
          Stream.map((state) => AppMessage.AuthChanged({ state }))
        )
      ),
      Subscription.make(
        "network",
        Stream.unwrap(Effect.map(Network, networkChanges)).pipe(
          Stream.map((online) => AppMessage.NetworkChanged({ online }))
        )
      ),
      Subscription.make(
        "outbox",
        Stream.unwrap(Effect.map(Outbox, (outbox) => outbox.changes)).pipe(
          Stream.map((held) => AppMessage.OutboxChanged({ waiting: held.length }))
        )
      ),
      Subscription.make("now", eachMinute),
      !model.online && Subscription.make("reconnect", whileOffline)
    ],
    view: (h, model) => {
      const top = topOf(model.stack)
      const draw = drawScreen({ now: model.now, expired: model.auth?._tag === "SignedOut" && model.auth.expired })
      const due = h.queries.due
      const signedIn = model.auth?._tag === "SignedIn"
      const inSession = top._tag === "Session"
      if (model.auth === null) return h.view.style({ flex: 1, backgroundColor: color.ground })
      return h.view.style({ flex: 1, backgroundColor: color.ground }).children(
        !model.online && OfflineBanner(h, model.waiting, AppMessage.Reconnect()),
        h.view.style({ flex: 1 }).children(
          Stack(h, {
            entries: inSession ? underSession(model.stack) : model.stack,
            screen: draw,
            transition: StackTransition.slide({ swipeBack: StackSwipe.swipeBack() })
          })
        ),
        // Decision 11: a session has the whole screen, so the tab bar goes, for VoiceOver too.
        signedIn &&
          !isPublic(top) &&
          !inSession &&
          TabBar(h, {
            current: tabOf(top),
            due: AsyncResult.isSuccess(due) ? due.value.dueNow.length : 0,
            onPick: (tab) => AppMessage.PressedTab({ tab })
          }),
        inSession &&
          Modal(kitHelper(h), {
            onRequestClose: AppMessage.ClosedSession(),
            presentationStyle: "fullScreen",
            animationType: "slide"
          }).children(
            h.view
              .key("session")
              .style({ flex: 1, backgroundColor: color.ground })
              .children(
                !model.online && OfflineBanner(h, model.waiting, AppMessage.Reconnect()),
                h.view.style({ flex: 1 }).children(Stack(h, { entries: [Arr.lastNonEmpty(model.stack)], screen: draw }))
              )
          )
      )
    }
  })
  .pipe(
    Component.provide(
      Layer.mergeAll(SwitchTab.layer, PlayHaptic.layer, FlushOutbox.layer, AppearanceLive, ReadsLive, AgeGateLive)
    )
  )
