import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { vi } from "vitest"

export const logic = {
  courseId: "logic",
  title: "Logic",
  version: 1,
  skills: [
    { skillId: "truth-tables", name: "Truth tables", prerequisites: [], level: 2, dueAt: null, misconceptions: [] },
    {
      skillId: "validity",
      name: "Validity",
      prerequisites: ["truth-tables"],
      level: 0,
      dueAt: null,
      misconceptions: ["takes_truth_for_validity"]
    }
  ],
  nextSkill: { skillId: "validity", name: "Validity", level: 0 },
  activeAgent: null
}

/** The API Worker as the page sees it: answers by path, and a record of each request's headers. */
export const fakeApi = (answer: (url: URL) => Response) => {
  // A browser resolves the app's relative URLs against the page.
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const requests: Array<{ readonly path: string; readonly headers: Readonly<Record<string, string | undefined>> }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        requests.push({ path: url.pathname, headers: request.headers })
        return HttpClientResponse.fromWeb(request, answer(url))
      })
    )
  )
  return { layer, requests }
}

/** Answers for a learner with one course and these agents, or for a signed-out visitor. */
export const answersFor =
  (email: string | null, agents: ReadonlyArray<string> = ["claude_code"]) =>
  (url: URL): Response => {
    if (url.pathname === "/api/me") return Response.json({ email })
    if (email === null) return Response.json({ error: "signed_out" }, { status: 401 })
    switch (url.pathname) {
      case "/api/courses":
        return Response.json({
          courses: [
            {
              courseId: "logic",
              title: "Logic",
              version: 1,
              skills: 2,
              due: 1,
              nextSkill: logic.nextSkill,
              activeAgent: null
            }
          ]
        })
      case "/api/courses/logic":
        return Response.json(logic)
      case "/api/reviews/due": {
        const due = {
          courseId: "logic",
          skillId: "truth-tables",
          name: "Truth tables",
          level: 2,
          dueAt: "2026-12-19T08:00:00.000Z"
        }
        return Response.json({ dueNow: [due], dueLaterToday: [], nextDueAt: null })
      }
      case "/api/agents":
        return Response.json({ agents, address: "https://tutor.test/mcp" })
      default:
        return Response.json({ _tag: "UnknownCourse", courseId: url.pathname.split("/").at(-1) }, { status: 404 })
    }
  }
