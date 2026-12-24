import { describe, expect, expectTypeOf, it, layer } from "@effect/vitest"
import { DateTime, Effect, Exit, Layer, Schema, Stream } from "effect"
import { HttpClientRequest, HttpRouter, HttpServer, HttpServerRequest } from "effect/http"
import { type HttpApi, HttpApiBuilder, HttpApiTest, OpenApi } from "effect/http-api"
import {
  defineContract,
  type Failure,
  type Input,
  type Output,
  type PathParam,
  type ServedGroups,
  serveHttpApi
} from "../src/index.ts"
import {
  Api,
  Authorize,
  Claimed,
  countJobs,
  DecodeErrors,
  groups,
  type Missing,
  Notes,
  question,
  type readNote,
  SignedIn,
  Visitor
} from "./fixtures.ts"

type GroupsOf<A> = A extends HttpApi.HttpApi<string, infer Groups> ? Groups : never

const as = (name: string) =>
  HttpRouter.middleware<{ provides: Claimed }>()((effect) => Effect.provideService(effect, Claimed, { name }))
const serverAs = (name: string) =>
  serveHttpApi(Api, groups).pipe(
    Layer.provide(Notes),
    // Merged in, not only provided: the router applies middleware as it adds the routes.
    Layer.provideMerge(as(name).layer),
    Layer.provideMerge(
      Layer.mergeAll(DecodeErrors.layer, Authorize.layer, SignedIn.layer, Visitor.layer, HttpServer.layerServices)
    )
  )
const makeClient = HttpApiTest.groups(Api, ["open", "read", "write", "manage", "jobs"])

/** One raw request, for what the typed client can't send. */
const send = (method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown) =>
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
  it("takes only a path whose names are in the input", () => {
    expectTypeOf<PathParam<"/courses/:courseId/own-nodes/:nodeId">>().toEqualTypeOf<"courseId" | "nodeId">()
    const spec = {
      description: "Reads a note.",
      scope: "tutor:read",
      input: Schema.Struct({ id: Schema.String }),
      output: Schema.Struct({}),
      errors: [],
      annotations: { title: "Read", readOnly: true },
      dependencies: []
    } as const
    expect(() =>
      // @ts-expect-error -- the input has no noteId
      defineContract("lost", { ...spec, http: { method: "POST", path: "/notes/:noteId" } })
    ).toThrow("noteId, which isn't in its input")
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

  it.effect("answers the open group with nobody signed in", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      expect(yield* client.open.greet()).toEqual({ hello: "anyone" })
    })
  )

  it.effect("reads what the path names from the path, and the rest from the body", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      const renamed = yield* client.write.rename_note({ params: { id: "n 1/2" }, payload: { title: "Meno" } })
      expect(renamed).toEqual({ id: "n 1/2", title: "Meno" })
      // The body can't say it means another note than the path does.
      expect(yield* send("PATCH", "/notes/n1", { id: "n2", title: "Meno" })).toEqual({
        status: 201,
        body: { id: "n1", title: "Meno" }
      })
      expect(yield* send("PATCH", "/notes/n1", {})).toEqual({
        status: 422,
        body: { _tag: "Malformed", part: "Payload" }
      })
    })
  )

  it.effect("answers with a status alone when there is nothing to say", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      expect(yield* client.write.forget_note({ params: { id: "n1" }, query: {} })).toBeUndefined()
      expect(yield* send("DELETE", "/notes/n1?quietly=true")).toEqual({ status: 204, body: null })
      expect(yield* send("DELETE", "/notes/gone")).toEqual({ status: 404, body: { _tag: "Missing", id: "gone" } })
    })
  )

  it.effect("streams events, each decoded as the contract says, or refuses before the first", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      const events = yield* client.write.follow_note({ params: { id: "n1" }, payload: { words: 2 } })
      const heard = yield* Stream.runCollect(events)
      expect(heard.map(({ word }) => word)).toEqual(["ann 1", "ann 2"])
      expect(heard.every(({ at }) => DateTime.isDateTime(at))).toBe(true)
      const refused = yield* Effect.flip(client.write.follow_note({ params: { id: "gone" }, payload: { words: 2 } }))
      expect(refused).toMatchObject({ _tag: "Missing", id: "gone" })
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
