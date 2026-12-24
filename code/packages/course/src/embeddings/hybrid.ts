import { Array as Arr, Effect, Layer } from "effect"
import { VectorIndex as TextVectors, VectorIndexFailed } from "../vectorIndex.ts"
import { inMemoryVectorIndex, localEmbedder } from "./adapters.ts"
import { Embedder, VectorIndex } from "./port.ts"

/** How many texts are embedded and written at once. */
const BATCH = 100

/**
 * The catalogue's own vector index, the one `CorpusSearchLive` fuses with full-text ranks, made from any `Embedder`
 * and any `VectorIndex`. Chunks are stored under their text's key and the model's name, so a query only meets vectors
 * the same model made, and a text shared by several courses is embedded once.
 */
export const textVectorsFrom = Layer.effect(
  TextVectors,
  Effect.gen(function* () {
    const embedder = yield* Embedder
    const index = yield* VectorIndex
    const { model } = embedder
    const embed = (texts: ReadonlyArray<string>) =>
      embedder.embed(texts).pipe(Effect.mapError((cause) => new VectorIndexFailed({ cause })))
    return TextVectors.of({
      upsert: Effect.fn("TextVectors.upsert")(function* (items) {
        yield* Effect.forEach(
          Arr.chunksOf(items, BATCH),
          (batch) =>
            Effect.flatMap(embed(batch.map(({ text }) => text)), (vectors) =>
              index.upsert(
                Arr.zipWith(batch, vectors, ({ id, textKey }, values) => ({
                  id,
                  values,
                  metadata: { kind: "chunk" as const, textKey, model }
                }))
              )
            ),
          { concurrency: 1 }
        )
        return "embedded" as const
      }),
      query: Effect.fn("TextVectors.query")(function* ({ limit, text, textKeys }) {
        const [vector] = yield* embed([text])
        if (vector === undefined || textKeys.length === 0) return []
        const hits = yield* index.query({ vector, topK: limit, filter: { kind: "chunk", model, textKeys } })
        return hits.map(({ id, score }) => ({ id, score }))
      })
    })
  })
)

/**
 * Search by meaning with nothing to set up: the feature-hash embedder over exact cosine in memory. Hybrid search runs
 * with it offline and in tests, and gives the same ranks every time.
 */
export const localTextVectors = textVectorsFrom.pipe(Layer.provide([localEmbedder(), inMemoryVectorIndex]))
