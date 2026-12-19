import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { TestClock } from "effect/testing"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import type { ToastOptions } from "../src/options/index.ts"
import * as native from "../src/native/index.ts"
import * as web from "../src/web/index.ts"

const Sent = UiSchema.TaggedEnum({ Removed: { course: Schema.String }, Undone: {}, Closed: {} })
type Sent = typeof Sent.Type

/** A page with courses to remove. It says what the last toast led to. */
const page = {
  name: "Page",
  model: Schema.Struct({ removed: Schema.NullOr(Schema.String), last: Schema.String }),
  message: Sent
}
type Page = typeof page.model.Type

const start = (): Page => ({ removed: null, last: "nothing yet" })
const next = (message: Sent): Page => {
  switch (message._tag) {
    case "Removed":
      return { removed: message.course, last: "removed" }
    case "Undone":
      return { removed: null, last: "undone" }
    case "Closed":
      return { removed: null, last: "closed" }
  }
}

const toastFor = ({ removed }: Page): ToastOptions<Sent> => ({
  toast:
    removed === null
      ? null
      : { id: removed, text: "Removed from your courses", detail: removed, removal: true, onUndo: Sent.Undone() },
  onClose: Sent.Closed()
})

const remove = (course: string) => ({ label: `Remove ${course}`, onPress: Sent.Removed({ course }) })

const WebPage = Html.component(page).make({
  init: start,
  update: (_, message) => next(message),
  view: (h, model) =>
    h.div.children(
      web.Pressable(h, remove("Meno")),
      web.Pressable(h, remove("Euclid")),
      h.p.children(model.last),
      web.Toast(h, toastFor(model))
    )
})

const IosPage = Native.component(page).make({
  init: start,
  update: (_, message) => next(message),
  view: (h, model) =>
    h.view.children(
      native.Pressable(h, remove("Meno")),
      native.Pressable(h, remove("Euclid")),
      h.text.children(model.last),
      native.Toast(h, toastFor(model))
    )
})

describe("Toast on the web", () => {
  const inBrowser = Effect.provide(TestHost.layer())
  /** The toast whose second line is `course`. */
  const toast = (course: string) =>
    Locator.make(`toast about ${course}`, (root) =>
      Locator.elements(root).filter(
        (node) => node.attrs?.["role"] === "dialog" && Locator.textOf(node).includes(`courses${course}`)
      )
    )

  const undoIn = (course: string) => Locator.tag("button").pipe(Locator.inside(toast(course)))

  it.effect("shows one at a time, and goes back with Undo", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, {})
      yield* play.click("Remove Meno")
      yield* play.expect(toast("Meno")).toExist()
      yield* play.click("Remove Euclid")
      yield* play.expect(toast("Euclid")).toExist()
      // The simulated page has no transitions, so the first stays on its way out.
      yield* play.expect(toast("Meno")).toHaveAttributes({ "data-ending-style": "" })
      yield* play.click(undoIn("Euclid"))
      yield* play.expect(Locator.text("undone")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("tells the page when its time is up", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, {})
      yield* play.click("Remove Meno")
      yield* TestClock.adjust("9 seconds")
      yield* play.expect(Locator.text("removed")).toExist()
      yield* TestClock.adjust("2 seconds")
      yield* play.expect(Locator.text("closed")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("Toast on iOS", () => {
  const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  const named = (name: string) =>
    Locator.make(`view named ${name}`, (root) =>
      Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
    )
  const press = { x: 0, y: 0 }

  it.effect("has VoiceOver say it, and goes back with Undo", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* Play.make(IosPage, {})
      yield* play.fire(named("Remove Meno"), "press", press)
      expect(device.log()).toEqual([{ _tag: "Announce", announcement: "Removed from your courses. Meno" }])
      yield* play.fire(named("Undo"), "press", press)
      yield* play.expect(Locator.text("undone")).toExist()
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("gives each toast its own time, and more of it with VoiceOver on", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* Play.make(IosPage, {})
      yield* play.fire(named("Remove Meno"), "press", press)
      yield* TestClock.adjust("9 seconds")
      yield* play.fire(named("Remove Euclid"), "press", press)
      yield* TestClock.adjust("9 seconds")
      yield* play.expect(Locator.text("removed")).toExist()
      yield* TestClock.adjust("2 seconds")
      yield* play.expect(Locator.text("closed")).toExist()

      device.setAccessibility("screenReader", true)
      yield* play.fire(named("Remove Meno"), "press", press)
      yield* TestClock.adjust("29 seconds")
      yield* play.expect(Locator.text("removed")).toExist()
      yield* TestClock.adjust("2 seconds")
      yield* play.expect(Locator.text("closed")).toExist()
    }).pipe(Effect.scoped, onPhone)
  )
})
