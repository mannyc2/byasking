import { describe, expect, it } from "vitest"
import forward, { isApiPath } from "../src/forward.ts"

describe("web Worker forward", () => {
  it("sends /api to the API Worker and everything else to the built app", async () => {
    const seen: Array<string> = []
    const env = {
      API: { fetch: async (r: Request) => (seen.push(`api ${new URL(r.url).pathname}`), new Response("api")) },
      ASSETS: { fetch: async (r: Request) => (seen.push(`assets ${new URL(r.url).pathname}`), new Response("app")) }
    }
    await forward.fetch(new Request("https://app.tutor.test/api/me", { headers: { cookie: "a=b" } }), env)
    await forward.fetch(new Request("https://app.tutor.test/courses/logic"), env)
    await forward.fetch(new Request("https://app.tutor.test/apiary"), env)
    expect(seen).toEqual(["api /api/me", "assets /courses/logic", "assets /apiary"])
  })

  it("sends sign-in, OAuth and MCP to the API Worker, since the site's origin is the one the API advertises", async () => {
    const seen: Array<string> = []
    const env = {
      API: { fetch: async (r: Request) => (seen.push(`api ${new URL(r.url).pathname}`), new Response("api")) },
      ASSETS: { fetch: async (r: Request) => (seen.push(`assets ${new URL(r.url).pathname}`), new Response("app")) }
    }
    for (const path of [
      "/mcp",
      "/mcp/sse",
      "/.well-known/oauth-authorization-server",
      "/.well-known/oauth-protected-resource/mcp",
      "/api/docs",
      "/api/transcripts/turns",
      "/api/imports/i1",
      "/api/live",
      "/authorize",
      "/oauth/token",
      "/oauth/register",
      "/sign-in",
      "/auth/magic-link/verify",
      "/",
      "/mcpx",
      "/sign-in/extra",
      "/authors"
    ])
      await forward.fetch(new Request(`https://app.tutor.test${path}`), env)
    expect(seen).toEqual([
      "api /mcp",
      "api /mcp/sse",
      "api /.well-known/oauth-authorization-server",
      "api /.well-known/oauth-protected-resource/mcp",
      "api /api/docs",
      "api /api/transcripts/turns",
      "api /api/imports/i1",
      "api /api/live",
      "api /authorize",
      "api /oauth/token",
      "api /oauth/register",
      "api /sign-in",
      "api /auth/magic-link/verify",
      "assets /",
      "assets /mcpx",
      "assets /sign-in/extra",
      "assets /authors"
    ])
  })

  it("sends the routes Wave 4 adds to the API Worker, and leaves the front door and the studio to the app", () => {
    for (const path of [
      "/api/billing/checkout",
      "/api/billing/portal",
      "/api/billing/webhook",
      "/api/account/usage",
      "/api/diagrams/d1",
      "/api/agent/turn",
      "/api/stage/turn",
      "/api/studio/courses/plato-meno",
      "/oauth/device/code",
      "/oauth/device/approve"
    ]) {
      expect(isApiPath(path), path).toBe(true)
    }
    for (const path of ["/welcome", "/studio", "/studio/plato-meno", "/billing", "/stage"]) {
      expect(isApiPath(path), path).toBe(false)
    }
  })

  it("sends the routes Wave 3 adds to the API Worker, and leaves the app's own pages to the app", () => {
    for (const path of [
      "/api/catalogue",
      "/api/catalogue/meno/copy",
      "/api/courses/logic/sources/meno",
      "/api/tokens",
      "/api/keys/anthropic",
      "/api/account/delete",
      "/api/checks/c1/correct",
      "/oauth/device/token"
    ]) {
      expect(isApiPath(path)).toBe(true)
    }
    // The pages are the app's. The API Worker serves nothing at /device, so it stays with the app too.
    for (const path of [
      "/courses",
      "/courses/logic/skills/area",
      "/sessions/logic",
      "/history",
      "/reader/logic/meno",
      "/settings",
      "/device"
    ]) {
      expect(isApiPath(path)).toBe(false)
    }
  })
})
