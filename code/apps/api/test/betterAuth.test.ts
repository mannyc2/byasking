import { DatabaseSync } from "node:sqlite"
import { betterAuth } from "better-auth"
import { getMigrations } from "better-auth/db/migration"
import { DateTime, Duration, Option } from "effect"
import { afterEach, describe, expect, it, vi } from "vitest"
import { signedInUser, webAuthOptions } from "../src/auth/betterAuth.ts"
import { fakeD1 } from "../src/testing/sqlite.ts"
import { ORIGIN } from "./support/harness.ts"

afterEach(() => void vi.useRealTimers())

/** Better Auth on the binding it has on Cloudflare, with the tables its own migrations make. */
const setup = async () => {
  const mailed: Array<string> = []
  const options = {
    ...webAuthOptions(ORIGIN, ({ url }) => Promise.resolve(void mailed.push(url))),
    secret: "a-test-secret-of-at-least-32-characters",
    database: fakeD1(new DatabaseSync(":memory:")).d1
  }
  await (await getMigrations(options)).runMigrations()
  const auth = betterAuth(options)
  /** Asks for a link and follows it, and answers with what the browser lands on. */
  const signIn = async (email: string) => {
    await auth.api.signInMagicLink({ body: { email, callbackURL: "/" }, headers: new Headers() })
    const landed = await auth.handler(new Request(mailed.at(-1)!))
    const session = landed.headers.getSetCookie().find((cookie) => cookie.includes("session_token="))!
    return { landed, session, headers: new Headers({ cookie: session.split(";")[0]! }) }
  }
  return { auth, mailed, signIn }
}

describe("Better Auth's settings", () => {
  it("sets a session cookie only this host can set", async () => {
    const { auth, signIn } = await setup()
    const { headers, landed, session } = await signIn("ada@example.com")
    expect(landed.status).toBe(302)
    expect(session.startsWith("__Host-tutor.session_token=")).toBe(true)
    for (const attribute of ["Secure", "HttpOnly", "Path=/", "SameSite=Lax"]) {
      expect(session.split("; ")).toContain(attribute)
    }
    expect(session).not.toMatch(/domain=/i)
    expect((await auth.api.getSession({ headers }))?.user.email).toBe("ada@example.com")
  })

  it("keeps when a session began as it renews it, so staying signed in is no fresh sign-in", async () => {
    const start = Date.UTC(2026, 11, 19, 12)
    vi.useFakeTimers({ toFake: ["Date"], now: start })
    const { auth, signIn } = await setup()
    const { headers } = await signIn("ada@example.com")
    const read = async () => (await auth.api.getSession({ headers }))!
    const first = await read()
    vi.advanceTimersByTime(Duration.toMillis(Duration.days(2)))
    const renewed = await read()
    expect(renewed.session.expiresAt.getTime()).toBeGreaterThan(first.session.expiresAt.getTime())
    expect(signedInUser(renewed)).toEqual(
      Option.some({ id: first.user.id, email: "ada@example.com", signedInAt: DateTime.makeUnsafe(start) })
    )
    // Signing in again is what counts as fresh.
    const again = await auth.api.getSession({ headers: (await signIn("ada@example.com")).headers })
    expect(Option.map(signedInUser(again!), (user) => user.signedInAt)).toEqual(Option.some(DateTime.nowUnsafe()))
  })

  it("takes a session whose start can't be read as none", () => {
    const user = { id: "user_ada", email: "ada@example.com" }
    // @effect-diagnostics-next-line globalDate:off -- no DateTime holds a time that can't be read
    expect(signedInUser({ session: { createdAt: new Date("not a time") }, user })).toEqual(Option.none())
  })

  it("mails no link through its own route, which checks nothing first", async () => {
    const { auth, mailed } = await setup()
    const res = await auth.handler(
      new Request(`${ORIGIN}/auth/sign-in/magic-link`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ email: "ada@example.com" })
      })
    )
    expect(res.status).toBe(404)
    expect(mailed).toEqual([])
  })
})
