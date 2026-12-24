import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import type { Exhibit } from "../src/core/exhibit.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"
import { alone, byId, casesOf, exhibitsIn, expectDeclared, play, type Shown, wordsOf } from "./support.ts"

const exhibits = await exhibitsIn("cont-corpus-")
const exhibitOf = (id: string): Exhibit => {
  const found = exhibits.find((exhibit) => exhibit.id === id)
  if (found === undefined) throw new Error(`No exhibit is called ${id}`)
  return found
}

describe("the course, source and reader exhibits", () => {
  it("are one for each component, with ids of their own", () => {
    expect(exhibits.map(({ id }) => id).sort()).toEqual([
      "add-source",
      "course-browser",
      "course-card",
      "passage",
      "passage-note",
      "reader",
      "report-course",
      "saved-beats",
      "share-course",
      "source-list",
      "sources-sheet",
      "start-course",
      "version-notice"
    ])
    for (const exhibit of exhibits) {
      expect(["Components", "Screens"]).toContain(exhibit.group)
      expect(exhibit.surfaces).toEqual(["web-desktop", "web-phone", "ios"])
      expectDeclared(exhibit)
    }
  })

  it.effect.each(byId(exhibits))("%s draws everywhere, in words that stand on their own", ([, exhibit]) =>
    Effect.gen(function* () {
      const check = (shown: Partial<Shown>, draw: typeof SurfaceView) =>
        Effect.map(wordsOf(exhibit, shown, draw), (text) => expect(text).not.toMatch(/undefined|null|NaN|\[object/))
      for (const theme of ["light", "dark"] as const) yield* check({ theme }, VariantSheet)
      for (const shown of casesOf(exhibit, "in every state")) yield* check(shown, SurfaceView)
    })
  )

  it.effect.each(["web-desktop", "ios"] as const)("selects a run of units with two presses, on %s", (surface) =>
    Effect.gen(function* () {
      const passage = yield* play(exhibitOf("passage"), { surface, state: "selecting" })
      const unit = (ref: string) => HtmlLocator.role("button", { name: new RegExp(`^Select ${ref}`) })
      const picked = { "aria-pressed": "true" }
      yield* passage.click(unit("82d"))
      yield* passage.click(unit("82b"))
      for (const ref of ["82b", "82c", "82d"]) yield* passage.expect(unit(ref)).toHaveAttributes(picked)
      yield* passage.expect(unit("82e")).toHaveAttributes({ "aria-pressed": "false" })
      yield* passage.click(HtmlLocator.role("button", { name: "Clear" }))
      yield* passage.expect(unit("82b")).toHaveAttributes({ "aria-pressed": "false" })
    }).pipe(alone)
  )

  it.effect.each(["web-desktop", "ios"] as const)("asks before it publishes, on %s", (surface) =>
    Effect.gen(function* () {
      const share = yield* play(exhibitOf("share-course"), { surface, state: "link" })
      const dialog = HtmlLocator.role("dialog")
      yield* share.click(HtmlLocator.role("radio", { name: /^Public/ }))
      yield* share.expect(dialog).toBeAbsent()
      yield* share.click(HtmlLocator.role("button", { name: "Publish" }))
      yield* share.expect(dialog).toExist()
      yield* share.click(Locator.inside(dialog, HtmlLocator.role("button", { name: "Publish" })))
      expect(share.root.text()).toContain("Sending it in.")
    }).pipe(alone)
  )
})
