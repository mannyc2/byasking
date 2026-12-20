import { Context, Effect, ErrorReporter, Layer, Schema } from "effect"
import { Digest } from "effect/crypto"
import type { UnknownCourse } from "@tutor/domain"
import type { NewSource, NotCourseOwner, SourceAdded, SourceUnreadable } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { type ImportedCorpus, importManifest, type ManifestRejected } from "./manifest.ts"
import { type IngestFormat, previewSplit, type SplitPreview, toStoredText } from "./splitters.ts"

/** A text in a format whose references wouldn't come out right, such as Euclid with a proposition missing. */
export class IngestRejected extends Schema.TaggedError<IngestRejected, { readonly brand: unique symbol }>()(
  "IngestRejected",
  { format: Schema.String, problems: Schema.NonEmptyArray(Schema.String) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The ${this.format} text can't be cited as it stands. ${this.problems.join(" ")}`
  }
}

/** A source to add, in whatever format it came. */
export type FormattedSource = Omit<NewSource, "referenceScheme"> & { readonly format: IngestFormat }

type AddFailure = UnknownCourse | NotCourseOwner | SourceUnreadable | IngestRejected

/**
 * Takes texts in every format into a course. Each is turned into one of the catalogue's three schemes and added through
 * `CourseStore.addSource`, so hashing, reuse, chunking and indexing stay in one place, and a text added twice is
 * stored once.
 */
export class CorpusIngest extends Context.Service<
  CorpusIngest,
  {
    /** The units and references a text would have, and what would go wrong. Nothing is stored. */
    readonly preview: (format: IngestFormat, text: string) => SplitPreview
    readonly add: (source: FormattedSource) => Effect.Effect<SourceAdded, AddFailure>
    /** A JSON corpus or an EPUB's package, as one source. Repeated chapters are left out. */
    readonly addBook: (
      input: Pick<NewSource, "courseId" | "owner"> & { readonly manifest: unknown }
    ) => Effect.Effect<SourceAdded & { readonly book: ImportedCorpus }, AddFailure | ManifestRejected>
  }
>()("@tutor/course/ingest/pipeline/CorpusIngest") {
  static readonly layer = Layer.effect(
    CorpusIngest,
    Effect.gen(function* () {
      const store = yield* CourseStore
      const digest = yield* Digest.Digest

      const add = Effect.fn("CorpusIngest.add")(function* ({ format, ...source }: FormattedSource) {
        const stored = toStoredText(format, source.text)
        const [first, ...rest] = stored.problems
        if (first !== undefined) return yield* new IngestRejected({ format, problems: [first, ...rest] })
        const original =
          source.includeOriginal && source.originalText !== null ? toStoredText(format, source.originalText).text : null
        return yield* store.addSource({
          ...source,
          referenceScheme: stored.referenceScheme,
          text: stored.text,
          originalText: original
        })
      })

      const addBook = Effect.fn("CorpusIngest.addBook")(function* ({
        courseId,
        manifest,
        owner
      }: Pick<NewSource, "courseId" | "owner"> & { readonly manifest: unknown }) {
        const book = yield* Effect.provideService(importManifest(manifest), Digest.Digest, digest)
        const { edition, licence, referenceScheme, text, title, translator } = book
        const added = yield* store.addSource({
          courseId,
          owner,
          title,
          edition,
          translator,
          licence,
          referenceScheme,
          text,
          includeOriginal: false,
          originalText: null
        })
        return { ...added, book }
      })

      return CorpusIngest.of({ preview: previewSplit, add, addBook })
    })
  )
}
