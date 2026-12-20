/** The web app's typed client against this server. */
import { afterAll, describe, expect, it } from "vitest"
import { Effect, Exit, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { CourseId, EventId, SkillId } from "@tutor/domain"
import { ApiClient, asApiFailed } from "../../web/src/services/apiClient.ts"
import { Bookmark, BOOKMARK_HEADER, layerBookmarkedHttp } from "../../web/src/services/Bookmark.ts"
import { ev } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp()
afterAll(() => app.dispose())

const logic = CourseId.make("logic")

/** A browser tab signed in as one user, or as nobody. */
const tab = (user: string | null) => {
  const sent: Array<string | undefined> = []
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.promise(async () => {
        sent.push(request.headers[BOOKMARK_HEADER])
        const headers = {
          ...request.headers,
          "sec-fetch-site": "same-origin",
          ...(user === null ? {} : { cookie: `test_session=${user}` })
        }
        const body = request.body._tag === "Uint8Array" ? { body: new Uint8Array(request.body.body) } : {}
        return HttpClientResponse.fromWeb(
          request,
          await app.call(request.url, { method: request.method, headers, ...body })
        )
      })
    )
  )
  const layer = ApiClient.layer.pipe(
    Layer.provide(layerBookmarkedHttp),
    Layer.provide([http, Bookmark.layer(() => ({ getItem: () => null, setItem: () => {} }))])
  )
  const run = <A, E>(call: (client: ApiClient["Service"]) => Effect.Effect<A, E>) =>
    Effect.runPromiseExit(Effect.flatMap(ApiClient, (client) => asApiFailed(call(client))).pipe(Effect.provide(layer)))
  return { run, sent }
}

describe("the web app's client against the API", () => {
  it("creates a course, reads it back, and deletes it without asking twice", async () => {
    globalThis.location ??= new URL(ORIGIN) as unknown as Location
    const ada = tab("ada")
    const created = await ada.run((client) =>
      client.write.create_course({
        payload: {
          eventId: EventId.make(ev(1)),
          courseId: logic,
          title: "Logic",
          skills: [{ id: SkillId.make("truth-tables"), name: "Truth tables", prerequisites: [] }]
        }
      })
    )
    expect(created).toMatchObject(Exit.succeed({ courseId: "logic", version: 1 }))
    expect(await ada.run((client) => client.read.list_courses())).toMatchObject(
      Exit.succeed({ courses: [{ courseId: "logic", title: "Logic", skills: 1 }] })
    )
    expect(await ada.run((client) => client.read.get_course({ params: { courseId: logic } }))).toMatchObject(
      Exit.succeed({ title: "Logic", skills: [{ skillId: "truth-tables", level: 0 }], activeAgent: null })
    )
    expect(await ada.run((client) => client.read.get_due_reviews({ query: {} }))).toMatchObject({ _tag: "Success" })
    const { learnerId } = await app.learnerFor("ada")
    expect(await ada.run((client) => client.read.whoami())).toMatchObject(Exit.succeed({ learnerId, client: "web" }))

    // Over MCP this one stops to ask the learner. Here they clicked it on their own page.
    const deleted = await ada.run((client) =>
      client.manage.delete_course({ payload: { eventId: EventId.make(ev(2)), courseId: logic } })
    )
    expect(deleted).toMatchObject({ _tag: "Success" })
    expect(await ada.run((client) => client.read.list_courses())).toMatchObject(Exit.succeed({ courses: [] }))
  })

  it("gets 404 for a course that isn't the learner's, and 401 when signed out", async () => {
    const ethics = (client: ApiClient["Service"]) =>
      client.read.get_course({ params: { courseId: CourseId.make("ethics") } })
    expect(await tab("bob").run(ethics)).toEqual(Exit.fail(expect.objectContaining({ _tag: "ApiFailed", status: 404 })))
    expect(await tab(null).run(ethics)).toEqual(Exit.fail(expect.objectContaining({ _tag: "ApiFailed", status: 401 })))
  })

  it("carries the server's bookmark from one call to the next", async () => {
    const ada = tab("ada")
    await ada.run((client) => Effect.andThen(client.read.list_courses(), client.read.list_courses()))
    expect(ada.sent[0]).toBeUndefined()
    expect(ada.sent[1]).toMatch(/^[0-9a-f]{8}-/)
  })
})
