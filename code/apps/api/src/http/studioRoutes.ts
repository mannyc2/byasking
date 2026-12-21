/**
 * The course studio's calls, for the owner on the tutor's own pages: the skill map, the course's texts, its saved beats
 * and the check of what a beat cites. Each goes through the core's contract of the same name, or `BeatCheck`, so it
 * answers as the MCP tool does. An upload too large to paste is kept, then taken in by the ingest workflow.
 */
import { ByteSize, Effect, Layer, Option, Schema, Struct } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { CourseId, TextRejected } from "@tutor/domain"
import { CurrentPrincipal } from "@tutor/core"
import {
  type CatalogueServices,
  findCourse,
  getCourseCounts,
  ownedCourse,
  publishCourse
} from "@tutor/core/capabilities/catalogue"
import { addSource, CorpusCapabilities, findBeats } from "@tutor/core/capabilities/corpus"
import { editSkillMap, SkillMaps } from "@tutor/core/capabilities/skillMap"
import { BeatCheck } from "@tutor/course"
import { problem, WebAuthMiddleware } from "../auth/middleware.ts"
import { CorpusIngestStarter, MAX_UPLOAD_BYTES, SourceUploads } from "../workflows/corpusIngestWorkflow.ts"
import { answer, fromAddress, fromBody, noStore, respondWith, settle } from "./answers.ts"
import { LearnerPortsMiddleware } from "./api.ts"

/** A beat's words, with its citations in them as `[[Meno 80d]]`. Far more than a beat ever says. */
const CheckBeat = Schema.Struct({
  courseId: CourseId,
  text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(20_000))
})
const CheckedRefs = Schema.Struct({ refs: Schema.Array(Schema.String) })

/** What an upload says about its text, in its query: what `add_source` takes, but for the text, which is the body. */
const UploadDetails = addSource.spec.input.mapFields(Struct.omit(["text", "originalText"]))
type UploadDetails = typeof UploadDetails.Type

/** The course a beat is checked against: one the learner may see, or their own, put in the catalogue if it isn't yet. */
const checkedCourse = (courseId: CourseId) =>
  Effect.flatMap(CurrentPrincipal, ({ learnerId }) =>
    Effect.catchTag(findCourse(learnerId, courseId), "UnknownCourse", () => ownedCourse(courseId))
  )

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

const Studio = Layer.unwrap(
  Effect.gen(function* () {
    const edit = yield* editSkillMap.service
    const add = yield* addSource.service
    const find = yield* findBeats.service
    const publish = yield* publishCourse.service
    const count = yield* getCourseCounts.service
    const beats = yield* BeatCheck
    const uploads = yield* SourceUploads
    const ingests = yield* CorpusIngestStarter
    const random = yield* SecureRandom.SecureRandom
    const catalogue = yield* Effect.context<CatalogueServices>()

    const check = settle(
      Effect.gen(function* () {
        const { courseId: asked, text } = yield* fromBody(CheckBeat)
        const { courseId } = yield* checkedCourse(asked)
        const viewer = (yield* CurrentPrincipal).learnerId
        const refs = yield* beats.check({ courseId, viewer, text })
        return yield* respondWith(CheckedRefs)({ refs })
      }).pipe(
        Effect.provideContext(catalogue),
        Effect.catchTag("CitationRejected", ({ problems }) =>
          Effect.succeed(HttpServerResponse.jsonUnsafe({ problems }, { status: 422, headers: noStore }))
        )
      )
    )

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
        const details = yield* fromAddress(UploadDetails)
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

    const at = <P extends string>(path: P) => `/api/courses/:courseId${path}` as const
    return HttpRouter.addAll([
      HttpRouter.route(
        "POST",
        at("/skills"),
        answer(editSkillMap.spec.output, Effect.flatMap(fromBody(editSkillMap.spec.input), edit))
      ),
      HttpRouter.route(
        "POST",
        at("/sources"),
        answer(addSource.spec.output, Effect.flatMap(fromBody(addSource.spec.input), add))
      ),
      HttpRouter.route("POST", at("/sources/upload"), upload),
      HttpRouter.route(
        "GET",
        at("/beats"),
        answer(findBeats.spec.output, Effect.flatMap(fromAddress(findBeats.spec.input), find))
      ),
      HttpRouter.route("POST", at("/beats/check"), check),
      // The catalogue's own addresses for these stay, under /api/catalogue.
      HttpRouter.route(
        "POST",
        at("/publish"),
        answer(publishCourse.spec.output, Effect.flatMap(fromBody(publishCourse.spec.input), publish))
      ),
      HttpRouter.route(
        "GET",
        at("/counts"),
        answer(getCourseCounts.spec.output, Effect.flatMap(fromAddress(getCourseCounts.spec.input), count))
      )
    ])
  })
)

/**
 * The studio's routes, behind the web sign-in, with the caller's own ports opened over their object. Needs the
 * catalogue (`CourseStore`, `CorpusSearch`, `BeatCheck`, a `Digest`), `SourceUploads`, `CorpusIngestStarter` and
 * `SecureRandom`.
 */
export const StudioRoutes = Studio.pipe(
  Layer.provide(Layer.mergeAll(CorpusCapabilities, SkillMaps)),
  Layer.provide(LearnerPortsMiddleware.combine(WebAuthMiddleware).layer)
)
