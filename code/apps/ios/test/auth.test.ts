import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { APP_CALLBACK, EMAIL_LINK_PATH, EMAIL_TOKEN_PATH } from "@tutor/core/emailLink"
import { CourseId } from "@tutor/domain"
import { Effect, Option } from "effect"
import { Locator, TestHost } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { AGE_GATE_KEY } from "../src/services/ageGate.ts"
import { Auth } from "../src/services/auth.ts"
import { BOOKMARK_HEADER } from "../src/services/authHttp.ts"
import { clientAs, DEVICE_GRANT_TYPE, PHONE_SCOPES } from "../src/services/signIn.ts"
import { Preferences } from "../src/services/storage.ts"
import { type Answer, BOOKMARK, goTo, named, openApp, phone, signedOut, TOKEN, unreachable } from "./support/phone.ts"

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
      case EMAIL_LINK_PATH:
        return Response.json({ request: "r3quest", expires_in: 600 })
      default:
        return new Response(null, { status: 404 })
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
    const { layer } = phone({ answer: api({ "/api/courses/logic": signedOut }), token: TOKEN })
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

  it.live("stays signed in when the server turns away a token the phone doesn't hold", () => {
    const { api: fake, layer } = phone({ answer: api({ "/api/whoami": signedOut }), token: TOKEN })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Today")).toExist()
      // As when the phone renews its sign-in, and a call with the old token comes back late.
      const old = yield* clientAs("stp_old_0123456789abcdefghijkl")
      yield* Effect.exit(old.read.whoami())
      expect(fake.sent("/api/whoami")[0]?.headers["authorization"]).toBe("Bearer stp_old_0123456789abcdefghijkl")
      yield* TestHost.settle
      expect(topOf(play)._tag).toBe("Today")
      expect(yield* Effect.flatMap(Auth, (auth) => auth.bearer)).toEqual(Option.some(TOKEN))
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("trades the code a mailed link brings back for a token and opens the screen it was asked from", () => {
    const { api: fake, layer } = phone({
      answer: api({ [EMAIL_TOKEN_PATH]: () => Response.json({ access_token: TOKEN, token_type: "Bearer" }) })
    })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* openApp
      yield* play.expect(Locator.text("When were you born?")).toExist()
      yield* passAgeGate(play)
      yield* type("Email", "ada@example.com")(play)
      yield* press("Email me a link")(play)
      yield* play.expect(Locator.text("Check your email")).toExist()
      const [asked] = fake.sent(EMAIL_LINK_PATH)
      expect(Object.fromEntries(new URLSearchParams(asked!.body))).toEqual({
        client_id: "byasking",
        scope: PHONE_SCOPES,
        email: "ada@example.com",
        return_to: "/"
      })
      expect(asked!.headers["authorization"]).toBeUndefined()
      device.receiveURL(`${APP_CALLBACK}?code=c0de&return_to=%2Fcourses`)
      yield* play.expect(named("Find a course")).toExist()
      expect(Object.fromEntries(new URLSearchParams(fake.sent(EMAIL_TOKEN_PATH)[0]!.body))).toEqual({
        client_id: "byasking",
        request: "r3quest",
        code: "c0de"
      })
      expect(topOf(play)._tag).toBe("Courses")
      expect(play.root.model()!.stack).toHaveLength(1)
      expect(yield* Effect.flatMap(Auth, (auth) => auth.bearer)).toEqual(Option.some(TOKEN))
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("signs nobody in from a link this phone never asked for", () => {
    const { api: fake, layer } = phone({
      answer: api({ [EMAIL_TOKEN_PATH]: () => Response.json({ access_token: TOKEN, token_type: "Bearer" }) })
    })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* openApp
      yield* play.expect(Locator.text("When were you born?")).toExist()
      device.receiveURL(`${APP_CALLBACK}?code=someone-elses`)
      yield* play.expect(named("Send a new link")).toExist()
      expect(fake.sent(EMAIL_TOKEN_PATH)).toEqual([])
      expect(Option.isNone(yield* Effect.flatMap(Auth, (auth) => auth.bearer))).toBe(true)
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
        : Response.json({ access_token: TOKEN, token_type: "Bearer", expires_in: 7_776_000 })
    }
    const { api: fake, layer } = phone({
      answer: api({ "/oauth/device/code": () => Response.json(grant), "/oauth/device/token": token })
    })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* passAgeGate(play)
      yield* press("Show a code")(play)
      yield* play.expect(Locator.text("Today")).toExist()
      expect(topOf(play)._tag).toBe("Today")
      const asked = new URLSearchParams(fake.sent("/oauth/device/code")[0]?.body)
      expect(Object.fromEntries(asked)).toEqual({ client_id: "byasking", scope: PHONE_SCOPES })
      expect(Object.fromEntries(new URLSearchParams(polls[0]))).toEqual({
        grant_type: DEVICE_GRANT_TYPE,
        device_code: "dc-1",
        client_id: "byasking"
      })
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("signs in with a pasted personal token, and says why a bad one is refused", () => {
    let accepted = false
    const me = () => (accepted ? Response.json({ email: "ada@example.com" }) : signedOut())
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

  it.live("keeps the age gate's answer on this device and tells the server once the learner is in", () => {
    const told = () => new Response(null, { status: 204 })
    const { api: fake, layer } = phone({ answer: api({ "/api/account/age-gate": told }) })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* passAgeGate(play)
      // Not before anyone is signed in.
      expect(fake.count("/api/account/age-gate")).toBe(0)
      yield* press("Paste a token")(play)
      yield* type("Personal token", TOKEN)(play)
      yield* press("Sign in with this token")(play)
      yield* play.expect(Locator.text("Today")).toExist()
      yield* TestHost.settle
      expect(fake.count("/api/account/age-gate")).toBe(1)
      const [sent] = fake.sent("/api/account/age-gate")
      // The month, never the day, and where the phone is set to.
      expect(JSON.parse(sent!.body!)).toEqual({ birthYear: 1990, birthMonth: 4, countryCode: "GB" })
      expect(sent!.headers["authorization"]).toBe(`Bearer ${TOKEN}`)
      const kept = yield* Effect.flatMap(Preferences, (preferences) => preferences.get(AGE_GATE_KEY))
      expect(JSON.parse(Option.getOrThrow(kept)).accounts["ada@example.com"]).toEqual({
        birthYear: 1990,
        birthMonth: 4,
        countryCode: "GB"
      })
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("doesn't ask the age again on a device that answered it, and lets someone else answer", () => {
    const answer = { birthYear: 1990, birthMonth: 4, countryCode: "GB" }
    const saved = { [AGE_GATE_KEY]: JSON.stringify({ last: answer, accounts: { "ada@example.com": answer } }) }
    const { layer } = phone({ answer: api(), saved })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(named("Email")).toExist()
      yield* play.expect(Locator.text("When were you born?")).toBeAbsent()
      yield* play.expect(named("Show a code")).toExist()
      yield* press("Someone else signing in? Give your date of birth")(play)
      yield* play.expect(Locator.text("When were you born?")).toExist()
      yield* type("Date of birth", "2024-01-01")(play)
      yield* press("Continue")(play)
      yield* play.expect(Locator.text("You can't make an account yet")).toExist()
      yield* play.expect(named("Email")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.live("signs in all the same when the server has no age-gate route", () => {
    const { api: fake, layer } = phone({ answer: api() })
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* passAgeGate(play)
      yield* press("Paste a token")(play)
      yield* type("Personal token", TOKEN)(play)
      yield* press("Sign in with this token")(play)
      yield* play.expect(Locator.text("Today")).toExist()
      yield* TestHost.settle
      // Asked, and answered 404: nothing to say about it.
      expect(fake.count("/api/account/age-gate")).toBe(1)
      expect(topOf(play)._tag).toBe("Today")
      yield* play.expect(Locator.text("Something went wrong")).toBeAbsent()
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
