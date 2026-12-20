import { describe, expect, it } from "@effect/vitest"
import { MEDIA_PACKAGE } from "../src/index.ts"

describe("@tutor/media scaffold", () => {
  it("exports package identifier", () => {
    expect(MEDIA_PACKAGE).toBe("@tutor/media")
  })
})
