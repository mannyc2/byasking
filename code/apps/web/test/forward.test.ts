import { describe, expect, it } from "vitest"
import forward from "../src/forward.ts"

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
})
