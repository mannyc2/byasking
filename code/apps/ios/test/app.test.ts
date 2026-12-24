import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { APP_CALLBACK, EMAIL_LINK_PATH, EMAIL_TOKEN_PATH } from "@tutor/core/emailLink"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId, SkillId } from "@tutor/domain"
import { Effect, Ref } from "effect"
import { Router } from "effect/ui"
import { Locator } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { HapticLog } from "../src/services/haptics.ts"
import { type Answer, goTo, named, openApp, phone, tab, TOKEN } from "./support/phone.ts"

type AppPlay = Effect.Success<typeof openApp>

const logic = CourseId.make("logic")
const press = (play: AppPlay, label: string) => play.fire(named(label), "press", { x: 0, y: 0 })
const topOf = (play: AppPlay) => play.root.model()!.stack.at(-1)!.route
const back = Effect.flatMap(Router.Router, (router) => router.back)

const course = {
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
      misconceptions: []
    }
  ],
  nextSkill: { skillId: "validity", name: "Validity", level: 0 },
  activeAgent: null
}

const due = {
  dueNow: [
    { courseId: "logic", skillId: "truth-tables", name: "Truth tables", level: 2, dueAt: "2026-12-19T08:00:00.000Z" }
  ],
  dueLaterToday: [],
  nextDueAt: null
}

/** A learner with one course and one review due. Anything else is a screen with nothing in it yet. */
const learner =
  (signedIn: () => boolean) =>
  (url: URL, method: string): Answer => {
    if (url.pathname === EMAIL_LINK_PATH) return Response.json({ request: "r3quest", expires_in: 600 })
    if (url.pathname === EMAIL_TOKEN_PATH) return Response.json({ access_token: TOKEN, token_type: "Bearer" })
    if (!signedIn()) return Response.json({ error: "signed_out" }, { status: 401 })
    switch (url.pathname) {
      case "/api/me":
        return Response.json({ email: "ada@example.com" })
      case "/api/courses":
        return Response.json({ courses: [{ ...course, skills: 2, due: 1, started: true, learned: 0 }] })
      case "/api/courses/logic":
        return Response.json(course)
      case "/api/reviews/due":
        return Response.json(due)
      case "/api/agents":
        return Response.json({ agents: ["claude_code"], address: "https://tutor.byasking.com/mcp" })
      default:
        return method === "GET"
          ? Response.json({ error: "missing" }, { status: 404 })
          : Response.json({ error: "refused" }, { status: 400 })
    }
  }

describe("IosApp", () => {
  it.live("opens sign-in for a learner with no token", () => {
    const { layer } = phone({ answer: learner(() => false) })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("When were you born?")).toExist()
      expect(topOf(play)._tag).toBe("SignIn")
      yield* play.expect(tab("Today")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("shows what's due on the Today tab's badge", () => {
    const { layer } = phone({ answer: learner(() => true), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(tab("Today, 1 due")).toExist()
      expect(topOf(play)._tag).toBe("Today")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("goes from sign-in through every screen, with the session over the tabs", () => {
    let signedIn = false
    const { layer } = phone({ answer: learner(() => signedIn) })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* openApp

      // Signed out: the age gate, the email, the mail's link back.
      yield* play.fire(named("Date of birth"), "input", { value: "1990-04-17" })
      yield* press(play, "Continue")
      yield* play.fire(named("Email"), "input", { value: "ada@example.com" })
      yield* press(play, "Email me a link")
      yield* play.expect(Locator.text("Check your email")).toExist()
      signedIn = true
      device.receiveURL(`${APP_CALLBACK}?code=c0de&return_to=%2F`)
      yield* play.expect(tab("Today, 1 due")).toExist()
      expect(topOf(play)._tag).toBe("Today")

      // Courses, by its tab; the course; one skill in it.
      yield* play.fire(tab("Courses"), "press", { x: 0, y: 0 })
      yield* play.expect(named("Find a course")).toExist()
      expect(topOf(play)._tag).toBe("Courses")
      yield* goTo(IosRoute.Course({ params: { courseId: logic } }))
      yield* play.expect(Locator.text("Next up: Validity.")).toExist()
      yield* goTo(IosRoute.Skill({ params: { courseId: logic, skillId: SkillId.make("validity") } }))
      expect(topOf(play)._tag).toBe("Skill")
      expect(play.root.model()!.stack.map((entry) => entry.route._tag)).toEqual(["Courses", "Course", "Skill"])

      // The session covers the tabs, and Back closes it onto the skill.
      yield* goTo(IosRoute.Session({ params: { courseId: logic } }))
      expect(topOf(play)._tag).toBe("Session")
      yield* play.expect(tab("Courses")).toBeAbsent()
      yield* back
      yield* play.expect(tab("Courses")).toExist()
      expect(topOf(play)._tag).toBe("Skill")

      // History, by its tab, starts its own stack; a source opens over it.
      yield* play.fire(tab("History"), "press", { x: 0, y: 0 })
      yield* play.expect(tab("History")).toExist()
      expect(play.root.model()!.stack.map((entry) => entry.route._tag)).toEqual(["History"])
      yield* goTo(IosRoute.Reader({ params: { courseId: logic, sourceId: SourceId.make("meno") }, search: {} }))
      expect(topOf(play)._tag).toBe("Reader")

      // Settings, by its tab.
      yield* play.fire(tab("Settings"), "press", { x: 0, y: 0 })
      expect(play.root.model()!.stack.map((entry) => entry.route._tag)).toEqual(["Settings"])
      const felt = yield* Effect.flatMap(HapticLog, Ref.get)
      expect(felt).toContain("select")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("opens a deep link to a course over Today once signed in", () => {
    const { layer } = phone({ answer: learner(() => true), token: TOKEN })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* openApp
      yield* play.expect(tab("Today, 1 due")).toExist()
      device.receiveURL("byasking://courses/logic")
      yield* play.expect(Locator.text("Next up: Validity.")).toExist()
      expect(topOf(play)._tag).toBe("Course")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("starts a course from a goal: says why it didn't once, and opens it when it did", () => {
    const answers = learner(() => true)
    let made: Answer = "offline"
    const { layer } = phone({
      answer: (url, method) => {
        // Nobody pays for a plan of it, so it starts as one skill.
        if (url.pathname === "/api/courses/draft") {
          return Response.json({ _tag: "NotEntitled", use: "draft" }, { status: 402 })
        }
        if (url.pathname !== "/api/courses") return answers(url, method)
        return method === "POST" ? made : Response.json({ courses: [] })
      },
      token: TOKEN
    })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* goTo(IosRoute.Courses({ search: {} }))
      yield* play.expect(named("Find a course")).toExist()
      yield* play.fire(named("What do you want to learn?"), "input", { value: "Greek" })
      yield* press(play, "Start course")
      yield* play
        .expect(Locator.text("The course didn't start. The tutor can't be reached. Try again once you're online."))
        .toExist()
      made = Response.json({ error: "refused" }, { status: 500 })
      yield* press(play, "Start course")
      yield* play.expect(Locator.text("The course didn't start. Try again.")).toExist()
      made = Response.json({ courseId: "greek-0000", version: 1, nextSkill: null })
      yield* press(play, "Start course")
      // Its page opens, under an id the phone made from the goal.
      yield* play.expect(Locator.text("Couldn't find this course")).toExist()
      expect(topOf(play)._tag).toBe("Course")
      expect(yield* Effect.flatMap(HapticLog, Ref.get)).toEqual(["error", "error", "success"])
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
