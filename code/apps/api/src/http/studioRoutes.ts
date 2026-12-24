/**
 * What the course studio needs beside the core's contracts: the check of what a beat cites, and an upload too large to
 * paste, whose bytes no contract can carry. An upload is kept, then taken in by the ingest workflow.
 */
import { ByteSize, Effect, Layer, Option, Schema, Struct } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { addSource, type CatalogueServices, checkBeat, CurrentPrincipal, findCourse, ownedCourse } from "@tutor/core"
import { withCatalogue } from "@tutor/core/capabilities/catalogue"
import { BeatCheck } from "@tutor/course"
import { type CourseId, TextRejected } from "@tutor/domain"
import { SignedInMiddleware } from "../auth/callers.ts"
import { problem } from "../auth/request.ts"
import { CorpusIngestStarter, MAX_UPLOAD_BYTES, SourceUploads } from "../workflows/corpusIngestWorkflow.ts"
import { needs, noStore, settle } from "./refusals.ts"

/** The course a beat is checked against: one the learner may see, or their own, put in the catalogue if it isn't yet. */
const checkedCourse = (courseId: CourseId) =>
  Effect.flatMap(CurrentPrincipal, ({ learnerId }) =>
    Effect.catchTag(findCourse(learnerId, courseId), "UnknownCourse", () => ownedCourse(courseId))
  )

/** Answers `check_beat`, over the check that also guards what is saved. */
export const BeatChecks = checkBeat.layer(
  Effect.flatMap(BeatCheck, (beats) =>
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId: asked, text }: typeof checkBeat.spec.input.Type) {
        const { courseId } = yield* checkedCourse(asked)
        const { learnerId: viewer } = yield* CurrentPrincipal
        return { refs: yield* beats.check({ courseId, viewer, text }) }
      })
    )
  )
)

/** What an upload says about its text, in its query: what `add_source` takes, but for the text, which is the body. */
const UploadDetails = addSource.spec.input.mapFields(Struct.omit(["text", "originalText"]))
type UploadDetails = typeof UploadDetails.Type
const decodeDetails = Schema.decodeUnknownEffect(Schema.toCodecStringTree(UploadDetails))

const hexOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")

/** Whether the bytes read as UTF-8 throughout, as the ingest workflow will read them. */
const isUtf8 = (bytes: Uint8Array) => {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

const tooLarge = problem(413, "too_large", `An upload can be at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB of text.`)

const Uploads = Layer.unwrap(
  Effect.gen(function* () {
    const uploads = yield* SourceUploads
    const ingests = yield* CorpusIngestStarter
    const random = yield* SecureRandom.SecureRandom
    const catalogue = yield* Effect.context<CatalogueServices>()

    /** Keeps the upload, then starts its ingest. One that can't be started leaves no upload behind. */
    const ingest = Effect.fnUntraced(function* (details: UploadDetails, courseId: CourseId, text: Uint8Array) {
      const { learnerId: owner } = yield* CurrentPrincipal
      const id = hexOf(yield* random.randomBytes(16))
      const uploadKey = `uploads/${courseId}/${id}.txt`
      yield* uploads.write(uploadKey, text)
      const { edition = "", licence, referenceScheme, title, translator = "" } = details
      const params = {
        courseId,
        owner,
        title,
        edition,
        translator,
        licence,
        referenceScheme,
        uploadKey,
        originalKey: null
      }
      const { instanceId } = yield* ingests
        .start({ instanceId: `ingest-${id}`, params })
        .pipe(Effect.onError(() => uploads.remove(uploadKey)))
      return HttpServerResponse.jsonUnsafe({ instanceId, uploadKey }, { status: 202, headers: noStore })
    })

    const upload = settle(
      Effect.gen(function* () {
        yield* needs("tutor:write")
        const details = yield* decodeDetails({
          ...(yield* HttpServerRequest.ParsedSearchParams),
          ...(yield* HttpRouter.params)
        })
        // The course is the caller's own, or nothing is read of what they sent.
        const { courseId } = yield* ownedCourse(details.courseId).pipe(Effect.provideContext(catalogue))
        const request = yield* HttpServerRequest.HttpServerRequest
        const body = yield* Effect.option(request.arrayBuffer)
        if (Option.isNone(body)) return tooLarge
        const text = new Uint8Array(body.value)
        if (text.byteLength === 0) return yield* new TextRejected({ field: "The upload", reason: "it is empty" })
        if (!isUtf8(text)) return yield* new TextRejected({ field: "The upload", reason: "it isn't UTF-8 text" })
        return yield* ingest(details, courseId, text)
      }).pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(MAX_UPLOAD_BYTES)))
    )

    return HttpRouter.add("POST", "/api/courses/:courseId/sources/upload", upload)
  })
)

/** The upload, behind the sign-in. Needs the catalogue, `SourceUploads`, `CorpusIngestStarter` and `SecureRandom`. */
export const StudioRoutes = Uploads.pipe(Layer.provide(SignedInMiddleware.layer))
