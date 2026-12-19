import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { GalleryBridge } from "../src/core/protocol.ts"
import { FramePage } from "../src/frame/FramePage.ts"
import { cssFromNative } from "../src/frame/nativeStyle.ts"

const TestLive = GalleryBridge.layerTest.pipe(Layer.provideMerge(TestHost.layer()))

describe("an iOS view in the gallery", () => {
  it.effect("can be pressed, and says what it is", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(FramePage, { hash: "#exhibit=pressable&surface=ios&theme=light" })
      const button = HtmlLocator.role("button", { name: "Start review" })
      yield* play.expect(button).toHaveAttributes({ "aria-pressed": "false" })
      yield* play.click(button)
      yield* play.expect(button).toHaveAttributes({ "aria-pressed": "true" })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it("follows the theme, and refuses a style it can't draw", () => {
    const ink = { dynamic: { light: "#161B22", dark: "#E6E9ED" }, resource_paths: [] }
    expect(cssFromNative({ color: ink, paddingHorizontal: 12 })).toEqual({
      color: "light-dark(#161B22, #E6E9ED)",
      paddingInline: "12px"
    })
    expect(() => cssFromNative({ mixBlendMode: "multiply" })).toThrow("can't draw mixBlendMode")
  })
})
