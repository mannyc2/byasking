import { Context, Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { CurrentPrincipal, type Principal, rejected } from "@tutor/core"
import {
  checkDiagram,
  DiagramCapabilities,
  getDiagram,
  guideDiagram,
  listDiagrams,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "@tutor/core/capabilities/diagrams"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { TextRejected } from "@tutor/domain"
import { WebAuthMiddleware } from "../auth/middleware.ts"

// The web app's diagram calls, as REST over the same contracts the MCP tools run: the signed-in learner's own
// diagrams, with the statuses a browser expects.

/**
 * Where each learner's diagrams are kept: the seam the Worker fills with the learner's object (the learner-store's
 * `DiagramsRepo`), and tests with a store of their own.
 */
export class LearnerDiagrams extends Context.Service<
  LearnerDiagrams,
  { readonly of: (principal: Principal) => DiagramStore["Service"] }
>()("@tutor/api/http/diagramRoutes/LearnerDiagrams") {}

const NO_STORE = { "cache-control": "no-store" }

/** The status each refusal answers with; a refusal not here is a bug of ours. */
const STATUS: Readonly<Record<string, number>> = {
  TextRejected: 400,
  QuotaExceeded: 403,
  UnknownCourse: 404,
  UnknownSkill: 404,
  UnknownDiagram: 404,
  SessionClosed: 409,
  StaleDiagramRevision: 409,
  IdempotencyConflict: 409,
  DiagramRejected: 422,
  InvalidBoardAction: 422,
  RateLimited: 429
}

interface Refusal {
  readonly _tag: string
  readonly message: string
}

const refusal = (error: Refusal) =>
  HttpServerResponse.jsonUnsafe(
    { ...error, _tag: error._tag, message: error.message },
    { status: STATUS[error._tag] ?? 500, headers: NO_STORE }
  )

const notJson = new TextRejected({ field: "The request", reason: "its body isn't a JSON object" })

/** What a call says: its JSON body, its query string and its path, as one object for the contract to decode. */
const said = (request: HttpServerRequest.HttpServerRequest, from: { readonly body?: boolean } = {}) =>
  Effect.gen(function* () {
    const query = Object.fromEntries(new URL(request.originalUrl, "https://tutor").searchParams)
    const params = yield* HttpRouter.params
    const body: unknown = from.body === true ? yield* Effect.mapError(request.json, () => notJson) : {}
    if (typeof body !== "object" || body === null || Array.isArray(body)) return yield* notJson
    // The path names what is acted on, over anything the body says.
    return { ...query, ...body, ...params }
  })

type JsonSchema = Schema.Top & { readonly DecodingServices: never; readonly EncodingServices: never }

/** A contract served over REST: its input decoded from what the call says, its output encoded as JSON. */
const serve = <In extends JsonSchema, Out extends JsonSchema>(
  spec: { readonly input: In; readonly output: Out },
  run: (input: In["Type"]) => Effect.Effect<Out["Type"], Refusal, DiagramStore>,
  options: {
    readonly body?: boolean
    readonly status?: 200 | 201
    /** Another answer than the output as JSON, when the output calls for one. */
    readonly answer?: (output: Out["Type"]) => HttpServerResponse.HttpServerResponse | undefined
  } = {}
) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(spec.input))
  const encode = Schema.encodeEffect(Schema.toCodecJson(spec.output))
  return (request: HttpServerRequest.HttpServerRequest) =>
    Effect.gen(function* () {
      const input = yield* Effect.flatMap(said(request, options), (raw) => Effect.mapError(decode(raw), rejected))
      const output = yield* run(input)
      const other = options.answer?.(output)
      if (other !== undefined) return other
      const json = yield* Effect.orDie(encode(output))
      return HttpServerResponse.jsonUnsafe(json, { status: options.status ?? 200, headers: NO_STORE })
    }).pipe(Effect.catch((error) => Effect.succeed(refusal(error))))
}

/**
 * Runs a call on the signed-in learner's diagrams. `WebAuthMiddleware` has already refused a call from another site
 * (`isCrossSite`) and one from a visitor who isn't signed in.
 */
const asLearner =
  (diagrams: LearnerDiagrams["Service"]) =>
  <E, R>(
    answer: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
  ) =>
    Effect.gen(function* () {
      const store = diagrams.of(yield* CurrentPrincipal)
      return yield* Effect.provideService(answer(yield* HttpServerRequest.HttpServerRequest), DiagramStore, store)
    })

/** An SVG drawing, served so that nothing in it can run as a page of ours. */
const svgResponse = (svg: string) =>
  HttpServerResponse.text(svg, {
    contentType: "image/svg+xml",
    headers: {
      ...NO_STORE,
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
      "x-content-type-options": "nosniff"
    }
  })

const routes = Effect.gen(function* () {
  const learner = asLearner(yield* LearnerDiagrams)
  // The drawing comes back only when ?format=svg asked for it, and then it is the answer itself.
  const get = serve(getDiagram.spec, yield* getDiagram.service, {
    answer: ({ svg }) => (svg === null ? undefined : svgResponse(svg))
  })
  const guide = serve(guideDiagram.spec, yield* guideDiagram.service)
  const check = serve(checkDiagram.spec, yield* checkDiagram.service, { body: true })
  const list = serve(listDiagrams.spec, yield* listDiagrams.service)
  const show = serve(showDiagram.spec, yield* showDiagram.service, { body: true, status: 201 })
  const patch = serve(patchDiagram.spec, yield* patchDiagram.service, { body: true })
  const record = serve(recordBoardAction.spec, yield* recordBoardAction.service, { body: true })

  return Layer.mergeAll(
    HttpRouter.add("GET", "/api/diagrams/guide", learner(guide)),
    HttpRouter.add("POST", "/api/diagrams/check", learner(check)),
    HttpRouter.add("GET", "/api/courses/:courseId/diagrams", learner(list)),
    HttpRouter.add("POST", "/api/courses/:courseId/diagrams", learner(show)),
    HttpRouter.add("GET", "/api/diagrams/:diagramId", learner(get)),
    HttpRouter.add("PATCH", "/api/diagrams/:diagramId", learner(patch)),
    HttpRouter.add("POST", "/api/diagrams/:diagramId/actions", learner(record))
  )
})

/**
 * The diagram calls under /api, for the signed-in learner: guide, check, list, show, read (as JSON or SVG), patch,
 * and record a board action. Needs `LearnerDiagrams` and what `WebAuthMiddleware` needs.
 */
export const DiagramRoutes = Layer.unwrap(routes).pipe(
  Layer.provide(DiagramCapabilities),
  Layer.provide(WebAuthMiddleware.layer)
)
