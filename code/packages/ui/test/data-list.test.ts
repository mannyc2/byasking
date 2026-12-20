import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { Route, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { loadingRows, moreButton } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

/** An iPhone, with a router for the links to find. */
const onPhone = Effect.provide(
  Layer.mergeAll(
    TestHost.layer(),
    TestDevice.layer("ios"),
    Router.memory({ routes: Route.union({ Any: Route.make("/*") }) })
  )
)

const Sent = UiSchema.TaggedEnum({ More: {} })
type Sent = typeof Sent.Type
const page = {
  name: "Page",
  props: Schema.Struct({ loading: Schema.Boolean }),
  model: Schema.Array(Sent),
  message: Sent
}

describe("DataList's words", () => {
  it("offers more by count, and can't be pressed twice while they come", () => {
    expect(moreButton({ count: 20, onMore: Sent.More() })).toEqual({
      label: "Show 20 more",
      disabled: false,
      onPress: Sent.More()
    })
    expect(moreButton({ count: 20, loading: true, onMore: Sent.More() })).toMatchObject({
      label: "Loading more",
      disabled: true
    })
  })

  it("holds the space of three rows while loading", () => {
    expect(loadingRows).toHaveLength(3)
  })
})

describe("DataList on the web", () => {
  const WebPage = Html.component(page).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) =>
      h.div.children(
        web.DataList(h, { label: "Your courses", loading: h.props.loading, more: { count: 5, onMore: Sent.More() } }, [
          {
            key: "meno",
            title: "Plato's Meno",
            detail: "Next: Recollection",
            href: "/c/meno",
            ends: [h.span.children("Level 3"), h.span.children("Friday")]
          },
          { key: "euclid", title: "Euclid", ends: [h.span.children("Today")] },
          { key: "plain", title: "No ends" }
        ])
      )
  })

  it.effect("lines each end up in the last columns, whatever the row has", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, { loading: false })
      // Meno's level and day, then Euclid's day alone, under Meno's day.
      const columns = Locator.all(play.root.container, Locator.className("c-list-end")).map(
        (node) => node.attrs?.["style"]
      )
      expect(columns).toEqual(["--at:2", "--at:3", "--at:3"])
      yield* play.expect(HtmlLocator.role("link", { name: "Plato's Meno" })).toHaveAttributes({ href: "/c/meno" })
      yield* play.click(HtmlLocator.role("button", { name: "Show 5 more" }))
      expect(play.root.model()).toEqual([Sent.More()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("says it's loading, and hides the stand-in rows", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, { loading: true })
      yield* play.expect(HtmlLocator.role("status")).toHaveText("Loading")
      yield* play.expect(Locator.tag("ul")).toHaveAttributes({ "aria-hidden": "true" })
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("DataList on iOS", () => {
  const IosPage = Native.component(page).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) =>
      h.view.children(
        native.DataList(h, { label: "Your courses", loading: h.props.loading }, [
          { key: "meno", title: "Plato's Meno", href: "/c/meno" },
          { key: "euclid", title: "Euclid" }
        ])
      )
  })
  const withRole = (role: string) =>
    Locator.make(`role ${role}`, (root) => Locator.elements(root).filter((node) => node.props?.["role"] === role))

  it.effect("is a list of list items, closed by a hairline", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(IosPage, { loading: false })
      yield* play.expect(withRole("listitem")).toHaveCount(2)
      expect(play.root.get(withRole("list")).props).toMatchObject({ borderBottomWidth: 1 })
    }).pipe(Effect.scoped, onPhone)
  )
})
