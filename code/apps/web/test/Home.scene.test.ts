import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { HomeNoDeps } from "../src/pages/Home.ts"

describe("Home", () => {
  it.effect("shows who is signed in once /api answers", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(HomeNoDeps, {})
      s.loaded("me", { email: "ada@example.com" })
        .expect(HtmlLocator.role("heading", { name: "Socratic tutor" })).toExist()
        .expect(Locator.text("ada@example.com")).toExist()
    }))

  it.effect("says plainly when nobody is signed in", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(HomeNoDeps, {})
      s.loaded("me", { email: null }).expect(Locator.text("You're not signed in yet.")).toExist()
    }))
})
