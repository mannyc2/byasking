import { Context, DateTime, Effect, Layer } from "effect"
import { Digest } from "effect/crypto"
import { and, eq } from "drizzle-orm"
import type { UnknownCourse } from "@tutor/domain"
import {
  CorpusSearch,
  type NewSource,
  type NotCourseOwner,
  type SourceAdded,
  SourceId,
  SourceUnreadable,
  type SourceView
} from "@tutor/core/ports/CorpusSearch"
import { chunksOf } from "./db/chunks.ts"
import { CourseDb, stored } from "./db/client.ts"
import { openOwn } from "./repos/access.ts"
import { sources } from "./db/schema.ts"
import { splitSource } from "./splitters.ts"

/** One form for a text however it was typed or exported, so a hash finds it again and a quotation can match it. */
export const normalise = (text: string): string =>
  text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cf}]|[^\P{Cc}\n\t]/gu, "")
    .trim()

/** A source as it is read back: everything about it but its text. */
export const sourceView = (row: typeof sources.$inferSelect): SourceView => ({
  sourceId: SourceId.make(row.sourceId),
  title: row.title,
  edition: row.edition,
  translator: row.translator,
  licence: row.licence,
  referenceScheme: row.referenceScheme,
  includesOriginal: row.includeOriginal,
  status: row.status,
  createdAt: DateTime.makeUnsafe(row.createdAt)
})

/**
 * Takes a text into a course: splits it at its references, stores the pieces and indexes them. A source is `ingesting`
 * until all of it can be read, then `ready`; one that can't be split is kept as `failed`, and can be sent again.
 *
 * Texts are known by their hash. One that any course already has is stored once, so adding it again costs nothing: the
 * same course gets the source it had, and another course gets its own over the same pieces.
 */
export class IngestPipeline extends Context.Service<
  IngestPipeline,
  {
    readonly ingestSource: (
      input: NewSource
    ) => Effect.Effect<SourceAdded, UnknownCourse | NotCourseOwner | SourceUnreadable>
  }
>()("@tutor/course/ingest/IngestPipeline") {
  static readonly layer = Layer.effect(
    IngestPipeline,
    Effect.gen(function* () {
      const courseDb = yield* CourseDb
      const { db } = courseDb
      const digest = yield* Digest.Digest
      const search = yield* CorpusSearch
      const hashOf = (...parts: ReadonlyArray<string>) =>
        digest.digestHex(Digest.sha256, new TextEncoder().encode(parts.join("\u0000")))

      /** Splits a text, stores it and indexes it, under a source that is already there to say how it's going. */
      const takeIn = Effect.fnUntraced(function* (
        sourceId: SourceId,
        { courseId, referenceScheme, ...input }: NewSource
      ) {
        const { includeOriginal, originalText: original, text } = input
        const unreadable = (field: SourceUnreadable["field"]) =>
          new SourceUnreadable({ field, scheme: referenceScheme })
        const units = splitSource(referenceScheme, text, { includeOriginal, original })
        if (units.length === 0) return yield* unreadable("text")
        if (includeOriginal && units.every((unit) => unit.original === null)) return yield* unreadable("originalText")
        yield* search.indexChunks(
          sourceId,
          chunksOf(units).map((chunk) => ({ ...chunk, courseId }))
        )
      })

      const ingestSource = Effect.fn("IngestPipeline.ingestSource")(function* (given: NewSource) {
        const { courseId, owner } = given
        yield* openOwn(courseDb, { courseId, owner })
        const includeOriginal = given.includeOriginal && given.originalText !== null
        const original = includeOriginal ? normalise(given.originalText ?? "") : null
        const input = { ...given, text: normalise(given.text), includeOriginal, originalText: original }
        // What tells the same text apart: how it is split, and whether the original stands beside it.
        const sha256 = yield* hashOf(
          input.referenceScheme,
          original === null ? "alone" : "beside",
          input.text,
          original ?? ""
        )
        const sourceId = SourceId.make(`src-${(yield* hashOf(courseId, sha256)).slice(0, 32)}`)
        const readyWhere = and(eq(sources.sha256, sha256), eq(sources.status, "ready"))

        const [mine] = yield* db
          .select()
          .from(sources)
          .where(and(readyWhere, eq(sources.sourceId, sourceId)))
        if (mine !== undefined) return { source: sourceView(mine), reused: true }

        const [elsewhere] = yield* db.select({ sourceId: sources.sourceId }).from(sources).where(readyWhere).limit(1)
        const reused = elsewhere !== undefined
        const { edition, licence, referenceScheme, title, translator } = input
        const described = { title, edition, translator, licence, referenceScheme, includeOriginal }
        const status = reused ? ("ready" as const) : ("ingesting" as const)
        const row = {
          sourceId,
          courseId,
          ...described,
          status,
          sha256,
          createdAt: DateTime.toEpochMillis(yield* DateTime.now)
        }
        yield* db.insert(sources).values(row).onConflictDoUpdate({ target: sources.sourceId, set: row })
        if (!reused) {
          const settle = (as: "ready" | "failed") =>
            db.update(sources).set({ status: as }).where(eq(sources.sourceId, sourceId))
          yield* Effect.onError(takeIn(sourceId, input), () => Effect.ignore(settle("failed")))
          yield* settle("ready")
        }
        return { source: sourceView({ ...row, status: "ready" }), reused }
      })

      return IngestPipeline.of({ ingestSource: (input) => stored(ingestSource(input)) })
    })
  )
}
