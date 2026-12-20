import { describe, expect, it } from "@effect/vitest"
import { BILLING_PACKAGE } from "../src/index.ts"

describe("@tutor/billing scaffold", () => {
  it("exports package identifier", () => {
    expect(BILLING_PACKAGE).toBe("@tutor/billing")
  })
})
