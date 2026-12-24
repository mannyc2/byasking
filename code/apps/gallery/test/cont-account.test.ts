import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import type { SurfaceId } from "../src/core/surfaces.ts"
import { VariantSheet } from "../src/frame/SurfaceView.ts"
import { alone, byId, casesOf, exhibitsDir, exhibitsIn, expectDeclared, play, wordsOf } from "./support.ts"

const exhibits = await exhibitsIn("cont-account-")
const surfaces = ["web-desktop", "web-phone", "ios"] as const

describe("the account exhibits", () => {
  it("are every one the account files define, each with its own id", () => {
    const defined = readdirSync(exhibitsDir)
      .filter((name) => name.startsWith("cont-account-"))
      .flatMap(
        (name) => readFileSync(new URL(name, exhibitsDir), "utf8").match(/(?<=id: ")cont-account-[a-z-]+(?=")/g) ?? []
      )
    const listed = exhibits.map(({ id }) => id)
    expect(listed).toHaveLength(17)
    expect(new Set(listed).size).toBe(listed.length)
    expect([...defined].sort()).toEqual([...listed].sort())
  })

  it.each(byId(exhibits))("%s is drawn for the web and for iOS, among the components or the screens", (_, exhibit) => {
    expect(["Components", "Screens"]).toContain(exhibit.group)
    expect(exhibit.surfaces).toEqual(surfaces)
    expect(exhibit.renderNative).toBeDefined()
    expectDeclared(exhibit)
  })

  it.effect.each(byId(exhibits))(
    "%s draws in every state and variant, on every surface, light and dark",
    ([, exhibit]) => Effect.forEach(casesOf(exhibit), (shown) => wordsOf(exhibit, shown), { discard: true }),
    60_000
  )

  it.effect.each(byId(exhibits.filter(({ coversPage }) => coversPage !== true)))(
    "%s lays out every state and variant on one sheet, light and dark",
    ([, exhibit]) =>
      Effect.gen(function* () {
        for (const theme of ["light", "dark"] as const) {
          const text = yield* wordsOf(exhibit, { theme }, VariantSheet)
          for (const state of exhibit.states) expect(text).toContain(state.label)
        }
      }),
    60_000
  )
})

describe("pressing inside an account exhibit", () => {
  const start = (id: string, surface: SurfaceId, state: string) => {
    const exhibit = exhibits.find((each) => each.id === id)
    return exhibit === undefined ? Effect.die(`No exhibit is called ${id}`) : play(exhibit, { surface, state })
  }

  it.effect.each(surfaces)("moves the consent page to approving, on %s", (surface) =>
    Effect.gen(function* () {
      const page = yield* start("cont-account-consent", surface, "idle")
      yield* page.click(HtmlLocator.role("button", { name: "Approve" }))
      // A busy button rests, and the iOS frame draws a resting button without its role: its words show the change.
      expect(page.root.text()).toContain("Approving")
    }).pipe(alone)
  )

  it.effect.each(surfaces)("sends a sign-in link from a typed address, on %s", (surface) =>
    Effect.gen(function* () {
      const page = yield* start("cont-account-sign-in", surface, "typing")
      yield* page.click(HtmlLocator.role("button", { name: "Email me a link" }))
      expect(page.root.text()).toContain("Sending link")
    }).pipe(alone)
  )

  it.effect.each(surfaces)("asks for a fresh sign-in before deleting the account, on %s", (surface) =>
    Effect.gen(function* () {
      const page = yield* start("cont-account-delete-account", surface, "stepUp")
      yield* page.click(HtmlLocator.role("button", { name: "Send link" }))
      expect(page.root.text()).toContain("Check your email")
    }).pipe(alone)
  )
})
