import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Redacted } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId } from "@tutor/domain"
import {
  BGE_BASE,
  inMemoryVectorIndex,
  localEmbedder,
  vectorizeIndex,
  type VectorizeIndexBinding,
  workersAiEmbedder,
  workersAiHttpEmbedder
} from "../src/embeddings/adapters.ts"
import { featureHash, LOCAL_DIMENSIONS } from "../src/embeddings/featureHash.ts"
import { localTextVectors } from "../src/embeddings/hybrid.ts"
import { Embedder, type VectorRecord, VectorIndex } from "../src/embeddings/port.ts"
import { VectorIndex as TextVectors } from "../src/vectorIndex.ts"
import { cosine } from "../src/vectorIndex.ts"
import { EUCLID_BOOK_I } from "../src/seeds/texts/euclidText.ts"
import { toStoredText } from "../src/ingest/splitters.ts"
import { ada, catalogue, courseId, newCourse, newSource } from "./support.ts"
import { test } from "../../domain/test/effectTest.ts"

const [plato, euclid] = [CourseId.make("plato"), CourseId.make("euclid")]
const record = (id: string, text: string, courseId = plato): VectorRecord => ({
  id,
  values: featureHash(text),
  metadata: { kind: "chunk", textKey: id, model: "local", courseId }
})

describe("the feature-hash embedder", () => {
  it("gives the same unit vector every time, and closer vectors to closer texts", () => {
    const a = featureHash("Virtue is knowledge, says Socrates.")
    expect(a).toEqual(featureHash("Virtue is knowledge, says Socrates."))
    expect(a.length).toBe(LOCAL_DIMENSIONS)
    expect(Math.hypot(...a)).toBeCloseTo(1, 6)
    const near = cosine(a, featureHash("Socrates says that virtue is a kind of knowledge"))
    const far = cosine(a, featureHash("The square on the hypotenuse equals the squares on the sides"))
    expect(near).toBeGreaterThan(far + 0.2)
    // A misspelling keeps most of a word's trigrams.
    expect(cosine(featureHash("hypotenuse"), featureHash("hypotenuze"))).toBeGreaterThan(0.4)
    expect(featureHash("").every((x) => x === 0)).toBe(true)
  })

  it.effect("serves as an Embedder with its model's name and size", () =>
    Effect.gen(function* () {
      const { dimensions, embed, model } = yield* Embedder
      expect([model, dimensions]).toEqual(["local/feature-hash-v1/64", 64])
      expect((yield* embed(["one", "two"])).map((vector) => vector.length)).toEqual([64, 64])
    }).pipe(Effect.provide(localEmbedder(64)))
  )
})

describe("the in-memory vector index", () => {
  it.effect("ranks by exact cosine, filters by metadata, and deletes a course's vectors", () =>
    Effect.gen(function* () {
      const index = yield* VectorIndex
      yield* index.upsert([
        record("virtue", "virtue is knowledge and can be taught"),
        record("square", "the square on the diagonal is double", euclid),
        record("teach", "whether virtue can be taught")
      ])
      const hits = yield* index.query({ vector: featureHash("can virtue be taught"), topK: 2 })
      expect(hits.map(({ id }) => id).toSorted()).toEqual(["teach", "virtue"])
      const filtered = yield* index.query({ vector: featureHash("virtue"), topK: 5, filter: { textKeys: ["teach"] } })
      expect(filtered.map(({ id }) => id)).toEqual(["teach"])
      expect(yield* index.deleteByCourse(plato)).toBe(2)
      expect((yield* index.query({ vector: featureHash("virtue square"), topK: 5 })).map(({ id }) => id)).toEqual([
        "square"
      ])
    }).pipe(Effect.provide(inMemoryVectorIndex))
  )
})

/** Vectorize as a test sees it: ids, vectors and metadata, with `$eq` and `$in` filters. */
const fakeVectorize = () => {
  const held = new Map<string, { readonly values: ReadonlyArray<number>; readonly metadata: Record<string, string> }>()
  const filters: Array<unknown> = []
  const matches = (
    metadata: Record<string, string>,
    filter: Record<string, { $eq?: string; $in?: ReadonlyArray<string> }>
  ) =>
    Object.entries(filter).every(
      ([field, { $eq, $in }]) =>
        ($eq === undefined || metadata[field] === $eq) && ($in === undefined || $in.includes(metadata[field] ?? ""))
    )
  const binding: VectorizeIndexBinding = {
    upsert: async (vectors) => {
      for (const { id, metadata, values } of vectors)
        held.set(id, { values: Array.from(values), metadata: (metadata ?? {}) as Record<string, string> })
      return { mutationId: "m" }
    },
    deleteByIds: async (ids) => {
      for (const id of ids) held.delete(id)
      return { mutationId: "d" }
    },
    query: async (vector, options) => {
      filters.push(options?.filter)
      const filter = (options?.filter ?? {}) as Record<string, { $eq?: string; $in?: ReadonlyArray<string> }>
      const found = Array.from(held)
        .filter(([, { metadata }]) => matches(metadata, filter))
        .map(([id, { metadata, values }]) => ({ id, metadata, score: cosine(Array.from(vector), values) }))
        .toSorted((a, b) => b.score - a.score)
        .slice(0, options?.topK ?? 5)
      return { matches: found, count: found.length }
    }
  }
  return { binding, held, filters }
}

describe("the Vectorize adapter", () => {
  it.effect("stores metadata Vectorize can index, filters by it, and deletes a course by listing its ids", () => {
    const fake = fakeVectorize()
    return Effect.gen(function* () {
      const index = yield* VectorIndex
      const keys = Array.from({ length: 90 }, (_, i) => `key-${i}`)
      yield* index.upsert([...keys.map((key) => record(key, `text ${key}`)), record("other", "text other", euclid)])
      expect(fake.held.get("key-1")?.metadata).toEqual({
        kind: "chunk",
        textKey: "key-1",
        model: "local",
        courseId: "plato"
      })
      const hits = yield* index.query({
        vector: featureHash("text key-7"),
        topK: 3,
        filter: { kind: "chunk", textKeys: keys }
      })
      expect(hits).toHaveLength(3)
      // 90 keys go as three filters of at most 40, since Vectorize's filter has a size limit.
      expect(fake.filters).toHaveLength(3)
      expect(fake.filters[0]).toMatchObject({ kind: { $eq: "chunk" }, textKey: { $in: keys.slice(0, 40) } })
      expect(yield* index.deleteByCourse(plato)).toBe(90)
      expect(Array.from(fake.held.keys())).toEqual(["other"])
    }).pipe(Effect.provide(vectorizeIndex(fake.binding, LOCAL_DIMENSIONS)))
  })
})

describe("Workers AI", () => {
  it.effect("embeds through the binding in batches of 100, and refuses vectors of the wrong size", () => {
    const calls: Array<number> = []
    const ai = {
      run: async (_model: string, { text }: { text: Array<string> }) => {
        calls.push(text.length)
        return { shape: [text.length, 4], data: text.map((one) => [one.length, 0, 0, 1]) }
      }
    }
    return Effect.gen(function* () {
      const { embed, model } = yield* Embedder
      expect(model).toBe(BGE_BASE)
      const vectors = yield* embed(Array.from({ length: 250 }, (_, i) => "x".repeat(i % 7)))
      expect(vectors).toHaveLength(250)
      expect(calls).toEqual([100, 100, 50])
      const wrong = yield* Effect.flip(
        Embedder.use((embedder) => embedder.embed(["a"])).pipe(Effect.provide(workersAiEmbedder(ai, BGE_BASE, 768)))
      )
      expect(wrong._tag).toBe("EmbedderError")
    }).pipe(Effect.provide(workersAiEmbedder(ai, BGE_BASE, 4)))
  })

  it.effect("embeds over the REST API with the token as a bearer, and says when it answers in another shape", () => {
    const seen: Array<{ url: string; auth: string | undefined }> = []
    const http = (body: unknown) =>
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) => {
          seen.push({ url: request.url, auth: request.headers.authorization })
          return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(body)))
        })
      )
    const embedder = workersAiHttpEmbedder({ accountId: "acct", apiToken: Redacted.make("tok"), dimensions: 2 })
    return Effect.gen(function* () {
      const good = yield* Embedder.use((one) => one.embed(["a", "b"])).pipe(
        Effect.provide(
          embedder.pipe(
            Layer.provide(
              http({
                success: true,
                result: {
                  shape: [2, 2],
                  data: [
                    [1, 0],
                    [0, 1]
                  ]
                }
              })
            )
          )
        )
      )
      expect(good).toEqual([
        [1, 0],
        [0, 1]
      ])
      expect(seen[0]).toEqual({
        url: `https://api.cloudflare.com/client/v4/accounts/acct/ai/run/${BGE_BASE}`,
        auth: "Bearer tok"
      })
      const odd = yield* Effect.flip(
        Embedder.use((one) => one.embed(["a"])).pipe(
          Effect.provide(embedder.pipe(Layer.provide(http({ errors: ["no"] }))))
        )
      )
      expect(odd.reason).toBe("it answered in another shape")
    })
  })
})

describe("hybrid search", () => {
  /** Book I in a course, and what a search for `query` finds in it with these vectors. */
  const searchEuclid = (vectors: Layer.Layer<TextVectors>, query: string) =>
    Effect.gen(function* () {
      const store = yield* CourseStore
      yield* store.createSharedCourse(newCourse)
      const { referenceScheme, text } = toStoredText("euclid", EUCLID_BOOK_I)
      yield* store.addSource(newSource({ title: "Elements", referenceScheme, text }))
      const hits = yield* CorpusSearch.use((search) => search.search({ courseId, query, limit: 3 }))
      return hits.map(({ ref }) => ref)
    }).pipe(Effect.provide(catalogue(vectors)))

  test("finds a passage by meaning when no word of the question is spelled as the text spells it", function* () {
    // Def. I.20 names the isosceles triangle. Full-text search alone finds nothing for these spellings.
    expect(yield* searchEuclid(TextVectors.none, "isoceles triangels")).toEqual([])
    expect(yield* searchEuclid(localTextVectors, "isoceles triangels")).toContain("sec-1.20")
    expect((yield* searchEuclid(localTextVectors, "paralel strait lines"))[0]).toBe("sec-4.27")
    // Words spelled right still find their passage, ranked by both.
    expect(yield* searchEuclid(localTextVectors, "isosceles triangles base angles")).toContain("sec-4.5")
    expect(ada).toBeDefined()
  })

  it.effect("embeds a text once however many courses share it", () =>
    Effect.gen(function* () {
      const vectors = yield* TextVectors
      expect(yield* vectors.upsert([{ id: "k:0", textKey: "k", text: "virtue" }])).toBe("embedded")
      expect(yield* vectors.query({ text: "virtue", limit: 1, textKeys: ["k"] })).toEqual([
        { id: "k:0", score: expect.any(Number) }
      ])
      expect(yield* vectors.query({ text: "virtue", limit: 1, textKeys: [] })).toEqual([])
    }).pipe(Effect.provide(localTextVectors))
  )
})
