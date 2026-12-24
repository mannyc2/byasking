import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import { CourseId } from "@tutor/domain"
import { ApiClient, ApiFailed, asApiFailed, needsFreshSignIn } from "../src/client.ts"

type Send = (
  request: HttpClientRequest.HttpClientRequest
) => Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>
/** The client over a server at an address of its own. */
const over = (send: Send) =>
  ApiClient.layer.pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.mapRequest(HttpClient.make(send), HttpClientRequest.prependUrl("https://tutor.test"))
      )
    )
  )
const answering = (answer: () => Response) =>
  over((request) => Effect.sync(() => HttpClientResponse.fromWeb(request, answer())))
const getCourse = ApiClient.use((client) =>
  asApiFailed(client.read.get_course({ params: { courseId: CourseId.make("logic") } }))
)

describe("a call that fails", () => {
  it.effect.each([
    ["one the call declares", 404, { _tag: "UnknownCourse", courseId: "logic" }, "UnknownCourse"],
    ["one the middleware declares", 401, { _tag: "SignedOut" }, "SignedOut"],
    ["one nobody declares", 500, { oops: true }, undefined],
    ["a page some proxy put in the way", 403, "<html>", undefined]
  ] as const)("keeps the status of %s, and its name when it has one", ([, status, body, reason]) =>
    Effect.gen(function* () {
      const failed = yield* Effect.flip(getCourse)
      expect(failed).toEqual(new ApiFailed(reason === undefined ? { status } : { status, reason }))
    }).pipe(Effect.provide(answering(() => Response.json(body, { status }))))
  )

  it.effect("is status 0 when nothing came back", () =>
    Effect.gen(function* () {
      const failed = yield* Effect.flip(getCourse)
      expect(failed).toEqual(new ApiFailed({ status: 0 }))
    }).pipe(
      Effect.provide(
        over((request) =>
          Effect.fail(new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request }) }))
        )
      )
    )
  )

  it.effect("tells a stale sign-in from a call the token may not make", () =>
    Effect.gen(function* () {
      const remove = ApiClient.use((client) => asApiFailed(client.manage.delete_account()))
      expect(needsFreshSignIn(yield* Effect.flip(remove))).toBe(true)
      expect(needsFreshSignIn(new ApiFailed({ status: 403, reason: "ScopeMissing" }))).toBe(false)
    }).pipe(
      Effect.provide(
        answering(() =>
          Response.json({ _tag: "StepUpRequired", reason: "delete", maxAgeSeconds: 600 }, { status: 403 })
        )
      )
    )
  )
})
