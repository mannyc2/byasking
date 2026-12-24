/** The app against the API's own routes, over in-memory databases. The other tests' fakes are only as right as these. */
import { TestDevice } from "@effect/ui-native/testing"
import { CourseId, SkillId } from "@tutor/domain"
import { Effect, Option } from "effect"
import { Locator } from "effect/ui/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { agentOf, COURSE, ev } from "../../api/test/support/agent.ts"
import { makeTestApp, signedInAs } from "../../api/test/support/harness.ts"
import { IosRoute } from "../src/routes.ts"
import { Auth } from "../src/services/auth.ts"
import { type Answers, button, goTo, named, openApp, phone } from "./support/phone.ts"
import { text } from "./support/records.ts"
import { onTop } from "./support/settings.ts"

/** Real time, which the simulated phone's clock doesn't move. */
const aMoment = Effect.promise(() => new Promise<void>((done) => setTimeout(done, 10)))

/** The app on the screen on top. The server answers in its own time, so each look at the screen waits for it. */
const hand = (play: Effect.Success<typeof openApp>) => {
  // A look that finds nothing is a defect, which only a sandbox lets a retry see.
  const soon = <A, E>(step: Effect.Effect<A, E>) =>
    Effect.sandbox(step).pipe(
      Effect.tapError(() => aMoment),
      Effect.retry({ times: 200 }),
      Effect.catch(Effect.failCause)
    )
  const fire = (locator: Locator.Locator, event: string, payload: object) =>
    soon(play.fire(onTop(locator), event, payload))
  return {
    press: (label: string) => fire(button(label), "press", { x: 0, y: 0 }),
    type: (label: string, value: string) => fire(named(label), "input", { value }),
    fire,
    shows: (locator: Locator.Locator) => soon(play.expect(onTop(locator)).toExist()),
    hides: (locator: Locator.Locator) => soon(play.expect(onTop(locator)).toBeAbsent())
  }
}
type Hand = ReturnType<typeof hand>

const START = Date.UTC(2026, 11, 19, 12)

let server: ReturnType<typeof makeTestApp>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: START })
  server = makeTestApp()
})
afterEach(async () => {
  vi.useRealTimers()
  await server.dispose()
})

/** Ada's phone, on this server. Whoever `approver` is types each code it shows on the site at once. */
const adasPhone = (approver: { user: string }) => {
  const answer: Answers = (url, method, body, bearer) =>
    Effect.promise(async () => {
      const kind = url.pathname.startsWith("/oauth/") ? "application/x-www-form-urlencoded" : "application/json"
      const response = await server.call(url.pathname + url.search, {
        method,
        headers: {
          ...(bearer === undefined ? {} : { authorization: `Bearer ${bearer}` }),
          ...(body === undefined ? {} : { "content-type": kind })
        },
        ...(body === undefined ? {} : { body })
      })
      if (url.pathname !== "/oauth/device/code") return response
      const grant = await response.json<{ readonly user_code: string }>()
      const approved = await server.page(`/api/devices/${encodeURIComponent(grant.user_code)}/approve`, {
        method: "POST",
        user: approver.user
      })
      expect(approved.status).toBe(200)
      return Response.json({ ...grant, interval: 0 })
    })
  return phone({ answer })
}

/** Signs in with a code, on the first screen a new phone shows. */
const signIn = ({ press, shows, type }: Hand) =>
  Effect.gen(function* () {
    yield* type("Date of birth", "1990-04-17")
    yield* press("Continue")
    yield* press("Show a code")
    yield* shows(Locator.text("Today"))
  })

const held = Effect.flatMap(Auth, (auth) => Effect.map(auth.bearer, Option.getOrThrow))
/** What the server says to a call with this token. */
const statusOf = (token: string) => Effect.promise(async () => (await server.device(token, "/api/courses")).status)

describe("the phone against the API", () => {
  it("signs in with the link in the mail, opened in the phone's own browser", () => {
    const { layer } = adasPhone({ user: "ada" })
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const { press, shows, type } = hand(yield* openApp)
      yield* type("Date of birth", "1990-04-17")
      yield* press("Continue")
      yield* type("Email", "ada@example.com")
      yield* press("Email me a link")
      yield* shows(Locator.text("Check your email"))
      const { callbackPath, email } = server.seen.links[0]!
      expect(email).toBe("ada@example.com")
      const back = yield* Effect.promise(async () => {
        const page = await (await server.call(callbackPath, { headers: { cookie: signedInAs("ada") } })).text()
        return /href="(byasking:[^"]*)"/.exec(page)![1]!.replaceAll("&#38;", "&")
      })
      device.receiveURL(back)
      yield* shows(Locator.text("Today"))
      expect(yield* statusOf(yield* held)).toBe(200)
    }).pipe(Effect.scoped, Effect.provide(layer), Effect.runPromise)
  })

  it("manages the account with the sign-in a code gave it, and renews that when it's too old", () => {
    const approver = { user: "ada" }
    const { layer } = adasPhone(approver)
    return Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const user = hand(yield* openApp)
      const { press, shows, type } = user
      const settings = (
        tab: "tokens" | "agents" | "key" | "profile" | "notifications" | "plan" | "export" | "delete"
      ) => goTo(IosRoute.Settings({ search: { tab } }))
      yield* signIn(user)
      const first = yield* held

      yield* settings("profile")
      yield* shows(text("You sign in as ada@example.com"))
      yield* type("Name", "Ada")
      yield* press("Save")
      yield* shows(Locator.text("Saved", { exact: true }))

      yield* settings("tokens")
      yield* type("Name", "laptop")
      yield* press("Make token")
      yield* shows(text("stp_"))
      yield* press("Done")
      yield* shows(Locator.text("laptop"))

      yield* settings("agents")
      yield* shows(Locator.text("No agents connected"))
      yield* settings("plan")
      yield* shows(button("Manage billing on the web"))
      yield* settings("export")
      yield* press("Export")
      yield* shows(button("Share export"))

      // Eleven minutes on, saving a key takes a new sign-in.
      vi.setSystemTime(START + 11 * 60_000)
      const key = `sk-ant-api03-${"x".repeat(80)}WXYZ`
      yield* settings("key")
      yield* type("Key", key)
      approver.user = "bob"
      yield* press("Save key")
      yield* shows(Locator.text("That was another account."))
      expect(yield* held).toBe(first)

      approver.user = "ada"
      yield* press("Get a new code")
      yield* shows(button("Save key"))
      const second = yield* held
      expect(second).not.toBe(first)
      expect([yield* statusOf(first), yield* statusOf(second)]).toEqual([401, 200])
      yield* press("Save key")
      yield* shows(button("Remove key"))

      yield* settings("delete")
      yield* press("Delete account")
      device.answerAlert("Delete account")
      yield* shows(button("Cancel deletion"))
      yield* press("Cancel deletion")
      yield* shows(Locator.text("Deletion cancelled. Your account stays as it is."))

      yield* settings("profile")
      yield* press("Sign out")
      yield* shows(named("Email"))
      expect(yield* statusOf(second)).toBe(401)
    }).pipe(Effect.scoped, Effect.provide(layer), Effect.runPromise)
  })

  it("shows what an agent recorded, asks for a level, and changes a grade and back", async () => {
    const agent = agentOf(server)
    const { token } = await agent.personalToken("ada")
    await agent.tool(token, "create_course", { eventId: ev(1), ...COURSE })
    const { sessionId } = (await agent.tool(token, "start_session", { eventId: ev(2), courseId: "logic" }))
      .structuredContent
    const practice = { skillId: "truth-tables", kind: "practice", prompted: false, hintCount: 0, targetLevel: 1 }
    await agent.tool(token, "record_check", { eventId: ev(3), sessionId, outcome: "correct", ...practice })
    const { layer } = adasPhone({ user: "ada" })
    return Effect.gen(function* () {
      const user = hand(yield* openApp)
      const { fire, hides, press, shows } = user
      yield* signIn(user)
      yield* goTo(
        IosRoute.Skill({ params: { courseId: CourseId.make("logic"), skillId: SkillId.make("truth-tables") } })
      )
      yield* press("I know this, raise it")
      yield* shows(text("1 more correct check"))

      const actions = 'Actions for the check "A practice question at level 1"'
      yield* press(actions)
      yield* press("Change this grade")
      yield* fire(named("What should the grade be?"), "change", { index: 2 })
      yield* press("Save the change")
      yield* shows(text("said correct"))
      yield* press("Undo")
      yield* hides(text("said correct"))
      yield* shows(button(actions))
      const { checks } = yield* Effect.promise(async () => {
        const skill = { courseId: "logic", skillId: "truth-tables" }
        return (await agent.tool(token, "get_skill_history", skill)).structuredContent
      })
      expect(checks.filter((check: any) => !check.voided)).toMatchObject([{ outcome: "correct" }])
      expect(checks).toHaveLength(3)
    }).pipe(Effect.scoped, Effect.provide(layer), Effect.runPromise)
  })
})
