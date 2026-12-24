import { afterEach, describe, expect, it, vi } from "vitest"
import { DEVICE_GRANT_TYPE } from "../src/auth/deviceCode.ts"
import { agentOf } from "./support/agent.ts"
import { appForTest } from "./support/harness.ts"

const NOW = Date.UTC(2026, 11, 19, 12)
const later = (seconds: number) => vi.advanceTimersByTime(seconds * 1000)

afterEach(() => void vi.useRealTimers())

const start = () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  const app = appForTest()
  const form = async (path: string, fields: Record<string, string>) => {
    const response = await app.call(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString()
    })
    expect(response.headers.get("cache-control")).toBe("no-store")
    return { status: response.status, body: await response.json<any>() }
  }
  const begin = (fields: Record<string, string> = {}) => form("/oauth/device/code", { client_id: "tutor", ...fields })
  const poll = (deviceCode: string) =>
    form("/oauth/device/token", { grant_type: DEVICE_GRANT_TYPE, device_code: deviceCode })
  const lookUp = (code: string, options: Parameters<typeof app.page>[1] = {}) =>
    app.page(`/api/devices/${encodeURIComponent(code)}`, options)
  const approve = (code: string, options: Parameters<typeof app.page>[1] = {}) =>
    app.page(`/api/devices/${encodeURIComponent(code)}/approve`, { method: "POST", ...options })
  /** Signs a device in as the learner's page would let it, and gives its token. */
  const signIn = async (scope: string) => {
    const { body } = await begin({ scope })
    expect((await approve(body.user_code)).status).toBe(200)
    return (await poll(body.device_code)).body.access_token as string
  }
  return { app, approve, begin, form, lookUp, poll, signIn }
}

describe("the device authorization grant", () => {
  it("hands the device a token once the learner enters its code, and only once", async () => {
    const { app, approve, begin, lookUp, poll } = start()
    const started = await begin()
    expect(started.status).toBe(200)
    expect(started.body).toMatchObject({
      user_code: expect.stringMatching(/^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/),
      verification_uri: "https://tutor-dev.tutor.test/device",
      expires_in: 600,
      interval: 5
    })
    const { device_code: deviceCode, user_code: userCode } = started.body
    const inAddress = userCode.replace("-", "")
    expect(started.body.verification_uri_complete).toBe(`https://tutor-dev.tutor.test/device?code=${inAddress}`)

    expect(await poll(deviceCode)).toEqual({ status: 400, body: { error: "authorization_pending" } })
    expect(await poll(deviceCode)).toEqual({ status: 400, body: { error: "slow_down", interval: 10 } })

    for (const ask of [lookUp, approve]) {
      expect((await ask(userCode, { user: null })).status).toBe(401)
      const elsewhere = { origin: "https://evil.test", "sec-fetch-site": "cross-site" }
      expect((await ask(userCode, { headers: elsewhere })).status).toBe(403)
      expect(await ask("BBBB-BBBB")).toMatchObject({ status: 404, json: { _tag: "UnknownDeviceCode" } })
    }
    // People type it however they like: lower case, no dash, spaces.
    const typed = ` ${userCode.toLowerCase().replace("-", " ")} `
    expect((await lookUp(typed)).json).toEqual({ scopes: ["tutor:read", "tutor:write"] })
    expect((await approve(typed, { stale: true })).status).toBe(200)

    later(11)
    const granted = await poll(deviceCode)
    expect(granted).toMatchObject({
      status: 200,
      body: { access_token: expect.stringMatching(/^stp_/), token_type: "Bearer", scope: "tutor:read tutor:write" }
    })
    expect(await poll(deviceCode)).toEqual({ status: 400, body: { error: "expired_token" } })
    expect((await app.page("/api/tokens")).json.tokens).toMatchObject([
      { agent: "other", name: "Device sign-in", scopes: ["tutor:read", "tutor:write"] }
    ])
  })

  it("lets a code lapse after ten minutes, and refuses any other grant or a scope there isn't", async () => {
    const { approve, begin, form, poll } = start()
    const { body } = await begin()
    later(601)
    expect(await poll(body.device_code)).toEqual({ status: 400, body: { error: "expired_token" } })
    expect((await approve(body.user_code)).status).toBe(404)
    const other = { grant_type: "authorization_code", device_code: body.device_code }
    expect(await form("/oauth/device/token", other)).toEqual({ status: 400, body: { error: "unsupported_grant_type" } })
    expect(await poll("never-issued")).toEqual({ status: 400, body: { error: "expired_token" } })
    expect(await begin({ scope: "tutor:everything" })).toEqual({ status: 400, body: { error: "invalid_scope" } })
  })
})

describe("an app that manages the account", () => {
  const MANAGE = "tutor:read tutor:write tutor:manage"

  it("is let in only by a learner who signed in just now, and who was told what it asks", async () => {
    const { approve, begin, lookUp, poll } = start()
    const { body } = await begin({ scope: MANAGE })
    expect((await lookUp(body.user_code)).json).toEqual({ scopes: MANAGE.split(" ") })
    expect(await approve(body.user_code, { stale: true })).toMatchObject({
      status: 403,
      json: { _tag: "StepUpRequired", reason: "manage" }
    })
    expect((await poll(body.device_code)).body).toEqual({ error: "authorization_pending" })
    expect((await approve(body.user_code)).status).toBe(200)
    later(6)
    expect((await poll(body.device_code)).body.scope).toBe(MANAGE)
  })

  it("changes settings with its token, and has to sign in again for what is serious", async () => {
    const { app, signIn } = start()
    const token = await signIn(MANAGE)
    const settings = await app.device(token, "/api/settings", { method: "PATCH", body: { nudgesEnabled: true } })
    expect(settings).toMatchObject({ status: 200, json: { nudgesEnabled: true } })
    const newToken = { name: "Laptop", scopes: ["tutor:read"] }
    const mint = (held: string) => app.device(held, "/api/tokens", { method: "POST", body: newToken })
    expect((await mint(token)).status).toBe(201)

    // Using the token keeps it alive and doesn't make its sign-in any newer.
    later(601)
    expect((await app.device(token, "/api/settings")).status).toBe(200)
    expect(await mint(token)).toMatchObject({ status: 403, json: { _tag: "StepUpRequired", reason: "token" } })
    const remove = (held: string) => app.device(held, "/api/account/delete", { method: "POST" })
    expect(await remove(token)).toMatchObject({ status: 403, json: { _tag: "StepUpRequired", reason: "delete" } })

    // Signing in again gives a new token that is recent, and the old one ends itself.
    const renewed = await signIn(MANAGE)
    expect((await app.device(token, "/api/sign-out", { method: "POST" })).status).toBe(204)
    expect((await app.device(token, "/api/settings")).status).toBe(401)
    expect((await mint(renewed)).status).toBe(201)
    expect((await remove(renewed)).json).toMatchObject({ status: "deleting" })
  })

  it("is the only device that may: one that asked for less is told which scope it needs", async () => {
    const { app, begin, signIn } = start()
    const token = await signIn("tutor:read tutor:write")
    expect((await app.device(token, "/api/settings")).status).toBe(200)
    const { body } = await begin({ scope: MANAGE })
    const refused = await Promise.all([
      app.device(token, "/api/settings", { method: "PATCH", body: { nudgesEnabled: true } }),
      app.device(token, "/api/tokens", { method: "POST", body: { name: "x", scopes: ["tutor:read"] } }),
      app.device(token, "/api/account/delete", { method: "POST" }),
      app.device(token, `/api/devices/${body.user_code}/approve`, { method: "POST" })
    ])
    for (const answer of refused) {
      expect(answer).toMatchObject({ status: 403, json: { _tag: "ScopeMissing", needed: "tutor:manage" } })
    }
  })

  it("gives agents at /mcp no more than any other token", async () => {
    const { app, signIn } = start()
    const { rpc } = agentOf(app)
    const { json } = await rpc(await signIn(MANAGE), "tools/list")
    const names = json.result.tools.map(({ name }: { name: string }) => name)
    expect(names).toContain("create_course")
    expect(names).not.toContain("delete_course")
  })
})
