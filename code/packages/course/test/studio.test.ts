import { describe, expect } from "@effect/vitest"
import { Effect } from "effect"
import { storedText } from "@tutor/core/corpus/markings"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseVersion } from "@tutor/domain"
import { euclid } from "../src/seeds/library/euclid.ts"
import { EUCLID_BOOK_I } from "../src/seeds/texts/euclidText.ts"
import type { AuthoredBeat } from "../src/studio/beatPayload.ts"
import { saveCheckedBeat } from "../src/studio/savedBeats.ts"
import { ada, catalogue, courseId, newSource } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const beatFor = (skill: string): AuthoredBeat => {
  const found = euclid.beats.find(({ skillId }) => skillId === skill)
  if (found === undefined) throw new Error(`No Euclid beat for ${skill}`)
  return found
}
const [prop1, prop4] = [beatFor("prop-1"), beatFor("prop-4")]
const save = (beat: AuthoredBeat) => saveCheckedBeat({ courseId, owner: ada, beat })

/** A course with Euclid's skill map and Book I in it, still a draft at version 1. */
const withElements = Effect.gen(function* () {
  const store = yield* CourseStore
  const { description, skills, title } = euclid
  yield* store.createSharedCourse({ courseId, owner: ada, title, description, skills })
  yield* store.addSource(newSource({ title: "Elements", ...storedText("euclid", EUCLID_BOOK_I) }))
})

const test = testOver(catalogue())

describe("saved beats", () => {
  test("checks a beat against the texts and keeps it under its course, version and skill, once", function* () {
    yield* withElements
    const first = yield* save(prop1)
    expect(first.added).toBe(true)
    expect(first.beat).toMatchObject({
      courseId,
      version: CourseVersion.make(1),
      skillId: prop1.skillId,
      title: prop1.title,
      refs: ["Elements sec-4.1"],
      payload: { kind: "Diagram", draft: { title: prop1.title } },
      pinned: true
    })
    const again = yield* save(prop1)
    expect(again.added).toBe(false)
    expect(again.beat.beatId).toBe(first.beat.beatId)
    const store = yield* CourseStore
    expect(yield* store.findBeats({ courseId, viewer: ada, skillId: first.beat.skillId })).toHaveLength(1)
  })

  test("refuses a misquotation, a citation to a passage that isn't there, and a scene the stage can't play", function* () {
    yield* withElements
    const misquoted = {
      ...prop1,
      says: [{ text: "“On a given line to construct a square.”", cite: "Elements sec-4.1" }]
    }
    const quote = yield* Effect.flip(save(misquoted))
    expect(quote._tag).toBe("CitationRejected")
    const missing = { ...prop1, says: [{ text: "As Euclid shows.", cite: "Elements sec-4.99" }] }
    expect((yield* Effect.flip(save(missing)))._tag).toBe("CitationRejected")
    const unplayable = { ...prop4, scene: { ...prop4.scene, label: "x".repeat(500) } }
    const refused = yield* Effect.flip(save(unplayable))
    expect(refused._tag).toBe("BeatRefused")
    const store = yield* CourseStore
    expect(yield* store.findBeats({ courseId, viewer: ada })).toEqual([])
  })
})
