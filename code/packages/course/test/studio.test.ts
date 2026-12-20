import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseVersion, SkillId } from "@tutor/domain"
import { inMemoryVectorIndex, localEmbedder } from "../src/embeddings/adapters.ts"
import { featureHash } from "../src/embeddings/featureHash.ts"
import { VectorIndex } from "../src/embeddings/port.ts"
import { toStoredText } from "../src/ingest/splitters.ts"
import { euclid } from "../src/seeds/library/euclid.ts"
import { EUCLID_BOOK_I } from "../src/seeds/texts/euclidText.ts"
import type { AuthoredBeat } from "../src/studio/beatPayload.ts"
import {
  indexSavedBeat,
  matchSavedBeats,
  reuseRateReport,
  SavedBeatReuse,
  serveSavedBeat,
  TOKENS_PER_BEAT
} from "../src/studio/savedBeats.ts"
import { ada, bob, catalogue, courseId, newSource, publishing } from "./support.ts"

const [v1, v2] = [CourseVersion.make(1), CourseVersion.make(2)]
const beatFor = (skill: string): AuthoredBeat => {
  const found = euclid.beats.find(({ skillId }) => skillId === skill)
  if (found === undefined) throw new Error(`No Euclid beat for ${skill}`)
  return found
}
const [prop1, prop4, prop32] = [beatFor("prop-1"), beatFor("prop-4"), beatFor("prop-32")]

/** A course with Euclid's skill map and Book I in it, still a draft at version 1. */
const withElements = Effect.gen(function* () {
  const store = yield* CourseStore
  const { description, skills, title } = euclid
  yield* store.createSharedCourse({ courseId, owner: ada, title, description, skills })
  const { referenceScheme, text } = toStoredText("euclid", EUCLID_BOOK_I)
  yield* store.addSource(newSource({ title: "Elements", referenceScheme, text }))
})

const engine = SavedBeatReuse.layer.pipe(Layer.provideMerge(catalogue()))
/** The same, with beats embedded by the local model into an index in memory. */
const withVectors = SavedBeatReuse.layer.pipe(
  Layer.provideMerge(catalogue()),
  Layer.provideMerge(Layer.mergeAll(localEmbedder(), inMemoryVectorIndex))
)

describe("saved beats", () => {
  it.effect("checks a beat against the texts and keeps it under its course, version, skill and kind, once", () =>
    Effect.gen(function* () {
      yield* withElements
      const first = yield* indexSavedBeat({ courseId, owner: ada, beat: prop1 })
      expect(first).toMatchObject({ added: true, kind: "Diagram", refs: ["Elements sec-4.1"] })
      expect(first.beat).toMatchObject({
        courseId,
        version: v1,
        skillId: prop1.skillId,
        title: prop1.title,
        pinned: true
      })
      const again = yield* indexSavedBeat({ courseId, owner: ada, beat: prop1 })
      expect(again.added).toBe(false)
      expect(again.beat.beatId).toBe(first.beat.beatId)
      const store = yield* CourseStore
      expect(yield* store.findBeats({ courseId, viewer: ada, skillId: prop1.skillId })).toHaveLength(1)
    }).pipe(Effect.provide(engine))
  )

  it.effect("refuses a misquotation, a citation to a passage that isn't there, and a scene the stage can't play", () =>
    Effect.gen(function* () {
      yield* withElements
      const misquoted = {
        ...prop1,
        says: [{ text: "“On a given line to construct a square.”", cite: "Elements sec-4.1" }]
      }
      const quote = yield* Effect.flip(indexSavedBeat({ courseId, owner: ada, beat: misquoted }))
      expect(quote._tag).toBe("CitationRejected")
      const missing = { ...prop1, says: [{ text: "As Euclid shows.", cite: "Elements sec-4.99" }] }
      expect((yield* Effect.flip(indexSavedBeat({ courseId, owner: ada, beat: missing })))._tag).toBe(
        "CitationRejected"
      )
      const unplayable = { ...prop4, scene: { ...prop4.scene, label: "x".repeat(500) } }
      const refused = yield* Effect.flip(indexSavedBeat({ courseId, owner: ada, beat: unplayable }))
      expect(refused._tag).toBe("BeatRefused")
      const store = yield* CourseStore
      expect(yield* store.findBeats({ courseId, viewer: ada })).toEqual([])
    }).pipe(Effect.provide(engine))
  )

  it.effect(
    "serves a saved beat for nothing, the closest and the pinned first, and never one from a later version",
    () =>
      Effect.gen(function* () {
        yield* withElements
        for (const beat of [prop1, prop4, prop32]) yield* indexSavedBeat({ courseId, owner: ada, beat })
        const store = yield* CourseStore
        yield* store.publishCourse(publishing())
        const request = { courseId, viewer: bob, version: v1, skillId: SkillId.make("prop-1") } as const
        const served = yield* serveSavedBeat(request)
        expect(served._tag).toBe("Reused")
        if (served._tag === "Reused") {
          expect(served.tokens).toBe(0)
          expect(served.match.payload.draft.scene._tag).toBe("Diagram")
          expect(served.match.sameVersion).toBe(true)
        }
        expect(yield* matchSavedBeats({ ...request, kind: "ArgumentMap" })).toEqual([])
        const asked = yield* matchSavedBeats({
          ...request,
          skillId: SkillId.make("prop-4"),
          query: "superposition of triangles"
        })
        expect(asked[0]?.similarity).toBeGreaterThan(0)
        const none = yield* serveSavedBeat({ ...request, skillId: SkillId.make("prop-48") })
        expect(none).toEqual({ _tag: "NeedsWriter", skillId: "prop-48", kind: null })

        // A beat saved to version 2 isn't shown to a learner still on version 1.
        yield* store.publishCourse(publishing({ summary: "Second", title: "Book I, read again" }))
        const later = { ...prop1, title: "A second look at I.1" }
        const saved = yield* indexSavedBeat({ courseId, owner: ada, beat: later })
        expect(saved.beat.version).toBe(v2)
        expect((yield* matchSavedBeats(request)).map(({ beat }) => beat.title)).not.toContain(later.title)
        const forV2 = yield* matchSavedBeats({ ...request, version: v2 })
        expect(forV2.map(({ beat, sameVersion }) => `${beat.title} ${sameVersion}`)).toEqual([
          "A second look at I.1 true",
          `${prop1.title} false`
        ])

        const report = yield* SavedBeatReuse.use((reuse) =>
          reuse.report({ courseId, viewer: ada, skills: euclid.skills.map(({ id }) => id) })
        )
        expect(report).toMatchObject({ requests: 2, reused: 1, written: 1, rate: 0.5, tokensSaved: TOKENS_PER_BEAT })
        expect(report.skills[0]?.skillId).toBe("prop-48")
        expect(report.coverage).toBeCloseTo(3 / euclid.skills.length, 5)
      }).pipe(Effect.provide(engine))
  )

  it.effect("puts a beat's words in the vector index when there is one", () =>
    Effect.gen(function* () {
      yield* withElements
      const { beat } = yield* indexSavedBeat({ courseId, owner: ada, beat: prop32 })
      const index = yield* VectorIndex
      const hits = yield* index.query({
        vector: featureHash("angles of a triangle two right angles"),
        topK: 1,
        filter: { kind: "beat" }
      })
      expect(hits.map(({ id }) => id)).toEqual([`beat:${beat.beatId}`])
      expect(hits[0]?.metadata).toMatchObject({ courseId, skillId: "prop-32" })
    }).pipe(Effect.provide(withVectors))
  )
})

describe("reuseRateReport", () => {
  it("counts what was served for nothing and lists first the skills that most need a saved beat", () => {
    const [a, b, c] = [SkillId.make("a"), SkillId.make("b"), SkillId.make("c")]
    const report = reuseRateReport(
      [
        { courseId: "x", skillId: a, kind: null, reused: true },
        { courseId: "x", skillId: b, kind: null, reused: false },
        { courseId: "x", skillId: b, kind: "Diagram", reused: false },
        { courseId: "x", skillId: a, kind: null, reused: true }
      ],
      new Set([a]),
      [a, b, c]
    )
    expect(report).toMatchObject({ requests: 4, reused: 2, written: 2, rate: 0.5, tokensSaved: 2 * TOKENS_PER_BEAT })
    expect(report.skills.map(({ skillId }) => skillId)).toEqual([b, a, c])
    expect(report.coverage).toBeCloseTo(1 / 3, 5)
    expect(reuseRateReport([]).rate).toBe(0)
  })
})
