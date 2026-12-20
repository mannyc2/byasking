import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Agent } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { agentInside, agentNames, makerName, type ProvenanceOptions } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

const now = DateTime.makeZonedUnsafe("2026-12-19T10:00:00Z", { timeZone: "Europe/London" })
const made = (o: Partial<ProvenanceOptions>): ProvenanceOptions => ({
  by: "claude_code",
  at: DateTime.add(now, { days: -1 }),
  now,
  ...o
})
const page = { name: "Page", model: Schema.Null, message: Schema.Never }

describe("agents' names", () => {
  it("has one for every agent", () => {
    expect(Agent.literals.map((agent) => agentNames[agent])).toEqual([
      "Claude Code",
      "Claude",
      "Cursor",
      "ChatGPT",
      "The web tutor",
      "The hosted tutor",
      "Your agent"
    ])
  })

  it("lowers only the names that start with a plain word, for the middle of a sentence", () => {
    expect(Agent.literals.map(agentInside)).toEqual([
      "Claude Code",
      "Claude",
      "Cursor",
      "ChatGPT",
      "the web tutor",
      "the hosted tutor",
      "your agent"
    ])
  })

  it("calls the learner You", () => {
    expect([makerName("learner"), makerName("chatgpt")]).toEqual(["You", "ChatGPT"])
  })
})

describe("Provenance", () => {
  it.effect("says who made it and when on the web, and where from only when known", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        Html.component(page).make({
          init: () => null,
          update: ($) => $.model,
          view: (h) =>
            h.div.children(web.Provenance(h, made({ from: "Meno 82b" })), web.Provenance(h, made({ by: "learner" })))
        }),
        {}
      )
      yield* play.expect(Locator.text("Made by")).toHaveCount(2)
      yield* play.expect(Locator.text("From")).toHaveCount(1)
      yield* play.expect(Locator.text("Meno 82b")).toExist()
      yield* play.expect(Locator.text("You")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("says the same on iOS", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        Native.component(page).make({
          init: () => null,
          update: ($) => $.model,
          view: (h) => h.view.children(native.Provenance(h, made({ by: "hosted" })))
        }),
        {}
      )
      yield* play.expect(Locator.text("The hosted tutor")).toExist()
      yield* play.expect(Locator.text("From")).toHaveCount(0)
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios"))))
  )
})
