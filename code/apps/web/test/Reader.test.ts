import { afterEach, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { vi } from "vitest"
import { button, heading, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

const meno = {
  source: {
    sourceId: "meno",
    title: "Meno",
    edition: "Oxford, 1903",
    translator: "Benjamin Jowett",
    licence: "Public domain",
    referenceScheme: "stephanus",
    includesOriginal: false,
    status: "ready",
    createdAt: "2026-12-01T09:00:00.000Z"
  },
  units: [
    { ref: "82a", text: "And can you tell me whether virtue is acquired by teaching or by practice?", original: null },
    { ref: "82b", text: "Come hither, boy. He is Greek, and speaks Greek, does he not?", original: null },
    { ref: "82c", text: "Tell me, boy, do you know that a figure like this is a square?", original: null }
  ]
}

const PATH = "/api/courses/logic/sources/meno"
const text = (words: string) => Locator.text(words, { exact: false })

/** What this browser keeps, so a note outlives the visit. */
const fakeStorage = () => {
  const stored = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value)
  })
  return stored
}

afterEach(() => void vi.unstubAllGlobals())

describe("Reader", () => {
  it.effect("shows the source with its facts, and jumps to a reference", () => {
    fakeStorage()
    const { layer } = open("/reader/logic/meno?ref=82b", { answers: { [PATH]: () => Response.json(meno) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Meno")).toExist()
      yield* play.expect(text("Benjamin Jowett")).toExist()
      yield* play.expect(button("Select 82b")).toHaveAttributes({ "aria-current": "location" })
      expect(play.root.head().title).toBe("Meno in Socratic tutor")
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.type(HtmlLocator.label("Jump to a reference, e.g. 82b"), "99z")
      yield* play.submit(HtmlLocator.label("Jump to a reference, e.g. 82b"))
      yield* play.expect(text("There's no 99z in this text.")).toExist()
      yield* play.type(HtmlLocator.label("Jump to a reference, e.g. 82b"), "82c")
      yield* play.submit(HtmlLocator.label("Jump to a reference, e.g. 82b"))
      yield* play.expect(button("Select 82c")).toHaveAttributes({ "aria-current": "location" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps a note on a passage in this browser", () => {
    const stored = fakeStorage()
    const { layer } = open("/reader/logic/meno", { answers: { [PATH]: () => Response.json(meno) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Select 82b"))
      yield* play.click(button("Add a note"))
      yield* play.type(HtmlLocator.label("Your note on 82b"), "The boy is a slave, and still he can learn.")
      yield* play.click(button("Save note"))
      yield* play.expect(text("The boy is a slave, and still he can learn.")).toExist()
      expect(JSON.parse(stored.get("tutor:marks:logic:meno") ?? "{}")).toEqual({
        highlights: [],
        notes: [{ ref: "82b", text: "The boy is a slave, and still he can learn." }]
      })
    }).pipe(Effect.provide(layer))
  })

  it.effect("says when the source isn't there", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Couldn't find this source")).toExist()
    }).pipe(
      Effect.provide(
        open("/reader/logic/meno", {
          answers: { [PATH]: () => Response.json({ _tag: "UnknownSource", sourceId: "meno" }, { status: 404 }) }
        }).layer
      )
    )
  )
})
