import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Agent } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Route, Router } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { activityWords, type AgentActivityOptions, watchLabel } from "../src/logic.ts"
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

const meno = (agent: Agent): AgentActivityOptions => ({ agent, course: "Plato's Meno", href: "/sessions/1" })
const page = { name: "Page", model: Schema.Null, message: Schema.Never }

describe("what an agent teaching says", () => {
  it("names every agent and the course", () => {
    expect(Agent.literals.map((agent) => activityWords(meno(agent)))).toEqual([
      "Claude Code is teaching Plato's Meno now",
      "Claude is teaching Plato's Meno now",
      "Cursor is teaching Plato's Meno now",
      "ChatGPT is teaching Plato's Meno now",
      "The web tutor is teaching Plato's Meno now",
      "The hosted tutor is teaching Plato's Meno now",
      "Your agent is teaching Plato's Meno now"
    ])
  })

  it("names its link by the course, since a page may list more than one", () => {
    expect(watchLabel(meno("cursor"))).toBe("Watch Plato's Meno")
  })
})

describe("AgentActivity on the web", () => {
  it.effect("draws the live dot beside its words, and a Watch link named for the course", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        Html.component(page).make({
          init: () => null,
          update: ($) => $.model,
          view: (h) =>
            h.div.children(
              web.AgentActivity(h, meno("claude_code")),
              web.LiveDot(h, { words: "Connecting", connecting: true })
            )
        }),
        {}
      )
      yield* play.expect(Locator.text("Claude Code is teaching Plato's Meno now")).toExist()
      yield* play
        .expect(HtmlLocator.role("link", { name: "Watch Plato's Meno" }))
        .toHaveAttributes({ href: "/sessions/1" })
      yield* play.expect(Locator.className("c-live-dot")).toHaveCount(2)
      yield* play.expect(Locator.attr("data-connecting")).toHaveCount(1)
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("AgentActivity on iOS", () => {
  it.effect("names the Watch link for VoiceOver by the course", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        Native.component(page).make({
          init: () => null,
          update: ($) => $.model,
          view: (h) => h.view.children(native.AgentActivity(h, meno("claude_ai")))
        }),
        {}
      )
      yield* play.expect(Locator.text("Claude is teaching Plato's Meno now")).toExist()
      const named = Locator.make("the Watch link", (root) =>
        Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === "Watch Plato's Meno")
      )
      yield* play.expect(named).toExist()
    }).pipe(Effect.scoped, onPhone)
  )
})
