import { describe, expect, it, layer } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { HttpClientRequest, HttpRouter, HttpServer, HttpServerRequest } from "effect/http"
import { HttpApiBuilder, HttpApiTest, OpenApi } from "effect/http-api"
import { Tool } from "effect/ai"
import * as JsonSchema from "effect/JsonSchema"
import { SkillId } from "@tutor/domain"
import {
  apiContracts,
  ClientInteraction,
  HttpCapabilities,
  type Principal,
  toolContracts,
  TutorApi,
  TutorApiHandlers,
  TutorTools
} from "../src/index.ts"
import { AppServices, course, everything, newCourse, principal, requestServices, uuid } from "./world.ts"

/** The real handlers behind the real router, as one signed-in caller. */
const serverFor = (caller: Principal) => {
  const PerRequest = HttpRouter.middleware<{
    provides: Layer.Success<ReturnType<typeof requestServices>> | ClientInteraction
  }>()(
    Effect.map(
      Layer.build(Layer.merge(requestServices(caller), ClientInteraction.firstParty)),
      (services) => (answer) => Effect.provideContext(answer, services)
    )
  )
  return TutorApiHandlers.pipe(
    Layer.provide(HttpCapabilities),
    Layer.provide(AppServices),
    Layer.provideMerge(PerRequest.layer),
    Layer.provideMerge(HttpServer.layerServices)
  )
}
const makeClient = HttpApiTest.groups(TutorApi, ["read", "write", "manage", "jobs", "transcripts"])

/** One raw request, for what the typed client can't send. */
const send = (method: "GET" | "POST", path: string, body?: unknown) =>
  Effect.gen(function* () {
    const app = yield* HttpRouter.toHttpEffect(HttpApiBuilder.layer(TutorApi))
    const request = HttpClientRequest.make(method)(`http://localhost${path}`)
    const sent = body === undefined ? request : yield* HttpClientRequest.bodyJson(request, body)
    const response = yield* app.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(sent))
    )
    const text = response.body._tag === "Uint8Array" ? new TextDecoder().decode(response.body.body) : "null"
    return { status: response.status, body: JSON.parse(text) }
  }).pipe(Effect.scoped)

describe("the wire", () => {
  it("is the same OpenAPI as before", () => {
    expect(OpenApi.fromApi(TutorApi)).toMatchSnapshot()
  })
  it("is the same tool schemas as before, in JSON Schema draft 7", () => {
    const draft7 = (schema: Schema.Top) => JsonSchema.toDocumentDraft07(Schema.toJsonSchemaDocument(schema))
    expect(
      Object.fromEntries(
        TutorTools.tools.map((tool) => [
          tool.name,
          {
            description: tool.description,
            input: draft7(tool.parametersSchema),
            output: draft7(tool.successSchema)
          }
        ])
      )
    ).toMatchSnapshot()
  })
  it("gives every tool an input that is an object", () => {
    for (const tool of TutorTools.tools) expect(Tool.getJsonSchema(tool)).toMatchObject({ type: "object" })
  })
  it("shows agents the ids and codes it will accept", () => {
    const schemaOf = (name: string) =>
      JSON.stringify(TutorTools.tools.filter((tool) => tool.name === name).map((tool) => Tool.getJsonSchema(tool)))
    expect(schemaOf("create_course")).toContain("^[a-z0-9][a-z0-9_-]{0,63}$")
    expect(schemaOf("create_course")).toContain("^[a-z0-9][a-z0-9-]{0,63}$")
    expect(schemaOf("record_check")).toContain("^[a-z][a-z0-9_]{0,39}$")
  })
  it("keeps the HTTP-only capabilities away from models, and the key setup away from HTTP", () => {
    const tools = toolContracts.map((c): string => c.contractName)
    const endpoints = Object.values(apiContracts).flatMap((group) => group.map((c): string => c.contractName))
    expect(endpoints.filter((name) => !tools.includes(name))).toEqual([
      "list_beats",
      "submit_answer",
      "correct_grade",
      "submit_import",
      "ingest_turns"
    ])
    expect(tools.filter((name) => !endpoints.includes(name))).toEqual([
      "get_settings",
      "edit_skill_map",
      "import_session",
      "update_stage",
      "browse_courses",
      "copy_course",
      "search_corpus",
      "get_passage",
      "find_beats",
      "add_source",
      "publish_course",
      "get_course_counts",
      "report_course",
      "configure_byo_key"
    ])
  })
})

layer(serverFor(everything))("TutorApi", (it) => {
  it.effect("runs a course from creating it to deleting it", () =>
    Effect.gen(function* () {
      const { manage, read, write } = yield* makeClient
      const payload = {
        ...newCourse,
        courseId: course,
        skills: newCourse.skills.map((s) => ({
          ...s,
          id: SkillId.make(s.id),
          prerequisites: s.prerequisites.map((p) => SkillId.make(p))
        }))
      }
      expect(yield* write.create_course({ payload })).toMatchObject({ version: 1, nextSkill: { skillId: "tables" } })
      const { sessionId } = yield* write.start_session({ payload: { eventId: uuid(2), courseId: course } })
      const view = yield* read.get_course({ params: { courseId: course } })
      expect(view.skills.map((skill) => skill.skillId)).toEqual(["tables", "proofs"])
      expect(yield* read.get_due_reviews({ query: { limit: 5 } })).toEqual({
        dueNow: [],
        dueLaterToday: [],
        nextDueAt: null
      })
      expect((yield* read.whoami()).timeZone).toBe("UTC")
      yield* write.end_session({ payload: { eventId: uuid(3), sessionId } })
      expect((yield* manage.export_my_data({ query: {} })).events.map((r) => r.event._tag)).toEqual([
        "Enrolled",
        "SessionStarted",
        "SessionEnded"
      ])
      const deletion = { eventId: uuid(4), courseId: course }
      expect(yield* manage.delete_course({ payload: deletion })).toEqual({ outcome: "deleted" })
      expect(yield* read.list_courses()).toEqual({ courses: [] })
    })
  )

  it.effect("stores a transcript once and starts an import from it", () =>
    Effect.gen(function* () {
      const { jobs } = yield* makeClient
      const turn = { turnId: "t1", role: "learner", text: "It's <b>false</b>", occurredAt: "2026-12-19T10:00:00.000Z" }
      const turns = { externalSessionId: "chat-1", source: "claude-code-hook", turns: [turn] }
      expect(yield* send("POST", "/api/transcripts/turns", turns)).toEqual({ status: 200, body: { stored: 1 } })
      expect(yield* send("POST", "/api/transcripts/turns", turns)).toEqual({ status: 200, body: { stored: 0 } })
      const elsewhere = { ...turns, externalSessionId: "chat-2" }
      expect(yield* send("POST", "/api/imports", { ...elsewhere, eventId: uuid(21), courseId: "nope" })).toEqual({
        status: 404,
        body: { _tag: "UnknownCourse", courseId: "nope" }
      })
      // Refused before anything was stored: these turns are still new.
      expect(yield* send("POST", "/api/transcripts/turns", elsewhere)).toEqual({ status: 200, body: { stored: 1 } })
      expect((yield* send("POST", "/api/courses", { ...newCourse, eventId: uuid(22) })).status).toBe(200)
      const submitted = yield* send("POST", "/api/imports", { ...turns, eventId: uuid(20), courseId: "logic" })
      expect(submitted).toMatchObject({ status: 200, body: { kind: "ImportSession", status: "working" } })
      const job = yield* jobs.get_job({ params: { jobId: submitted.body.jobId } })
      expect(job.status).toBe("working")
    })
  )

  it.effect("answers each refusal with its status and itself", () =>
    Effect.gen(function* () {
      expect(yield* send("GET", "/api/courses/nope")).toEqual({
        status: 404,
        body: { _tag: "UnknownCourse", courseId: "nope" }
      })
      const closed = { eventId: uuid(30), sessionId: "s_gone" }
      expect(yield* send("POST", "/api/sessions/end", closed)).toEqual({
        status: 409,
        body: { _tag: "SessionClosed", session: "s_gone" }
      })
    })
  )

  it.effect("names the field when a request doesn't decode", () =>
    Effect.gen(function* () {
      const linked = { ...newCourse, eventId: uuid(40), title: "See https://example.com" }
      expect(yield* send("POST", "/api/courses", linked)).toEqual({
        status: 422,
        body: { _tag: "TextRejected", field: "title", reason: "it contains a link" }
      })
      const nested = { ...newCourse, eventId: uuid(41), skills: [{ ...newCourse.skills[0], name: "x".repeat(121) }] }
      expect(yield* send("POST", "/api/courses", nested)).toEqual({
        status: 422,
        body: { _tag: "TextRejected", field: "skills.0.name", reason: "it is longer than 120 characters" }
      })
      expect(yield* send("GET", "/api/reviews/due?limit=0")).toMatchObject({
        status: 422,
        body: { _tag: "TextRejected", field: "limit" }
      })
    })
  )
})

layer(serverFor(principal(["tutor:read"])))("a caller who may only read", (it) => {
  it.effect("can read, and is told which scope anything else needs", () =>
    Effect.gen(function* () {
      expect((yield* send("GET", "/api/courses")).status).toBe(200)
      expect(yield* send("POST", "/api/courses", newCourse)).toEqual({
        status: 403,
        body: { _tag: "ScopeMissing", needed: "tutor:write" }
      })
      expect(yield* send("GET", "/api/export")).toEqual({
        status: 403,
        body: { _tag: "ScopeMissing", needed: "tutor:manage" }
      })
    })
  )
})
