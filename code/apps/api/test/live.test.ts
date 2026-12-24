import { afterAll, describe, expect, it } from "vitest"
import { LIVE_PRINCIPAL_HEADER } from "@tutor/learner-store/live"
import { agentOf } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp()
const { call, seen } = app
afterAll(() => app.dispose())

const upgrade = (path: string, headers: Record<string, string> = {}) =>
  call(path, { headers: { upgrade: "websocket", origin: ORIGIN, cookie: "test_session=ada", ...headers } })

describe("/api/live", () => {
  it("refuses a plain request, another site, a bad course, and a signed-out page", async () => {
    const plain = await call("/api/live?course=meno", { headers: { cookie: "test_session=ada" } })
    expect(plain.status).toBe(426)
    expect((await upgrade("/api/live?course=meno", { origin: "https://evil.test" })).status).toBe(403)
    expect((await upgrade("/api/live?course=meno", { "sec-fetch-site": "cross-site" })).status).toBe(403)
    expect((await upgrade("/api/live?course=Bad Course")).status).toBe(404)
    expect((await upgrade("/api/live?course=meno", { cookie: "" })).status).toBe(401)
    expect(seen.live).toHaveLength(0)
  })

  it("forwards to the learner's object with the web principal, and never the cookie or a forged principal", async () => {
    const res = await upgrade("/api/live?course=meno", { [LIVE_PRINCIPAL_HEADER]: `{"learnerId":"someone-else"}` })
    expect(res.status).toBe(200)
    expect(seen.live).toHaveLength(1)
    const { learner, request } = seen.live[0]!
    const { learnerId } = await app.learnerFor("ada")
    expect(learner).toMatchObject({ learnerId, jurisdiction: "g" })
    expect(new URL(request.originalUrl).searchParams.get("course")).toBe("meno")
    expect(request.headers.upgrade).toBe("websocket")
    expect(request.headers.cookie).toBeUndefined()
    expect(JSON.parse(request.headers[LIVE_PRINCIPAL_HEADER]!)).toMatchObject({
      learnerId,
      client: "web",
      tokenId: `web:${learnerId}`,
      jurisdiction: "g"
    })
  })

  it("takes the learner's own token from a phone or a terminal, whatever origin its socket gives", async () => {
    const { token } = await agentOf(app).personalToken("ada")
    const before = seen.live.length
    const res = await call("/api/live?course=meno", {
      headers: { upgrade: "websocket", origin: "https://tutor.elsewhere", authorization: `Bearer ${token}` }
    })
    expect(res.status).toBe(200)
    const { request } = seen.live[before]!
    expect(request.headers.authorization).toBeUndefined()
    const { learnerId } = await app.learnerFor("ada")
    expect(JSON.parse(request.headers[LIVE_PRINCIPAL_HEADER]!)).toMatchObject({ learnerId, client: "personal" })
    const forged = await call("/api/live?course=meno", {
      headers: { upgrade: "websocket", authorization: `Bearer ${token.slice(0, -2)}xx` }
    })
    expect(forged.status).toBe(401)
  })
})
