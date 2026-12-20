import { describe, expect, it } from "vitest"
import { isLocalHost, keepsData, mailFrom, siteHost, siteOrigin, stageLabel } from "../src/site.ts"

describe("addresses derived from TUTOR_DOMAIN and the stage", () => {
  it("gives each stage its own hostname, and prod the plain one", () => {
    expect(siteHost("example.com", "dev")).toBe("tutor-dev.example.com")
    expect(siteHost("example.com", "pr-12")).toBe("tutor-pr-12.example.com")
    expect(siteHost("example.com", "prod")).toBe("tutor.example.com")
    expect(siteOrigin("example.com", "dev")).toBe("https://tutor-dev.example.com")
  })

  it("turns any stage name into a DNS label", () => {
    expect(stageLabel("dev_Ada")).toBe("dev-ada")
    expect(stageLabel("__")).toBe("stage")
    expect(siteHost("example.com", "dev_ada")).toBe("tutor-dev-ada.example.com")
  })

  it("sends sign-in mail from the site's own hostname", () => {
    expect(mailFrom("example.com", "dev")).toBe("sign-in@tutor-dev.example.com")
  })

  it("keeps the data of prod and the shared dev stage, and nobody's throwaway one", () => {
    expect(["prod", "dev", "staging", "preview"].map(keepsData)).toEqual([true, true, true, true])
    expect(["pr-12", "pr_12", "dev_ada", "dev-ada", "local", "local_ada"].filter(keepsData)).toEqual([])
  })

  it("skips the sign-in check only on local hosts", () => {
    expect(isLocalHost("localhost")).toBe(true)
    expect(isLocalHost("127.0.0.1")).toBe(true)
    expect(isLocalHost("tutor-dev.localhost")).toBe(true)
    expect(isLocalHost("tutor-dev.example.com")).toBe(false)
    expect(isLocalHost("localhost.example.com")).toBe(false)
  })
})
