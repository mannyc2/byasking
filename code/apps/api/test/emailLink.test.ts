import { EMAIL_LINK_PATH, EMAIL_TOKEN_PATH } from "@tutor/core/emailLink"
import { afterEach, describe, expect, it, vi } from "vitest"
import { appForTest, ORIGIN, signedInAs, type TestAppOptions } from "./support/harness.ts"

const NOW = Date.UTC(2026, 11, 23, 12)
const PHONE = "tutor:read tutor:write tutor:manage"

afterEach(() => void vi.useRealTimers())

const start = (options: TestAppOptions = {}) => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  const app = appForTest(options)
  const post = async (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) => {
    const response = await app.call(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams(fields).toString()
    })
    expect(response.headers.get("cache-control")).toBe("no-store")
    return { status: response.status, body: await response.json<any>() }
  }
  const ask = (fields: Record<string, string> = {}, headers?: Record<string, string>) =>
    post(
      EMAIL_LINK_PATH,
      { email: "ada@example.com", scope: PHONE, return_to: "/courses?tab=mine", ...fields },
      headers
    )
  /** Opens the link last mailed, in a browser it signed in as `cookie` says, and gives the app's address on the page. */
  const openLink = async (cookie: string | null = signedInAs("ada")) => {
    const page = await app.call(app.seen.links.at(-1)!.callbackPath, cookie === null ? {} : { headers: { cookie } })
    const href = /href="(byasking:[^"]*)"/.exec(await page.text())?.[1]?.replaceAll("&#38;", "&")
    return { status: page.status, back: href === undefined ? null : new URL(href) }
  }
  const trade = (request: string, code: string) => post(EMAIL_TOKEN_PATH, { request, code })
  return { app, ask, openLink, trade }
}

describe("signing an app in by emailed link", () => {
  it("hands the app a token for its request and the link's code together, once", async () => {
    const { app, ask, openLink, trade } = start()
    const { body, status } = await ask()
    expect(status).toBe(200)
    expect(body).toEqual({ request: expect.stringMatching(/^[\w-]{43}$/), expires_in: 600 })
    // The mail says nothing the app keeps to itself.
    expect(app.seen.links[0]!.email).toBe("ada@example.com")
    expect(app.seen.links[0]!.callbackPath).not.toContain(body.request)

    // Before the link is opened, there's no code to guess.
    expect(await trade(body.request, "")).toMatchObject({ status: 400, body: { error: "invalid_grant" } })
    const { back } = await openLink()
    expect(back!.protocol).toBe("byasking:")
    expect(back!.searchParams.get("return_to")).toBe("/courses?tab=mine")
    const code = back!.searchParams.get("code")!

    // Either half alone is no use: another app that took the address, or whoever asked for someone else's mail.
    expect((await trade("another-app", code)).body).toEqual({ error: "invalid_grant" })
    expect((await trade(body.request, "guess")).body).toEqual({ error: "invalid_grant" })

    const signedIn = await trade(body.request, code)
    expect(signedIn).toMatchObject({ status: 200, body: { token_type: "Bearer", scope: PHONE } })
    expect((await trade(body.request, code)).body).toEqual({ error: "invalid_grant" })
    const me = await app.call("/api/me", { headers: { authorization: `Bearer ${signedIn.body.access_token}` } })
    expect(await me.json()).toMatchObject({ email: "ada@example.com" })
  })

  it("opens only for the address it was mailed to, signed in since it was asked for", async () => {
    const { ask, openLink } = start()
    await ask()
    expect(await openLink(null)).toEqual({ status: 400, back: null })
    expect(await openLink(signedInAs("bob"))).toEqual({ status: 403, back: null })
    // A browser signed in an hour ago shows nobody opened the mail.
    expect(await openLink(signedInAs("ada", { stale: true }))).toEqual({ status: 403, back: null })
  })

  it("runs out with the link", async () => {
    const { ask, openLink, trade } = start()
    const { body } = await ask()
    const code = (await openLink()).back!.searchParams.get("code")!
    vi.advanceTimersByTime(601_000)
    expect((await trade(body.request, code)).body).toEqual({ error: "invalid_grant" })
    expect(await openLink()).toEqual({ status: 400, back: null })
  })

  it("mails nothing past the limits, for a bad address, or for another site's page", async () => {
    const { app, ask } = start({ allow: (key) => key !== "mail:from:203.0.113.9" && key !== "mail:bob@example.com" })
    expect(await ask({}, { "cf-connecting-ip": "203.0.113.9" })).toMatchObject({ status: 429 })
    expect(await ask({ email: "Bob@example.com" })).toMatchObject({ status: 429 })
    expect(await ask({ email: "ada" })).toMatchObject({ status: 400, body: { error: "invalid_request" } })
    expect(await ask({ scope: "tutor:everything" })).toMatchObject({ status: 400, body: { error: "invalid_scope" } })
    expect(await ask({}, { "sec-fetch-site": "cross-site", origin: "https://evil.example" })).toMatchObject({
      status: 403
    })
    expect(app.seen.links).toEqual([])
  })

  it("goes back to no other site", async () => {
    const { ask, openLink } = start()
    await ask({ return_to: `https://evil.example/${ORIGIN}` })
    expect((await openLink()).back!.searchParams.get("return_to")).toBe("/")
  })
})
