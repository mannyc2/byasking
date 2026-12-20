import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as native from "../src/native/index.ts"
import * as web from "../src/web/index.ts"

const Sent = UiSchema.TaggedEnum({ Typed: { value: Schema.String }, Submitted: {}, Left: {} })
const Model = Schema.Struct({ value: Schema.String, sent: Schema.Array(Schema.String) })

/** One line the learner can change, between two they can't. `ready` is whether there's anything to send. */
const options = (value: string, ready: boolean) => ({
  number: 41,
  signal: { state: "own" as const },
  editable: {
    value,
    onUpdate: (value: string) => Sent.Typed({ value }),
    onSubmit: () => (ready ? Sent.Submitted() : undefined),
    onCancel: Sent.Left()
  }
})
const parts = {
  init: () => ({ value: "return n", sent: [] }),
  update: {
    Typed: ($: { readonly model: typeof Model.Type }, { value }: { readonly value: string }) => ({
      ...$.model,
      value
    }),
    Submitted: ($: { readonly model: typeof Model.Type }) => ({ ...$.model, sent: [...$.model.sent, "submitted"] }),
    Left: ($: { readonly model: typeof Model.Type }) => ({ ...$.model, sent: [...$.model.sent, "left"] })
  }
}

describe("an editable CodeLine on the web", () => {
  const editor = (ready: boolean) =>
    HtmlPlay.make(
      Html.component({ name: "Editor", model: Model, message: Sent }).make({
        ...parts,
        view: (h, model) =>
          web
            .Code(h, "The loop")
            .children(
              web.CodeLine(h, { number: 40 }).children(web.Token(h, "keyword", "def"), " half(n):"),
              web.CodeLine(h, options(model.value, ready))
            )
      }),
      {}
    )
  const line = HtmlLocator.role("textbox", { name: "Line 41" })
  const inBrowser = Effect.provide(TestHost.layer())

  it.effect("is a field with the line in it, named by its number", () =>
    Effect.gen(function* () {
      const play = yield* editor(true)
      yield* play.expect(line).toHaveValue("return n")
      yield* play.expect(line).toHaveAttributes({ "aria-description": "your choice", spellcheck: "false" })
      yield* play.type(line, "return n / 2")
      expect(play.root.model()).toEqual({ value: "return n / 2", sent: [] })
      // A line that's only read stays as it was.
      yield* play.expect(Locator.text("def half(n):")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("sends with Return and leaves with Escape, but not while composing", () =>
    Effect.gen(function* () {
      const play = yield* editor(true)
      yield* play.keydown(line, "Enter")
      yield* play.keydown(line, "Escape")
      expect(play.root.model()?.sent).toEqual(["submitted", "left"])
      yield* play.fire(line, "keydown", { key: "Enter", composing: true })
      yield* play.expectIgnored()
      yield* play.keydown(line, "a")
      yield* play.expectIgnored()
      expect(play.root.model()?.sent).toEqual(["submitted", "left"])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("sends nothing while there's nothing to send", () =>
    Effect.gen(function* () {
      const play = yield* editor(false)
      yield* play.keydown(line, "Enter")
      yield* play.expectIgnored()
      expect(play.root.model()?.sent).toEqual([])
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("an editable CodeLine on iOS", () => {
  it.effect("has the same field, and a button where the web has Escape", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        Native.component({ name: "Editor", model: Model, message: Sent }).make({
          ...parts,
          view: (h, model) =>
            native
              .Code(h, "The loop")
              .children(
                native.CodeLine(h, { number: 40 }).children("def half(n):"),
                native.CodeLine(h, options(model.value, true))
              )
        }),
        {}
      )
      const named = (name: string) =>
        Locator.make(name, (root) =>
          Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
        )
      yield* play.fire(named("Line 41"), "input", { value: "return n / 2" })
      yield* play.fire(named("Line 41"), "submit", { value: "return n / 2" })
      yield* play.fire(named("Leave line 41 as it was"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual({ value: "return n / 2", sent: ["submitted", "left"] })
      const field = play.root.get(named("Line 41"))
      expect(field._tag === "Text" ? {} : field.props).toMatchObject({
        autoCorrect: false,
        autoCapitalize: "none",
        returnKeyType: "send"
      })
      yield* play.expect(Locator.text("41")).toExist()
      yield* play.expect(Locator.text("def half(n):")).toExist()
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios"))))
  )
})
