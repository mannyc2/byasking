import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { VariantSheet } from "../src/frame/SurfaceView.ts"
import { alone, byId, casesOf, exhibitsIn, expectDeclared, expectReadable, play, wordsOf } from "./support.ts"

const exhibits = await exhibitsIn("cont-session-")

describe("the session's exhibits", () => {
  it("have ids of their own, in groups the gallery lists", () => {
    const ids = exhibits.map(({ id }) => id)
    // The gallery may list these too, so only another exhibit under the same id is a clash.
    const clashes = EXHIBITS.filter(({ id, title }) => exhibits.some((own) => own.id === id && own.title !== title))
    expect(exhibits).toHaveLength(18)
    expect(new Set(ids).size).toBe(ids.length)
    expect(clashes).toEqual([])
    expect(exhibits.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
  })

  it.each(byId(exhibits))("%s declares what it draws", (_, exhibit) => {
    expectDeclared(exhibit)
    expect([...exhibit.surfaces].sort()).toEqual(["ios", "mcp-inline", "web-desktop", "web-phone"])
    expect(exhibit.renderNative).toBeDefined()
  })

  it.effect.each(byId(exhibits))(
    "%s draws in every state and variant, on every surface, in light and dark",
    ([, exhibit]) =>
      Effect.gen(function* () {
        for (const shown of casesOf(exhibit, "in every state")) {
          yield* alone(
            Effect.gen(function* () {
              const page = yield* play(exhibit, shown)
              expectReadable(page.root.text(), JSON.stringify(shown))
              yield* page.expect(Locator.tag("iframe")).toBeAbsent()
            })
          )
        }
      }),
    60_000
  )

  it.effect.each(byId(exhibits))("%s lays out its sheet in light and dark", ([, exhibit]) =>
    Effect.gen(function* () {
      for (const theme of ["light", "dark"] as const) {
        const text = yield* wordsOf(exhibit, { theme }, VariantSheet)
        for (const { label } of exhibit.states) expect(text).toContain(label)
      }
    })
  )
})
