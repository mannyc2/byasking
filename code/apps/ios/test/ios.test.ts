import { describe, expect, it } from "@effect/vitest"
import { IOS_APP } from "../src/index.ts"

describe("@tutor/ios scaffold", () => {
  it("exports app identifier", () => {
    expect(IOS_APP).toBe("@tutor/ios")
  })
})
