import { describe, expect, it } from "@effect/vitest"
import { TestOpenTuiEvents } from "@effect/ui-opentui/testing"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { at, named, open, pass } from "./support/app.ts"
import { type Answer, fakeTutor, refused } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const PASSAGE = "/api/courses/meno/sources/meno-text/passage"
const SEARCH = "/api/courses/meno/corpus/search"
const PUBLISH = "/api/catalogue/meno/publish"

const on = (url: string, answers: Record<string, Answer> = {}) => {
  const tutor = fakeTutor(answers)
  return { tutor, layer: at(url, tutor) }
}

const exactly = (words: string) => Locator.text(words, { exact: true })
const inside = (title: string, words: string) => Locator.inside(named(title), exactly(words))

/** The Meno as the catalogue has it, shared the way `visibility` says. */
const shared = (visibility: string, mine = true) => ({
  course: { ...wire.sharedCourse, courseId: "meno", title: "Plato's Meno", visibility, mine },
  sources: [],
  versions: []
})

describe("The sources", () => {
  it.effect("open with s in a session at the passage the beat cites, with the way into the Reader", () => {
    const { layer, tutor } = on("/sessions/meno", {
      "GET /api/courses/meno": () => wire.taught,
      "GET /api/courses/meno/stage": () => wire.session(wire.asksWords)
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("s")
      // The list of texts comes first, then the passage it names.
      yield* pass("1 second")
      yield* pass("1 second")
      // A place is read with the page around it, as the Reader reads it.
      expect(tutor.to("GET", PASSAGE).map(({ search }) => search.get("ref"))).toEqual(["80"])
      yield* play.expect(named("Meno 80d")).toExist()
      expect(play.root.text()).toContain("for a thing of whose nature you know nothing at all?")
      expect(play.root.all(Locator.attr("href", "/reader/meno/meno-text?ref=80d"))).toHaveLength(1)
      yield* play.pressKey("escape")
      yield* play.expect(named("Meno 80d")).toBeAbsent()
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("open with t on a course at the passage closest to its next skill", () => {
    const { layer, tutor } = on("/courses/meno", {
      [`GET ${SEARCH}`]: () => ({
        passages: [{ sourceId: "meno-text", ref: "80e", score: 0.9, snippet: "the point", title: "Meno" }]
      })
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("t")
      yield* pass("1 second")
      expect(tutor.to("GET", SEARCH).map(({ search }) => search.get("query"))).toEqual(["Meno's paradox"])
      expect(tutor.to("GET", PASSAGE).map(({ search }) => search.get("ref"))).toEqual(["80"])
      yield* play.expect(named("Meno 80e")).toExist()
      expect(play.root.all(Locator.attr("href", "/reader/meno/meno-text?ref=80e"))).toHaveLength(1)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect(
    "list the texts to open at their start when nothing points to a passage, and never say it isn't shared",
    () => {
      const { layer, tutor } = on("/courses/meno", { [`GET ${SEARCH}`]: () => ({ passages: [] }) })
      return Effect.gen(function* () {
        const play = yield* open
        yield* play.pressKey("t")
        yield* pass("1 second")
        expect(tutor.to("GET", PASSAGE)).toEqual([])
        expect(play.root.text()).toContain("Nothing here points to a passage")
        expect(play.root.text()).not.toContain("isn't shared")
        expect(play.root.all(Locator.attr("href", "/reader/meno/meno-text")).length).toBeGreaterThan(0)
      }).pipe(Effect.provide(layer), Effect.scoped)
    }
  )
})

describe("Sharing a course", () => {
  it.effect("shares it by link at once, and copies the link", () => {
    const { layer, tutor } = on("/courses/meno", {
      [`POST ${PUBLISH}`]: ({ body }) => ({ ...shared(JSON.parse(body).visibility).course })
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Who can learn from it")
      yield* play.click("Link only")
      yield* pass("1 second")
      expect(tutor.to("POST", PUBLISH).map(({ body }) => JSON.parse(body))).toEqual([
        { visibility: "link", rightsConfirmed: false }
      ])
      expect(play.root.text()).toContain("https://tutor.test/courses/meno")
      yield* play.click(exactly("Copy"))
      yield* pass("1 second")
      const host = yield* TestOpenTuiEvents.TestOpenTuiHost
      expect(host.clipboard.get("clipboard")).toBe("https://tutor.test/courses/meno")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("asks about the texts and once more before it goes public", () => {
    const { layer, tutor } = on("/courses/meno", {
      "GET /api/catalogue/meno": () => shared("link"),
      [`POST ${PUBLISH}`]: ({ body }) => ({ ...shared(JSON.parse(body).visibility).course })
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Public")
      yield* play.click("I have the right to share Meno")
      yield* play.click(exactly("Publish"))
      yield* play.expect(named("Publish Plato's Meno?")).toExist()
      expect(tutor.to("POST", PUBLISH)).toEqual([])
      yield* play.click(inside("Publish Plato's Meno?", "Publish"))
      yield* pass("1 second")
      expect(tutor.to("POST", PUBLISH).map(({ body }) => JSON.parse(body))).toEqual([
        { visibility: "public", rightsConfirmed: true }
      ])
      expect(play.root.text()).toContain("It's listed in Browse.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says why it wasn't listed when the server wants the texts' rights first", () => {
    const { layer } = on("/courses/meno", {
      [`POST ${PUBLISH}`]: () => refused(422, { _tag: "RightsNotConfirmed", courseId: "meno" })
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Public")
      yield* play.click(exactly("Publish"))
      yield* play.click(inside("Publish Plato's Meno?", "Publish"))
      yield* pass("1 second")
      expect(play.root.text()).toContain("It wasn't listed.")
      expect(play.root.text()).toContain("Publish again")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("isn't offered on a course someone else shared", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).not.toContain("Who can learn from it")
    }).pipe(
      Effect.provide(on("/courses/meno", { "GET /api/catalogue/meno": () => shared("public", false) }).layer),
      Effect.scoped
    )
  )
})
