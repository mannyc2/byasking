import { Native } from "@effect/ui-native"
import { describe, expect, it } from "@effect/vitest"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play } from "effect/ui/testing"
import { citation, type CitationOptions, NOT_SHARED } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"
import { button, itOnPhone, itOnWeb, named } from "./support/hosts.ts"

const Toggled = UiSchema.TaggedEnum({ Toggled: { open: Schema.Boolean } })
type Toggled = typeof Toggled.Type
const passage = "And if the truth of all things always exists in the soul, then the soul is immortal."

const options = (open: boolean, shared: boolean): CitationOptions<Toggled> => ({
  key: "86b",
  label: "86b",
  title: "Meno 86b",
  ...(shared ? { passage, reader: { label: "Read on from 86b", href: "/read/meno#86b" } } : {}),
  open,
  onToggle: (now: boolean) => Toggled.Toggled({ open: now })
})

/** A page that owns whether the citation is open. */
const page = {
  name: "Page",
  props: Schema.Struct({ shared: Schema.Boolean }),
  model: Schema.Boolean,
  message: Toggled
}

describe("citation", () => {
  it("is a chip in the sentence that opens on a resting mouse too", () => {
    expect(citation(options(false, true))).toEqual({
      key: "86b",
      label: "86b",
      look: "chip",
      title: "Meno 86b",
      hover: true,
      open: false,
      onToggle: expect.any(Function)
    })
  })
})

describe("Citation on the web", () => {
  const WebPage = Html.component(page).make({
    init: () => false,
    update: (_, { open }) => open,
    view: (h, open) => h.p.children("Recollection ", web.Citation(h, options(open, h.props.shared)))
  })

  itOnWeb("opens on a press with the passage, a way to read on, and Close", function* () {
    const play = yield* HtmlPlay.make(WebPage, { shared: true })
    yield* play.click(button("86b"))
    yield* play.expect(Locator.text(passage)).toExist()
    yield* play.expect(HtmlLocator.role("link", { name: "Read on from 86b" })).toExist()
    // Opened by a press, so it waits to be closed: a finger has no mouse to move away.
    yield* play.click(button("Close"))
    expect(play.root.model()).toBe(false)
  })

  itOnWeb("says why there's no text when the source isn't shared", function* () {
    const play = yield* HtmlPlay.make(WebPage, { shared: false })
    yield* play.click(button("86b"))
    yield* play.expect(Locator.text(NOT_SHARED)).toExist()
    yield* play.expect(Locator.text(passage)).toHaveCount(0)
  })
})

describe("Citation on iOS", () => {
  itOnPhone("opens as a sheet with the passage", function* () {
    const play = yield* Play.make(
      Native.component(page).make({
        init: () => false,
        update: (_, { open }) => open,
        view: (h, open) => h.view.children(native.Citation(h, options(open, h.props.shared)))
      }),
      { shared: true }
    )
    yield* play.fire(named("86b"), "press", { x: 0, y: 0 })
    yield* play.expect(Locator.text("Meno 86b")).toExist()
    yield* play.expect(Locator.text(passage)).toExist()
  })
})
