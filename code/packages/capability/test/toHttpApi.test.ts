import { describe, expect, expectTypeOf, it, layer } from "@effect/vitest"
import { DateTime, Effect, Exit, Layer } from "effect"
import { HttpClientRequest, HttpRouter, HttpServer, HttpServerRequest } from "effect/http"
import { type HttpApi, HttpApiBuilder, HttpApiTest, OpenApi } from "effect/http-api"
import { type Failure, type Input, type Output, type ServedGroups, serveHttpApi } from "../src/index.ts"
import {
  Api,
  Authorize,
  Caller,
  countJobs,
  DecodeErrors,
  groups,
  type Missing,
  Notes,
  question,
  type readNote
} from "./fixtures.ts"

type GroupsOf<A> = A extends HttpApi.HttpApi<string, infer Groups> ? Groups : never

const as = (name: string) =>
  HttpRouter.middleware<{ provides: Caller }>()((effect) => Effect.provideService(effect, Caller, { name }))
const serverAs = (name: string) =>
  serveHttpApi(Api, groups).pipe(
    Layer.provide(Notes),
    // Merged in, not only provided: the router applies middleware as it adds the routes.
    Layer.provideMerge(as(name).layer),
    Layer.provideMerge(Layer.mergeAll(DecodeErrors.layer, Authorize.layer, HttpServer.layerServices))
  )
const makeClient = HttpApiTest.groups(Api, ["read", "manage", "jobs"])

/** One raw request, for what the typed client can't send. */
const send = (method: "GET" | "POST", path: string, body?: unknown) =>
  Effect.gen(function* () {
    const app = yield* HttpRouter.toHttpEffect(HttpApiBuilder.layer(Api))
    const request = HttpClientRequest.make(method)(`http://localhost${path}`)
    const sent = body === undefined ? request : yield* HttpClientRequest.bodyJson(request, body)
    const response = yield* app.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(sent))
    )
    const { body: payload, status } = response
    const text = payload._tag === "Uint8Array" ? new TextDecoder().decode(payload.body) : ""
    return { status, body: text === "" ? null : JSON.parse(text) }
  }).pipe(Effect.scoped)

describe("toHttpApi", () => {
  it("describes the same contracts as OpenAPI", () => {
    expect(OpenApi.fromApi(Api)).toMatchSnapshot()
  })
  it("keeps each contract's types", () => {
    expectTypeOf<Input<typeof readNote>>().toEqualTypeOf<{ readonly id: string }>()
    expectTypeOf<Output<typeof readNote>["at"]>().toEqualTypeOf<DateTime.Utc>()
    expectTypeOf<Failure<typeof readNote>>().toEqualTypeOf<Missing>()
  })
  it("serves a group only with contracts named after its endpoints", () => {
    type Served = ServedGroups<GroupsOf<typeof Api>>
    expectTypeOf(groups).toExtend<Served>()
    expectTypeOf({ ...groups, read: [countJobs] } as const).not.toExtend<Served>()
  })
})

layer(serverAs("ann"))("serveHttpApi", (it) => {
  it.effect("reads input from the path, the query string or the body, and runs the capability", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      expect(yield* client.read.read_note({ params: { id: "n1" } })).toMatchObject({ id: "n1", owner: "ann" })
      expect(yield* client.read.search_notes({ query: { word: "hi", limit: 2 } })).toEqual({ words: ["hi", "hi"] })
      expect(yield* client.jobs.count_jobs()).toEqual({ jobs: 3 })
      const at = yield* DateTime.now
      expect(yield* client.manage.drop_note({ payload: { id: "n1", at } })).toEqual({ dropped: true })
    })
  )

  it.effect("answers a declared error as itself", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      const error = yield* Effect.flip(client.read.read_note({ params: { id: "gone" } }))
      expect(error).toMatchObject({ _tag: "Missing", id: "gone" })
    })
  )

  it.effect("answers input that doesn't decode through the decode middleware, before any capability runs", () =>
    Effect.gen(function* () {
      const response = yield* send("GET", "/notes?word=hi&limit=many")
      expect(response).toEqual({ status: 422, body: { _tag: "Malformed", part: "Query" } })
      expect(yield* send("GET", "/notes/gone")).toEqual({ status: 404, body: { _tag: "Missing", id: "gone" } })
    })
  )

  it.effect("treats a pause for input as a bug: HTTP has no one to ask", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(send("POST", "/notes/drop", { id: "ask", at: 0 }))
      expect(Exit.hasDies(exit)).toBe(true)
      expect(String(exit)).not.toContain(question.requestState)
    })
  )
})

layer(serverAs("bob"))("authorize", (it) => {
  it.effect("sees the scope an endpoint needs, and runs before its input is read", () =>
    Effect.gen(function* () {
      expect((yield* send("GET", "/notes/n1")).status).toBe(200)
      expect(yield* send("POST", "/notes/drop", { not: "a note" })).toEqual({
        status: 403,
        body: { _tag: "Refused", needed: "tutor:manage" }
      })
    })
  )
})
