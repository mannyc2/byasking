import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Route, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { EVIDENCE_TITLE, quoted, type WhyContent, whyFailed, type WhyPanelOptions, whySheet } from "../src/logic.ts"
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

const Sent = UiSchema.TaggedEnum({ Closed: {}, Retried: {} })
type Sent = typeof Sent.Type
const now = DateTime.makeZonedUnsafe("2026-12-19T10:00:00Z", { timeZone: "Europe/London" })

const ready: WhyContent<Sent> = {
  _tag: "Ready",
  claim: "You treated knowing as all or nothing.",
  evidence: [
    // The same words twice, from two answers: each still gets a place of its own.
    { quote: "you either know it or you don't", from: "Your answer on Tuesday" },
    { quote: "you either know it or you don't", from: "Your answer today" }
  ],
  made: { by: "claude_code", at: DateTime.add(now, { hours: -2 }), now }
}
const panel = (content: WhyContent<Sent>): WhyPanelOptions<Sent> => ({
  key: "why",
  open: true,
  onClose: Sent.Closed(),
  content
})
const Content = Schema.Literals(["Loading", "Failed", "Ready"])
const contentOf = (tag: typeof Content.Type): WhyContent<Sent> =>
  tag === "Ready" ? ready : tag === "Failed" ? { _tag: "Failed", onRetry: Sent.Retried() } : { _tag: "Loading" }
const page = { name: "Page", props: Schema.Struct({ content: Content }), model: Schema.Array(Sent), message: Sent }

describe("whySheet", () => {
  it("sits beside the stage, under the action's own words", () => {
    expect(whySheet(panel(ready))).toEqual({
      key: "why",
      open: true,
      onClose: Sent.Closed(),
      title: "Why the tutor thinks this",
      beside: true
    })
  })

  it("quotes the learner's words, and tries the reasons again", () => {
    expect(quoted("half")).toBe("“half”")
    expect(whyFailed(Sent.Retried())).toEqual({ cause: "failed", what: "the reasons", onRetry: Sent.Retried() })
  })
})

describe("WhyPanel on the web", () => {
  const WebPage = Html.component(page).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) => h.div.children(web.WhyPanel(h, panel(contentOf(h.props.content))))
  })

  it.effect("shows the claim, each quote in quotation marks, and who made it", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, { content: "Ready" })
      yield* play.expect(Locator.text("You treated knowing as all or nothing.")).toExist()
      yield* play.expect(Locator.text(EVIDENCE_TITLE)).toExist()
      yield* play.expect(Locator.text("“you either know it or you don't”")).toHaveCount(2)
      yield* play.expect(Locator.text("Claude Code")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("says it's loading, and offers Try again when it fails", () =>
    Effect.gen(function* () {
      const loading = yield* HtmlPlay.make(WebPage, { content: "Loading" })
      yield* loading.expect(HtmlLocator.role("status")).toHaveText("Loading")
      const failed = yield* HtmlPlay.make(WebPage, { content: "Failed" })
      yield* failed.expect(Locator.text("Couldn't load the reasons")).toExist()
      yield* failed.click(HtmlLocator.role("button", { name: "Try again" }))
      expect(failed.root.model()).toEqual([Sent.Retried()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("WhyPanel on iOS", () => {
  it.effect("shows the same in the system's sheet", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        Native.component(page).make({
          init: () => [],
          update: ($, message) => [...$.model, message],
          view: (h) => h.view.children(native.WhyPanel(h, panel(contentOf(h.props.content))))
        }),
        { content: "Ready" }
      )
      yield* play.expect(Locator.text("Why the tutor thinks this")).toExist()
      yield* play.expect(Locator.text("“you either know it or you don't”")).toHaveCount(2)
    }).pipe(Effect.scoped, onPhone)
  )
})
