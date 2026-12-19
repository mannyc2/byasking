/** The web app's typed client against this server. Each has its own copy of TutorApi until core exports one. */
import { afterAll, describe, expect, it } from "vitest"
import { Effect, Exit, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { createCourse } from "@tutor/core"
import { CourseId, LearnerId, TokenId } from "@tutor/domain"
import { inProcessStore } from "@tutor/learner-store"
import { ApiClient, asApiFailed } from "../../web/src/services/apiClient.ts"
import { Bookmark, BOOKMARK_HEADER, layerBookmarkedHttp } from "../../web/src/services/Bookmark.ts"
import { makePrincipal } from "../src/v3Bridge.ts"
import { COURSE, ev } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp()
afterAll(() => app.runtime.dispose())

/** A browser tab signed in as one user, or as nobody. */
const tab = (user: string | null) => {
  const sent: Array<string | undefined> = []
  const http = Layer.succeed(HttpClient.HttpClient, HttpClient.make((request) =>
    Effect.promise(async () => {
      sent.push(request.headers[BOOKMARK_HEADER])
      const headers = { ...request.headers, ...(user === null ? {} : { cookie: `test_session=${user}` }) }
      return HttpClientResponse.fromWeb(request, await app.call(request.url, { method: request.method, headers }))
    })))
  const layer = ApiClient.layer.pipe(
    Layer.provide(layerBookmarkedHttp),
    Layer.provide([http, Bookmark.layer(() => ({ getItem: () => null, setItem: () => {} }))])
  )
  const run = <A, E>(call: (client: ApiClient["Service"]) => Effect.Effect<A, E>) =>
    Effect.runPromiseExit(Effect.flatMap(ApiClient, (client) => asApiFailed(call(client))).pipe(Effect.provide(layer)))
  return { run, sent }
}

describe("the web app's client against the API", () => {
  it("reads a learner's courses, due reviews and identity", async () => {
    globalThis.location ??= new URL(ORIGIN) as unknown as Location
    const principal = makePrincipal({
      learnerId: LearnerId.make("acct_ada"), tokenId: TokenId.make("tok_1"), client: "personal", agent: "claude_code",
      scopes: ["tutor:write"], jurisdiction: "g"
    })
    await Effect.runPromise(
      inProcessStore(app.engineFor("acct_ada"), principal).call(createCourse, { eventId: ev(1), ...COURSE } as any)
    )
    const ada = tab("ada")
    expect(await ada.run((client) => client.read.list_courses()))
      .toMatchObject(Exit.succeed({ courses: [{ courseId: "logic", title: "Logic", skills: 1 }] }))
    expect(await ada.run((client) => client.read.get_course({ params: { courseId: CourseId.make("logic") } })))
      .toMatchObject(Exit.succeed({ title: "Logic", skills: [{ skillId: "truth-tables", level: 0 }] }))
    expect(await ada.run((client) => client.read.get_due_reviews())).toMatchObject({ _tag: "Success" })
    expect(await ada.run((client) => client.read.whoami()))
      .toMatchObject(Exit.succeed({ learnerId: "acct_ada", client: "web" }))
  })

  it("gets 404 for a course that isn't the learner's, and 401 when signed out", async () => {
    const ethics = (client: ApiClient["Service"]) => client.read.get_course({ params: { courseId: CourseId.make("ethics") } })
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
