import { Context, type Effect, ErrorReporter, Schema } from "effect"
import { VectorIndexFailed } from "../vectorIndex.ts"

export { VectorIndexFailed }

export type Vector = ReadonlyArray<number>

/** The model didn't answer, or answered with something that isn't one vector per text. */
export class EmbedderError extends Schema.TaggedError<EmbedderError, { readonly brand: unique symbol }>()(
  "EmbedderError",
  { model: Schema.String, reason: Schema.String, cause: Schema.optional(Schema.Defect()) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `${this.model} gave no vectors: ${this.reason}`
  }
}

/** Turns texts into vectors that point the same way when the texts mean the same thing. */
export class Embedder extends Context.Service<
  Embedder,
  {
    /** The model's name, kept beside every vector so vectors of two models are never compared. */
    readonly model: string
    readonly dimensions: number
    /** One vector for each text, in the same order. */
    readonly embed: (texts: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<Vector>, EmbedderError>
  }
>()("@tutor/course/embeddings/port/Embedder") {}

/**
 * What a vector is about. `courseId` is set for what belongs to one course (its saved beats); a text several courses
 * share is stored once, under its `textKey`, and belongs to none of them.
 */
export interface VectorMetadata {
  readonly kind: "chunk" | "beat"
  readonly textKey: string
  readonly model: string
  readonly courseId?: string | undefined
  readonly skillId?: string | undefined
}

export interface VectorRecord {
  readonly id: string
  readonly values: Vector
  readonly metadata: VectorMetadata
}

/** Keeps a search to some vectors: each field given must match, a list meaning any of it. */
export interface VectorFilter {
  readonly kind?: VectorMetadata["kind"] | undefined
  readonly model?: string | undefined
  readonly courseId?: string | undefined
  readonly skillId?: string | undefined
  readonly textKeys?: ReadonlyArray<string> | undefined
}

export interface VectorSearch {
  readonly vector: Vector
  readonly topK: number
  readonly filter?: VectorFilter | undefined
}

export interface VectorHit {
  readonly id: string
  /** Cosine similarity: 1 is the same direction. */
  readonly score: number
  readonly metadata: VectorMetadata
}

/** Whether a record is one a filter lets through. Adapters without filters of their own use it. */
export const passes = (metadata: VectorMetadata, filter: VectorFilter | undefined): boolean => {
  if (filter === undefined) return true
  const { courseId, kind, model, skillId, textKeys } = filter
  return (
    (kind === undefined || metadata.kind === kind) &&
    (model === undefined || metadata.model === model) &&
    (courseId === undefined || metadata.courseId === courseId) &&
    (skillId === undefined || metadata.skillId === skillId) &&
    (textKeys === undefined || textKeys.includes(metadata.textKey))
  )
}

/**
 * Vectors by id, found by direction. It holds the catalogue's chunks and saved beats; what they point at stays in the
 * catalogue, so a hit may name something since removed, and the caller drops it.
 */
export class VectorIndex extends Context.Service<
  VectorIndex,
  {
    /** Adds records, or replaces the ones with the same id. */
    readonly upsert: (records: ReadonlyArray<VectorRecord>) => Effect.Effect<void, VectorIndexFailed>
    /** The closest first, at most `topK`. */
    readonly query: (search: VectorSearch) => Effect.Effect<ReadonlyArray<VectorHit>, VectorIndexFailed>
    /** Takes out everything that belongs to one course, and says how many. Shared texts stay. */
    readonly deleteByCourse: (courseId: string) => Effect.Effect<number, VectorIndexFailed>
  }
>()("@tutor/course/embeddings/port/VectorIndex") {}
