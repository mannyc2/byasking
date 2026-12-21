import { Context, Effect, Option, Schema } from "effect"
import { Digest } from "effect/crypto"
import { CorpusSearch, ReferenceScheme, SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { chunksOf } from "@tutor/course/db/chunks"
import { normalise } from "@tutor/course/ingest"
import { splitSource } from "@tutor/course/splitters"
import { CourseId, LearnerId } from "@tutor/domain"
import { type StepOptions, WorkflowSteps } from "./steps.ts"

/** The largest upload taken in: a whole corpus, well past the 1,000,000 characters `add_source` takes inline. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

/**
 * What starts an ingest: the course, what citations call the text, and where its upload waits. The text itself is never
 * in the instance's params: only the key it was uploaded under.
 */
export const CorpusIngestParams = Schema.Struct({
  courseId: CourseId,
  owner: LearnerId,
  title: Schema.String,
  edition: Schema.String,
  translator: Schema.String,
  licence: Schema.String,
  referenceScheme: ReferenceScheme,
  uploadKey: Schema.String,
  /** The original language, uploaded beside the text with the same references; null when there is none. */
  originalKey: Schema.NullOr(Schema.String)
})
export type CorpusIngestParams = typeof CorpusIngestParams.Type

/** Where uploaded texts wait to be taken in: an R2 bucket deployed, a map in tests. */
export class SourceUploads extends Context.Service<
  SourceUploads,
  {
    readonly write: (key: string, text: Uint8Array) => Effect.Effect<void>
    readonly read: (key: string) => Effect.Effect<Option.Option<Uint8Array>>
    readonly remove: (key: string) => Effect.Effect<void>
  }
>()("@tutor/api/workflows/corpusIngestWorkflow/SourceUploads") {}

/** Starts an instance of the workflow below and answers at once. Cloudflare Workflows deployed, the workflow itself in tests. */
export class CorpusIngestStarter extends Context.Service<
  CorpusIngestStarter,
  {
    readonly start: (instance: {
      readonly instanceId: string
      readonly params: CorpusIngestParams
    }) => Effect.Effect<{ readonly instanceId: string }>
  }
>()("@tutor/api/workflows/corpusIngestWorkflow/CorpusIngestStarter") {}

/** Why a text wasn't taken in. None of these is retried: sending the same upload again fails the same way. */
export type IngestRefusal =
  | "missing"
  | "too_large"
  | "not_utf8"
  | "no_references"
  | "no_original_references"
  | "changed"
  | "unknown_course"
  | "not_owner"

/** What an ingest did. A refused one leaves the course as it was, and the upload where it was. */
export interface IngestReport {
  readonly outcome: "ready" | "reused" | "refused"
  readonly refusal: IngestRefusal | null
  readonly sourceId: string | null
  readonly passages: number
  readonly characters: number
}

type Decoded =
  | { readonly status: "decoded"; readonly sha256: string; readonly characters: number }
  | { readonly status: "refused"; readonly refusal: IngestRefusal }

/** Storage, the index and the bucket can each fail for a while; a step over them is retried before the instance stops. */
const RETRIED: StepOptions = {
  retries: { limit: 5, delay: "10 seconds", backoff: "exponential" },
  timeout: "5 minutes"
}

const refused = (refusal: IngestRefusal, passages = 0): IngestReport => ({
  outcome: "refused",
  refusal,
  sourceId: null,
  passages,
  characters: 0
})

/**
 * Takes an uploaded text into a course in five durable steps, each kept once it succeeds and each safe to run again:
 *
 * 1. The upload is read and decoded: UTF-8 or nothing, normalised as every source is, and hashed as the catalogue
 *    hashes texts.
 * 2. It is split at its references. A text with none can't be cited, so it is refused here.
 * 3. Its hash is checked against step 1's (an upload replaced meanwhile is refused, not half-read), then the catalogue
 *    stores it: a text already stored anywhere is reused rather than stored twice, and its chunks are indexed.
 * 4. The index is checked: the opening passage is searched for, and must be found.
 * 5. The course's source is read back, `ready`, and the upload is removed.
 */
export const corpusIngestWorkflow = Effect.fn("corpusIngestWorkflow")(function* (params: CorpusIngestParams) {
  const steps = yield* WorkflowSteps
  const uploads = yield* SourceUploads
  const store = yield* CourseStore
  const search = yield* CorpusSearch
  const digest = yield* Digest.Digest
  const { courseId, owner, referenceScheme } = params

  /** The upload's text and original, as the catalogue would take them, or why it can't be read. */
  const readTexts = Effect.gen(function* () {
    const text = yield* readText(uploads, params.uploadKey)
    if (typeof text !== "string") return text
    if (params.originalKey === null) return { text, original: null }
    const original = yield* readText(uploads, params.originalKey)
    return typeof original === "string" ? { text, original } : original
  })
  const hashOf = (text: string, original: string | null) =>
    digest.digestHex(
      Digest.sha256,
      new TextEncoder().encode(
        [referenceScheme, original === null ? "alone" : "beside", text, original ?? ""].join("\u0000")
      )
    )

  const decoded = yield* steps.run(
    "fetch and decode upload",
    Effect.gen(function* () {
      const texts = yield* readTexts
      if ("refusal" in texts) return { status: "refused", refusal: texts.refusal } satisfies Decoded
      const sha256 = yield* hashOf(texts.text, texts.original)
      return { status: "decoded", sha256, characters: texts.text.length } satisfies Decoded
    }),
    RETRIED
  )
  if (decoded.status === "refused") return refused(decoded.refusal)

  const split = yield* steps.run(
    "split passages",
    Effect.map(readTexts, (texts) => {
      if ("refusal" in texts) return { passages: 0, refusal: texts.refusal, opening: "" }
      const units = splitSource(referenceScheme, texts.text, {
        includeOriginal: texts.original !== null,
        original: texts.original
      })
      const unmatched = texts.original !== null && units.length > 0 && units.every((unit) => unit.original === null)
      const refusal: IngestRefusal | null =
        units.length === 0 ? "no_references" : unmatched ? "no_original_references" : null
      return { passages: chunksOf(units).length, refusal, opening: openingWords(units[0]?.text ?? "") }
    }),
    RETRIED
  )
  if (split.refusal !== null) return refused(split.refusal)

  const stored = yield* steps.run(
    "validate hash and store chunks",
    Effect.gen(function* () {
      const texts = yield* readTexts
      if ("refusal" in texts) return { refusal: texts.refusal } as const
      if ((yield* hashOf(texts.text, texts.original)) !== decoded.sha256) return { refusal: "changed" } as const
      const { edition, licence, title, translator } = params
      const added = yield* store.addSource({
        courseId,
        owner,
        title,
        edition,
        translator,
        licence,
        referenceScheme,
        text: texts.text,
        includeOriginal: texts.original !== null,
        originalText: texts.original
      })
      return { sourceId: added.source.sourceId, reused: added.reused, refusal: null }
    }).pipe(
      Effect.catchTags({
        UnknownCourse: () => Effect.succeed({ refusal: "unknown_course" } as const),
        NotCourseOwner: () => Effect.succeed({ refusal: "not_owner" } as const),
        SourceUnreadable: (error) =>
          Effect.succeed({
            refusal: error.field === "text" ? ("no_references" as const) : ("no_original_references" as const)
          })
      })
    ),
    RETRIED
  )
  if (stored.refusal !== null) return refused(stored.refusal, split.passages)
  const sourceId = SourceId.make(stored.sourceId)

  yield* steps.run(
    "check index",
    Effect.gen(function* () {
      if (split.opening === "") return { found: 0 }
      const hits = yield* search.search({ courseId, query: split.opening, limit: 5, sourceIds: [sourceId] })
      if (hits.length === 0)
        return yield* Effect.die(new Error("A stored source's opening passage isn't in the index yet"))
      return { found: hits.length }
    }),
    RETRIED
  )

  const settled = yield* steps.run(
    "settle course source",
    Effect.gen(function* () {
      const sources = yield* store.listSources({ courseId, viewer: owner })
      const status = sources.find((source) => source.sourceId === sourceId)?.status ?? "failed"
      if (status !== "ready") return yield* Effect.die(new Error(`The source is ${status} after it was stored`))
      yield* uploads.remove(params.uploadKey)
      if (params.originalKey !== null) yield* uploads.remove(params.originalKey)
      return { status }
    }).pipe(Effect.catchTag("UnknownCourse", () => Effect.succeed({ status: "gone" as const }))),
    RETRIED
  )
  if (settled.status === "gone") return refused("unknown_course", split.passages)
  return {
    outcome: stored.reused ? "reused" : "ready",
    refusal: null,
    sourceId,
    passages: split.passages,
    characters: decoded.characters
  } satisfies IngestReport
})

/** One upload as text, normalised, or why it can't be read. */
const readText = (uploads: SourceUploads["Service"], key: string) =>
  Effect.map(uploads.read(key), (found): string | { readonly refusal: IngestRefusal } => {
    if (Option.isNone(found)) return { refusal: "missing" }
    if (found.value.byteLength > MAX_UPLOAD_BYTES) return { refusal: "too_large" }
    try {
      return normalise(new TextDecoder("utf-8", { fatal: true }).decode(found.value))
    } catch {
      return { refusal: "not_utf8" }
    }
  })

/** A few words a search for a passage finds it by. */
const openingWords = (text: string) =>
  text
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 3)
    .slice(0, 6)
    .join(" ")
