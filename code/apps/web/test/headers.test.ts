import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const policy = Object.fromEntries(
  /Content-Security-Policy: (.*)/
    .exec(read("../public/_headers"))![1]!
    .split("; ")
    .map((directive) => {
      const [name = "", ...sources] = directive.split(" ")
      return [name, sources]
    })
)

describe("the app's security policy", () => {
  it("runs our own scripts only, and shows in nobody's frame", () => {
    expect(policy["default-src"]).toEqual(["'self'"])
    expect(policy["script-src"]).toEqual(["'self'"])
    expect(policy["connect-src"]).toEqual(["'self'"])
    expect(policy["frame-ancestors"]).toEqual(["'none'"])
  })

  it("lets in what the page itself links to", () => {
    const page = read("../index.html")
    const sheets = [...page.matchAll(/rel="stylesheet"\s+href="(https:\/\/[^/]+)/g)].map(([, origin]) => origin)
    expect(sheets.length).toBeGreaterThan(0)
    for (const origin of sheets) expect(policy["style-src"]).toContain(origin)
    // The fonts those sheets name, which is why the page connects to it early.
    const early = [...page.matchAll(/rel="preconnect" href="(https:\/\/[^"]+)" crossorigin/g)].map(
      ([, origin]) => origin
    )
    for (const origin of early) expect(policy["font-src"]).toContain(origin)
    expect(page).not.toMatch(/<script(?![^>]*\ssrc=)/)
  })
})
