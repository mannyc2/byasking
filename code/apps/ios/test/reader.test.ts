import { describe, expect, it } from "@effect/vitest"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId } from "@tutor/domain"
import { Effect, Option } from "effect"
import { Locator } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { Preferences } from "../src/services/storage.ts"
import { button, goTo, named, openApp } from "./support/phone.ts"
import { adasPhone, atMorning, felt, MENO_PATH, press, refused, separatorsIn, text, topOf } from "./support/records.ts"

const KEY = "tutor:marks:logic:meno"
const meno = (ref?: string) =>
  IosRoute.Reader({
    params: { courseId: CourseId.make("logic"), sourceId: SourceId.make("meno") },
    search: ref === undefined ? {} : { ref }
  })

const JUMP = "Jump to a reference, e.g. 82b"

/** The reference beside a unit, drawn bold where the reader is. */
/** A reference in the margin is centred there, which tells it from the same words in a button. */
const isCurrent = (
  play: { readonly root: { readonly all: (locator: Locator.Locator) => ReadonlyArray<unknown> } },
  ref: string
) =>
  play.root.all(Locator.text(ref)).some((node) => {
    const props: unknown = Reflect.get(Object(node), "props")
    return (
      typeof props === "object" &&
      props !== null &&
      Reflect.get(props, "fontWeight") === "600" &&
      Reflect.get(props, "textAlign") === "center"
    )
  })

/** What the phone keeps for the source, as JSON. */
const kept = Effect.map(
  Effect.flatMap(Preferences, (preferences) => preferences.get(KEY)),
  (saved) => JSON.parse(Option.getOrElse(saved, () => "{}"))
)

describe("ReaderScreen", () => {
  it.effect("shows the source with its facts at the link's reference, and jumps to another", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno("82b"))
      yield* play.expect(Locator.text("Meno")).toExist()
      yield* play.expect(text("Benjamin Jowett")).toExist()
      yield* play.expect(button("Select 82b")).toExist()
      expect(isCurrent(play, "82b")).toBe(true)
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.fire(named(JUMP), "input", { value: "99z" })
      yield* play.fire(named(JUMP), "submit", { value: "99z" })
      yield* play.expect(text("There's no 99z in this text.")).toExist()
      yield* play.fire(named(JUMP), "input", { value: "82c" })
      yield* play.fire(named(JUMP), "submit", { value: "82c" })
      yield* play.expect(text("There's no 99z")).toBeAbsent()
      expect(isCurrent(play, "82c")).toBe(true)
      expect(isCurrent(play, "82b")).toBe(false)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("keeps a note on a passage on this phone", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno())
      yield* press(button("Select 82b"))(play)
      yield* press(button("Add a note"))(play)
      yield* play.fire(named("Your note on 82b"), "input", { value: "The boy is a slave, and still he can learn." })
      yield* press(button("Save note"))(play)
      yield* play.expect(text("The boy is a slave, and still he can learn.")).toExist()
      expect(yield* kept).toEqual({
        highlights: [],
        notes: [{ ref: "82b", text: "The boy is a slave, and still he can learn." }]
      })
      expect(yield* felt).toContain("select")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("highlights a passage, and shows the marks it kept the next time", () => {
    const before = { highlights: [], notes: [{ ref: "82c", text: "A square, and its diagonal." }] }
    const { layer } = adasPhone({}, { [KEY]: JSON.stringify(before) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno())
      yield* play.expect(text("A square, and its diagonal.")).toExist()
      yield* press(button("Select 82a"))(play)
      yield* press(button("Highlight"))(play)
      const saved = yield* kept
      expect(saved.notes).toEqual(before.notes)
      expect(saved.highlights).toHaveLength(1)
      expect(saved.highlights[0].ref).toBe("82a")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("shows the picked passage in a sheet", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno())
      yield* press(button("Select 82c"))(play)
      const once = play.root.all(text("do you know that a figure like this is a square?")).length
      yield* press(button("Show in a sheet"))(play)
      expect(play.root.all(text("do you know that a figure like this is a square?")).length).toBeGreaterThan(once)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("goes back to the screen it was opened from", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno())
      yield* play.expect(Locator.text("Meno")).toExist()
      yield* press(button("Course"))(play)
      expect(topOf(play)?._tag).toBe("Today")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("says when the source isn't there", () => {
    const { layer } = adasPhone({ [MENO_PATH]: () => refused(404) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(meno())
      yield* play.expect(text("Couldn't find this source")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
