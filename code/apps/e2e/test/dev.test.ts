/** The dev server's own parts: its seed, over the real API, and the sign-in and addresses that stand in for a browser's. */
import { Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { expect, it } from "vitest"
import { fromBrowser } from "../src/dev/browser.ts"
import { makeDevStack } from "../src/dev/stack.ts"

const PAGE = "https://dev.example:5190"

it("seeds a learner every page has something to show for, and signs a browser in behind a proxy", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { dispose, seeded, services } = yield* makeDevStack
      yield* Effect.gen(function* () {
        const { app, token } = yield* seeded
        const ask = (path: string, init: RequestInit = {}) =>
          fromBrowser(app).pipe(
            Effect.provideService(
              HttpServerRequest.HttpServerRequest,
              HttpServerRequest.fromWeb(new Request(new URL(path, "http://localhost:5290"), init))
            ),
            Effect.map((response) => HttpServerResponse.toWeb(response)),
            Effect.flatMap((response) =>
              Effect.map(
                Effect.promise(() => response.text()),
                (text) => ({ status: response.status, headers: response.headers, text })
              )
            ),
            Effect.scoped
          )
        const fromPage = { origin: PAGE, "sec-fetch-site": "same-origin" }

        // The form goes straight on to what its mail would link to, which signs the browser in.
        const form = new URLSearchParams({ email: "ada@example.com", return_to: "/courses" })
        const sent = yield* ask("/sign-in", {
          method: "POST",
          // The sign-in page sends no referrer, so a browser gives its form's origin as "null".
          headers: { ...fromPage, origin: "null" },
          body: form
        })
        expect(sent.status).toBe(303)
        const entered = yield* ask(sent.headers.get("location") ?? "")
        expect(entered.headers.get("location")).toBe("/courses")
        const cookie = entered.headers.get("set-cookie")?.split(";")[0] ?? ""

        const read = (path: string) =>
          Effect.map(ask(path, { headers: { cookie, "sec-fetch-site": "same-origin" } }), ({ status, text }) => {
            expect(status, path).toBe(200)
            return JSON.parse(text)
          })
        expect((yield* read("/api/courses")).courses).toHaveLength(3)
        expect((yield* read("/api/reviews/due")).dueNow.length).toBeGreaterThan(0)
        expect(yield* read("/api/courses/plato-meno-70-86/stage")).toMatchObject({
          beats: [{ title: "Meno's paradox" }, { title: "Learning as recollection" }],
          pendingAnswer: null
        })
        expect(yield* read("/api/settings")).toMatchObject({ name: "Ada" })

        const rename = (headers: Record<string, string>) =>
          ask("/api/settings", {
            method: "PATCH",
            headers: { cookie, "content-type": "application/json", ...headers },
            body: JSON.stringify({ name: "Ada L." })
          })
        expect((yield* rename(fromPage)).status).toBe(200)
        expect((yield* rename({ origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status).toBe(403)

        // What the studio asks goes to the stand-in model over the real client, and comes back checked.
        const author = (path: string, body: unknown) =>
          Effect.map(
            ask(`/api/courses/everyday-logic/${path}`, {
              method: "POST",
              headers: { cookie, "content-type": "application/json", ...fromPage },
              body: JSON.stringify(body)
            }),
            ({ status, text }) => {
              expect(status, path).toBe(200)
              return JSON.parse(text)
            }
          )
        expect(yield* author("map/propose", { message: "Add a skill about paradoxes", earlier: [] })).toMatchObject({
          version: 1,
          changes: [{ _tag: "AddSkill", skillId: "paradoxes", name: "Paradoxes" }]
        })
        expect((yield* author("map/propose", { message: "Is it any good?", earlier: [] })).changes).toEqual([])
        expect(
          yield* author("sources/describe", { opening: "Title: Meno\nAuthor: Plato\n\nCan virtue be taught?" })
        ).toEqual({ title: "Meno", author: "Plato", translator: "", edition: "", licence: "" })

        // The terminal and an agent have a token, and no page.
        expect((yield* ask("/api/courses", { headers: { authorization: `Bearer ${token}` } })).status).toBe(200)
      }).pipe(Effect.scoped, Effect.provide(services))
      yield* dispose
    })
  ))
