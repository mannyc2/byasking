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

/** Second in the list, with the review that has waited longest. An agent is teaching it. */
export const geometry = {
  courseId: "geometry",
  title: "Geometry",
  version: 1,
  skills: [{ skillId: "area", name: "Area", prerequisites: [], level: 3, dueAt: null, misconceptions: [] }],
  nextSkill: null,
  activeAgent: "cursor"
}

export const courses = {
  courses: [logic, geometry].map(({ skills, ...course }) => ({ ...course, skills: skills.length, due: 1 }))
}

/** Both came due on 19 December 2026: the one in Geometry an hour before the one in Logic. */
export const dueReviews = {
  dueNow: [
    { courseId: "geometry", skillId: "area", name: "Area", level: 3, dueAt: "2026-12-19T07:00:00.000Z" },
    { courseId: "logic", skillId: "truth-tables", name: "Truth tables", level: 2, dueAt: "2026-12-19T08:00:00.000Z" }
  ],
  dueLaterToday: [],
  nextDueAt: null
}

export const address = "https://tutor.test/mcp"

/** What one path answers: a body, a response, or an effect that gives one when the test is ready. */
export type Answer = (method: string) => Response | Effect.Effect<Response>

/** The API Worker as the page sees it: answers by path, and a record of each request's headers. */
export const fakeApi = (answer: (url: URL, method: string) => ReturnType<Answer>) => {
  // A browser resolves the app's relative URLs against the page.
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const requests: Array<{
    readonly path: string
    readonly method: string
    readonly headers: Readonly<Record<string, string | undefined>>
  }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        requests.push({ path: url.pathname, method: request.method, headers: request.headers })
        const answered = answer(url, request.method)
        return Effect.map(answered instanceof Response ? Effect.succeed(answered) : answered, (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  return { layer, requests, count: (path: string) => requests.filter((request) => request.path === path).length }
}

export const refused = (status: number) => Response.json({ error: "refused" }, { status })

/** Answers for a learner with two courses and these agents, or for a signed-out visitor. */
export const answersFor =
  (email: string | null, agents: ReadonlyArray<string> = ["claude_code"]) =>
  (url: URL): Response => {
    if (url.pathname === "/api/me") return Response.json({ email })
    if (email === null) return Response.json({ error: "signed_out" }, { status: 401 })
    switch (url.pathname) {
      case "/api/courses":
        return Response.json(courses)
      case "/api/courses/logic":
        return Response.json(logic)
      case "/api/courses/geometry":
        return Response.json(geometry)
      case "/api/reviews/due":
        return Response.json(dueReviews)
      case "/api/agents":
        return Response.json({ agents, address })
      default:
        return Response.json({ _tag: "UnknownCourse", courseId: url.pathname.split("/").at(-1) }, { status: 404 })
    }
  }
