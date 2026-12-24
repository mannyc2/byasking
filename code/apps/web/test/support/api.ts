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
  courses: [logic, geometry].map(({ skills, ...course }) => ({
    ...course,
    skills: skills.length,
    due: 1,
    started: true,
    learned: skills.filter(({ level }) => level >= 3).length
  }))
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

/** The settings of a learner who hasn't changed any. */
export const settings = {
  name: null,
  timeZone: "Europe/Athens",
  nudgesEnabled: false,
  nudgeTime: "08:30",
  appearance: { theme: "light", motion: "device", pace: null }
}

export const address = "https://tutor.test/mcp"

/** What one path answers: a body, a response, or an effect that gives one when the test is ready. */
export type Answer = (method: string, body: unknown) => Response | Effect.Effect<Response>

/** The API Worker as the page sees it: answers by path, and a record of each request's headers. */
export const fakeApi = (answer: (url: URL, method: string, body: unknown) => ReturnType<Answer>) => {
  // A browser resolves the app's relative URLs against the page.
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const requests: Array<{
    readonly path: string
    readonly query: string
    readonly method: string
    readonly headers: Readonly<Record<string, string | undefined>>
    /** What was sent, or null when nothing was. */
    readonly body: unknown
  }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        const sent = request.body
        const body = sent._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(sent.body)) : null
        requests.push({ path: url.pathname, query: url.search, method: request.method, headers: request.headers, body })
        const answered = answer(url, request.method, body)
        return Effect.map(answered instanceof Response ? Effect.succeed(answered) : answered, (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  return { layer, requests, count: (path: string) => requests.filter((request) => request.path === path).length }
}

/** An answer with no reason in it, as a proxy or a server in trouble gives. */
export const refused = (status: number) => Response.json({ error: "refused" }, { status })

/** The refusal of a write that needs a newer sign-in than the page has. */
export const stepUp = (reason: "delete" | "token" | "key" | "manage") =>
  Response.json({ _tag: "StepUpRequired", reason, maxAgeSeconds: 600 }, { status: 403 })

/** A course with no session open. */
const noStage = (courseId: string) => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})

/** A course of one's own that nobody else can open. */
export const nobodyElse = { visibility: "private", mine: true, shownAs: null, learners: [] }

/** Answers for a learner with two courses and these agents, or for a signed-out visitor. */
export const answersFor =
  (email: string | null, agents: ReadonlyArray<string> = ["claude_code"]) =>
  (url: URL): Response => {
    const stageOf = /^\/api\/courses\/([^/]+)\/stage$/.exec(url.pathname)?.[1]
    if (url.pathname === "/api/me") return Response.json({ email })
    if (email === null) return Response.json({ _tag: "SignedOut" }, { status: 401 })
    if (stageOf !== undefined) return Response.json(noStage(stageOf))
    switch (url.pathname) {
      case "/api/courses":
        return Response.json(courses)
      case "/api/courses/logic":
        return Response.json(logic)
      case "/api/courses/geometry":
        return Response.json(geometry)
      case "/api/courses/logic/learners":
      case "/api/courses/geometry/learners":
        return Response.json(nobodyElse)
      case "/api/reviews/due":
        return Response.json(dueReviews)
      case "/api/agents":
        return Response.json({ agents, address })
      case "/api/settings":
        return Response.json(settings)
      case "/api/catalogue":
        return Response.json({ courses: [], nextAfter: null })
      default:
        return Response.json({ _tag: "UnknownCourse", courseId: url.pathname.split("/").at(-1) }, { status: 404 })
    }
  }
