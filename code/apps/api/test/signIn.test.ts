import { afterEach, describe, expect, it } from "vitest"
import { safeReturn } from "../src/auth/signInRoutes.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const open: Array<ReturnType<typeof makeTestApp>> = []
const setup = (options: Parameters<typeof makeTestApp>[0] = {}) => {
  const app = makeTestApp(options)
  open.push(app)
  const post = (fields: Record<string, string> = {}, headers: Record<string, string> = { origin: ORIGIN }, at = "") =>
    app.call(`${at}/sign-in`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams({ email: "ada@example.com", "cf-turnstile-response": "solved", ...fields })
    })
  return { ...app, post }
}
afterEach(() => Promise.all(open.splice(0).map((app) => app.dispose())))

describe("safeReturn", () => {
  it.each([
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/.//evil.example",
    "/x/..//evil.example",
    "/.\\/evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
    "evil.example",
    ""
  ])("sends %j home", (value) => expect(safeReturn(value)).toBe("/"))

  it.each(["/", "/courses/logic?tab=map#now", "/authorize?client_id=https%3A%2F%2Fapp.example%2F&scope=a%20b"])(
    "keeps %j",
    (value) => expect(safeReturn(value)).toBe(value)
  )
})

describe("the sign-in form", () => {
  it("mails a link back to the page that asked, and never to another site", async () => {
    const { post, seen } = setup()
    expect((await post({ return_to: "/authorize?client_id=1" })).status).toBe(200)
    await post({ return_to: "/\t/evil.example" })
    expect(seen.links).toEqual([
      { email: "ada@example.com", callbackPath: "/authorize?client_id=1" },
      { email: "ada@example.com", callbackPath: "/" }
    ])
  })

  it("mails nothing when the Turnstile check is missing or fails", async () => {
    const { post, seen } = setup({ turnstile: false })
    for (const answer of ["", "forged"]) expect((await post({ "cf-turnstile-response": answer })).status).toBe(400)
    expect(seen.links).toEqual([])
  })

  it("skips the check only for a local host on a developer's own stage", async () => {
    const local = { origin: "http://localhost:1337" }
    const answered = async (stage: string) => {
      const app = setup({ turnstile: false, env: { STAGE: stage } })
      const res = await app.post({ "cf-turnstile-response": "" }, local, "http://localhost:1337")
      const page = await (await app.call("http://localhost:1337/sign-in")).text()
      return { status: res.status, links: app.seen.links.length, check: page.includes("cf-turnstile") }
    }
    expect(await answered("dev_ada")).toEqual({ status: 200, links: 1, check: false })
    expect(await answered("prod")).toEqual({ status: 400, links: 0, check: true })
    expect(await answered("pr-12")).toEqual({ status: 400, links: 0, check: true })
  })

  it("takes the form only from its own page", async () => {
    const { post, seen } = setup()
    for (const headers of [
      {},
      { origin: "https://evil.example" },
      { origin: "null" },
      { "sec-fetch-site": "cross-site" },
      { "sec-fetch-site": "same-site", origin: ORIGIN },
      { "sec-fetch-site": "none" }
    ]) {
      expect((await post({}, headers)).status, JSON.stringify(headers)).toBe(403)
    }
    expect(seen.links).toEqual([])
    // What Chrome sends for a form on a page that has a no-referrer policy.
    expect((await post({}, { "sec-fetch-site": "same-origin", origin: "null" })).status).toBe(200)
  })

  it("stops at the limit for an address before the check, and for an inbox before the mail", async () => {
    const from = { origin: ORIGIN, "cf-connecting-ip": "203.0.113.9" }
    const byAddress = setup({ allow: (key) => key !== "sign-in:203.0.113.9" })
    const stopped = await byAddress.post({}, from)
    expect(stopped.status).toBe(429)
    expect(stopped.headers.get("retry-after")).toBe("60")
    expect(byAddress.turnstile.requests).toEqual([])

    const byInbox = setup({ allow: (key) => !key.startsWith("mail:") })
    expect((await byInbox.post({ email: " Ada@Example.com " }, from)).status).toBe(429)
    expect(byInbox.seen.limited).toEqual(["sign-in:203.0.113.9", "mail:ada@example.com"])
    expect(byInbox.seen.links).toEqual([])
  })
})

describe("the pages' headers", () => {
  it("lets the sign-in page run Cloudflare's check and nothing else", async () => {
    const { call } = setup()
    const { headers } = await call("/sign-in")
    expect(headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; " +
        "script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com"
    )
    expect(headers.get("referrer-policy")).toBe("no-referrer")
    expect(headers.get("x-content-type-options")).toBe("nosniff")
  })

  it("lets a page without the check run no script at all", async () => {
    const { headers } = await setup().post()
    expect(headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    )
  })
})
