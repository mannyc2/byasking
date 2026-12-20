import { describe, expect, it } from "@effect/vitest"
import * as Native from "@effect/ui-native/Native"
import { Modal } from "@effect/ui-native/kit/Modal"
import { Segmented } from "@effect/ui-native/kit/Segmented"
import * as Ios from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { Effect, Layer, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { GalleryBridge } from "../src/core/protocol.ts"
import { FramePage } from "../src/frame/FramePage.ts"
import { type NativeContent, NativeView } from "../src/frame/NativeView.ts"
import { cssFromNative } from "../src/frame/nativeStyle.ts"
import { startedFrom } from "../src/frame/startedFrom.ts"

const TestLive = GalleryBridge.layerTest.pipe(Layer.provideMerge(TestHost.layer()))

const Said = UiSchema.TaggedEnum({ Said: { what: Schema.String } })
type Said = typeof Said.Type
const say = (what: string) => Said.Said({ what })

/** A page with one iOS view on it, which writes down what the view sends. */
const page = (render: (h: Native.Tags<Said>) => NativeContent<Said>) =>
  HtmlPlay.make(
    Html.component({ name: "Page", model: Schema.Struct({ said: Schema.Array(Schema.String) }), message: Said }).make({
      init: () => ({ said: [] }),
      update: { Said: ($, { what }) => $.evolve({ said: [...$.model.said, what] }) },
      view: (h, { said }) => h.div.children(NativeView(h, render), h.output.children(said.join(", ")))
    }),
    {}
  )
const said = Locator.tag("output")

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

  it.effect("still says what a control is while it rests", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        Ios.Row(h).children(
          Ios.Pressable(h, { label: "Sending", disabled: true, onPress: say("sent") }),
          Ios.Checkbox(h, {
            key: "agree",
            label: "Agree",
            checked: true,
            disabled: true,
            onToggle: () => say("agreed")
          })
        )
      )
      for (const control of [
        HtmlLocator.role("button", { name: "Sending" }),
        HtmlLocator.role("checkbox", { name: "Agree" })
      ]) {
        yield* play.expect(control).toHaveAttributes({ "aria-disabled": "true" })
      }
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("has links the keyboard can stop at, and says which page is open", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        Ios.Row(h).children(
          Ios.NavLink(h, { label: "Today", href: "/", emphasis: "bare", current: true }),
          Ios.NavLink(h, { label: "Settings", href: "/settings", emphasis: "bare", current: false })
        )
      )
      const link = (name: string) => HtmlLocator.role("link", { name })
      yield* play.expect(link("Today")).toHaveAttributes({ tabindex: "0", "aria-current": "page" })
      yield* play.expect(link("Settings")).toHaveAttributes({ tabindex: "0", "aria-current": false })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("sends a field's text on Return, and asks for the right keyboard", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        h.input
          .value("ada@example.com")
          .props({ accessibilityLabel: "Email", keyboardType: "email-address", maxLength: 64 })
          .on("submit", ({ value }) => say(value))
      )
      const field = HtmlLocator.role("textbox", { name: "Email" })
      yield* play.expect(field).toHaveAttributes({ inputmode: "email", maxlength: "64" })
      yield* play.keydown(field, "a")
      yield* play.expectIgnored()
      yield* play.expect(said).toHaveText("")
      yield* play.keydown(field, "Enter")
      yield* play.expect(said).toHaveText("ada@example.com")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("asks a window to close on Escape, and on no other key", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        Modal(kitHelper(h), { onRequestClose: () => say("close") }).children(h.view.children(h.text("Inside")))
      )
      const window = HtmlLocator.role("dialog")
      yield* play.keydown(window, "Tab")
      yield* play.expectIgnored()
      yield* play.expect(said).toHaveText("")
      yield* play.keydown(window, "Escape")
      yield* play.expect(said).toHaveText("close")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("keeps two segments that say the same apart", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        Segmented(kitHelper(h), {
          props: { segments: ["Level 1", "Level 1", "Level 2"], selected: 1 },
          onChange: ({ index }) => say(String(index))
        })
      )
      const pressed = play.root.all(Locator.tag("button")).map(({ attrs }) => attrs?.["aria-pressed"])
      expect(pressed).toEqual(["false", "true", "false"])
      yield* play.click(HtmlLocator.role("button", { name: "Level 2" }))
      yield* play.expect(said).toHaveText("2")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("speaks up at once for what can't wait", () =>
    Effect.gen(function* () {
      const play = yield* page((h) =>
        Ios.Stack(h).children(
          Ios.Announce(h, { text: "Saved." }),
          Ios.Announce(h, { text: "The connection was lost.", urgent: true })
        )
      )
      yield* play.expect(Locator.text("Saved.")).toHaveAttributes({ "aria-live": "polite" })
      yield* play.expect(Locator.text("The connection was lost.")).toHaveAttributes({ "aria-live": "assertive" })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("runs what a component listens for, drawn as it is or started from a state", () =>
    Effect.gen(function* () {
      const Heard = UiSchema.TaggedEnum({ Heard: {} })
      const Ear = Native.component({
        name: "Ear",
        props: Schema.Struct({ id: Schema.String }),
        model: Schema.Struct({ times: Schema.Finite }),
        message: Heard
      }).make({
        init: () => ({ times: 0 }),
        update: { Heard: ($) => ({ times: $.model.times + 1 }) },
        subscriptions: ({ props }) => [Subscription.make(props.id, Stream.succeed(Heard.Heard()))],
        view: (h, { times }) => h.text(`Heard ${times}`)
      })
      const play = yield* page((h) => Ear(kitHelper(h), { props: { id: "ear" } }))
      yield* play.expect(Locator.text("Heard 1")).toExist()

      const WebEar = Html.component({
        name: "WebEar",
        props: Schema.Struct({ id: Schema.String }),
        model: Schema.Struct({ times: Schema.Finite }),
        message: Heard
      }).make({
        init: () => ({ times: 0 }),
        update: { Heard: ($) => ({ times: $.model.times + 1 }) },
        subscriptions: ({ props }) => [Subscription.make(props.id, Stream.succeed(Heard.Heard()))],
        view: (h, { times }) => h.p.children(`Heard ${times}`)
      })
      const started = yield* HtmlPlay.make(startedFrom(WebEar), { from: { times: 4 }, props: { id: "ear" } })
      yield* started.expect(Locator.text("Heard 5")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it("refuses a view it has no drawing for, instead of leaving a box", () => {
    const glass = Native.defineView(() => new Native.ViewElement<never>("glass"), { viewName: "Glass" })
    const render = () => Effect.runPromise(page(() => glass).pipe(Effect.scoped, Effect.provide(TestLive)))
    return expect(render()).rejects.toThrow("can't draw a glass")
  })

  it("follows the theme, and refuses a style it can't draw", () => {
    const ink = { dynamic: { light: "#161B22", dark: "#E6E9ED" }, resource_paths: [] }
    expect(cssFromNative({ color: ink, paddingHorizontal: 12 })).toEqual({
      color: "light-dark(#161B22, #E6E9ED)",
      paddingInline: "12px"
    })
    expect(() => cssFromNative({ mixBlendMode: "multiply" })).toThrow("can't draw mixBlendMode")
  })
})
