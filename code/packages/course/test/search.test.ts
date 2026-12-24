import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { CourseId } from "@tutor/domain"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { cosine, type Embed, fuse, VectorIndex, VectorIndexFailed, type VectorizeBinding } from "../src/index.ts"
import { MENO_COURSE, seedMeno } from "./meno.ts"
import { ada, catalogue, courseId, embedBy, newCourse, newSource, query } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

/** Squares and sides, dying and being born, and not knowing: what the passage is about, whatever words it uses. */
const meaning = embedBy(
  ["square", "geometry", "shape", "feet", "line", "diagram"],
  ["immortal", "soul", "born", "afterlife", "reincarnation", "dying"],
  ["lazy", "idle", "sluggard"]
)
const hybrid = catalogue(VectorIndex.inMemory(meaning))
const refsFor = (text: string, limit = 5) =>
  Effect.gen(function* () {
    const { course } = yield* seedMeno(ada)
    const hits = yield* CorpusSearch.use((index) => index.search({ courseId: course.courseId, query: text, limit }))
    return hits.map(({ ref }) => ref)
  })

const test = testOver(catalogue())

describe("fuse", () => {
  it("puts what both rankings have above what only one has at its top", () => {
    const fused = fuse([
      ["a", "b", "c"],
      ["d", "b", "a"]
    ])
    expect(fused.map(([key]) => key)).toEqual(["a", "b", "d", "c"])
    expect(fused[0]?.[1]).toBeCloseTo(1 / 61 + 1 / 63)
  })
})

describe("CorpusSearch over Jowett's Meno", () => {
  test("finds a passage by its words, stemmed, with a snippet around them", function* () {
    const { course, source } = yield* seedMeno(ada)
    const search = yield* CorpusSearch
    const [first] = yield* search.search({ courseId: course.courseId, query: "Persephone's penalties", limit: 3 })
    expect(first).toMatchObject({ sourceId: source.sourceId, ref: "81b" })
    expect(first?.snippet).toContain("Persephone")
    expect(first?.score).toBeGreaterThan(0)
    // Asked in words the translation doesn't have, words alone find nothing.
    expect(yield* search.search({ courseId: course.courseId, query: "reincarnation", limit: 3 })).toEqual([])
  })

  it.effect("finds it by its meaning when the words aren't there", () =>
    Effect.gen(function* () {
      expect((yield* refsFor("reincarnation and the afterlife"))[0]).toMatch(/^81[bc]$/)
    }).pipe(Effect.provide(hybrid))
  )

  it.effect("ranks what words and meaning agree on first", () =>
    Effect.gen(function* () {
      // "sluggard" and "idle" are 81d's own words. The vectors put it first too.
      expect((yield* refsFor("idle sluggard"))[0]).toBe("81d")
      const [both] = yield* CorpusSearch.use((index) =>
        index.search({ courseId: MENO_COURSE.courseId, query: "idle sluggard", limit: 1 })
      )
      expect(both?.score).toBeCloseTo(2 / 61)
      expect(yield* query("SELECT DISTINCT embedding_status FROM chunks")).toEqual([{ embedding_status: "embedded" }])
    }).pipe(Effect.provide(hybrid))
  )

  it.effect("goes on with words alone when the vectors fail", () =>
    Effect.gen(function* () {
      expect((yield* refsFor("numerous attendants"))[0]).toBe("82b")
      expect(yield* query("SELECT DISTINCT embedding_status FROM chunks")).toEqual([{ embedding_status: "failed" }])
    }).pipe(
      Effect.provide(catalogue(VectorIndex.inMemory(() => Effect.fail(new VectorIndexFailed({ cause: "no model" })))))
    )
  )

  test("takes a question's punctuation for words, never for a query of its own", function* () {
    for (const odd of ['"', "NEAR(soul, 2)", "soul* OR text_key:x", "-soul", "(", "'; DROP TABLE chunks"]) {
      expect(Array.isArray(yield* refsFor(odd))).toBe(true)
    }
    expect((yield* refsFor('"soul" AND'))[0]).toMatch(/^81/)
  })
})

describe("CorpusSearch", () => {
  test("keeps to one course, and to the sources it is given", function* () {
    const [store, search] = [yield* CourseStore, yield* CorpusSearch]
    const other = CourseId.make("other")
    yield* store.createSharedCourse(newCourse)
    yield* store.createSharedCourse({ ...newCourse, courseId: other })
    const one = yield* store.addSource(newSource())
    const two = yield* store.addSource(newSource({ title: "Reply", text: "[80a] Virtue is a gift." }))
    yield* store.addSource(newSource({ courseId: other, text: "[80a] Virtue is nothing." }))
    const hits = yield* search.search({ courseId, query: "virtue", limit: 10 })
    expect(hits.map(({ sourceId }) => sourceId).toSorted()).toEqual(
      [one.source.sourceId, two.source.sourceId].toSorted()
    )
    const only = yield* search.search({ courseId, query: "virtue", limit: 10, sourceIds: [two.source.sourceId] })
    expect(only.map(({ sourceId }) => sourceId)).toEqual([two.source.sourceId])
    expect(yield* search.search({ courseId, query: "virtue", limit: 10, sourceIds: [] })).toEqual([])
  })

  test("ranks a long unit once, however many pieces it is stored in", function* () {
    const [store, search] = [yield* CourseStore, yield* CorpusSearch]
    yield* store.createSharedCourse(newCourse)
    const long = Array.from({ length: 900 }, (_, i) => `courage ${i}`).join(" ")
    const { source } = yield* store.addSource(newSource({ text: `[80a] ${long} [80b] Courage again.` }))
    const [stored] = yield* query<{ n: number }>("SELECT count(*) AS n FROM chunks")
    expect(stored?.n).toBeGreaterThan(3)
    const hits = yield* search.search({ courseId, query: "courage", limit: 10 })
    expect(hits.map(({ ref }) => ref).toSorted()).toEqual(["80a", "80b"])
    const { units } = yield* store.getPassage({
      courseId,
      viewer: ada,
      sourceId: source.sourceId,
      from: "80a",
      to: "80a"
    })
    expect(units).toEqual([{ ref: "80a", text: long, original: null }])
  })
})

describe("VectorIndex.vectorize", () => {
  it.effect("sends vectors with the text they're from, and asks only about the given ones", () =>
    Effect.gen(function* () {
      const asked: Array<unknown> = []
      const binding: VectorizeBinding = {
        upsert: (vectors) => {
          asked.push(vectors)
          return Promise.resolve({ mutationId: "1" })
        },
        query: (vector, options) => {
          asked.push({ vector, options })
          return Promise.resolve({ count: 1, matches: [{ id: "k1:000000", score: 0.9 }] })
        }
      }
      const index = yield* VectorIndex.use(Effect.succeed).pipe(
        Effect.provide(VectorIndex.vectorize(binding, embedBy(["soul"], ["square"])))
      )
      expect(yield* index.upsert([{ id: "k1:000000", textKey: "k1", text: "The soul" }])).toBe("embedded")
      expect(yield* index.query({ text: "a square", textKeys: ["k1", "k2"], limit: 500 })).toEqual([
        { id: "k1:000000", score: 0.9 }
      ])
      expect(asked).toEqual([
        [{ id: "k1:000000", values: [1, 0], metadata: { textKey: "k1" } }],
        { vector: [0, 1], options: { topK: 100, filter: { textKey: { $in: ["k1", "k2"] } } } }
      ])
    })
  )

  it.effect("embeds 100 texts at a time, and asks about 50 of them at a time", () =>
    Effect.gen(function* () {
      const [embedded, filters]: [Array<number>, Array<unknown>] = [[], []]
      const binding: VectorizeBinding = {
        upsert: () => Promise.resolve({ mutationId: "1" }),
        query: (_, options) => {
          filters.push(options?.filter)
          return Promise.resolve({ count: 0, matches: [] })
        }
      }
      const embed: Embed = (texts) => {
        embedded.push(texts.length)
        return Effect.succeed(texts.map(() => [1]))
      }
      const index = yield* VectorIndex.use(Effect.succeed).pipe(Effect.provide(VectorIndex.vectorize(binding, embed)))
      const textKeys = Array.from({ length: 90 }, (_, i) => `k${i}`)
      yield* index.upsert(Array.from({ length: 250 }, (_, i) => ({ id: `${i}`, textKey: "k0", text: "The soul" })))
      expect(embedded).toEqual([100, 100, 50])
      yield* index.query({ text: "a soul", textKeys, limit: 3 })
      expect(filters).toEqual([{ textKey: { $in: textKeys.slice(0, 50) } }, { textKey: { $in: textKeys.slice(50) } }])
    })
  )

  it("compares by direction, not by length", () => {
    expect(cosine([1, 1], [4, 4])).toBeCloseTo(1)
    expect(cosine([1, 0], [0, 1])).toBe(0)
    expect(cosine([0, 0], [1, 1])).toBe(0)
  })
})
