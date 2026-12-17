import { describe, expect, it } from "vitest"
import { LIVE_PRINCIPAL_HEADER } from "@tutor/learner-store/live"
import { handleLive, type LiveDeps } from "../src/live.ts"

const ORIGIN = "https://tutor.test"

const upgrade = (path: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, { headers: { upgrade: "websocket", origin: ORIGIN, cookie: "session=1", ...headers } })

const depsWith = (signedIn: boolean) => {
  const forwarded: Array<{ learnerId: string; request: Request }> = []
  const deps: LiveDeps = {
    currentUser: async () => (signedIn ? { id: "learner-1", email: "a@b.test" } : null),
    timeZoneOf: async () => "America/New_York",
    live: async (learnerId, request) => {
      forwarded.push({ learnerId, request })
      return new Response("forwarded", { status: 200 })
    }
  }
  return { deps, forwarded }
}

describe("/api/live", () => {
  it("leaves other paths alone", async () => {
    expect(await handleLive(upgrade("/api/session/meno"), depsWith(true).deps)).toBeNull()
  })

  it("refuses a plain request, another site, a bad course, and a signed-out page", async () => {
    const { deps, forwarded } = depsWith(true)
    expect((await handleLive(new Request(`${ORIGIN}/api/live?course=meno`), deps))!.status).toBe(426)
    expect((await handleLive(upgrade("/api/live?course=meno", { origin: "https://evil.test" }), deps))!.status).toBe(403)
    expect((await handleLive(upgrade("/api/live?course=meno", { "sec-fetch-site": "cross-site" }), deps))!.status).toBe(403)
    expect((await handleLive(upgrade("/api/live?course=Bad Course"), deps))!.status).toBe(404)
    expect((await handleLive(upgrade("/api/live?course=meno"), depsWith(false).deps))!.status).toBe(401)
    expect(forwarded).toHaveLength(0)
  })

  it("forwards to the learner's object with the web principal, and never the cookie or a forged principal", async () => {
    const { deps, forwarded } = depsWith(true)
    const res = await handleLive(upgrade("/api/live?course=meno", { [LIVE_PRINCIPAL_HEADER]: "{\"learnerId\":\"someone-else\"}" }), deps)
    expect(res!.status).toBe(200)
    expect(forwarded).toHaveLength(1)
    const { learnerId, request } = forwarded[0]!
    expect(learnerId).toBe("learner-1")
    expect(new URL(request.url).searchParams.get("course")).toBe("meno")
    expect(request.headers.get("upgrade")).toBe("websocket")
    expect(request.headers.get("cookie")).toBeNull()
    const principal = JSON.parse(request.headers.get(LIVE_PRINCIPAL_HEADER)!)
    expect(principal).toMatchObject({ learnerId: "learner-1", client: "web", tokenId: "web:learner-1", timeZone: "America/New_York" })
  })
})
