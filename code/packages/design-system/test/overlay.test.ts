import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay, TestMediaQueries } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { Dialog, Peek, Pressable, Sheet, TextField } from "../src/web/index.ts"

const Sent = UiSchema.TaggedEnum({ Closed: {}, Deleted: {}, Typed: { value: Schema.String } })
type Sent = typeof Sent.Type

/** Draws one view, and keeps what it sends. */
const show = (view: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  HtmlPlay.make(
    Html.component({ name: "Shown", model: Schema.Array(Sent), message: Sent }).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h) => h.div.children(view(h))
    }),
    {}
  )

const inBrowser = Effect.provide(TestHost.layer())
const button = (name: string) => HtmlLocator.role("button", { name })
const withClass = (name: string) =>
  Locator.make(`.${name}`, (root) =>
    Locator.elements(root).filter((node) => (node.attrs?.["class"] ?? "").split(" ").includes(name))
  )
const attrsOf = (
  play: { readonly root: { readonly get: (l: Locator.Locator) => TestHost.TestNode } },
  l: Locator.Locator
) => {
  const node = play.root.get(l)
  return node._tag === "Text" ? {} : node.attrs
}

const deleteCourse = (h: Html.H<Sent>, locked: boolean) =>
  Dialog(
    h,
    {
      key: "delete",
      open: true,
      title: "Delete Meno, Part 1?",
      description: "You can't undo this.",
      locked,
      cancel: { label: "Cancel", onPress: Sent.Closed() },
      onClose: Sent.Closed()
    },
    // Something above the actions that can take focus, as ConnectAgent's commands can.
    TextField(h, { key: "why", label: "Why", value: "", onUpdate: (value) => Sent.Typed({ value }) }),
    [Pressable(h, { label: "Delete the course", emphasis: "danger", onPress: Sent.Deleted() })]
  )

describe("Dialog on the web", () => {
  it.effect("starts on Cancel, even when what's above it can take focus", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => deleteCourse(h, false))
      yield* play.expect(button("Cancel")).toHaveAttributes({ autofocus: "" })
      expect(attrsOf(play, HtmlLocator.label("Why"))["autofocus"]).toBeUndefined()
      expect(attrsOf(play, button("Delete the course"))["autofocus"]).toBeUndefined()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("is described by the words under its title", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => deleteCourse(h, false))
      const described = attrsOf(play, HtmlLocator.role("dialog"))["aria-describedby"] ?? ""
      const description = play.root.get(Locator.text("You can't undo this."))
      expect(description._tag === "Text" ? "" : description.attrs["id"]).toBe(described)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("asks to close from a press outside, unless it's locked", () =>
    Effect.gen(function* () {
      const open = yield* show((h) => deleteCourse(h, false))
      yield* open.click(withClass("p-scrim"))
      expect(open.root.model()).toEqual([Sent.Closed()])

      const locked = yield* show((h) => deleteCourse(h, true))
      yield* locked.click(withClass("p-scrim"))
      expect(locked.root.model()).toEqual([])
    }).pipe(Effect.scoped, inBrowser)
  )
})

const whyPanel = (h: Html.H<Sent>) =>
  Sheet(
    h,
    { key: "why", open: true, title: "Why the tutor thinks this", beside: true, onClose: Sent.Closed() },
    h.p.children("You said a shape is what always follows colour.")
  )

describe("Sheet beside the page", () => {
  const inWindow = Effect.provide(Layer.merge(TestHost.layer(), TestMediaQueries.layer))
  // Before the page draws, so the sheet starts out knowing.
  const wide = (matches: boolean) => TestMediaQueries.set("(min-width: 900px)", matches)

  it.effect("stays beside the page in a wide window, with the page still in use", () =>
    Effect.gen(function* () {
      yield* wide(true)
      const play = yield* show(whyPanel)
      yield* play.expect(withClass("p-sheet")).toHaveAttributes({ "data-beside": "" })
      yield* play.expect(withClass("p-scrim")).toBeAbsent()
    }).pipe(Effect.scoped, inWindow)
  )

  it.effect("comes up from the foot of a narrow window, over a scrim", () =>
    Effect.gen(function* () {
      yield* wide(false)
      const play = yield* show(whyPanel)
      yield* play.expect(withClass("p-sheet")).toHaveAttributes({ "data-beside": false })
      yield* play.expect(withClass("p-scrim")).toExist()
    }).pipe(Effect.scoped, inWindow)
  )
})

const PeekMessage = UiSchema.TaggedEnum({ Toggled: { open: Schema.Boolean } })
const Citation = Html.component({ name: "Citation", model: Schema.Boolean, message: PeekMessage }).make({
  init: () => false,
  update: { Toggled: (_, { open }) => open },
  view: (h, open) =>
    Peek(
      h,
      {
        key: "source",
        label: "Meno 80d",
        look: "chip",
        title: "Plato, Meno",
        open,
        hover: true,
        onToggle: (next) => PeekMessage.Toggled({ open: next })
      },
      h.p.children("How will you look for it, Socrates?")
    )
})

describe("Peek that opens on hover", () => {
  it.effect("has Close when it was opened by a press", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Citation, {})
      yield* play.click(button("Meno 80d"))
      yield* play.expect(Locator.text("How will you look for it, Socrates?")).toExist()
      yield* play.expect(button("Close")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )
})
