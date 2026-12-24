/** A primitive drawn in a simulated browser, iPhone or terminal, in a page that keeps what it sends. */
import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { it } from "@effect/vitest"
import { Effect, Layer, Schema, type Scope } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { FollowLink } from "../../src/tui/index.ts"

/** Everything a primitive sends in these tests: `play.root.model()` lists what came. */
export const Sent = UiSchema.TaggedEnum({
  Pressed: {},
  Closed: {},
  Deleted: {},
  Chose: {},
  Cleared: {},
  Typed: { value: Schema.String },
  Picked: { value: Schema.String },
  Toggled: { open: Schema.Boolean },
  Moved: { value: Schema.Finite },
  Dated: { iso: Schema.NullOr(Schema.String) },
  Timed: { time: Schema.NullOr(Schema.String) },
  Took: { name: Schema.String },
  Refused: { problem: Schema.String }
})
export type Sent = typeof Sent.Type

const page = { name: "Page", model: Schema.Array(Sent), message: Sent } as const

export const onWeb = (draw: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  HtmlPlay.make(
    Html.component(page).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h) => h.div.children(draw(h))
    }),
    {}
  )

export const onPhone = (draw: (h: Native.H<Sent>) => Native.NoTextInput<Sent, never>) =>
  Play.make(
    Native.component(page).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h) => h.view.children(draw(h))
    }),
    {}
  )

export const inTerminal = <R = never>(draw: (h: OpenTui.H<Sent>) => OpenTui.NoTextInput<Sent, R>) =>
  OpenTuiPlay.make(
    OpenTui.component(page).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h): View.Content<Sent, R> => h.box.children(draw(h))
    }),
    {}
  )

/** `it.effect` on one of the hosts, with the scope a play needs. The body is `Effect.gen`'s. */
export const itOn =
  <R>(host: Layer.Layer<R>) =>
  <E>(name: string, body: () => Generator<Effect.Effect<unknown, E, R | Scope.Scope>, void, never>) =>
    it.effect(name, () => Effect.gen(body).pipe(Effect.scoped, Effect.provide(host)))

export const itOnWeb = itOn(TestHost.layer())
export const itOnPhone = itOn(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
/** `followed` gets each link the learner follows. */
export const itInTerminal = (followed: Array<string>) =>
  itOn(
    Layer.merge(
      TestHost.layer(),
      FollowLink.toLayer(({ href }) => Effect.sync(() => void followed.push(href)))
    )
  )

/** What VoiceOver calls `name`. On iOS a name is a prop, which no locator for attributes sees. */
export const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )

/** Anything played, whatever its page. */
export interface Played {
  readonly root: { readonly get: (locator: Locator.Locator) => TestHost.TestNode }
}

export const viewNamed = (play: Played, name: string): TestHost.TestElement => {
  const node = play.root.get(named(name))
  if (node._tag === "Text") throw new Error(`${name} is text, not a view`)
  return node
}
