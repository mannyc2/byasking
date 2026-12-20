import { describe, expect, it } from "vitest"
import { Option } from "effect"
import { keepsData, siteHost } from "@tutor/api/site"
import { previewStage, stageKind } from "../src/stages.ts"

describe("stages", () => {
  it("knows prod, dev, a pull request's and a developer's own", () => {
    expect(stageKind("prod")).toEqual(Option.some("prod"))
    expect(stageKind("dev")).toEqual(Option.some("dev"))
    expect(stageKind(previewStage(42))).toEqual(Option.some("preview"))
    expect(stageKind("dev_ada")).toEqual(Option.some("local"))
    expect(stageKind("local")).toEqual(Option.some("local"))
  })

  it("refuses anything else, so a typo never makes a stack of its own", () => {
    for (const stage of ["production", "staging", "pr-", "pr-0", "pr-12a", "Prod", "", "dev ada"]) {
      expect(stageKind(stage)).toEqual(Option.none())
    }
  })

  it("keeps prod's and dev's data, and lets a pull request's go with it", () => {
    expect(keepsData("prod")).toBe(true)
    expect(keepsData("dev")).toBe(true)
    expect(keepsData(previewStage(7))).toBe(false)
    expect(keepsData("dev_ada")).toBe(false)
  })

  it("gives each stage a hostname of its own", () => {
    expect(siteHost("example.com", "prod")).toBe("tutor.example.com")
    expect(siteHost("example.com", "dev")).toBe("tutor-dev.example.com")
    expect(siteHost("example.com", previewStage(7))).toBe("tutor-pr-7.example.com")
  })
})
