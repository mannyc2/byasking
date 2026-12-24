import { describe, expect, it } from "@effect/vitest"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { loadingRows, moreButton } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"
import { button, itOnPhone, itOnWeb, onPhone, onWeb, send } from "./support/hosts.ts"

describe("DataList's words", () => {
  it("offers more by count, and can't be pressed twice while they come", () => {
    expect(moreButton({ count: 20, onMore: send("more") })).toEqual({
      label: "Show 20 more",
      disabled: false,
      onPress: send("more")
    })
    expect(moreButton({ count: 20, loading: true, onMore: send("more") })).toMatchObject({
      label: "Loading more",
      disabled: true
    })
  })

  it("holds the space of three rows while loading", () => {
    expect(loadingRows).toHaveLength(3)
  })
})

describe("DataList on the web", () => {
  const draw = (loading: boolean) =>
    onWeb((h) =>
      web.DataList(h, { label: "Your courses", loading: loading, more: { count: 5, onMore: send("more") } }, [
        {
          key: "meno",
          title: "Plato's Meno",
          detail: "Next: Recollection",
          href: "/c/meno",
          ends: [h.span.children("Level 3"), h.span.children("Friday")]
        },
        { key: "euclid", title: "Euclid", ends: [h.span.children("Today")] },
        { key: "plain", title: "No ends" }
      ])
    )

  itOnWeb("lines each end up in the last columns, whatever the row has", function* () {
    const play = yield* draw(false)
    // Meno's level and day, then Euclid's day alone, under Meno's day.
    const columns = Locator.all(play.root.container, Locator.className("c-list-end")).map(
      (node) => node.attrs?.["style"]
    )
    expect(columns).toEqual(["--at:2", "--at:3", "--at:3"])
    yield* play.expect(HtmlLocator.role("link", { name: "Plato's Meno" })).toHaveAttributes({ href: "/c/meno" })
    yield* play.click(button("Show 5 more"))
    expect(play.root.model()).toEqual(["more"])
  })

  itOnWeb("says it's loading, and hides the stand-in rows", function* () {
    const play = yield* draw(true)
    yield* play.expect(HtmlLocator.role("status")).toHaveText("Loading")
    yield* play.expect(Locator.tag("ul")).toHaveAttributes({ "aria-hidden": "true" })
  })
})

describe("DataList on iOS", () => {
  const withRole = (role: string) =>
    Locator.make(`role ${role}`, (root) => Locator.elements(root).filter((node) => node.props?.["role"] === role))

  itOnPhone("is a list of list items on one sheet, each ruled off from the one above", function* () {
    const play = yield* onPhone((h) =>
      native.DataList(h, { label: "Your courses" }, [
        { key: "meno", title: "Plato's Meno", href: "/c/meno" },
        { key: "euclid", title: "Euclid" }
      ])
    )
    yield* play.expect(withRole("listitem")).toHaveCount(2)
    expect(play.root.get(withRole("list")).props).toMatchObject({ borderWidth: 1 })
    expect(play.root.all(withRole("listitem")).map(({ props }) => props?.["borderTopWidth"])).toEqual([undefined, 1])
  })
})
