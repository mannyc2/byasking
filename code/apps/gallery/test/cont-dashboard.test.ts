import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"
import { byId, casesOf, exhibitsIn, expectDeclared, wordsOf } from "./support.ts"

const exhibits = await exhibitsIn("cont-dashboard-")

describe("the dashboard's exhibits", () => {
  it("each have their own id, listed in the gallery, in a group the list shows", () => {
    const ids = exhibits.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => !EXHIBITS.some((exhibit) => exhibit.id === id))).toEqual([])
    expect(exhibits.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
    expect(ids).toHaveLength(14)
  })

  it.each(byId(exhibits))("%s declares what it draws", (_, exhibit) => {
    expectDeclared(exhibit)
    expect(exhibit.surfaces).toEqual(["web-desktop", "web-phone", "ios"])
    expect(exhibit.renderNative).toBeDefined()
  })

  it.effect.each(byId(exhibits))(
    "%s draws every state and variant, on the web, a phone and iOS, light and dark",
    ([, exhibit]) =>
      Effect.gen(function* () {
        for (const shown of casesOf(exhibit)) {
          yield* wordsOf(exhibit, shown, SurfaceView)
          yield* wordsOf(exhibit, shown, VariantSheet)
        }
      })
  )
})
