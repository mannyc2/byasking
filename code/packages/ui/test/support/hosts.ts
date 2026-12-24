/** A component drawn in a simulated browser, iPhone or terminal, in a page that keeps what it sends. */
import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { it } from "@effect/vitest"
import { FollowLink } from "@tutor/design-system/tui"
import { Effect, Layer, Schema, type Scope } from "effect"
import { Route, Router, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"

const Sent = UiSchema.TaggedEnum({ Sent: { what: Schema.String } })
export type Sent = typeof Sent.Type
/** The one message a test's component sends: `play.root.model()` lists them. */
export const send = (what: string): Sent => Sent.Sent({ what })

const page = { name: "Page", model: Schema.Array(Schema.String), message: Sent } as const

export const onWeb = (draw: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  HtmlPlay.make(
    Html.component(page).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: (h) => h.div.children(draw(h))
    }),
    {}
  )

export const onPhone = <R = never>(draw: (h: Native.H<Sent>) => Native.NoTextInput<Sent, R>) =>
  Play.make(
    Native.component(page).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: (h): View.Content<Sent, R> => h.view.children(draw(h))
    }),
    {}
  )

export const inTerminal = <R = never>(draw: (h: OpenTui.H<Sent>) => OpenTui.NoTextInput<Sent, R>) =>
  OpenTuiPlay.make(
    OpenTui.component(page).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: (h): View.Content<Sent, R> => h.box.children(draw(h))
    }),
    {}
  )

const Anywhere = Route.union({ Any: Route.make("/*") })
export const Browser = TestHost.layer()
export const Phone = Router.memory({ routes: Anywhere, url: "/" }).pipe(
  Layer.provideMerge(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
)
/** `went` gets each link that's followed. */
export const Terminal = (went: Array<string> = []) =>
  Layer.merge(
    TestHost.layer(),
    FollowLink.toLayer(({ href }) => Effect.sync(() => void went.push(href)))
  )

/** `it.effect` on one of the hosts, with the scope a play needs. The body is `Effect.gen`'s. */
export const itOn =
  <R>(host: Layer.Layer<R>) =>
  <E>(name: string, body: () => Generator<Effect.Effect<unknown, E, R | Scope.Scope>, void, never>) =>
    it.effect(name, () => Effect.gen(body).pipe(Effect.scoped, Effect.provide(host)))

export const itOnWeb = itOn(Browser)
export const itOnPhone = itOn(Phone)
export const itInTerminal = itOn(Terminal())

/** What a screen reader calls `name` in a terminal. */
export const labelled = (name: string) => Locator.attr("aria-label", name)

export const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
/** What VoiceOver calls `name`. On iOS a name is a prop, which no locator for attributes sees. */
export const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
/** Where a finger lands, for `play.fire(named("Send"), "press", touch)`. */
export const touch = { x: 0, y: 0 }
