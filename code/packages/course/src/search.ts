import { Array as Arr, Effect, Layer, Order } from "effect"
import { and, eq, sql } from "drizzle-orm"
import type { CourseId } from "@tutor/domain"
import { type CorpusHit, CorpusSearch, searchWords, snippetOf, SourceId } from "@tutor/core/ports/CorpusSearch"
import { chunkId, textKeyOf } from "./db/chunks.ts"
import { CourseDb, isOneOf, jsonRows, stored } from "./db/client.ts"
import { chunks, sources } from "./db/schema.ts"
import { VectorIndex } from "./vectorIndex.ts"

/** How far down each ranking is read. Past this, a passage only one of them found can't reach the top. */
const CANDIDATES = 50

/** Reciprocal rank fusion's constant, from Cormack et al. (2009): how much the very top of a ranking counts. */
const RRF_K = 60

/**
 * Reciprocal rank fusion. A thing scores `1 / (k + rank)` in each ranking that has it, so what several rankings put high
 * comes first, and their scores never have to be on one scale. The closest comes first, and a tie keeps its order.
 */
export const fuse = <K>(rankings: ReadonlyArray<ReadonlyArray<K>>): ReadonlyArray<readonly [key: K, score: number]> => {
  const scores = new Map<K, number>()
  for (const ranking of rankings) {
    for (const [i, key] of Arr.dedupe(ranking).entries()) {
      scores.set(key, (scores.get(key) ?? 0) + 1 / (RRF_K + i + 1))
    }
  }
  return Arr.sort(
    scores,
    Order.mapInput(Order.flip(Order.Number), ([, score]: readonly [K, number]) => score)
  )
}

const quoted = (words: ReadonlyArray<string>): string => words.map((word) => `"${word}"`).join(" OR ")

/** An FTS5 query: any of the words, in any of the texts. Both are quoted, so nothing in them is read as syntax. */
const matching = (words: ReadonlyArray<string>, textKeys: ReadonlyArray<string>): string =>
  `text_key : (${quoted(textKeys)}) AND {ref text original_text} : (${quoted(words)})`

/** D1 takes 2 MB in one value. A character is at most 3 bytes of it, or 6 when JSON escapes it. */
const INSERT_CHARACTERS = 300_000

/** Splits rows so that each insert's JSON stays small enough, whatever the length of any one text. */
const inserts = <R extends { readonly text: string; readonly originalText: string | null }>(rows: ReadonlyArray<R>) => {
  const batches: Array<Array<R>> = []
  let size = Infinity
  for (const row of rows) {
    // What a row is besides its texts: an id, a reference and the JSON around them.
    const length = row.text.length + (row.originalText?.length ?? 0) + 400
    if (size + length > INSERT_CHARACTERS) {
      batches.push([])
      size = 0
    }
    batches.at(-1)?.push(row)
    size += length
  }
  return batches
}

/**
 * The index over D1. SQLite's full-text index ranks by words (BM25), a {@link VectorIndex} ranks by meaning, and
 * {@link fuse} makes one ranking of both. Without vectors, or when they fail, words alone decide.
 */
export const CorpusSearchLive = Layer.effect(
  CorpusSearch,
  Effect.gen(function* () {
    const { batch, db } = yield* CourseDb
    const vectors = yield* VectorIndex

    const readySources = (courseId: CourseId, only: ReadonlyArray<SourceId> | undefined) =>
      db
        .select({ sourceId: sources.sourceId, sha256: sources.sha256 })
        .from(sources)
        .where(
          and(
            eq(sources.courseId, courseId),
            eq(sources.status, "ready"),
            only === undefined ? undefined : isOneOf(sources.sourceId, only)
          )
        )

    const byWords = (words: ReadonlyArray<string>, textKeys: ReadonlyArray<string>) =>
      Effect.map(
        db.all<{ readonly id: string }>(
          sql`SELECT chunk_id AS id FROM chunks_fts WHERE chunks_fts MATCH ${matching(words, textKeys)} ORDER BY bm25(chunks_fts, 0, 0), chunk_id LIMIT ${CANDIDATES}`
        ),
        (rows) => rows.map(({ id }) => id)
      )

    const byMeaning = (text: string, textKeys: ReadonlyArray<string>) =>
      vectors.query({ text, textKeys, limit: CANDIDATES }).pipe(
        Effect.map((matches) => matches.map(({ id }) => id)),
        Effect.catchTag("VectorIndexFailed", (error) =>
          Effect.as(Effect.logWarning("Searched by words alone: the vector index failed", error), [])
        )
      )

    const indexed = Effect.fn("CorpusSearch.indexChunks")(function* (
      sourceId: SourceId,
      pieces: Parameters<CorpusSearch["Service"]["indexChunks"]>[1]
    ) {
      const [source] = yield* db.select({ sha256: sources.sha256 }).from(sources).where(eq(sources.sourceId, sourceId))
      if (source === undefined) return yield* Effect.die(new Error("A source's chunks were indexed before the source"))
      const textKey = textKeyOf(source.sha256)
      const items = pieces.map(({ original, seq, text }) => {
        return { id: chunkId(textKey, seq), textKey, text: text === "" ? (original ?? "") : text }
      })
      const embeddingStatus = yield* vectors
        .upsert(items)
        .pipe(
          Effect.catchTag("VectorIndexFailed", (error) =>
            Effect.as(Effect.logWarning("A source was indexed by its words alone", error), "failed" as const)
          )
        )
      const rows = pieces.map(({ courseId, original, ref, seq, text }) => {
        return {
          chunkId: chunkId(textKey, seq),
          sourceId,
          courseId,
          seq,
          ref,
          text,
          originalText: original,
          embeddingStatus
        }
      })
      yield* batch(
        inserts(rows).map((some) =>
          db
            .insert(chunks)
            .select(jsonRows(chunks, some))
            .onConflictDoUpdate({ target: chunks.chunkId, set: { embeddingStatus } })
        )
      )
    })

    const ranked = Effect.fn("CorpusSearch.search")(function* ({
      courseId,
      limit,
      query,
      sourceIds
    }: Parameters<CorpusSearch["Service"]["search"]>[0]) {
      const texts = new Map(
        (yield* readySources(courseId, sourceIds)).map(({ sha256, sourceId }) => [textKeyOf(sha256), sourceId])
      )
      const words = searchWords(query)
      const textKeys = Array.from(texts.keys())
      if (textKeys.length === 0 || words.length === 0) return []
      const rankings = yield* Effect.all([byWords(words, textKeys), byMeaning(query, textKeys)], { concurrency: 2 })
      const found = yield* db
        .select({ id: chunks.chunkId, ref: chunks.ref, text: chunks.text })
        .from(chunks)
        .where(isOneOf(chunks.chunkId, Arr.dedupe(rankings.flat())))
      const byId = new Map(found.map((chunk) => [chunk.id, chunk]))
      // A long unit is several chunks. It is ranked once, at the best of them, and that one is the snippet.
      const best = new Map<string, Omit<CorpusHit, "score">>()
      const units = rankings.map((ids) =>
        ids.flatMap((id) => {
          const chunk = byId.get(id)
          const sourceId = texts.get(textKeyOf(id))
          if (chunk === undefined || sourceId === undefined) return []
          const key = `${sourceId} ${chunk.ref}`
          if (!best.has(key)) {
            best.set(key, { sourceId: SourceId.make(sourceId), ref: chunk.ref, snippet: snippetOf(chunk.text, words) })
          }
          return [key]
        })
      )
      return Arr.take(fuse(units), limit).flatMap(([key, score]) => {
        const hit = best.get(key)
        return hit === undefined ? [] : [{ ...hit, score }]
      })
    })

    return CorpusSearch.of({
      indexChunks: (sourceId, pieces) => stored(indexed(sourceId, pieces)),
      search: (request) => stored(ranked(request))
    })
  })
)
