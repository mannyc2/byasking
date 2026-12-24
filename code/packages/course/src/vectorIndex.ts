import { Array as Arr, Context, Effect, Layer, Order, Ref, Schema } from "effect"

/** A piece of text to find by its meaning. `textKey` names the text it is from, so a query can keep to some texts. */
export interface VectorItem {
  readonly id: string
  readonly textKey: string
  readonly text: string
}

export interface VectorMatch {
  readonly id: string
  /** Cosine similarity: higher is closer. */
  readonly score: number
}

export interface VectorQuery {
  readonly text: string
  readonly textKeys: ReadonlyArray<string>
  readonly limit: number
}

/** The index or the model behind it didn't answer. Search goes on without it. */
export class VectorIndexFailed extends Schema.TaggedError<VectorIndexFailed, { readonly brand: unique symbol }>()(
  "VectorIndexFailed",
  { cause: Schema.Defect() }
) {}

type Vector = ReadonlyArray<number>

/** Turns texts into vectors, one for each and in the same order. */
export type Embed = (texts: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<Vector>, VectorIndexFailed>

/** The part of Cloudflare's `Vectorize` binding used here. */
export type VectorizeBinding = Pick<Vectorize, "query" | "upsert">

/** Workers AI embeds at most this many texts in one call. */
const EMBED_BATCH = 100
/** Vectorize takes a filter of 2048 bytes, and a key is 35 of them. */
const FILTER_KEYS = 50
/** Vectorize gives at most this many matches. */
const MAX_MATCHES = 100

const closestFirst = Order.mapInput(Order.flip(Order.Number), (match: VectorMatch) => match.score)

const embedAll = (embed: Embed, items: ReadonlyArray<VectorItem>) =>
  Effect.forEach(
    Arr.chunksOf(items, EMBED_BATCH),
    (batch) =>
      Effect.map(embed(batch.map(({ text }) => text)), (vectors) =>
        Arr.zipWith(batch, vectors, (item, values) => ({ ...item, values }))
      ),
    { concurrency: 1 }
  )

/** Finds text by its meaning. An adapter's business is vectors; what they point at stays in the catalogue. */
export class VectorIndex extends Context.Service<
  VectorIndex,
  {
    /** Adds items, or replaces the ones with the same id. `skipped` when there is no index to add them to. */
    readonly upsert: (items: ReadonlyArray<VectorItem>) => Effect.Effect<"embedded" | "skipped", VectorIndexFailed>
    /** The closest first. An id may be of something the catalogue no longer has. */
    readonly query: (query: VectorQuery) => Effect.Effect<ReadonlyArray<VectorMatch>, VectorIndexFailed>
  }
>()("@tutor/course/vectorIndex") {
  /** No vectors: search goes by words alone. */
  static readonly none = Layer.succeed(
    VectorIndex,
    VectorIndex.of({ upsert: () => Effect.succeed("skipped"), query: () => Effect.succeed([]) })
  )

  /**
   * Cloudflare Vectorize, with `embed` as the model. The index needs the cosine metric, and a metadata index on
   * `textKey` made before anything is added, since Vectorize filters only on those.
   */
  static readonly vectorize = (index: VectorizeBinding, embed: Embed) => {
    const ask = <A>(call: () => Promise<A>) =>
      Effect.tryPromise({ try: call, catch: (cause) => new VectorIndexFailed({ cause }) })
    return Layer.succeed(
      VectorIndex,
      VectorIndex.of({
        upsert: Effect.fn("VectorIndex.upsert")(function* (items) {
          const batches = yield* embedAll(embed, items)
          yield* Effect.forEach(
            batches,
            (batch) =>
              ask(() =>
                index.upsert(
                  batch.map(({ id, textKey, values }) => ({ id, values: [...values], metadata: { textKey } }))
                )
              ),
            { concurrency: 1 }
          )
          return "embedded" as const
        }),
        query: Effect.fn("VectorIndex.query")(function* ({ limit, text, textKeys }) {
          const [vector] = yield* embed([text])
          if (vector === undefined) return []
          const topK = Math.min(limit, MAX_MATCHES)
          const found = yield* Effect.forEach(
            Arr.chunksOf(textKeys, FILTER_KEYS),
            (keys) => ask(() => index.query([...vector], { topK, filter: { textKey: { $in: [...keys] } } })),
            { concurrency: 4 }
          )
          const matches = found.flatMap((answer) => answer.matches.map(({ id, score }) => ({ id, score })))
          return Arr.take(Arr.sort(matches, closestFirst), limit)
        })
      })
    )
  }

  /** For tests: every vector in a map, compared one by one. */
  static readonly inMemory = (embed: Embed) =>
    Layer.effect(
      VectorIndex,
      Effect.gen(function* () {
        const held = yield* Ref.make<ReadonlyMap<string, VectorItem & { readonly values: Vector }>>(new Map())
        return VectorIndex.of({
          upsert: Effect.fnUntraced(function* (items) {
            const added = (yield* embedAll(embed, items)).flat()
            yield* Ref.update(held, (all) => new Map([...all, ...added.map((item) => [item.id, item] as const)]))
            return "embedded" as const
          }),
          query: Effect.fnUntraced(function* ({ limit, text, textKeys }) {
            const [vector = []] = yield* embed([text])
            const matches = Array.from((yield* Ref.get(held)).values())
              .filter((item) => textKeys.includes(item.textKey))
              .map(({ id, values }): VectorMatch => ({ id, score: cosine(vector, values) }))
              .filter(({ score }) => score > 0)
            return Arr.take(Arr.sort(matches, closestFirst), limit)
          })
        })
      })
    )
}

const dot = (a: Vector, b: Vector): number => a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0)

/** How close two vectors point: 1 is the same way. 0 for a vector with nothing in it. */
export const cosine = (a: Vector, b: Vector): number => {
  const length = Math.sqrt(dot(a, a) * dot(b, b))
  return length === 0 ? 0 : dot(a, b) / length
}
