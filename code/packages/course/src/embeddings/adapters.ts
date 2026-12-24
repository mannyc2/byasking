import { Array as Arr, Effect, Layer, Order, Redacted, Ref, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { cosine } from "../vectorIndex.ts"
import { featureHash, LOCAL_DIMENSIONS, LOCAL_MODEL } from "./featureHash.ts"
import {
  Embedder,
  EmbedderError,
  passes,
  type Vector,
  type VectorFilter,
  type VectorHit,
  VectorIndex,
  VectorIndexFailed,
  type VectorMetadata,
  type VectorRecord
} from "./port.ts"

/** Workers AI's English embedding model: 768 numbers a text, and at most 100 texts a call. */
export const BGE_BASE = "@cf/baai/bge-base-en-v1.5"
export const BGE_DIMENSIONS = 768
const AI_BATCH = 100

/** The part of a Workers AI binding used here. Wrap `env.AI` as `{ run: (model, inputs) => env.AI.run(model, inputs) }`. */
export interface WorkersAiBinding {
  readonly run: (model: string, inputs: { readonly text: Array<string> }) => Promise<unknown>
}

const Embeddings = Schema.Struct({ data: Schema.Array(Schema.Array(Schema.Finite)) })
const decodeEmbeddings = Schema.decodeUnknownEffect(Embeddings)
const RestAnswer = Schema.Struct({ success: Schema.Boolean, result: Embeddings })

/** Embeds in batches the model takes, and checks that each text got one vector of the model's size. */
const batched = (
  model: string,
  dimensions: number,
  call: (batch: Array<string>) => Effect.Effect<ReadonlyArray<Vector>, EmbedderError>
) =>
  Effect.fn("Embedder.embed")(function* (texts: ReadonlyArray<string>) {
    const vectors = (yield* Effect.forEach(Arr.chunksOf(texts, AI_BATCH), (batch) => call([...batch]), {
      concurrency: 1
    })).flat()
    if (vectors.length !== texts.length || vectors.some((vector) => vector.length !== dimensions)) {
      const reason = `${vectors.length} vectors came back for ${texts.length} texts, not all ${dimensions} long`
      return yield* new EmbedderError({ model, reason })
    }
    return vectors
  })

/** The deterministic feature-hash embedder: no network and no keys, for tests, offline work and a first index. */
export const localEmbedder = (dimensions: number = LOCAL_DIMENSIONS) =>
  Layer.succeed(
    Embedder,
    Embedder.of({
      model: `${LOCAL_MODEL}/${dimensions}`,
      dimensions,
      embed: (texts) => Effect.succeed(texts.map((text) => featureHash(text, dimensions)))
    })
  )

/** Workers AI through the Worker's `AI` binding. */
export const workersAiEmbedder = (
  ai: WorkersAiBinding,
  model: string = BGE_BASE,
  dimensions: number = BGE_DIMENSIONS
) =>
  Layer.succeed(
    Embedder,
    Embedder.of({
      model,
      dimensions,
      embed: batched(model, dimensions, (text) =>
        Effect.tryPromise({
          try: () => ai.run(model, { text }),
          catch: (cause) => new EmbedderError({ model, reason: "the binding failed", cause })
        }).pipe(
          Effect.flatMap(decodeEmbeddings),
          Effect.map(({ data }) => data),
          Effect.catchTag("SchemaError", (cause) =>
            Effect.fail(new EmbedderError({ model, reason: "it answered in another shape", cause }))
          )
        )
      )
    })
  )

/** Workers AI over its REST API, for a server outside Cloudflare. The token needs the Workers AI read permission. */
export const workersAiHttpEmbedder = (options: {
  readonly accountId: string
  readonly apiToken: Redacted.Redacted<string>
  readonly model?: string | undefined
  readonly dimensions?: number | undefined
}) =>
  Layer.effect(
    Embedder,
    Effect.gen(function* () {
      const { accountId, apiToken, dimensions = BGE_DIMENSIONS, model = BGE_BASE } = options
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`
      const call = (text: Array<string>) =>
        HttpClientRequest.post(url).pipe(
          HttpClientRequest.bearerToken(Redacted.value(apiToken)),
          HttpClientRequest.bodyJsonUnsafe({ text }),
          http.execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(RestAnswer)),
          Effect.flatMap(({ result, success }) =>
            success
              ? Effect.succeed(result.data)
              : Effect.fail(new EmbedderError({ model, reason: "it said it failed" }))
          ),
          Effect.catchTags({
            HttpClientError: (cause) => Effect.fail(new EmbedderError({ model, reason: "the request failed", cause })),
            SchemaError: (cause) =>
              Effect.fail(new EmbedderError({ model, reason: "it answered in another shape", cause }))
          })
        )
      return Embedder.of({ model, dimensions, embed: batched(model, dimensions, call) })
    })
  )

const closestFirst = Order.mapInput(Order.flip(Order.Number), (hit: VectorHit) => hit.score)

/** Exact cosine similarity over every vector in memory: for tests, local tools and small catalogues. */
export const inMemoryVectorIndex = Layer.effect(
  VectorIndex,
  Effect.gen(function* () {
    const held = yield* Ref.make<ReadonlyMap<string, VectorRecord>>(new Map())
    return VectorIndex.of({
      upsert: (records) =>
        Ref.update(held, (all) => new Map([...all, ...records.map((record) => [record.id, record] as const)])),
      query: ({ filter, topK, vector }) =>
        Effect.map(Ref.get(held), (all) => {
          const hits = Array.from(all.values())
            .filter(({ metadata }) => passes(metadata, filter))
            .map(({ id, metadata, values }) => ({ id, metadata, score: cosine(vector, values) }))
            .filter(({ score }) => score > 0)
          return Arr.take(Arr.sort(hits, closestFirst), topK)
        }),
      deleteByCourse: (courseId) =>
        Ref.modify(held, (all) => {
          const kept = new Map(Array.from(all).filter(([, { metadata }]) => metadata.courseId !== courseId))
          return [all.size - kept.size, kept] as const
        })
    })
  })
)

/** The part of Cloudflare's `Vectorize` binding used here. */
export type VectorizeIndexBinding = Pick<Vectorize, "query" | "upsert" | "deleteByIds">

/** Vectorize takes at most this many vectors in one upsert, and gives at most this many matches with metadata. */
const UPSERT_BATCH = 1000
const MAX_MATCHES = 50
/** Vectorize's filter takes 2048 bytes; a text key is 35 of them. */
const FILTER_KEYS = 40
/** Deletes are applied a little later, so a listing can show one again. Past this many rounds, give up and report. */
const DELETE_ROUNDS = 40

const metadataFilter = ({ textKeys: _keys, ...rest }: VectorFilter, keys: ReadonlyArray<string> | undefined) => {
  const fields = Object.entries(rest).filter((entry): entry is [string, string] => entry[1] !== undefined)
  return {
    ...Object.fromEntries(fields.map(([field, value]) => [field, { $eq: value }])),
    ...(keys === undefined ? {} : { textKey: { $in: [...keys] } })
  }
}

/** Metadata as Vectorize keeps it: only the fields that have a value. */
const stored = (metadata: VectorMetadata): Record<string, string> =>
  Object.fromEntries(
    Object.entries(metadata).filter((entry): entry is [string, string] => typeof entry[1] === "string")
  )

/** Reads metadata back as written. Vectorize returns what was stored, so anything else is a sign of another writer. */
const metadataOf = (raw: unknown): VectorMetadata =>
  Schema.is(Schema.Struct({ kind: Schema.Literals(["chunk", "beat"]), textKey: Schema.String, model: Schema.String }))(
    raw
  )
    ? raw
    : { kind: "chunk", textKey: "", model: "" }

/**
 * Cloudflare Vectorize. The index needs the cosine metric and metadata indexes on `kind`, `model`, `courseId`,
 * `skillId` and `textKey`, made before anything is added, since Vectorize filters only on indexed fields.
 */
export const vectorizeIndex = (index: VectorizeIndexBinding, dimensions: number = BGE_DIMENSIONS) => {
  const ask = <A>(call: () => Promise<A>) =>
    Effect.tryPromise({ try: call, catch: (cause) => new VectorIndexFailed({ cause }) })
  const query = Effect.fn("VectorIndex.query")(function* ({
    filter = {},
    topK,
    vector
  }: {
    readonly vector: Vector
    readonly topK: number
    readonly filter?: VectorFilter | undefined
  }) {
    const keyGroups = filter.textKeys === undefined ? [undefined] : Arr.chunksOf(filter.textKeys, FILTER_KEYS)
    const answers = yield* Effect.forEach(
      keyGroups,
      (keys) =>
        ask(() =>
          index.query([...vector], {
            topK: Math.min(topK, MAX_MATCHES),
            returnMetadata: "indexed",
            filter: metadataFilter(filter, keys)
          })
        ),
      { concurrency: 4 }
    )
    const hits = answers.flatMap(({ matches }) =>
      matches.map(({ id, metadata, score }) => ({ id, score, metadata: metadataOf(metadata) }))
    )
    return Arr.take(Arr.sort(hits, closestFirst), topK)
  })
  return Layer.succeed(
    VectorIndex,
    VectorIndex.of({
      upsert: (records) =>
        Effect.forEach(
          Arr.chunksOf(records, UPSERT_BATCH),
          (batch) =>
            ask(() =>
              index.upsert(
                batch.map(({ id, metadata, values }) => ({ id, values: [...values], metadata: stored(metadata) }))
              )
            ),
          { concurrency: 1 }
        ).pipe(Effect.asVoid),
      query,
      deleteByCourse: Effect.fn("VectorIndex.deleteByCourse")(function* (courseId) {
        // Vectorize deletes by id only. Any vector will do to list a course's own, since the filter does the choosing.
        const probe = Array.from({ length: dimensions }, (_, i) => (i === 0 ? 1 : 0))
        const gone = new Set<string>()
        for (let round = 0; round < DELETE_ROUNDS; round++) {
          const found = yield* query({ vector: probe, topK: MAX_MATCHES, filter: { courseId } })
          const fresh = found.map(({ id }) => id).filter((id) => !gone.has(id))
          if (fresh.length === 0) break
          yield* ask(() => index.deleteByIds(fresh))
          for (const id of fresh) gone.add(id)
        }
        return gone.size
      })
    })
  )
}
