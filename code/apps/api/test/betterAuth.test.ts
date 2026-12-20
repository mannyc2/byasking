import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { describe, expect, it } from "vitest"
import { webAuthOptions } from "../src/auth/betterAuth.ts"
import { ORIGIN } from "./support/harness.ts"

const setup = () => {
  const mailed: Array<string> = []
  const auth = betterAuth({
    ...webAuthOptions(ORIGIN, ({ url }) => Promise.resolve(void mailed.push(url))),
    secret: "a-test-secret-of-at-least-32-characters",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] })
  })
  return { auth, mailed }
}

describe("Better Auth's settings", () => {
  it("sets a session cookie only this host can set", async () => {
    const { auth, mailed } = setup()
    await auth.api.signInMagicLink({ body: { email: "ada@example.com", callbackURL: "/" }, headers: new Headers() })
    const landed = await auth.handler(new Request(mailed[0]!))
    expect(landed.status).toBe(302)
    const session = landed.headers.getSetCookie().find((cookie) => cookie.includes("session_token="))!
    expect(session.startsWith("__Host-tutor.session_token=")).toBe(true)
    for (const attribute of ["Secure", "HttpOnly", "Path=/", "SameSite=Lax"]) {
      expect(session.split("; ")).toContain(attribute)
    }
    expect(session).not.toMatch(/domain=/i)

    const cookie = session.split(";")[0]!
    expect((await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.email).toBe("ada@example.com")
  })

  it("mails no link through its own route, which checks nothing first", async () => {
    const { auth, mailed } = setup()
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
