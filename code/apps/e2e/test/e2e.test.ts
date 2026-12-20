import { describe, expect, it } from "@effect/vitest"
import { E2E_APP } from "../src/index.ts"

describe("@tutor/e2e scaffold", () => {
  it("exports app identifier", () => {
    expect(E2E_APP).toBe("@tutor/e2e")
  })
})
