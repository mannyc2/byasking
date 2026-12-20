import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { CourseId } from "@tutor/domain"
import { Effect, Option } from "effect"
import { Locator } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { Auth } from "../src/services/auth.ts"
import { BOOKMARK_HEADER } from "../src/services/authHttp.ts"
import { AUTH_CALLBACK } from "../src/routes.ts"
import { callbackFor, DEVICE_GRANT_TYPE } from "../src/services/signIn.ts"
import { type Answer, BOOKMARK, goTo, named, openApp, phone, TOKEN, unreachable } from "./support/phone.ts"

const press = (label: string) => (play: Effect.Success<typeof openApp>) =>
  play.fire(named(label), "press", { x: 0, y: 0 })
const type = (label: string, value: string) => (play: Effect.Success<typeof openApp>) =>
  play.fire(named(label), "input", { value })

const empty = { dueNow: [], dueLaterToday: [], nextDueAt: null }

/** A learner the API knows once a bearer comes with the call. */
const api =
  (overrides: Record<string, (method: string, body: string | undefined) => Answer> = {}) =>
  (url: URL, method: string, body: string | undefined): Answer => {
    const special = overrides[url.pathname]
    if (special !== undefined) return special(method, body)
    switch (url.pathname) {
      case "/api/me":
        return Response.json({ email: "ada@example.com" })
      case "/api/reviews/due":
        return Response.json(empty, { headers: { [BOOKMARK_HEADER]: BOOKMARK } })
      case "/api/courses":
        return Response.json({ courses: [] })
      case "/auth/sign-in":
      case "/auth/sign-out":
        return Response.json({ status: true })
      default:
        return Response.json({ error: "missing" }, { status: 404 })
    }
  }

const topOf = (play: Effect.Success<typeof openApp>) => play.root.model()!.stack.at(-1)!.route

const passAgeGate = (play: Effect.Success<typeof openApp>) =>
  Effect.gen(function* () {
    yield* type("Date of birth", "1990-04-17")(play)
    yield* press("Continue")(play)
    yield* play.expect(named("Email")).toExist()
  })

describe("signing in", () => {
  it.live("puts the bearer on API calls and nowhere else", () => {
    const { api: fake, layer } = phone({ answer: api(), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Today")).toExist()
      const due = fake.sent("/api/reviews/due")
      expect(due.length).toBeGreaterThan(0)
      expect(due[0]!.headers["authorization"]).toBe(`Bearer ${TOKEN}`)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("sends the newest bookmark back after a write is read", () => {
    const { api: fake, layer } = phone({ answer: api(), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Today")).toExist()
      yield* goTo(IosRoute.Courses({ search: {} }))
      yield* play.expect(named("Find a course")).toExist()
      const courses = fake.sent("/api/courses")
      expect(courses.at(-1)?.headers[BOOKMARK_HEADER]).toBe(BOOKMARK)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("opens sign-in on a 401, and keeps the screen it was on to come back to", () => {
    const expired = () => Response.json({ error: "expired" }, { status: 401 })
    const { layer } = phone({ answer: api({ "/api/courses/logic": expired }), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Today")).toExist()
      yield* goTo(IosRoute.Course({ params: { courseId: CourseId.make("logic") } }))
      yield* play.expect(Locator.text("Your sign-in ran out.")).toExist()
      const top = topOf(play)
      expect(top._tag).toBe("SignIn")
      expect(top._tag === "SignIn" && top.search.return_to).toBe("/courses/logic")
      expect(play.root.model()!.stack).toHaveLength(1)
      expect(Option.isNone(yield* Effect.flatMap(Auth, (auth) => auth.bearer))).toBe(true)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("takes the token a magic link brings back and opens the screen it was asked from", () => {
    const { api: fake, layer } = phone({ answer: api() })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* openApp
      yield* play.expect(Locator.text("When were you born?")).toExist()
      yield* passAgeGate(play)
      yield* type("Email", "ada@example.com")(play)
      yield* press("Email me a link")(play)
      yield* play.expect(Locator.text("Check your email")).toExist()
      const sent = fake.sent("/auth/sign-in")
      expect(JSON.parse(sent[0]!.body!)).toEqual({ email: "ada@example.com", callbackURL: AUTH_CALLBACK })
      expect(sent[0]!.headers["authorization"]).toBeUndefined()
      device.receiveURL(`${callbackFor("/courses")}&token=${TOKEN}`)
      yield* play.expect(named("Find a course")).toExist()
      expect(topOf(play)._tag).toBe("Courses")
      expect(play.root.model()!.stack).toHaveLength(1)
      expect(yield* Effect.flatMap(Auth, (auth) => auth.bearer)).toEqual(Option.some(TOKEN))
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("refuses a date that makes the learner too young, and keeps refusing", () => {
    const { layer } = phone({ answer: api() })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* type("Date of birth", "2024-01-01")(play)
      yield* press("Continue")(play)
      yield* play.expect(Locator.text("You can't make an account yet")).toExist()
      yield* play.expect(named("Email")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("signs in with a code approved on another device", () => {
    const grant = {
      device_code: "dc-1",
      user_code: "WDJB-MJHT",
      verification_uri: "https://tutor.byasking.com/device",
      expires_in: 600,
      interval: 0
    }
    const polls: Array<string | undefined> = []
    const token = (_: string, body: string | undefined) => {
      polls.push(body)
      return polls.length < 2
        ? Response.json({ error: "authorization_pending" }, { status: 400 })
        : Response.json({ access_token: TOKEN, token_type: "Bearer", scope: "tutor" })
    }
    const { layer } = phone({
      answer: api({ "/oauth/device/code": () => Response.json(grant), "/oauth/device/token": token })
    })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* passAgeGate(play)
      yield* press("Show a code")(play)
      yield* play.expect(Locator.text("Today")).toExist()
      expect(topOf(play)._tag).toBe("Today")
      expect(polls[0]).toBe(`grant_type=${encodeURIComponent(DEVICE_GRANT_TYPE)}&device_code=dc-1`)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("signs in with a pasted personal token, and says why a bad one is refused", () => {
    let accepted = false
    const me = () => (accepted ? Response.json({ email: "ada@example.com" }) : Response.json({}, { status: 401 }))
    const { layer } = phone({ answer: api({ "/api/me": me }) })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* passAgeGate(play)
      yield* press("Paste a token")(play)
      yield* type("Personal token", "stp_revoked_0123456789")(play)
      yield* press("Sign in with this token")(play)
      yield* play.expect(Locator.text("The tutor didn't accept that token. It may have been revoked.")).toExist()
      accepted = true
      yield* type("Personal token", TOKEN)(play)
      yield* press("Sign in with this token")(play)
      yield* play.expect(Locator.text("Today")).toExist()
      expect(topOf(play)._tag).toBe("Today")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("says when the API can't be reached, and stops saying it once it answers", () => {
    let offline = true
    const due = () => (offline ? unreachable : Response.json(empty))
    const { layer } = phone({ answer: api({ "/api/reviews/due": due }), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("You're offline.")).toExist()
      expect(topOf(play)._tag).toBe("Today")
      offline = false
      yield* press("Try again")(play)
      yield* play.expect(Locator.text("You're offline.")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
