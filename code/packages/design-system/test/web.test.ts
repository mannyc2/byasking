import { describe, expect, it } from "@effect/vitest"
import { Effect, Redacted, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { Band, ChoiceGroup, Code, CodeLine, Command, SecretField, Slider } from "../src/web/index.ts"

const Sent = UiSchema.TaggedEnum({ Picked: { value: Schema.String }, Pressed: {}, Moved: { value: Schema.Finite } })
type Sent = typeof Sent.Type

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
type Shown = { readonly root: { readonly get: (l: Locator.Locator) => TestHost.TestNode } }
const attrsOf = (play: Shown, l: Locator.Locator) => {
  const node = play.root.get(l)
  return node._tag === "Text" ? {} : node.attrs
}
/** The element whose `id` is `id`. */
const byId = (id: string) =>
  Locator.make(`#${id}`, (root) => Locator.elements(root).filter((node) => node.attrs?.["id"] === id))
const withAttr = (name: string, value?: string) =>
  Locator.make(`[${name}]`, (root) =>
    Locator.elements(root).filter((node) =>
      value === undefined ? node.attrs?.[name] !== undefined : node.attrs?.[name] === value
    )
  )

const pace = (h: Html.H<Sent>, o: { readonly hint?: string; readonly error?: string; readonly disabled?: boolean }) =>
  ChoiceGroup(h, {
    key: "pace",
    label: "How fast the words come",
    value: "steady",
    choices: [
      { value: "steady", label: "Steady" },
      { value: "quick", label: "Quick" }
    ],
    onPick: (value) => Sent.Picked({ value }),
    ...o
  })

describe("a group of controls on the web", () => {
  it.effect("is named by its label, and each choice points at the hint", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => pace(h, { hint: "You can change it in a session." }))
      const group = attrsOf(play, HtmlLocator.role("radiogroup"))
      expect(Locator.textOf(play.root.get(byId(group["aria-labelledby"] ?? "")))).toBe("How fast the words come")
      const described = attrsOf(play, HtmlLocator.role("radio", { name: "Quick" }))["aria-describedby"] ?? ""
      expect(Locator.textOf(play.root.get(byId(described)))).toBe("You can change it in a session.")
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("says what's wrong, unless it can't be used", () =>
    Effect.gen(function* () {
      const wrong = yield* show((h) => pace(h, { error: "Pick one." }))
      yield* wrong.expect(Locator.text("Pick one.")).toExist()
      const off = yield* show((h) => pace(h, { error: "Pick one.", disabled: true }))
      yield* off.expect(Locator.text("Pick one.")).toBeAbsent()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("keeps a saved key's Replace as unusable as the field", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        SecretField(h, {
          key: "key",
          label: "Your API key",
          value: Redacted.make(""),
          disabled: true,
          saved: { ending: "4f2a", onReplace: Sent.Pressed() },
          onUpdate: () => Sent.Pressed()
        })
      )
      yield* play.expect(HtmlLocator.role("button", { name: "Replace" })).toHaveAttributes({ "data-disabled": "" })
      yield* play.expect(HtmlLocator.role("group")).toHaveAttributes({ "aria-labelledby": /.+/ })
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("Slider marks", () => {
  it.effect("hang inward near an edge, wherever they are in the list", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Slider(h, {
          key: "goal",
          label: "Daily goal",
          value: 10,
          min: 0,
          max: 30,
          step: 5,
          words: "10 minutes",
          // Out of order on purpose: the last in the list is at the start.
          marks: [
            { at: 30, label: "30 min" },
            { at: 15, label: "15 min" },
            { at: 0, label: "None" }
          ],
          onMove: (value) => Sent.Moved({ value })
        })
      )
      const side = (label: string) => attrsOf(play, Locator.text(label))["data-side"]
      expect([side("None"), side("15 min"), side("30 min")]).toEqual(["start", "center", "end"])
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("code on the web", () => {
  it.effect("is a named region, and each marked line says what its mark means", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Code(h, "The loop").children(
          CodeLine(h, { number: 120, signal: { link: "link1" } }).children("for (const x of xs) {"),
          CodeLine(h, { number: 121 }).children("}")
        )
      )
      yield* play.expect(HtmlLocator.role("region", { name: "The loop" })).toExist()
      yield* play.expect(withAttr("data-number", "120")).toHaveAttributes({ "aria-description": "first linked idea" })
      yield* play.expect(withAttr("data-number", "121")).toHaveAttributes({ "aria-description": false })
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("what screen readers hear", () => {
  it.effect("hears Copied from a region that was there all along, not from the button", () =>
    Effect.gen(function* () {
      const command = (copied: boolean) =>
        show((h) => Command(h, { label: "Add the tutor", command: "claude mcp add", copied, onCopy: Sent.Pressed() }))
      const before = yield* command(false)
      yield* before.expect(withAttr("aria-live", "polite")).toHaveText("")
      const after = yield* command(true)
      yield* after.expect(withAttr("aria-live", "polite")).toHaveText("Copied")
      yield* after.expect(HtmlLocator.role("button", { name: "Copied" })).toHaveAttributes({ "aria-live": false })
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("hears a band's words, without its buttons", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Band(h, { text: "Replaying step 2", action: { label: "Back to now", onPress: Sent.Pressed() } })
      )
      yield* play.expect(withAttr("role", "status")).toBeAbsent()
      yield* play.expect(withAttr("aria-live", "polite")).toHaveText("Replaying step 2")
    }).pipe(Effect.scoped, inBrowser)
  )
})
